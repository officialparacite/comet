// Part MD (round 2, Dec 12 2026): the mod reads pictures of what changed (E10's `next --changes`; the contract:
// ~/.local/state/comet-dev/changes-protocol.md, the exact JSON in e10-notes.md "The JSON").
//   1. the Book (changes.js): E10's digest vectors; changes applied and the same series given whole leave the same lists
//      in the same order (the E10 review's finding 5: the order the mod keeps is the same either way), the same entries,
//      the same places; the counts and the digest checked (a spoilt one, an answer against another seq, run or --unfold
//      list, an entry without v: the Book lets go).
//   2. treevis.js's change log from the delta: the visible set's answers, its Health, its records' places and its change
//      log are those of looking at every entry, picture by picture, over made-up series.
//   3. the monitor (the fake engine answering --changes by E10's rules, tests/mod/fakecore.mjs): the same series as
//      changes, as whole pictures, from an engine before E10, with a mismatch injected and from one ignoring --changes:
//      every field renders read identical at every step (s2a.mjs's list, History's own order and the places with it).
// Run: node tests/mod/md.mjs [SECTIONS] (e.g. 1,2); COMET_MD_REPLAY=<comet-core replay --every 0.25 output> adds E9b's
// replay (E10's engine) to the series.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, realpathSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { changesSeries, digestOf, oldShape } from "./fakecore.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const MOD = process.env.COMET_MOD ?? join(here, "..", "..", "mod", "mods", "comet");
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-md."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const put = (dir, name, src) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"')); };
// ((CRASH) build.js: the caches rx.js and treevis.js keep (a new build empties the one before's).) ((ROWLIFE-2C2) rowlife.js:
// changes.js's late copies read Row life's rule.)
// ((CLOSE-RUNS) runs.js: the run table changes.js keeps, with what it reads (comets.js, look.js).)
for (const f of ["changes", "rx", "view", "treevis", "build", "lens", "rowlife", "runs", "comets", "look"]) put(join(RUN, "mod"), `${f}.mjs`, readFileSync(join(MOD, `${f}.js`), "utf8"));
const CH = await import(pathToFileURL(join(RUN, "mod", "changes.mjs")).href);
const TV = await import(pathToFileURL(join(RUN, "mod", "treevis.mjs")).href), VW = await import(pathToFileURL(join(RUN, "mod", "view.mjs")).href);
let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };
const only = process.argv[2] ? new Set(process.argv[2].split(",").map(Number)) : null;
const on = n => !only || only.has(n);
const copy = x => JSON.parse(JSON.stringify(x));

// A seeded random number generator (the series are the same every run).
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const pick = (R, a) => a[Math.floor(R() * a.length)];
const KINDS = ["read", "write", "new"];
// A made-up series of whole pictures as an engine sends them (seq, at, space, files: plain folders before their files,
// folded folders before the touched files in them, outside: ~/… and $TMPDIR/…, procs with their files, alerts): NP
// paths touched by processes coming and going; now and then a folder folds or opens, a file is deleted (crossed out 10 s,
// then gone), an entry leaves and comes back, one turns sensitive (an alert), a program touches its own files (cargo in
// ~/.cargo); every STEP ms. O.quiet: pictures with nothing new among them.
export function* series(seed, o = {}) {
  const R = rng(seed), NP = o.paths ?? 80, step = o.step ?? 250, n = o.pictures ?? 50;
  const dirs = ["src", "src/a", "src/b", "target", "target/debug", "docs"];
  const paths = Array.from({ length: NP }, (_, i) => i % 8 === 7 ? `~/.cargo/registry/c${i % 3}/f${i}.rs` : i % 8 === 6 ? `$TMPDIR/t${i % 4}/f${i}.o` : `${dirs[i % dirs.length]}/f${i}.${i % 3 ? "rs" : "o"}`);
  const ent = new Map(), procs = [], folded = new Set(["target"]);
  let at = 1_000_000, pid = 0;
  for (let k = 1; k <= n; k++) {
    at += step;
    const quiet = o.quiet && R() < o.quiet;
    if (!quiet && (R() < 0.3 || !procs.length)) procs.push({ id: `p${++pid}@1`, name: pick(R, ["cargo", "rustc", "rg", "kiro"]), running: true, files: [], started: at, parent: null, terminal: "t1" });
    if (!quiet) for (const pr of procs) if (pr.running && R() < 0.1) { pr.running = false; pr.ended = at - Math.floor(R() * step); }
    if (!quiet) for (let i = procs.length - 1; i >= 0; i--) if (!procs[i].running && R() < 0.1) procs.splice(i, 1);
    if (!procs.length) procs.push({ id: `p${++pid}@1`, name: "sh", running: true, files: [], started: at, parent: null, terminal: "t1" });
    const touches = quiet ? 0 : Math.floor(R() * (o.burst ?? 14));
    for (let t = 0; t < touches; t++) {
      const p = pick(R, paths), pr = pick(R, procs), did = pick(R, KINDS), w = at - Math.floor(R() * step);
      const e = ent.get(p) ?? { path: p, who: [] };
      e.last = Math.max(e.last ?? -Infinity, w); e.did = did; delete e.gone;
      const row = e.who.find(x => x[0] === pr.id && x[1] === did);
      if (row) { row[2]++; row[3] = Math.max(row[3], w); } else e.who.push([pr.id, did, 1, w]);
      e.who.sort((a, b) => b[3] - a[3]); e.who.length = Math.min(e.who.length, 4);
      if (R() < 0.04) e.gone = w;
      if (R() < 0.02 && !p.startsWith("$")) e.sensitive = true;
      ent.set(p, e);
      const f = pr.files.find(x => x[0] === p);
      if (f) f[2] = w; else pr.files.push([p, 1, w]);
      if (pr.files.length > 30) pr.files.shift();
    }
    if (!quiet && R() < 0.15) { const d = pick(R, ["target", "target/debug", "src/b", "docs"]); if (folded.has(d)) folded.delete(d); else folded.add(d); }
    // (Deleted 10 s ago: gone from the picture; now and then an entry left out this time.)
    const shown = [...ent.values()].filter(e => !(typeof e.gone === "number" && at - e.gone > 10000) && (quiet || R() > (o.drop ?? 0.03)));
    const files = [], outside = [], seen = new Set();
    const inFold = p => [...folded].find(d => p.startsWith(`${d}/`) && ![...folded].some(x => x !== d && d.startsWith(`${x}/`)));
    const addDir = d => {
      if (seen.has(d)) return;
      const up = d.includes("/") ? d.slice(0, d.lastIndexOf("/")) : null;
      if (up) addDir(up);
      seen.add(d);
      if (inFold(d)) return;
      files.push(folded.has(d) ? { path: d, folder: true, folded: true, why: ["ignored"], count: 40 + (k % 3), more: false } : { path: d, folder: true });
    };
    for (const e of shown.sort((a, b) => a.path < b.path ? -1 : 1)) {
      const c = { ...copy(e) };
      if (e.path.startsWith("~") || e.path.startsWith("$")) { outside.push(c); continue; }
      addDir(e.path.slice(0, e.path.lastIndexOf("/")));
      files.push(c);
    }
    // (Alerts come and go: one seen drops out of the picture's alerts now and then, an unseen one comes back.)
    const alerts = [...ent.values()].filter(e => e.sensitive && (o.alertsStay || R() < 0.7)).map(e => ({ path: e.path, proc: procs[0]?.id ?? null, kind: "write", at }));
    yield { comet: 1, kind: "picture", seq: k, run: o.run ?? 7, at, space: { id: o.space ?? "s1", name: "made-up", folder: "/x/made-up", home: "/x", tmp: "/x/T" },
      files, files_left: 0, outside, outside_left: 0, procs: procs.map(p => ({ ...copy(p), files: p.files.map(f => [...f]) })), alerts, unseen: alerts.length, hidden_reads: 0, missed: 0 };
  }
}
// The replay's pictures (E9b's scene replayed by E10's engine, --every 0.25), when given.
const REPLAY = process.env.COMET_MD_REPLAY && existsSync(process.env.COMET_MD_REPLAY)
  ? readFileSync(process.env.COMET_MD_REPLAY, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)) : null;
// The same series answered both ways by one E10 series (changesSeries): WHOLE[k] the whole picture k with v, ANS[k] the
// changes answer of picture k against k-1 (null for the first).
function both(list) {
  const X = changesSeries([Infinity, Infinity]), whole = [], ans = [];
  for (const p of list) {
    const b = X.build(copy(p));
    whole.push(copy(b));
    ans.push(whole.length > 1 ? X.changes(whole[whole.length - 2].seq, b.seq) : null);
  }
  return { whole, ans };
}
const names = list => list.map(e => e.path);
// Fold-before-contents, the one order a whole picture promises: each folded folder's entry before the entries in it.
function foldsFirst(files, where) {
  const at = new Map(files.map((e, i) => [e.path, i]));
  for (const e of files) if (e.folded) for (const [p, i] of at) if (p.startsWith(`${e.path}/`)) assert(i > at.get(e.path), `${where}: ${p} after its fold ${e.path}`);
}
// The picture's entries by path (each one's JSON), for "the same entries" whatever their order.
const byPath = pic => new Map([...pic.files.map(e => [`f:${e.path}`, JSON.stringify(e)]), ...pic.outside.map(e => [`o:${e.path}`, JSON.stringify(e)])]);

// ---- 1. the Book --------------------------------------------------------------------------------------------------
if (on(1)) {
  // (E10's vectors, changes_tests.rs e10_the_digest_is_fnv1a_over_utf16_as_javascript_has_it, and the fake's own fold.)
  const a = CH.partOf("f", { path: "a", v: 1 }), b = CH.partOf("o", { path: "~/é😀.txt", v: 42 }), c = CH.partOf("f", { path: "src/main.rs", v: 123 });
  assert.deepEqual([CH.hex8(a), CH.hex8(b), CH.hex8(c), CH.hex8(a ^ b ^ c)], ["fa2ffdab", "2e147d99", "aba12f78", "7f9aaf4a"], "E10's digest vectors");
  assert.equal(digestOf([{ path: "a", v: 1 }, { path: "src/main.rs", v: 123 }], [{ path: "~/é😀.txt", v: 42 }]), "7f9aaf4a", "the fake engine's digest, worked out apart");
  assert.equal(CH.hex8(0), "00000000", "no entries: 00000000");
  pass("the digest: FNV-1a 32 over UTF-16 code units of L:path\\0v, XORed, 8 hex digits (E10's vectors, the fake's apart)");

  const lists = [];
  for (let seed = 1; seed <= 40; seed++) lists.push([`seed ${seed}`, [...series(seed, { pictures: 40, drop: seed % 3 ? 0.03 : 0.2, quiet: seed % 4 ? 0 : 0.3 })]]);
  if (REPLAY) lists.push(["E9b's replay (E10's engine)", REPLAY]);
  let steps = 0, sets = 0, kept = 0;
  for (const [name, list] of lists) {
    const { whole, ans } = both(list), A = new CH.Book(), B = new CH.Book();
    let pa = null, prevA = new Map(), prevB = new Map();
    for (let k = 0; k < whole.length; k++) {
      const where = `${name}, picture ${k} (seq ${whole[k].seq})`;
      pa = k === 0 ? A.whole(copy(whole[0]), "[]") : A.apply(copy(ans[k]), "[]");
      assert(pa !== null, `${where}: the changes applied (${A.why})`);
      const pb = B.whole(copy(whole[k]), "[]");
      assert.deepEqual(names(pa.files), names(pb.files), `${where}: the files in the same order, changes or whole`);
      assert.deepEqual(names(pa.outside), names(pb.outside), `${where}: outside in the same order`);
      assert.deepEqual(byPath(pa), byPath(pb), `${where}: the same entries`);
      assert.deepEqual(byPath(pa), byPath(whole[k]), `${where}: the engine's whole picture's entries`);
      assert.deepEqual(CH.placeOf(pa), CH.placeOf(pb), `${where}: the same places`);
      assert(pa.kind === "picture" && !("after" in pa) && !("digest" in pa) && !("files_n" in pa) && !("outside_n" in pa), `${where}: shaped as a whole picture`);
      assert(!Object.keys(pa).includes("delta"), `${where}: its delta not one of its fields (JSON.stringify leaves it out)`);
      if (k > 0) {
        const D = CH.deltaOf(pa);
        assert(D === null || D === pa.delta, `${where}: deltaOf is pic.delta`);
        if (D) { sets += D.files.set.length + D.outside.set.length; for (const [i, e] of D.files.set.entries()) assert.equal(pa.files[CH.placeOf(pa)?.[0]?.indexOf(D.files.at[i]) ?? D.files.at[i]], e, `${where}: a set entry at its slot`); }
        // (An entry the changes don't name is the held object, as the whole picture's same-v entry is: the whole picture's
        // delta names the same entries as the changes' while it's given.)
        const named = new Set(D ? D.files.set : pa.files), Db = CH.deltaOf(pb);
        for (let i = 0; i < pa.files.length; i++) if (!named.has(pa.files[i])) { kept++; assert(pa.files[i] === prevA.get(pa.files[i].path), `${where}: ${pa.files[i].path} the held object`); }
        if (D && Db) assert.deepEqual(names(Db.files.set).sort(), names(D.files.set).sort(), `${where}: the whole picture's delta names what the changes set`);
        if (D && D.files.set.length + D.outside.set.length + D.files.gone.length + D.outside.gone.length <= 0.4 * (pa.files.length + pa.outside.length)) assert(Db, `${where}: a whole picture with few changes has its delta`);
        if (Db) for (let i = 0; i < pb.files.length; i++) if (!Db.files.set.includes(pb.files[i])) assert(pb.files[i] === prevB.get(pb.files[i].path), `${where}: the whole picture's ${pb.files[i].path} the held object`);
      }
      prevA = new Map(pa.files.map(e => [e.path, e])); prevB = new Map(pb.files.map(e => [e.path, e]));
      foldsFirst(pa.files, where);
      assert(A.holds && A.seq === whole[k].seq, `${where}: the Book holds it`);
      steps++;
    }
  }
  pass(`changes applied and the same series given whole: the same lists in the same order, the same entries as the engine's whole pictures, the same places, folds before their contents (${lists.length} series, ${steps} pictures, ${sets} set entries, ${kept} kept)`);

  // (What doesn't check out lets the Book go.)
  const { whole, ans } = both([...series(99, { pictures: 6 })]);
  const fresh = () => { const X = new CH.Book(); X.whole(copy(whole[0]), "[]"); return X; };
  const misfits = [
    ["a digest a step off", x => { x.digest = CH.hex8(parseInt(x.digest, 16) ^ 1); }, /digest/],
    ["after another seq", x => { x.after = 3; }, /after 3/],
    ["another run", x => { x.run = 8; }, /run 8/],
    ["a count off", x => { x.files_n += 1; }, /counts/],
    ["a set entry without v", x => { const e = x.files.set[0] ?? x.outside.set[0]; delete e.v; }, /without v/],
    ["files not {set, gone}", x => { x.files = []; }, /set, gone/],
    ["a gone path left out", x => { const g = x.files.gone.pop() ?? x.outside.gone.pop(); if (g === undefined) x.files_n -= 1; }, /counts|digest/],
  ];
  for (const [what, spoil, why] of misfits) {
    const X = fresh(), a = copy(ans[1]);
    spoil(a);
    assert.equal(X.apply(a, "[]"), null, `${what}: not applied`);
    assert(!X.holds && why.test(X.why), `${what}: the Book let go (${X.why})`);
  }
  { const X = fresh(); assert.equal(X.apply(copy(ans[1]), '["target"]'), null, "other --unfold folders: not applied"); assert(/unfold/.test(X.why), X.why); }
  { const X = new CH.Book(); const w = copy(whole[0]); for (const e of w.files) delete e.v; X.whole(w, "[]"); assert(!X.holds && X.F !== null, "a whole picture with no v: placed, not held for changes"); assert.equal(X.apply(copy(ans[1]), "[]"), null, "(so changes aren't applied)"); }
  { const X = new CH.Book(), w = copy(whole[0]); w.files.push({ ...w.files[0] }); const p = X.whole(w, "[]"); assert(p === w && !X.holds && /twice/.test(X.why), `a path twice: the picture as it came, nothing held (${X.why})`); }
  // ((MEM-2C3) His engine before round 2c's (oldShape: the procs whole in every answer, none with v; no procs_n; a
  // digest of files and outside alone): held for changes, every picture as the engine's whole one, the procs as sent.)
  {
    const { whole: W2, ans: A2 } = both([...series(77, { pictures: 12, drop: 0.1 })]), X = new CH.Book();
    X.whole(oldShape(copy(W2[0]), W2[0]), "[]");
    assert(X.holds, `an engine before processes as changes: its whole picture held for changes (${X.why})`);
    for (let k = 1; k < W2.length; k++) {
      const pa = X.apply(oldShape(copy(A2[k]), W2[k]), "[]");
      assert(pa !== null && X.holds, `an engine before processes as changes, picture ${k}: applied and held (${X.why})`);
      assert.deepEqual(byPath(pa), byPath(W2[k]), `its picture ${k}: the engine's whole picture's entries`);
      assert.deepEqual(pa.procs.map(x => JSON.stringify(x)), oldShape(copy(W2[k]), W2[k]).procs.map(x => JSON.stringify(x)), `its picture ${k}: the procs as sent, in their order`);
      assert.equal(CH.deltaOf(pa)?.procs ?? null, null, `its picture ${k}: no procs delta (each looked at, as a whole picture's)`);
    }
    // (A 2c engine's answer to a Book holding procs whole, and an old answer to a Book holding procs with v: let go.)
    { const Y = new CH.Book(); Y.whole(oldShape(copy(W2[0]), W2[0]), "[]"); assert.equal(Y.apply(copy(A2[1]), "[]"), null, "procs as changes to a Book holding them whole: not applied"); assert(!Y.holds && /procs/.test(Y.why), `(let go: ${Y.why})`); }
    { const Y = new CH.Book(); Y.whole(copy(W2[0]), "[]"); assert.equal(Y.apply(oldShape(copy(A2[1]), W2[1]), "[]"), null, "procs whole to a Book holding them as changes: not applied"); assert(!Y.holds && /procs/.test(Y.why), `(let go: ${Y.why})`); }
    // (Some procs with v and some without: no engine's; placed, not held.)
    { const Y = new CH.Book(), w = copy(W2[0]); if (w.procs.length < 2) w.procs.push({ ...w.procs[0], id: "pz@1" }); delete w.procs[0].v; Y.whole(w, "[]"); assert(!Y.holds && Y.F !== null, "procs some with v and some without: placed, not held for changes"); }
    // (An old answer whose files don't check out still lets go: its digest of files and outside alone.)
    { const Y = new CH.Book(); Y.whole(oldShape(copy(W2[0]), W2[0]), "[]"); const a = oldShape(copy(A2[1]), W2[1]); a.digest = CH.hex8(parseInt(a.digest, 16) ^ 1); assert.equal(Y.apply(a, "[]"), null, "an old answer's digest a step off: not applied"); assert(/digest/.test(Y.why), Y.why); }
    // (The engine upgraded: an old whole picture, then a 2c one (procs with v): its changes applied as procs as changes.)
    { const Y = new CH.Book(); Y.whole(oldShape(copy(W2[0]), W2[0]), "[]"); Y.whole(copy(W2[1]), "[]"); assert(Y.apply(copy(A2[2]), "[]") !== null && Y.holds, `an old engine's picture, then a 2c one: the 2c changes applied (${Y.why})`); }
    // (A whole list whose procs have v, to a Book holding them whole: no engine's; let go.)
    { const Y = new CH.Book(); Y.whole(oldShape(copy(W2[0]), W2[0]), "[]"); const a = oldShape(copy(A2[1]), W2[1]); a.procs = copy(W2[1].procs); assert.equal(Y.apply(a, "[]"), null, "procs whole with v to a Book holding them whole: not applied"); assert(/procs/.test(Y.why), Y.why); }
  }
  assert.equal(CH.unfoldKey(["b/", "a", "b"]), CH.unfoldKey(["a", "b"]), "an --unfold list keyed as E10 keys it: trimmed, sorted, once");
  // (The digest worked out a chunk at a time: a whole picture placed meanwhile starts it again.)
  { const X = new CH.Book(); X.whole(copy(whole[0]), "[]"); X.warm(3); X.whole(copy(whole[1]), "[]");
    for (let k = 0; k < 1000 && !X.warm(3); k++);
    assert(X.apply(copy(ans[2]), "[]") !== null, `the digest warmed over a picture placed meanwhile: the next changes check out (${X.why})`); }
  pass("the counts, the digest, the base's seq, run and --unfold folders checked: anything off lets the Book go (a whole picture is asked); a whole picture with no v is placed but not held for changes; a path twice: nothing held; the --unfold key; the digest's warm-up begun again by a change");

  // (Renumbered once its holes outnumber its entries: that picture has no delta, the next ones do.)
  const big = { seq: 1, run: 7, at: 1, space: { id: "s1" }, files: Array.from({ length: 700 }, (_, i) => ({ path: `f${String(i).padStart(4, "0")}`, did: "read", last: 1, who: [] })), outside: [], procs: [], alerts: [] };
  const X2 = changesSeries([Infinity, Infinity]), w1 = X2.build(copy(big)), P = new CH.Book();
  P.whole(copy(w1), "[]");
  const w2 = X2.build({ ...copy(big), seq: 2, files: copy(big.files).slice(600) }), p2 = P.apply(X2.changes(1, 2), "[]");
  assert(p2 && CH.deltaOf(p2) === null && CH.placeOf(p2) === null && names(p2.files).join() === names(w2.files).join(), "600 of 700 gone: renumbered (no delta, each place its index)");
  const w3 = X2.build({ ...copy(big), seq: 3, files: [...copy(big.files).slice(600), { path: "new", did: "new", last: 3, who: [] }] }), p3 = P.apply(X2.changes(2, 3), "[]");
  assert(p3 && CH.deltaOf(p3)?.from === CH.idOf(p2) && p3.files.at(-1).path === "new" && p3.files.length === w3.files.length, "the next picture: a delta against the renumbered one");
  pass("a list renumbered once its holes outnumber its entries (and 256): that picture has no delta, the next one has (against it)");
}

// ---- 2. treevis.js's change log from the delta --------------------------------------------------------------------
// What the visible set answers (its sets as sorted lists, the drawn set made at once: it's for this set only), its
// Health's boxes, its records (place, end, own) and the change log of the picture fed (records by path and place, in
// order; gone; plain folders).
const sorted = x => x == null ? x : [...x].sort();
function visOf(v) { return { procs: sorted(v.procs), dim: sorted(v.dim), boxes: sorted(v.boxes), lit: sorted(v.lit), decaying: v.decaying, matches: v.matches, found: sorted(v.found), folded: sorted(v.folded), held: sorted(v.held), gray: v.gray }; }
function stateOf(H, pic) {
  const log = TV.logOf(pic), tv = H.tv;
  return {
    boxes: [...H.boxes].map(([p, st]) => [p, st.h, st.at, st.last, st.from, [...st.by]]).sort((a, b) => a[0] < b[0] ? -1 : 1),
    recs: [...tv.recs.values()].map(r => [r.p, r.k, r.end, r.mine, r.act, r.sens, r.out, r.last]).sort((a, b) => a[0] < b[0] ? -1 : 1),
    top: tv.top, fed: tv.fed,
    log: log && { changed: log.changed.map(r => [r.p, r.k]), gone: log.gone, folders: names(log.folders).sort(), dup: log.dup, n: log.n },
  };
}
if (on(2)) {
  const lists = [];
  for (let seed = 1; seed <= 30; seed++) lists.push([`seed ${seed}`, [...series(seed + 100, { pictures: 40, drop: seed % 3 ? 0.03 : 0.2, quiet: seed % 4 ? 0 : 0.3 })]]);
  if (REPLAY) lists.push(["E9b's replay (E10's engine)", REPLAY]);
  let steps = 0, viaDelta = 0, looked = 0, all = 0, heldSeen = 0, alertsMoved = 0;
  for (const [name, list] of lists) {
    const { whole, ans } = both(list), A = new CH.Book();
    let prevAlerts = null;
    const HA = new VW.Health(), HC = new VW.Health();
    for (let k = 0; k < whole.length; k++) {
      const where = `${name}, picture ${k} (seq ${whole[k].seq})`;
      const pic = k === 0 ? A.whole(copy(whole[0]), "[]") : A.apply(copy(ans[k]), "[]");
      // (The monitor's options in tree mode: nothing narrows; now and then the pointer or a search makes every entry
      // worth a look (the delta not used then), and a tick setting changes once.)
      // (Odd series: fast ticks, so boxes die between two pictures while the pointer may hold them.)
      const fast = Number(name.split(" ")[1]) % 2 === 1, ticks = fast ? { start: 3, feed: 2, tick_s: 0.25 } : k > 30 ? { tick_s: 2 } : undefined;
      const now = pic.at, o = { now, find: "", kinds: null, count: null, rank: "busiest", pick: null, whole: false, ticks, places: "fixed", own: true, track: null, point: null };
      if (k % 9 === 5) o.find = "cargo";
      if (k % 4 === 3 || (fast && k % 2 === 1)) o.point = { paths: [...pic.files.filter(e => e.did).map(e => e.path), ...pic.outside.map(e => e.path)] };
      const fedA = HA.tv?.fed ?? 0;
      const va = TV.treeVisible(pic, { ...o, health: HA }), sa = stateOf(HA, pic), xa = visOf(va);
      const vc = TV.treeVisible(pic, { ...o, health: HC, delta: false }), sc = stateOf(HC, pic), xc = visOf(vc);
      if (vc.held?.size) heldSeen++;
      if (k > 0 && [...(pic.alerts ?? [])].length !== (prevAlerts ?? -1)) alertsMoved++;
      prevAlerts = (pic.alerts ?? []).length;
      assert.deepEqual(xa, xc, `${where}: the same answers`);
      assert.deepEqual({ ...sa, log: sa.log && { ...sa.log, n: 0 } }, { ...sc, log: sc.log && { ...sc.log, n: 0 } }, `${where}: the same Health, records, latest end and change log`);
      const D = CH.deltaOf(pic);
      if (D && k > 0 && o.find === "" && HA.tv.order === null && HA.tv.fed === fedA + 1) { viaDelta++; looked += sa.log.changed.length; all += pic.files.length + pic.outside.length; }
      steps++;
    }
  }
  assert(viaDelta > steps / 2, `most pictures by the delta (${viaDelta} of ${steps})`);
  assert(alertsMoved > 0, `(the series reached alerts coming and going, ${alertsMoved}; boxes the pointer holds: ${heldSeen})`);
  pass(`the visible set by the delta = looking at every entry: its answers, Health, records' places and ends, the change log (${lists.length} series, ${steps} pictures, ${viaDelta} by the delta: ${looked} entries changed of ${all})`);
}

// ---- 3. the monitor: the same series as changes, as whole pictures, from an engine before E10 (it refuses --changes), a
// mismatch injected (the digest a step off: a whole picture asked, then changes again), an engine ignoring --changes -----
// Every field renders read (s2a.mjs's list), as JSON (Maps and Sets as sorted lists, functions left out), with History's
// own order (each space's files in the order its looks made them: the E10 review's finding 5) and the visible set's
// records' places.
const own = v => JSON.stringify(v, function (k, x) {
  if (typeof x === "function") return undefined;
  if (x instanceof Map) return [...x].sort((a, b) => String(a[0]) < String(b[0]) ? -1 : 1);
  if (x instanceof Set) return [...x].sort();
  return x;
});
const rowOwn = r => Object.fromEntries(Object.entries(r).filter(([k, v]) => typeof v !== "function" && k !== "cut").map(([k, v]) => k === "members" && Array.isArray(v) ? [k, [...v].sort()] : [k, v]));
const VIS = ["procs", "dim", "lit", "found", "folded", "held", "gray", "matches", "most", "packed", "decaying"];
function fields(m) {
  const L = m.L, F = m.flow, hv = m.histView(), sp = m.histSpaces();
  return {
    seq: m.seq, run: m.run, state: m.state, base: m.base, got: m.got, pic: m.pic?.seq, T: m.T,
    rows: (L?.rows ?? []).map(rowOwn), rowOf: L?.rowOf, root: L?.root?.key ?? null, how: L?.how,
    spaces: (L?.spaces ?? []).map(x => [x.id, x.key, x.joined, x.row?.key ?? null]), geo: [L?.prism, L?.pillar, L?.tree, L?.w, L?.h],
    comets: (L?.comets ?? []).map(c => [c.id, c.color, c.dim]), circles: (L?.circles ?? []).map(c => c.id),
    cables: (F?.cables ?? []).map(c => [c.id, c.color, c.running, c.gen, c.up, c.ends, c.born, c.at]),
    ripples: (F?.ripples ?? []).map(r => [r.key, r.chain, r.by, r.color, r.did, r.start, r.busy]), sparks: F?.sparks ?? null, waiting: F?.waiting ?? null,
    hist: [hv.procs(sp), hv.files(sp)], histOrder: [...hv.by].map(([id, S]) => [id, [...S.files.keys()], [...S.procs.keys()]]),
    counts: m.counts(), vis: Object.fromEntries(VIS.map(k => [k, m.filters.last?.[k] ?? null])),
    places: [...(m.filters.health?.tv?.recs?.values() ?? [])].map(r => [r.p, r.k]).sort((a, b) => a[0] < b[0] ? -1 : 1),
    hues: m.hues, bar: m.filters.bar(), D: m.describe(), F: m.filesDescribe(), safe: m.safe?.step ?? 0,
  };
}
// (The entries' v (a picture asked with --changes has it, an older engine's hasn't) is no field a render reads: left out.)
const noV = j => j.replace(/,"v":\d+/g, "");
if (on(3)) {
  const { world, riftSpace } = await import("./harness.mjs");
  const RS = riftSpace();
  // MODES: how each world's engine takes --changes (fakecore `changes`), BAD: a seq whose changes answer is spoilt.
  // ((MEM-2C3) MORE: the engine's own flags. An engine before processes as changes (his engine until round 2c's, the gates'
  // old fake): procs whole in every answer and without v, and --lag-drawn refused as any unknown option.)
  const MODES = [["changes", true, null], ["whole pictures", "whole", null], ["an engine before E10", "refuse", null], ["a mismatch injected", true, "third"], ["an engine ignoring --changes", "ignore", null],
    ["an engine before processes as changes", true, null, { procsWhole: true, noLagDrawn: true }]];
  async function run(list, mode, bad, space, more = null) {
    // (The engine's way set before the monitor opens: its first ask already meets it.)
    const w = await world({ pics: [], history: 300, spaces: [space], start: false });
    w.core.changes = mode;
    if (more) Object.assign(w.core, more);
    if (bad === "third") w.core.changesBad = list[3]?.seq ?? null;
    w.open();
    const m = w.monitor();
    m.histDrop();
    const out = [];
    let t = list[0].at;
    for (const p of list) {
      await w.frame(Math.max(0, p.at - t)); t = p.at;
      w.core.push({ ...copy(p), comet: 1, kind: "picture" });
      await w.frame(); await w.frame(5); await w.frame(5);
      assert.equal(m.seq, p.seq, `(${mode}: picture ${p.seq} taken)`);
      out.push(noV(own(fields(m))));
    }
    if (w.h.errors.length) throw w.h.errors[0];
    return { out, n: { ...m.changesN }, log: m.changesLog.map(x => x.kind) };
  }
  const sets = [];
  for (let seed = 1; seed <= 6; seed++) sets.push([`made-up ${seed}`, [...series(seed + 300, { pictures: 24, quiet: seed % 3 ? 0 : 0.3 })].map(p => ({ ...p, space: { id: RS.id, name: RS.name, folder: RS.folder } }))]);
  const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
  sets.push(["the engine's scene (E8's fixture)", scene]);
  if (REPLAY) { const seen = new Set(); sets.push(["E9b's replay (E10's engine)", REPLAY.filter(p => !seen.has(p.seq) && seen.add(p.seq))]); }
  let pictures = 0;
  const stats = {};
  for (const [name, list] of sets) {
    const space = { ...RS, id: list[0].space.id, name: list[0].space.name ?? RS.name, folder: list[0].space.folder ?? RS.folder };
    const runs = [];
    for (const [label, mode, bad, more] of MODES) runs.push([label, await run(list, mode, bad, space, more)]);
    const [, A] = runs[0];
    for (const [label, B] of runs.slice(1)) for (let i = 0; i < A.out.length; i++) if (A.out[i] !== B.out[i]) {
      const a = JSON.parse(A.out[i]), b = JSON.parse(B.out[i]), diff = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      assert.fail(`${name}, picture ${i + 1}: changes and ${label} differ in ${diff} (${diff.slice(0, 1).map(k => `${JSON.stringify(a[k]).slice(0, 200)} vs ${JSON.stringify(b[k]).slice(0, 200)}`)})`);
    }
    stats[name] = runs.map(([label, r]) => `${label}: ${JSON.stringify(r.n)} ${r.log.join("/")}`);
    const c = runs[0][1], x = runs[3][1], o = runs[2][1];
    assert(c.n.changes >= list.length - 2 && c.n.misfit === 0, `${name}: the changes run took changes (${JSON.stringify(c.n)})`);
    assert(o.n.refused === 1 && o.n.changes === 0, `${name}: an engine before E10 refused --changes once, then whole pictures (${JSON.stringify(o.n)})`);
    if (list.length > 4) assert(x.n.misfit === 1 && x.n.changes >= list.length - 3, `${name}: a mismatch: one misfit, a whole picture, then changes again (${JSON.stringify(x.n)})`);
    const ig = runs[4][1];
    assert(ig.n.changes === 0 && ig.log.includes("ignored") && !ig.log.includes("misfit"), `${name}: an engine ignoring --changes (no v): asked as before (${JSON.stringify(ig.n)} ${ig.log})`);
    // ((MEM-2C3) His engine before round 2c's: the procs whole in each answer, no v on them. Its pictures held for changes
    // (the files and outside lists as changes, the procs taken whole): ad6286a1 asked it a whole picture every time ("ignored"),
    // 5,736 of them in the gate f2c-old-p1's 90 minutes.)
    const op = runs[5][1];
    assert(op.n.changes >= list.length - 2 && op.n.misfit === 0 && !op.log.includes("ignored") && (op.n.whole ?? 0) <= 2, `${name}: an engine before processes as changes: its pictures taken as changes, the procs whole (${JSON.stringify(op.n)} ${op.log})`);
    pictures += list.length;
  }
  console.log(JSON.stringify(stats, null, 1).slice(0, 2000));
  pass(`the monitor: the same series as changes, as whole pictures, from an engine before E10 and with a mismatch injected: an engine ignoring --changes: every field renders read identical at every step, History's own order and the places too (${sets.length} series, ${pictures} pictures, ${MODES.length} runs each)`);
}

// ---- 4. (item 5) round 2's "nothing is exempt": a program's own files are tree rows and files Inspector rows as any
// others; a history process's words count every file it touched (from every entry's `who`, not the engine's newest 50) -----
if (on(4)) {
  const { world, riftSpace, text } = await import("./harness.mjs");
  const RS = riftSpace(), T0 = 1796731740000;
  const sp = { id: RS.id, name: RS.name, folder: RS.folder };
  const touch = (path, t, did, by) => ({ path, did, last: t, who: [[by, did, 1, t]] });
  // (cargo reading its own ~/.cargo bookkeeping and writing the build; rg reading 120 files, the engine's list of its
  // files only its newest 50 (core picture.rs PROC_FILES).)
  const own = Array.from({ length: 30 }, (_, i) => `~/.cargo/registry/index/cache/c${String(i).padStart(2, "0")}`);
  const read = Array.from({ length: 120 }, (_, i) => `src/r${String(i).padStart(3, "0")}.rs`);
  const pic1 = (at, rgRunning) => ({ seq: rgRunning ? 1 : 2, at, run: 7, space: sp, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0,
    files: [{ path: "src", folder: true }, ...read.map((p, i) => touch(p, T0 - 1000 + i, "read", "rg1")), { path: "target", folder: true, folded: true, why: ["ignored"], count: 400, more: false }, touch("target/debug/app", T0 - 10, "write", "c1")],
    outside: own.map((p, i) => touch(p, T0 - 500 + i, "read", "c1")),
    procs: [{ id: "c1", name: "cargo", pid: 11, running: true, started: T0 - 5000, parent: null, terminal: "t1", files: own.map((p, i) => [p, 1, T0 - 500 + i]) },
      { id: "rg1", name: "rg", pid: 12, running: rgRunning, started: T0 - 2000, ...(rgRunning ? {} : { ended: T0 + 200 }), parent: null, terminal: "t1", files: read.slice(-50).map((p, i) => [p, 1, T0 - 1000 + 70 + i]) }] });
  const w = await world({ pics: [], history: 300, spaces: [RS], start: false });
  w.open();
  const m = w.monitor();
  m.histDrop();
  w.core.push(pic1(T0, true)); await w.frame(); await w.frame(5); await w.frame(5);
  assert(m.seq === 1, "(picture 1 taken)");
  const V = m.filters.last;
  assert(V.folded instanceof Set && V.folded.size === 0, `the visible set folds no program's own files in tree mode (${V.folded?.size})`);
  assert(own.every(p => m.L.rowOf.has(p)), `cargo's own files are tree rows (${own.filter(p => m.L.rowOf.has(p)).length} of ${own.length})`);
  const listed = new Set((m.filesDescribe()?.rows ?? []).map(r => r.path));
  assert(own.every(p => listed.has(p)), `and files Inspector rows (${own.filter(p => listed.has(p)).length} of ${own.length})`);
  w.core.push(pic1(T0 + 1000, false)); await w.frame(1000); await w.frame(5); await w.frame(5);
  assert(m.seq === 2, "(picture 2 taken: rg ended)");
  // (Its row life over: rg below the line, its words.)
  await w.frame(12_000); await w.frame(5);
  const hv = m.histView(), h = hv.proc("rg1", m.histSpaces());
  assert(h, "(rg in the history)");
  assert.equal(h.files.length + (h.more ?? 0), 120, `a history process counts every file it touched: 120, not the engine's newest 50 (${h.files.length} + ${h.more})`);
  const words = w.mod.history.procWords(h, m.now(), 10);
  assert(/rg read .* and 118 more/.test(words), `its words: ${words}`);
  if (w.h.errors.length) throw w.h.errors[0];
  pass(`round 2's "nothing is exempt": a program's own files are tree rows and files Inspector rows (cargo's 30 under ~/.cargo, none folded); a history process counts every file it touched from every entry's who (rg: 120, its own list the engine's newest 50): "${words}"`);
}

// ---- 5. (item 6) the pace follows what pictures cost: light ones (15 ms or less of wall time) at most 10 a second,
// heavy ones 4 a second, the safety limit's step 1 two a second --------------------------------------------------------
if (on(5)) {
  const { world, riftSpace } = await import("./harness.mjs");
  const RS = riftSpace(), sp = { id: RS.id, name: RS.name, folder: RS.folder };
  // (Pictures every 20 ms for 3 s; each take's cost set as the stub can't spend it: workWas after each commit.)
  async function rate(work, safety = false) {
    const w = await world({ pics: [], history: 300, spaces: [RS], start: false, shared: safety ? { "comet.safety": true } : {} });
    w.open();
    const m = w.monitor(), seqs = [];
    const commit = m.stageCommit;
    m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.workWas = work; seqs.push(St.pic.seq); return r; };
    if (safety) m.safe = { ...(m.safe ?? {}), step: 1 };
    const t0 = w.h.clock;
    for (let k = 1; k <= 150; k++) {
      const at = t0 + k * 20;
      w.core.push({ seq: k, at, run: 7, space: sp, files: [{ path: `src/f${k}.rs`, did: "write", last: at, who: [["p1", "write", 1, at]] }], outside: [], alerts: [],
        procs: [{ id: "p1", name: "cargo", pid: 1, running: true, started: t0, parent: null, terminal: "t1", places: [[`src/f${k}.rs`, "write", at]] }] });
      await w.frame(20);
    }
    if (safety) assert(m.safe?.step >= 1, "(step 1 held)");
    if (w.h.errors.length) throw w.h.errors[0];
    return { n: seqs.length, pace: m.paceMs(), per: seqs.length / 3 };
  }
  const light = await rate(8), mid = await rate(24), heavy = await rate(60);
  assert(light.pace === 100 && light.per >= 8 && light.per <= 10.5, `light pictures (8 ms): every 100 ms, about 10 a second (${light.per.toFixed(1)}/s, pace ${light.pace})`);
  assert(mid.pace === 160 && mid.per >= 5 && mid.per <= 6.8, `a 24 ms picture: every 160 ms (${mid.per.toFixed(1)}/s, pace ${mid.pace})`);
  assert(heavy.pace === 250 && heavy.per >= 3.3 && heavy.per <= 4.3, `heavy pictures (60 ms): every 250 ms, 4 a second (${heavy.per.toFixed(1)}/s, pace ${heavy.pace})`);
  pass(`the pace follows what pictures cost (about 15% of the main thread): light ones ${light.per.toFixed(1)} a second (100 ms), 24 ms ones ${mid.per.toFixed(1)} (160 ms), heavy ones ${heavy.per.toFixed(1)} (250 ms)`);
}

// ---- 6. changes that never check out (a digest worked out wrong would double every call and show nothing): three misfits
// running, then asked as before (whole pictures, --after kept), logged ---------------------------------------------------
if (on(6)) {
  const { world, riftSpace } = await import("./harness.mjs");
  const RS = riftSpace(), list = [...series(611, { pictures: 10 })].map(p => ({ ...p, space: { id: RS.id, name: RS.name, folder: RS.folder } }));
  const w = await world({ pics: [], history: 300, spaces: [RS], start: false });
  w.core.changesBad = true;
  w.open();
  const m = w.monitor();
  let t = list[0].at;
  for (const p of list) { await w.frame(Math.max(0, p.at - t)); t = p.at; w.core.push({ ...copy(p), comet: 1, kind: "picture" }); await w.frame(); await w.frame(5); await w.frame(5); assert.equal(m.seq, p.seq, `(picture ${p.seq} taken)`); }
  const nexts = w.core.calls.filter(c => c[0] === "next"), last = nexts.at(-1);
  assert(m.changesN.misfit === 3 && m.noChanges && m.changesLog.some(x => x.kind === "stopped"), `three misfits, then --changes no more (${JSON.stringify(m.changesN)} ${m.changesLog.map(x => x.kind)})`);
  assert(!last.includes("--changes") && last.includes("--after"), `asked as before: ${last.join(" ")}`);
  if (w.h.errors.length) throw w.h.errors[0];
  pass(`changes that never check out: three misfits running, then asked as before (${nexts.length} calls, the last: ${last.slice(3).join(" ")}), each picture taken`);
}

console.log(`${passed} passed`);
