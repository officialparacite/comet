// Part E2E-2C: the fake watcher for e2e-real.mjs. It plays eslogger, as comet-core's own serve tests do (core/tests/
// serve.rs: "the test plays eslogger: it writes event lines into the pipe once the want file is there"): one of the
// Mac's recordings (tests/fixtures/*.jsonl.gz) written into serve's events pipe at its own times, moved to now.
//   node e2e-feed.mjs CONFIG.json
// CONFIG: {pipe, want, recording, uid, map: [[from, to], ...], out (progress file), perLine (each line its own write)}.
// Each line as eslogger would have sent it here: the recording's paths moved into the test's folders (map: its space's
// folder, its home, its temp folder, in every spelling), its account the test's (ruid, euid, auid, st_uid), every
// `time` and `start_time` moved by the same shift (the first line's time is when the feed starts), `mach_time` left out
// (serve then takes each line's time on the lag's clock from its `time`, as its Linux tests' lines have it: pipes.rs
// parse). A line is written when its time comes (lines due together in one write, unless perLine); a full pipe holds the
// writer, and its lines then come late, as eslogger's queue would.
import { readFileSync, writeFileSync, openSync, writeSync, existsSync, closeSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const cfg = JSON.parse(readFileSync(process.argv[2], "utf8"));
const now = () => Date.now();
const sleep = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));
const say = o => writeFileSync(cfg.out, JSON.stringify(o) + "\n");

// The recording's times: ISO with nanoseconds (2026-12-08T12:08:54.002351851Z), as ns since 1970 (BigInt).
const ISO = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/;
const isoNs = s => { const m = ISO.exec(s); if (!m) return null; return BigInt(Date.parse(`${m[1]}Z`)) * 1000000n + BigInt((m[2] ?? "").padEnd(9, "0")); };
const nsIso = ns => `${new Date(Number(ns / 1000000000n) * 1000).toISOString().slice(0, 19)}.${(ns % 1000000000n).toString().padStart(9, "0")}Z`;

const text = gunzipSync(readFileSync(cfg.recording)).toString("utf8");
const raw = text.split("\n").filter(l => l.length > 0);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pairs = [...cfg.map].sort((a, b) => b[0].length - a[0].length);
const PATHS = new RegExp(pairs.map(p => esc(p[0])).join("|"), "g"), TO = new Map(pairs);
const UIDS = /"(ruid|euid|auid|st_uid)":(\d+)/g;
const own = String(cfg.uid), from = cfg.fromUid === undefined ? null : String(cfg.fromUid);
const lines = raw.map(l => {
  const s = l.replace(PATHS, m => TO.get(m)).replace(UIDS, (m, k, v) => from === null || v === from ? `"${k}":${own}` : m);
  return JSON.parse(s);
});
const base = isoNs(lines[0].time);
const shift = (o, d) => {
  if (Array.isArray(o)) { for (const x of o) shift(x, d); return; }
  if (!o || typeof o !== "object") return;
  for (const [k, v] of Object.entries(o)) {
    if ((k === "time" || k === "start_time") && typeof v === "string") { const ns = isoNs(v); if (ns !== null) o[k] = nsIso(ns + d); }
    else if (v && typeof v === "object") shift(v, d);
  }
};

// The want file first: serve wants a watcher once a monitor asks (its pipe opened before it).
const t0 = now();
while (!existsSync(cfg.want)) { if (now() - t0 > 60000) { say({ error: "no want file in 60 s" }); process.exit(2); } await sleep(20); }
const fd = openSync(cfg.pipe, "w");
const start = now(), d = BigInt(start) * 1000000n - base;
const offs = lines.map(l => Number((isoNs(l.time) - base) / 1000000n));
let i = 0, written = 0, late = 0, batches = 0;
say({ start, lines: lines.length, written: 0 });
let told = now();
while (i < lines.length) {
  const due = start + offs[i];
  if (now() < due) await sleep(Math.min(due - now(), 20));
  const t = now();
  const out = [];
  while (i < lines.length && start + offs[i] <= t + (cfg.perLine ? 0 : 2)) {
    const o = lines[i];
    delete o.mach_time;
    shift(o, d);
    out.push(JSON.stringify(o));
    i++;
    if (cfg.perLine) break;
  }
  if (!out.length) continue;
  const lag = t - (start + offs[i - 1]);
  if (lag > 1000) late++;
  writeSync(fd, `${out.join("\n")}\n`);
  written += out.length; batches++;
  if (now() - told > 250) { say({ start, lines: lines.length, written, batches, late, behind: now() - (start + offs[i - 1]) }); told = now(); }
}
closeSync(fd);
say({ start, lines: lines.length, written, batches, late, done: now(), span: offs[offs.length - 1] });
