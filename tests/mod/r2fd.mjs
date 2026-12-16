// Part R2F-d (round 2, Dec 11 2026): tree mode's visible set kept from picture to picture (treevis.js treeVisible)
// answers as merge-r2's visible set (view.js visibleSet at efa21cc, frozen in tests/mod/ref/view-r2.js) does, for what
// tree mode reads (procs, dim, boxes, lit, decaying, matches, found, folded, held, gray, most, packed), and leaves the
// boxes' Health as it would (every box's ticks, clock, touches, last touch, life's start): over made-up series of
// pictures (touched again, new, gone, processes coming, going and renamed, sensitive files, alerts, the clock jumping,
// the same picture again) and the engine's real ones (E8's fixture; the replay's when tests/fixtures has it), under the
// filters and settings (no filter, a search, its ids standing in, the chips' kinds, tracking, the pick, the count, the
// whole space, the own-files switch, the ticks' speed, the pointer's hold, a history entry's unfold as main.js
// histUnfold makes it, the mark moving to another space and Whole Mac's).
// ((ALERT-2C, the owner: an alert "behaves like any other") Re-aimed: tree mode's set holds no unseen alert's box (its
// clock runs, it leaves the drawn set when its ticks run out, it counts among those still losing ticks), so merge-r2's
// set (and view.js's, on the pictures a series gives it) is asked each picture as it would answer with nothing unseen
// (seenOf); treeVisible gets the picture as it is, its unseen alerts and all.)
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
// ((MD) treevis.js reads a picture's delta: changes.js beside it.)
// ((CRASH) build.js: the caches rx.js and treevis.js keep.)
// ((ROWLIFE-2C2) rowlife.js: changes.js's late copies read Row life's rule.)
// ((CLOSE-RUNS) runs.js: the run table changes.js keeps, with what it reads (comets.js, look.js).)
for (const f of ["rx", "view", "treevis", "changes", "build", "lens", "rowlife", "runs", "comets", "look"]) put(join(RUN, "mod"), `${f}.mjs`, readFileSync(join(MOD, `${f}.js`), "utf8"));
put(join(RUN, "ref"), "rx.mjs", readFileSync(join(MOD, "rx.js"), "utf8"));
put(join(RUN, "ref"), "build.mjs", readFileSync(join(MOD, "build.js"), "utf8"));
put(join(RUN, "ref"), "view.mjs", readFileSync(join(here, "ref", "view-r2.js"), "utf8"));
const NEW = await import(pathToFileURL(join(RUN, "mod", "treevis.mjs")).href), NV = await import(pathToFileURL(join(RUN, "mod", "view.mjs")).href);
const REF = await import(pathToFileURL(join(RUN, "ref", "view.mjs")).href);
let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };

// ---- the two sides compared ------------------------------------------------------------------------------------------
const sorted = s => s === null || s === undefined ? s : [...s].sort();
const FIELDS = ["procs", "dim", "boxes", "lit", "found", "folded", "held"];
function sameSet(a, b, where, probe = [], list = true) {
  // (The drawn set's has(), asked before anything lists it, for every path it could hold (the picture's, the comets'
  // boxes, every drawn one): the whole answer; listed (made) only when LIST, so the next set can refuse an older one.)
  assert.equal(a.boxes === null, b.boxes === null, `${where}: boxes null`);
  if (a.boxes instanceof Set && b.boxes instanceof Set) for (const p of [...probe, ...b.boxes]) assert.equal(a.boxes.has(p), b.boxes.has(p), `${where}: boxes.has(${p})`);
  for (const k of FIELDS) if (k !== "boxes" || list) assert.deepEqual(sorted(a[k]), sorted(b[k]), `${where}: ${k}`);
  for (const k of ["decaying", "matches", "gray", "most", "packed"]) assert.deepEqual(a[k], b[k], `${where}: ${k}`);
}
// ((ALERT-2C) Picture PIC as merge-r2's set takes it: with nothing unseen (one copy a picture, so a picture given again is
// the same object; a picture with none unseen is itself).)
const SEEN_PIC = new WeakMap();
// ((TRACK-2C, re-aimed: merge-r2's set lets every alert's process and file into a search, its ids or a tracked terminal,
// which tree mode no longer does; the owner, Dec 16, of a tracked terminal: "comet is a visual debugger"; ((TRACK-2Cc) a search
// narrowing the same way is the lead's call, not his words) Under such a target merge-r2's set is
// asked with the picture's alerts left out (none of them lets anything in), so the two answer alike: P's own touches alone.)
const QUIET_PIC = new WeakMap();
const quietOf = pic => { if (!pic || typeof pic !== "object" || !(pic.alerts ?? []).length) return pic; let c = QUIET_PIC.get(pic); if (!c) { c = { ...pic, alerts: [], unseen: 0 }; QUIET_PIC.set(pic, c); } return c; };
// (And the comet count, which tree mode never draws since L2 (filter.js visible: null there): it lets no alert in either.)
const targetOf = o => Boolean(o.find) || o.ids instanceof Set || Boolean(o.track) || (Number.isInteger(o.count) && o.count >= 1);
const refPic = (pic, o) => targetOf(o) ? quietOf(seenOf(pic)) : seenOf(pic);
const seenOf = pic => { if (!pic || typeof pic !== "object" || !(Number(pic.unseen) > 0)) return pic; let c = SEEN_PIC.get(pic); if (!c) { c = { ...pic, unseen: 0 }; SEEN_PIC.set(pic, c); } return c; };
function sameHealth(a, b, where, ref = seenOf) {
  assert.equal(a.boxes.size, b.boxes.size, `${where}: the Health's boxes`);
  for (const [p, x] of b.boxes) {
    const y = a.boxes.get(p);
    assert(y, `${where}: the Health has ${p}`);
    assert.deepEqual([y.h, y.at, y.last, y.from, [...y.by].sort()], [x.h, x.at, x.last, x.from, [...x.by].sort()], `${where}: the Health of ${p}`);
  }
  assert.equal(ref(a.pic), b.pic, `${where}: the Health's picture`);
}
const SEEN = { held: 0, folded: 0, lit: 0, decaying: 0, still: 0, none: 0, matches: 0 };
const reached = (...ks) => { for (const k of ks) assert(SEEN[k] > 0, `the series reached ${k}`); for (const k of Object.keys(SEEN)) SEEN[k] = 0; };
// A series: PICS in order (the same object again where a series repeats one), each with its options (O(pic, i)); the
// history's unfold (UNFOLD(pic, i): paths main.js histUnfold would add to boxes and held) on both sides after each.
function series(name, pics, O = () => ({}), UNFOLD = null, OLD = null) {
  const Hr = new REF.Health(), Hn = new NV.Health();
  let i = 0, kept = null;
  for (const pic of pics) {
    // ((MD, round 2: "nothing is exempt") Tree mode folds no program's own files: merge-r2's set is asked with own off for
    // every variant (ownOff and ownFlip are plain's now).)
    const o = { now: pic.at, ...O(pic, i), own: false }, where = `${name}, picture ${i + 1}`;
    const r = REF.visibleSet(refPic(pic, o), { ...o, health: Hr }), n = OLD?.(pic, i) ? NV.visibleSet(seenOf(pic), { ...o, health: Hn }) : NEW.treeVisible(pic, { ...o, health: Hn });
    const probe = [...(pic.procs ?? []).map(p => p.at).filter(x => typeof x === "string"), ...(pic.files ?? []).map(e => e.path), ...(pic.outside ?? []).map(e => e.path)];
    // (The set before's drawn set, not listed, answers no more once this one's made: nothing holds one so long.)
    if (kept && !OLD?.(pic, i) && kept[0].boxes instanceof NEW.Drawn && !kept[0].boxes.made && kept[0].boxes.tv === Hn.tv) assert.throws(() => kept[0].boxes.has("x"), /older visible set/, `${where}: an older drawn set refused`);
    sameSet(n, r, where, probe, i % 3 === 0);
    // (What the series reached, so a section can't pass without its cases.)
    if (r.held?.size) SEEN.held++;
    if (r.folded?.size) SEEN.folded++;
    if (r.lit) SEEN.lit++;
    if (r.decaying) SEEN.decaying++; else SEEN.still++;
    if (r.boxes === null) SEEN.none++;
    if (r.matches !== null) SEEN.matches++;
    sameHealth(Hn, Hr, where, q => OLD?.(pic, i) ? seenOf(q) : refPic(q, o));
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
  const NAMES = ["kiro-cli", "cargo", "rustc", "git", "python3.12", "node", "bash", "zsh", "ld", "x2"];
  let procs = [{ id: "a@1", name: "kiro-cli", agent: "kiro", parent: null, terminal: "t1", argv: ["kiro-cli", "chat"], running: true, at: null, files: [], trail: [], last30: { read: [], written: [] } }];
  let n = 1, at = AT;
  const own = ["~/.cargo/registry/index/x", "~/.kiro/sessions/s1.json", "~/.kiro/logs/a.log", "$TMPDIR/rustcAbc/lib.rlib", "~/.zshenv", "/usr/lib/libz.dylib",
    "$TMPDIR/python3/cache", "~/Library/Application Support/kiro/state.db", "~/.ssh/id_ed25519", "/etc/hosts", "~/.gitconfig", "~/.node/x.js",
    "~/Library/Caches/Kiro/x.db", "/opt/Cargo/bin/x", "~/xdg/cache/y"];
  const files = new Map(), out = new Map();
  const touch = (m, path, id, kind, t, x = {}) => {
    const e = m.get(path) ?? { path, did: kind, last: t, score: 1, who: [] };
    const w = e.who.find(w => w[0] === id);
    if (w) { w[2] += 1 + Math.floor(R() * 3); w[3] = Math.max(w[3], t); w[1] = kind; } else e.who.push([id, kind, 1, t]);
    e.last = Math.max(e.last, t); e.did = kind === "new" || e.did === "new" ? "new" : kind === "write" || e.did === "write" ? "write" : "read";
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
  // ((SHOW-M5, round 3's V4) The kind chips are toggles seen through a lens (lens.js): their processes stay and a row's touches
  // are the kinds on, which view.js's boxes-mode set never did; show5.mjs checks them. No kinds variant compared here.)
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
  reached("held", "lit", "decaying", "still", "none", "matches");
  pass(`made-up series: ${k} series, ${n} pictures, under ${Object.keys(VARIANTS).join(", ")}: the same answers and the same Health as merge-r2's visible set`);
}
// ---- 2. the history's unfold (main.js histUnfold adds a history entry's paths to boxes and held) and the pointer's hold ---
{
  let n = 0;
  for (let seed = 30; seed <= 41; seed++) n += series(`seed ${seed} history`, made(seed, 16, { jump: 60000 }),
    pic => ({ point: { paths: [pic.files[0]?.path, pic.outside[0]?.path].filter(Boolean) }, ticks: { start: 10, feed: 5, tick_s: 0.25 } }),
    (pic, i) => i % 2 ? [pic.files[1]?.path, pic.outside[1]?.path].filter(Boolean) : []);
  reached("held", "decaying");
  pass(`a history entry's unfold and the pointer's hold over ${n} pictures: the same held boxes the picture after (Health.kept)`);
}
// ---- 3. the mark moving (another space starts the Health again) and Whole Mac's pictures -------------------------------------
{
  const sp = i => i < 5 ? SPACE("proj") : i < 9 ? { ...SPACE("mac"), id: "mac", name: "/" , folder: "/" } : SPACE("other");
  let n = 0;
  for (let seed = 50; seed <= 57; seed++) for (const O of [VARIANTS.plain, VARIANTS.point, VARIANTS.whole]) n += series(`seed ${seed} spaces`, made(seed, 14, { space: sp }), O);
  reached("held", "decaying");
  pass(`the mark moving between spaces and Init's pictures (${n} pictures): each space's Health and index start again, the same answers`);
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
  reached("decaying", "lit", "matches");
  pass(`the engine's real pictures (${lists.map(([f, p]) => `${f} ${p.length}`).join(", ")}): ${n} visible sets under every variant, each picture taken and laid out again a second on: the same answers and Health`);
}

// ---- 6. the edges, picture by picture: a late touch (a count up, the last touch as it was), the Map switched to boxes and
// ---- back on one Health (view.js's set in between), the clock jumping with nothing new while an alert holds its box, the
// ---- box with the latest end gone, an alert seen, a process gone, an alert on an own file and gone, a sensitive own file,
// ---- a file turning sensitive, a comet's box, the pointer on a file that was an own file ----------------------------------
{
  const sp = SPACE("proj"), F = (path, id, n, t, x = {}) => ({ path, did: "read", last: t, score: 1, who: [[id, "read", n, t]], ...x });
  const pr = (id, name, x = {}) => ({ id, name, agent: null, parent: null, terminal: "t1", argv: [name], running: true, at: null, files: [], trail: [], last30: { read: [], written: [] }, ...x });
  const P = (seq, at, files, outside, procs, alerts = [], unseen = 0) => ({ seq, at, space: sp, procs, alerts, unseen, files, outside });
  const A = AT, cargo = pr("c@1", "cargo"), rg = pr("r@2", "rg", { at: "src/b.rs" });
  const fast = () => ({ ticks: { start: 10, feed: 5, tick_s: 0.25 } });
  const steps = [
    P(1, A, [F("src/a.rs", "r@2", 1, A - 50), F("src/b.rs", "r@2", 2, A - 40)], [F("~/.cargo/registry/x", "c@1", 1, A - 30), F("~/.cargo/y", "c@1", 1, A - 20)], [cargo, rg]),
    // (a late touch: rg's count up, the last touch as it was)
    P(2, A + 250, [F("src/a.rs", "r@2", 3, A - 50), F("src/b.rs", "r@2", 2, A - 40)], [F("~/.cargo/registry/x", "c@1", 1, A - 30), F("~/.cargo/y", "c@1", 1, A - 20)], [cargo, rg]),
    // (an alert on an own file; cargo's other file turns sensitive)
    P(3, A + 500, [F("src/a.rs", "r@2", 3, A - 50)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 1, A - 20, { sensitive: true })], [cargo, rg],
      [{ path: "~/.cargo/registry/x", proc: "c@1", at: A + 400 }], 1),
    // (the clock jumps with nothing new, the alert unseen: ((ALERT-2C)) its box's ticks run out as any other's)
    P(4, A + 5500, [F("src/a.rs", "r@2", 3, A - 50)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 1, A - 20)], [cargo, rg],
      [{ path: "~/.cargo/registry/x", proc: "c@1", at: A + 400 }], 1),
    // (the alert seen: nothing changes for its box, unseen or seen alike)
    P(4, A + 6000, [F("src/a.rs", "r@2", 3, A - 50)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 1, A - 20)], [cargo, rg],
      [{ path: "~/.cargo/registry/x", proc: "c@1", at: A + 400 }], 0),
    // (a new box whose ticks end last of all, then gone while every other has run out)
    P(5, A + 7000, [F("src/a.rs", "r@2", 3, A - 50), F("src/c.rs", "r@2", 1, A + 7000)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 1, A - 20)], [cargo, rg]),
    P(6, A + 9200, [F("src/a.rs", "r@2", 3, A - 50)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 1, A - 20)], [cargo, rg]),
    // (cargo gone from the picture: its files no program's own any more)
    P(7, A + 9300, [F("src/a.rs", "r@2", 4, A + 9250)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 1, A - 20)], [rg]),
    P(8, A + 9400, [F("src/a.rs", "r@2", 4, A + 9250)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 1, A - 20)], [cargo, rg]),
    P(9, A + 9900, [F("src/a.rs", "r@2", 4, A + 9250)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 1, A - 20)], [cargo, { ...rg, at: "~/.cargo/y" }]),
    // (cargo's file touched again: alive, its own file; then cargo gone while it's dead, the pointer on it)
    P(10, A + 10500, [F("src/a.rs", "r@2", 4, A + 9250)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 3, A + 10400)], [cargo, rg]),
    P(11, A + 17000, [F("src/a.rs", "r@2", 4, A + 9250)], [F("~/.cargo/registry/x", "c@1", 2, A + 400), F("~/.cargo/y", "c@1", 3, A + 10400)], [rg]),
  ];
  // (A box view.js's set dropped (another picture of it taken in between) back again as it was.)
  const back = [steps[0], P(2, A + 250, [F("src/a.rs", "r@2", 1, A - 50)], steps[0].outside, [cargo, rg]), { ...steps[0], seq: 3, at: A + 500 }, steps[1]];
  let n = 0;
  const point = { point: { paths: ["src/a.rs", "~/.cargo/y", "~/.cargo/registry/x", "src/b.rs"] } };
  for (const [name, O] of [["fast", fast], ["fast+point", () => ({ ...fast(), ...point })], ["plain", () => ({})], ["point", () => point]]) {
    n += series(`edges ${name}`, steps, O);
    // (The Map switched to boxes and back: view.js's set taken on the same Health for some pictures, the index made again.)
    n += series(`edges ${name} boxes between`, steps, O, null, (_p, i) => i === 1 || i === 3 || i === 6);
    n += series(`edges ${name} boxes dropped one`, back, O, null, (_p, i) => i === 1);
    n += series(`edges ${name} same picture`, steps.flatMap(p => [p, p]), (p, i) => ({ ...O(p, i), now: p.at + (i % 2) * 3000 }), null, (_p, i) => i === 5 || i === 7);
  }
  pass(`the edges (${n} pictures): a late touch fed, the Map switched to boxes and back on one Health, the clock jumping with only an alert's box alive, the latest end gone, an alert seen, a process gone and back, an alert on an own file, a sensitive own file, a comet's box, the pointer on them: the same answers and Health`);
}

// ---- 7. the files Inspector's rows kept from layout to layout (files.js FilesCache): the same rows, in the same order, as
// ---- made afresh, over the engine's real pictures and made-up series laid out as the tree (the layout before carried) ----
{
  const { modFile, loadMod } = await import("./harness.mjs");
  await loadMod();
  const FI = await import(modFile("files")), TR = await import(modFile("tree")), TV = await import(modFile("treevis")), VW = await import(modFile("view"));
  const lists = [];
  for (const f of ["mac-scene.json", "mac-scene-exact.json", "mac-cargo-test.json"]) lists.push([f, JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", f), "utf8"))]);
  for (let seed = 60; seed <= 71; seed++) lists.push([`seed ${seed}`, made(seed, 16, { jump: seed % 2 ? 250 : 30000 })]);
  const rp = process.env.COMET_R2FD_REPLAY;
  if (rp && existsSync(rp)) lists.push(["replay", readFileSync(rp, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l))]);
  const row = r => JSON.stringify([r.path, r.view, r.key, r.name, r.sens, r.alert, r.last, r.kinds, r.color]);
  // (Each list once more as it goes on: a late touch on some files (a count up, the last touch as it was), an alert come
  // on a plain file, the processes' hues (a renamed one takes another), and another space's folder (other places).)
  const HUE = ["#AA0000", "#00AA00", "#0000AA", "#AAAA00", "#00AAAA"], hueOf = p => HUE[[...`${p.id}/${p.name}`].reduce((a, c) => a + c.charCodeAt(0), 0) % HUE.length];
  for (const [, pics] of lists) {
    for (const p of pics) for (const pr of p.procs ?? []) pr.hue = hueOf(pr);
    const z = JSON.parse(JSON.stringify(pics[pics.length - 1]));
    for (const e of (z.files ?? []).slice(0, 40)) if (Array.isArray(e.who?.[0])) e.who[0][2] = (Number(e.who[0][2]) || 0) + 1;
    const plain = (z.files ?? []).find(e => !e.folder && !e.sensitive && e.who?.length);
    const y = JSON.parse(JSON.stringify(z));
    if (plain) y.alerts = [...(y.alerts ?? []), { path: plain.path, proc: plain.who[0][0], at: y.at }];
    const x = JSON.parse(JSON.stringify(y));
    if (x.space) x.space = { ...x.space, folder: `${x.space.folder}-other` };
    pics.push(z, y, x);
  }
  let n = 0, reused = 0, total = 0;
  for (const [f, pics] of lists) for (const group of [true, false]) {
    const C = new FI.FilesCache(), H = new VW.Health();
    let L = null, prev = null;
    for (const [i, pic] of pics.entries()) {
      const V = TV.treeVisible(pic, { now: pic.at, health: H });
      L = TR.treeLayout(pic, { now: pic.at, visible: V, before: L, rowlife: i % 5 === 4 ? 60 : 10, foldto: 1, group });
      const a = FI.filesRows(L, pic, { group, cache: C }), b = FI.filesRows(L, pic, { group });
      assert.deepEqual(a.map(row), b.map(row), `${f} group ${group}, picture ${i + 1}: the rows kept as made afresh`);
      assert.equal(FI.filesRows(L, pic, { group, cache: C }), a, `${f}, picture ${i + 1}: the same layout again gives the rows made for it`);
      // (The layout before with this picture (a picture the safety limit holds back): its entries, not the rows before.)
      if (i > 0) { const Lb = TR.treeLayout(pics[i - 1], { now: pics[i - 1].at, visible: null, rowlife: 10, foldto: 1, group });
        assert.deepEqual(FI.filesRows(Lb, pic, { group, cache: new FI.FilesCache() }).map(row), FI.filesRows(Lb, pic, { group }).map(row), `${f}, picture ${i + 1}: a layout before with this picture`);
        const C2 = new FI.FilesCache(); FI.filesRows(Lb, pics[i - 1], { group, cache: C2 });
        assert.deepEqual(FI.filesRows(Lb, pic, { group, cache: C2 }).map(row), FI.filesRows(Lb, pic, { group }).map(row), `${f}, picture ${i + 1}: the same layout, a new picture`); }
      if (prev) { const old = new Set(prev); reused += a.filter(x => old.has(x)).length; total += a.length; }
      prev = a;
      n++;
    }
  }
  assert(reused > 0 && reused < total, `(rows kept and rows made again: ${reused} of ${total})`);
  pass(`the files Inspector's rows kept from layout to layout (${n} layouts, ${lists.map(([f, p]) => `${f} ${p.length}`).join(", ")}, both groupings): the same rows in the same order as made afresh; the same layout again gives the same rows; ${reused} of ${total} rows kept`);
}

// ---- 5. the monitor: tree mode's visible set is treevis.js's; ((S2A) re-aimed to round 2's staged clock) the safety
// ---- limit's clock reads each picture's longest stage in wall time, the answer's reading among them, once; at step 1 no
// ---- picture is held back for a mark; a relayout is one turn in the share of the last 2 s ---------------------------------
{
  const { world, S, modFile } = await import("./harness.mjs");
  const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
  const picAt = i => ({ ...JSON.parse(JSON.stringify(scene[i])), comet: 1, kind: "picture" });
  // ((M6b) The safety limit on: the harness turns it off unless a check gives its own.)
  const w = await world({ pics: [picAt(0)], history: 300, size: [1800, 1100], shared: { "comet.safety": true } });
  await w.frame(5);
  const m = w.monitor(), took = [];
  assert(m.L?.mode === "tree" && m.pic, "(the first picture laid out as a tree)");
  assert(m.filters.health.tv && m.filters.health.tv.recs.size > 0 && m.filters.last.ticks === null, "tree mode's visible set is treevis.js's (its index on the copy's Health; no ticks made)");
  // (engine.js: a picture's answer says how long its reading took.)
  const eng = await import(modFile("engine"));
  const ans = await eng.core(["next", "--space", m.space.id]);
  assert(ans.ok && Number.isFinite(ans.ms) && ans.ms >= 0, `engine.js core(): the answer's reading timed (${ans.ms})`);
  const real = m.safeTook.bind(m);
  m.safeTook = (ms, cx) => { took.push(ms); return real(ms, cx); };
  // (The safety limit at rest, whatever the first pictures cost on this computer.)
  const rest = () => { m.safe = { step: 0, runs: [], since: 0, turns: [], fits: null, due: false }; };
  rest();
  // ((S2A, re-aimed from R2F-d's whole-picture count) The clock reads each picture's LONGEST STAGE in wall time (the
  // answer's reading is one: its wall time, engine.js core's `wall`), once a picture: a 5 s reading counts 5 s.)
  const READ = 5000;
  S.call(w.root, "event", cx => { m.parseMs = READ; m.parseWall = READ; m.take(picAt(1), cx); });
  assert.equal(took.length, 1, "one count a picture");
  assert.equal(took[0], READ, `the count is the picture's longest stage, the reading's ${READ} ms here (${took[0]})`);
  assert(m.parseMs === 0 && m.parseWall === 0, "the reading counted once");
  // (A stage that holds the main thread 40 ms (the tree's: the stub's clock moved inside it) is the count, not the
  // stages summed, nor the tree's work alone when another stage is longer.)
  const tl = m.treeLay, H = w.h;
  m.treeLay = (...a) => { H.clock += 40; return tl.apply(m, a); };
  took.length = 0;
  rest();
  S.call(w.root, "event", cx => { m.parseMs = 0; m.parseWall = 7; m.take(picAt(2), cx); });
  assert(took.length === 1 && took[0] === 40, `the longest stage is counted (the tree's 40 ms; the reading 7) (${took})`);
  m.treeLay = tl;
  // (Step 1 on: no picture is held back for a mark any more (the loop's pace does it): each counts its own stages.)
  rest();
  S.call(w.root, "event", cx => { for (let i = 0; i < 3; i++) real(45, cx); });
  assert.equal(m.safe.step, 1, "(step 1 after three heavy pictures)");
  took.length = 0;
  S.call(w.root, "event", cx => { m.parseMs = 12; m.parseWall = 12; m.take(picAt(3), cx); });
  assert(took.length === 1 && m.pic.seq === scene[3].seq, `step 1: the picture laid out at once, its stages counted (${took.length})`);
  // (A relayout of the picture shown (a timer's, a setting's) is one turn in the share of the last 2 s, no picture's count.)
  took.length = 0;
  const turns0 = m.safe.turns.length;
  m.treeLay = (...a) => { H.clock += 25; return tl.apply(m, a); };
  S.call(w.root, "event", () => { m.relayout(); });
  m.treeLay = tl;
  assert(took.length === 0 && m.safe.turns.length === turns0 + 1 && m.safe.turns.at(-1).ms === 25, `a relayout: its 25 ms turn in the share (${JSON.stringify(m.safe.turns.slice(-2))})`);
  pass("the monitor: tree mode's visible set is treevis.js's; ((S2A) re-aimed) the safety limit's clock reads each picture's longest stage in wall time (the answer's reading among them, once), at step 1 no picture is held back, and a relayout is one turn in the share of the last 2 s");
}
console.log(`r2fd.mjs: ${passed} passed`);
