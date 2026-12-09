// Pictures made by code for the checks that need many of something: phase
// 0's probe map (300 file boxes and 15 circles with trails of 8), and a
// project bigger than its window.
const SP = "sp3f1c9a7e5b2d4f6081a3c5e7d9b1f2a4", AT = 1796731741000;

// 12 folders of 24 files, 12 files at the top (300 boxes), target and .git
// folded, 6 outside, 15 circles each with a trail of 8 files (tests/probes/render).
export function big({ at = AT, folders = 12, per = 24, top = 12, circles = 15, trail = 8 } = {}) {
  const files = [], dids = ["read", "write", "new"];
  let k = 0;
  const file = path => { k++; return k % 3 === 0 ? { path } : { path, did: dids[k % 3], last: at - (k * 997) % 30000, score: (k * 7) % 50 + 1 }; };
  for (const name of [".git"]) files.push({ path: name, folder: true, folded: true, count: 1024, score: 900, did: "read", last: at - 5000, cells: Array.from({ length: 288 }, (_, i) => ((i * 37) % 100) / 100) });
  for (let f = 0; f < folders; f++) {
    files.push({ path: `dir${String(f).padStart(2, "0")}`, folder: true, score: 40 + f });
    for (let i = 0; i < per; i++) files.push(file(`dir${String(f).padStart(2, "0")}/file_${String(i).padStart(2, "0")}.rs`));
  }
  files.push({ path: "target", folder: true, folded: true, count: 2341, score: 900, did: "write", last: at - 100, cells: Array.from({ length: 288 }, (_, i) => ((i * 53) % 100) / 100) });
  for (let i = 0; i < top; i++) files.push(file(`top_${String(i).padStart(2, "0")}.toml`));
  const outside = Array.from({ length: 6 }, (_, i) => ({ path: `~/.out/place_${i}`, did: "read", last: at - i * 1000, score: 10 * i + 1,
    ...(i % 2 ? { count: 100 * i } : {}), ...(i === 0 ? { sensitive: true } : {}) }));
  const plain = files.filter(f => !f.folder).map(f => f.path);
  const procs = Array.from({ length: circles }, (_, i) => ({
    id: `${4700 + i}@${at - 9000}`, pid: 4700 + i, name: ["cargo", "rustc", "kiro", "nvim", "git", "cat"][i % 6], argv: ["cargo", "test"], argc: 2,
    terminal: "t3", tab: "1", agent: i % 4 ? "kiro" : null, parent: null, running: i % 5 !== 0, started: at - 12000, ended: i % 5 ? null : at - 1000,
    count: i === 1 ? 12 : 1, at: plain[(i * 19 + (trail - 1) * 23) % plain.length],
    trail: Array.from({ length: trail }, (_, j) => [plain[(i * 19 + j * 23) % plain.length], at - (trail - j) * 900]),
    read: 1530, written: 2427, read_out: 1204, written_out: 86,
    last30: { read: Array.from({ length: 30 }, (_, j) => (j * 7) % 9), written: Array.from({ length: 30 }, (_, j) => (j * 5) % 7) },
    files: Array.from({ length: 6 }, (_, j) => [plain[(i + j * 31) % plain.length], 10 * j + 1, at - j * 1000]),
  }));
  return { seq: 1842, at, space: { id: SP, name: "space", folder: "/Users/owner/space", always: false, agents: ["kiro"] }, files, outside, procs,
    alerts: [{ path: "~/.out/place_0", proc: procs[5].id, at: at - 4000 }], unseen: 1, hidden_reads: 14920, missed: 0 };
}

// A folder too big to draw file by file: the engine folds it (over 40 files), with three levels of boxes around.
export function deep({ at = AT } = {}) {
  const files = [
    { path: "app", folder: true, score: 5 },
    { path: "app/ui", folder: true, score: 4 },
    { path: "app/ui/forms", folder: true, score: 3 },
    { path: "app/ui/forms/deeper", folder: true, folded: true, count: 7, cells: [0, 0, 1, 0, 0, 0, 0.5], did: "read", last: at - 200, score: 2 },
    { path: "app/ui/forms/field.ts", did: "write", last: at - 100, score: 1 },
    { path: "app/ui/button.ts" },
    { path: "app/main.ts", did: "read", last: at - 3000, score: 1 },
    { path: "assets", folder: true, folded: true, count: 412, cells: Array.from({ length: 300 }, (_, i) => i % 50 === 0 ? 0.9 : 0), did: "read", last: at - 1500, score: 6 },
    { path: "package.json", did: "read", last: at - 2000, score: 1 },
  ];
  return { seq: 7, at, space: { id: SP, name: "web", folder: "/Users/owner/web", always: false, agents: [] }, files, outside: [], procs: [],
    alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
}
