// Part SHOW-M7 (Dec 13 2026): the chips' last two points and Busy folders open's steady frames. Each section fails on
// dd5413b (SHOW-M6's head: COMET_MOD=<its mod/mods/comet>):
//    1. ⚠'s count (the lead's call, by the rule "a chip's count is what that chip alone would show"): ⚠ counts the files
//       it would show, not alerts: every unseen alert's file once (two alerts on one file count 1), and each other file
//       an alert names while its row lives; the count is the files the tree and the files Inspector show with ⚠ alone;
//       the hint bar's ⚠ sentence says both, the files and the alerts;
//   node tests/mod/show7.mjs        (SHOW7_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, riftSpace, modFile } from "./harness.mjs";
const call = (w, fn) => S.call(w.root, "event", fn);

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.SHOW7_ONLY ? Number(process.env.SHOW7_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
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
const K = "1@1/kiro", N = "2@1/nvim";
// The scene at T: kiro reads src/a.rs and writes src/b.rs; nvim writes src/c.rs. MORE: entries added.
function scene(T, seq, more = []) {
  const procs = [
    proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/b.rs", places: [["src/a.rs", "read", T - 1000], ["src/b.rs", "write", T - 500]] }),
    proc(N, "nvim", { terminal: "w1:p2", started: T - 300_000, at: "src/c.rs", places: [["src/c.rs", "write", T - 800]] }),
  ];
  const files = [entry("src/a.rs", [[K, "read", 1, T - 1000]]), entry("src/b.rs", [[K, "write", 1, T - 500]]), entry("src/c.rs", [[N, "write", 1, T - 800]]), ...more];
  return picture(seq, T, procs, files);
}
const hintText = w => text(w.byId("hint-text"));

// ---- 1. ⚠'s count: the files it would show, not alerts (the lead's call) -----------------------------------------------
// (Four alerts not seen yet: three on ~/.ssh/id_rsa, past its Row life, one on ~/.aws/credentials; two seen ones before
// them: ~/.config/gh/hosts.yml, read again 2 s ago (its row lives), and ~/.netrc, long gone.)
const SECRET = "/Users/x/.ssh/id_rsa", SECRET2 = "/Users/x/.aws/credentials", SEEN_LIVE = "/Users/x/.config/gh/hosts.yml", SEEN_OLD = "/Users/x/.netrc";
const ALERTISH = new Set([SECRET, SECRET2, SEEN_LIVE, SEEN_OLD]);
function alertScene(T, seq, o = {}) {
  const p = scene(T, seq);
  p.outside = [entry(SECRET, [[K, "read", 3, T - 90_000]], { sensitive: true }), entry(SECRET2, [[N, "read", 1, T - 60_000]], { sensitive: true }),
    entry(SEEN_LIVE, [[K, "read", 2, T - (o.liveAgo ?? 2000)]], { sensitive: true }), entry(SEEN_OLD, [[N, "read", 1, T - 300_000]], { sensitive: true })];
  p.alerts = [{ path: SEEN_OLD, proc: N, at: T - 300_000 }, { path: SEEN_LIVE, proc: K, at: T - 200_000 }, { path: SECRET, proc: K, at: T - 120_000 },
    { path: SECRET, proc: K, at: T - 100_000 }, { path: SECRET, proc: K, at: T - 90_000 }, { path: SECRET2, proc: N, at: T - 60_000 }];
  p.unseen = o.unseen ?? 4;
  return p;
}
if (on(1)) {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  w.core.push(alertScene(T, 1));
  await w.frame(250); await w.frame(); await w.frame();
  const chip = () => text(w.byId("top-kind:alert"));
  assert.equal(m.pic.unseen, 4, "(four alerts not seen)");
  assert.equal(chip(), "3", `the ⚠ chip counts 3 files: id_rsa (3 alerts), credentials, hosts.yml (dd5413b: 4, the alerts) (${chip()})`);
  // (What ⚠ alone shows: the same files, in the tree and the files Inspector.)
  const alertRows = () => [...m.L.rowOf.keys()].filter(p => ALERTISH.has(p)).sort();
  const fileRows = () => (m.L.rows ?? []).filter(r => r.kind === "file" && !r.gray && r.path !== null);
  await w.click("top-kind:alert");
  assert.deepEqual(m.filters.kinds, ["alert"], "(⚠ on alone)");
  assert.deepEqual(alertRows(), [SECRET2, SEEN_LIVE, SECRET].sort(), `⚠ alone: the tree shows those three files (${alertRows()})`);
  assert.equal(fileRows().length, 3, `and no other file row: the count is what ⚠ alone shows (${fileRows().map(r => r.path)})`);
  const F = (m.F?.rows ?? []).map(r => r.path).filter(p => ALERTISH.has(p));
  assert.deepEqual([...new Set(F)].sort(), [SECRET2, SEEN_LIVE, SECRET].sort(), `the files Inspector lists the same three (${F})`);
  assert.equal(chip(), "3", "(the count the same with ⚠ on)");
  // (The hint bar's ⚠ sentence: the files and the alerts.)
  await w.hover("top-kind:alert");
  const said = hintText(w);
  assert(/· 3 files with an alert · 4 alerts since you last looked: /.test(said), `the ⚠ sentence says both, the files and the alerts (dd5413b: the alerts alone) (${said})`);
  await w.hover("top-kind:alert", false);
  // (3 s on: hosts.yml's row past its Row life: 2 files; the alerts the same.)
  w.core.push(alertScene(T + 9000, 2, { liveAgo: 11_000 }));
  for (let i = 0; i < 40 && m.pic?.seq !== 2; i++) await w.frame(50);
  await w.frame(); await w.frame();
  assert.equal(m.pic.seq, 2, "(the next picture taken)");
  assert.equal(chip(), "2", `hosts.yml's row gone: 2 files (${chip()})`);
  assert.deepEqual(alertRows(), [SECRET2, SECRET].sort(), `⚠ alone shows those two (${alertRows()})`);
  await w.hover("top-kind:alert");
  assert(/· 2 files with an alert · 4 alerts since you last looked: /.test(hintText(w)), `(${hintText(w)})`);
  await w.hover("top-kind:alert", false);
  // (All seen: nothing held, no row lives: 0, and the sentence says so.)
  w.core.push(alertScene(T + 9500, 3, { liveAgo: 11_500, unseen: 0 }));
  for (let i = 0; i < 40 && m.pic?.seq !== 3; i++) await w.frame(50);
  await w.frame(); await w.frame();
  assert.equal(chip(), "0", `all seen and no alert's row living: 0 (${chip()})`);
  assert.deepEqual(alertRows(), [], "⚠ alone shows none of them");
  await w.hover("top-kind:alert");
  assert(/· no file with an alert · no alerts since you last looked$/.test(hintText(w)), `(${hintText(w)})`);
  const TB = await import(modFile("tabs"));
  // (The rule, pure: the unseen alerts' files once each, the seen ones' while their rows live.)
  const p0 = alertScene(100_000_000, 1), life = 10_000, at = p0.at;
  assert.equal(TB.alertFiles(p0, TB.entryLives(p0, at, life)), 3, "id_rsa once for its three alerts, credentials, and hosts.yml whose row lives (not .netrc)");
  assert.equal(TB.alertFiles({ ...p0, unseen: 0 }, TB.entryLives(p0, at, life)), 1, "all seen: hosts.yml alone, while its row lives");
  assert.equal(TB.alertFiles({ ...p0, unseen: 0 }, TB.entryLives(p0, at + 9000, life)), 0, "and none once its Row life is over");
  assert.equal(TB.alertFiles({ ...p0, alerts: [] }, () => true), 0, "no alerts: 0");
  // (An unseen alert's file whose row lives too (credentials read again 1 s ago): still once.)
  const p1 = alertScene(100_000_000, 1);
  p1.outside[1] = entry(SECRET2, [[N, "read", 2, p1.at - 1000]], { sensitive: true });
  assert.equal(TB.alertFiles(p1, TB.entryLives(p1, at, life)), 3, "an unseen alert's file whose row lives counts once");
  noErrors(w);
  pass("1: ⚠ counts the files it would show, not alerts: an unseen alert's file once, a seen one's while its row lives; the count is what ⚠ alone shows in the tree and the files Inspector; the hint bar says the files and the alerts");
}

console.log(`show7: ${passed} passed`);
