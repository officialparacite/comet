// Part R2F-d (round 2, Dec 11 2026): tree mode's visible set kept from picture to picture (treevis.js treeVisible)
// answers as merge-r2's visible set (view.js visibleSet at efa21cc, frozen in tests/mod/ref/view-r2.js) does, for what
// tree mode reads (procs, dim, boxes, lit, decaying, matches, found, folded, held, gray, most, packed), and leaves the
// boxes' Health as it would (every box's ticks, clock, touches, last touch, life's start): over made-up series of
// pictures (touched again, new, gone, processes coming, going and renamed, sensitive files, alerts, the clock jumping,
// the same picture again) and the engine's real ones (E8's fixture; the replay's when tests/fixtures has it), under the
// filters and settings (no filter, a search, its ids standing in, the chips' kinds, tracking, the pick, the count, the
// whole space, the own-files switch, the ticks' speed, the pointer's hold, a history entry's unfold as main.js
// histUnfold makes it, the mark moving to another space and Whole Mac's).
//   node tests/mod/r2fd.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-r2fd.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, realpathSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

const here = fileURLToPath(new URL(".", import.meta.url));
const MOD = process.env.COMET_MOD ?? join(here, "..", "..", "mod", "mods", "comet");
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-r2fd."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const put = (dir, name, src) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"')); };
for (const f of ["rx", "view", "treevis"]) put(join(RUN, "mod"), `${f}.mjs`, readFileSync(join(MOD, `${f}.js`), "utf8"));
put(join(RUN, "ref"), "rx.mjs", readFileSync(join(MOD, "rx.js"), "utf8"));
put(join(RUN, "ref"), "view.mjs", readFileSync(join(here, "ref", "view-r2.js"), "utf8"));
const NEW = await import(pathToFileURL(join(RUN, "mod", "treevis.mjs")).href), NV = await import(pathToFileURL(join(RUN, "mod", "view.mjs")).href);
const REF = await import(pathToFileURL(join(RUN, "ref", "view.mjs")).href);
let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };

// ---- the two sides compared ------------------------------------------------------------------------------------------
const sorted = s => s === null || s === undefined ? s : [...s].sort();
const FIELDS = ["procs", "dim", "boxes", "lit", "found", "folded", "held"];
function sameSet(a, b, where) {
  for (const k of FIELDS) assert.deepEqual(sorted(a[k]), sorted(b[k]), `${where}: ${k}`);
  for (const k of ["decaying", "matches", "gray", "most", "packed"]) assert.deepEqual(a[k], b[k], `${where}: ${k}`);
}
function sameHealth(a, b, where) {
  assert.equal(a.boxes.size, b.boxes.size, `${where}: the Health's boxes`);
  for (const [p, x] of b.boxes) {
    const y = a.boxes.get(p);
    assert(y, `${where}: the Health has ${p}`);
    assert.deepEqual([y.h, y.at, y.last, y.from, [...y.by].sort()], [x.h, x.at, x.last, x.from, [...x.by].sort()], `${where}: the Health of ${p}`);
  }
  assert.equal(a.pic, b.pic, `${where}: the Health's picture`);
}
const SEEN = { held: 0, folded: 0, lit: 0, decaying: 0, still: 0, none: 0, matches: 0 };
const reached = (...ks) => { for (const k of ks) assert(SEEN[k] > 0, `the series reached ${k}`); for (const k of Object.keys(SEEN)) SEEN[k] = 0; };
// A series: PICS in order (the same object again where a series repeats one), each with its options (O(pic, i)); the
// history's unfold (UNFOLD(pic, i): paths main.js histUnfold would add to boxes and held) on both sides after each.
function series(name, pics, O = () => ({}), UNFOLD = null) {
  const Hr = new REF.Health(), Hn = new NV.Health();
  let i = 0, kept = null;
  for (const pic of pics) {
    const o = { now: pic.at, ...O(pic, i) }, where = `${name}, picture ${i + 1}`;
    const r = REF.visibleSet(pic, { ...o, health: Hr }), n = NEW.treeVisible(pic, { ...o, health: Hn });
    sameSet(n, r, where);
    // (What the series reached, so a section can't pass without its cases.)
    if (r.held?.size) SEEN.held++;
    if (r.folded?.size) SEEN.folded++;
    if (r.lit) SEEN.lit++;
    if (r.decaying) SEEN.decaying++; else SEEN.still++;
    if (r.boxes === null) SEEN.none++;
    if (r.matches !== null) SEEN.matches++;
    sameHealth(Hn, Hr, where);
    // (A set kept is never changed by the next: its Sets as they were, checked against merge-r2's kept set.)
    if (kept) for (const k of ["procs", "dim", "lit", "found", "folded", "held"]) assert.deepEqual(sorted(kept[0][k]), sorted(kept[1][k]), `${where}: the set before's ${k} kept as it was`);
    kept = [n, r];
    const add = UNFOLD?.(pic, i) ?? [];
    for (const v of [r, n]) if (add.length && v.boxes instanceof Set) { if (!(v.held instanceof Set)) v.held = new Set(); for (const p of add) { v.boxes.add(p); v.held.add(p); } }
    i++;
  }
  return i;
}

// ---- made-up series (seeded) -------------------------------------------------------------------------------------------
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const AT = 1_900_000_000_000, KIND = ["read", "write", "new"];
const SPACE = id => ({ id, name: id, folder: `/Users/owner/Repos/${id}`, home: "/Users/owner", tmp: "/private/var/folders/00/owner/T" });
// N pictures of one made-up build: processes (an agent, a build tool and its children, some renamed by an exec), files in
// the space and outside (the tools' own folders among them), each picture touching some again, adding, dropping.
function made(seed, N = 14, o = {}) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)];
  const NAMES = ["kiro-cli", "cargo", "rustc", "git", "python3.12", "node", "bash", "zsh", "ld"];
  let procs = [{ id: "a@1", name: "kiro-cli", agent: "kiro", parent: null, terminal: "t1", argv: ["kiro-cli", "chat"], running: true, at: null, files: [], trail: [], last30: { read: [], written: [] } }];
  let n = 1, at = AT;
  const own = ["~/.cargo/registry/index/x", "~/.kiro/sessions/s1.json", "~/.kiro/logs/a.log", "$TMPDIR/rustcAbc/lib.rlib", "~/.zshenv", "/usr/lib/libz.dylib",
    "$TMPDIR/python3/cache", "~/Library/Application Support/kiro/state.db", "~/.ssh/id_ed25519", "/etc/hosts", "~/.gitconfig", "~/.node/x.js"];
  const files = new Map(), out = new Map();
  const touch = (m, path, id, kind, t, x = {}) => {
    const e = m.get(path) ?? { path, did: kind, last: t, score: 1, who: [] };
    const w = e.who.find(w => w[0] === id);
    if (w) { w[2] += 1 + Math.floor(R() * 3); w[3] = t; w[1] = kind; } else e.who.push([id, kind, 1, t]);
    e.last = t; e.did = kind === "new" || e.did === "new" ? "new" : kind === "write" || e.did === "write" ? "write" : "read";
    Object.assign(e, x);
    m.set(path, e);
  };
  const pics = [];
  for (let i = 0; i < N; i++) {
    at += pick([250, 250, 500, 1000, 4000, o.jump ?? 250]);
    // Processes: come (children of a running one), end, renamed by an exec, dropped.
    if (R() < 0.6 && procs.length < 14) { const up = pick(procs); const name = pick(NAMES); procs.push({ id: `${name}@${++n}`, name, agent: R() < 0.3 ? "kiro" : null, parent: up.id, terminal: R() < 0.8 ? "t1" : "t2", argv: [name, `--x${n}`], running: true, at: null, files: [], trail: [], last30: { read: [1, 2], written: [0, 1] } }); }
    if (R() < 0.25 && procs.length > 2) { const p = pick(procs.slice(1)); p.running = false; p.ended = at; }
    if (R() < 0.15 && procs.length > 3) procs = procs.filter(p => p !== procs[procs.length - 1] || p.running);
    if (R() < 0.2) { const p = pick(procs.slice(1).length ? procs.slice(1) : procs); p.name = pick(NAMES); }
    for (const p of procs) {
      if (!p.running && R() < 0.8) continue;
      for (let k = Math.floor(R() * 5); k > 0; k--) {
        const t = at - Math.floor(R() * 200), kind = pick(KIND);
        if (R() < 0.55) touch(files, `src/${pick(["a", "b", "c"])}/${pick(["x", "y", "z", "w"])}${Math.floor(R() * 6)}.rs`, p.id, kind, t, R() < 0.05 ? { gone: t } : {});
        else touch(out, R() < 0.6 ? pick(own) : `~/.cargo/registry/src/crate${Math.floor(R() * 30)}/lib.rs`, p.id, kind, t, R() < 0.04 ? { sensitive: true } : {});
      }
      p.files = R() < 0.5 ? [...out.keys()].filter(() => R() < 0.1).map(path => [path, "read", at]) : p.files;
      p.at = R() < 0.6 ? pick([...files.keys(), ...out.keys(), null]) ?? null : p.at;
    }
    if (R() < 0.15 && files.size > 3) files.delete(pick([...files.keys()]));
    if (R() < 0.15 && out.size > 3) out.delete(pick([...out.keys()]));
    const alerts = [...out.values()].filter(e => e.sensitive).map((e, j) => ({ path: e.path, proc: e.who[0]?.[0] ?? null, at: at - j }));
    const folders = R() < 0.5 ? [{ path: "src", folder: true, score: 1 }, { path: "target", folder: true, folded: true, count: 12, did: "write", last: at - 300, who: [["cargo@2", "write", 4, at - 300]] }] : [];
    const deep = x => JSON.parse(JSON.stringify(x));
    pics.push({ seq: i + 1, at, space: o.space?.(i) ?? SPACE("proj"), procs: deep(procs), alerts, unseen: Math.floor(R() * (alerts.length + 1)),
      files: [...deep([...files.values()]), ...folders], outside: deep([...out.values()]) });
    // (The same picture again, as a relayout gives it, a little later.)
    if (R() < 0.2) pics.push(pics[pics.length - 1]);
  }
  return pics;
}
const VARIANTS = {
  plain: () => ({}),
  search: () => ({ find: "cargo|rustc" }),
  ids: pic => ({ ids: new Set(pic.procs.filter((_, j) => j % 2 === 0).map(p => p.id)) }),
  kinds: () => ({ kinds: ["write"] }),
  kinds2: () => ({ kinds: ["read", "new", "gone"] }),
  track: () => ({ track: "t2" }),
  pick: pic => ({ pick: pic.procs[pic.procs.length - 1]?.id }),
  count: () => ({ count: 2, rank: "recent" }),
  whole: () => ({ whole: true }),
  ownOff: () => ({ own: false }),
  ownFlip: (_p, i) => ({ own: i % 3 !== 1 }),
  fast: () => ({ ticks: { start: 10, feed: 5, tick_s: 0.25 } }),
  stopped: () => ({ ticks: { tick_s: null } }),
  speed: (_p, i) => ({ ticks: { start: 10, feed: 5, tick_s: [0.25, 1, null, 2][i % 4] } }),
  point: pic => ({ point: { procs: [pic.procs[1]?.id].filter(Boolean), paths: ["src/a"], under: ["~/.cargo"] }, ticks: { start: 10, feed: 5, tick_s: 0.25 } }),
  wholeFlip: (_p, i) => ({ whole: i % 4 === 2, point: { paths: ["~/.kiro/logs/a.log", "src/b"] }, ticks: { start: 10, feed: 5, tick_s: 0.5 } }),
};

// ---- 1. made-up series under every filter and setting --------------------------------------------------------------------
{
  let n = 0, k = 0;
  for (let seed = 1; seed <= 24; seed++) for (const [name, O] of Object.entries(VARIANTS)) { n += series(`seed ${seed} ${name}`, made(seed, 14, { jump: seed % 3 ? 250 : 90000 }), O); k++; }
  reached("held", "folded", "lit", "decaying", "still", "none", "matches");
  pass(`made-up series: ${k} series, ${n} pictures, under ${Object.keys(VARIANTS).join(", ")}: the same answers and the same Health as merge-r2's visible set`);
}
// ---- 2. the history's unfold (main.js histUnfold adds a history entry's paths to boxes and held) and the pointer's hold ---
{
  let n = 0;
  for (let seed = 30; seed <= 41; seed++) n += series(`seed ${seed} history`, made(seed, 16, { jump: 60000 }),
    pic => ({ point: { paths: [pic.files[0]?.path, pic.outside[0]?.path].filter(Boolean) }, ticks: { start: 10, feed: 5, tick_s: 0.25 } }),
    (pic, i) => i % 2 ? [pic.files[1]?.path, pic.outside[1]?.path].filter(Boolean) : []);
  reached("held", "folded", "decaying");
  pass(`a history entry's unfold and the pointer's hold over ${n} pictures: the same held boxes the picture after (Health.kept)`);
}
// ---- 3. the mark moving (another space starts the Health again) and Whole Mac's pictures -------------------------------------
{
  const sp = i => i < 5 ? SPACE("proj") : i < 9 ? { ...SPACE("mac"), id: "mac", name: "/" , folder: "/" } : SPACE("other");
  let n = 0;
  for (let seed = 50; seed <= 57; seed++) for (const O of [VARIANTS.plain, VARIANTS.point, VARIANTS.whole]) n += series(`seed ${seed} spaces`, made(seed, 14, { space: sp }), O);
  reached("held", "folded", "decaying");
  pass(`the mark moving between spaces and Whole Mac's pictures (${n} pictures): each space's Health and index start again, the same answers`);
}

// ---- 4. the engine's real pictures: E8's and the other fixtures' (tests/fixtures/answers), in order, and the replay's of
// ---- the cargo build (COMET_R2FD_REPLAY: comet-core replay --every 0.25 lines; tests/probes/comet-r2fd makes one) --------
{
  const dir = join(here, "..", "fixtures", "answers"), lists = [];
  for (const f of ["mac-scene.json", "mac-scene-exact.json", "mac-scene-always.json", "mac-cargo-test.json", "mac-workload.json"]) {
    const p = join(dir, f);
    if (existsSync(p)) lists.push([f, JSON.parse(readFileSync(p, "utf8"))]);
  }
  const rp = process.env.COMET_R2FD_REPLAY;
  if (rp && existsSync(rp)) lists.push(["replay", readFileSync(rp, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l))]);
  assert(lists.length >= 4, "the fixtures' pictures are there");
  let n = 0;
  for (const [f, pics] of lists) for (const [name, O] of Object.entries(VARIANTS)) {
    // (Each picture twice, as a relayout takes the one shown again a second on: its clock moves, nothing is fed.)
    const twice = pics.flatMap(p => [p, p]);
    n += series(`${f} ${name}`, twice, (pic, i) => ({ ...O(pic, i), now: pic.at + (i % 2) * 1000 }));
  }
  reached("folded", "decaying", "lit", "matches");
  pass(`the engine's real pictures (${lists.map(([f, p]) => `${f} ${p.length}`).join(", ")}): ${n} visible sets under every variant, each picture taken and laid out again a second on: the same answers and Health`);
}
console.log(`r2fd.mjs: ${passed} passed`);
