// (FW, the flow redesign's Whole Mac finished; contract.md "Started early": FTop's and E7's lines, and the defaults lines)
// Whole Mac's own rules, pure: main.js reads Herdr once and hands them here; draw.js draws what comes back.
//
// - The full layout has no RAM HEAP on screen to drop from, so Whole Mac's empty process Inspector lists, under its drop
//   outline, what RAM's HEAP lists: the agents and the commands running in this machine's terminals (Herdr's terminals(),
//   a terminal's foreground program by RAM's procs.js rule), each named "&N name" as a HEAP row's drag names it, the
//   terminals Whole Mac records lit. A click records that terminal (comet-core track --space mac --terminal T on), as a
//   HEAP row dropped in a docked pane does; on a lit one it stops recording it.
// - A recorded terminal's top row in the process Inspector (topRows) gets a small ✕ on hover: its click stops recording
//   that terminal (track ... off). What it recorded stays, its processes dimmed as ended ones (macEnded): comet-core no
//   longer records them, so it can't say when they end.

// RAM's procs.js: programs that wait for you rather than work (by Herdr's program key, or the command's own name), and
// interpreters that are a REPL when nothing comes after them: not commands.
export const WAITING = new Set(["nvim", "vim", "hx", "emacs", "nano", "micro", "fresh", "lazygit", "less", "htop", "tmux", "ssh",
  "psql", "mysql", "sqlite3", "redis-cli", "mongosh", "ghci", "iex", "erl", "irb", "fzf", "hunk", "rg-fzf", "watch",
  "yazi", "ranger", "lf", "nnn", "k9s"]);
const REPL = new Set(["python", "node", "ruby", "lua", "julia", "R", "scala", "ocaml", "deno", "bun", "php", "perl"]);
// RAM's own tool tabs (lazygit's), never a command.
const TOOL_LABELS = ["ram.lazygit"];
const base = s => String(s ?? "").split("/").pop().replace(/^-+/, "");
const argvOf = t => { const fg = t?.foreground ?? {}; return Array.isArray(fg.argv) && fg.argv.length ? fg.argv : Array.isArray(t?.argv) ? t.argv : []; };

// What RAM's HEAP shows of terminal T (one of Herdr's terminals()): "agent" (it reports a state, Herdr names its program
// an agent, or it's a sub-agent), "command" (its foreground program is at work: procs.js command()), else null (a shell
// waiting at its prompt, an editor, a pager, a REPL, RAM's tool tabs, a finished terminal).
export function heapKind(t) {
  if (!t || typeof t.address !== "string" || !t.address || t.state === "finished") return null;
  if (t.status || t.parent || t.program?.agent) return "agent";
  const p = t.program;
  if (!p?.key || p.shell) return null;
  if (TOOL_LABELS.some(k => t.labels?.[k])) return null;
  const argv = argvOf(t), first = base(argv[0]);
  if (WAITING.has(p.key) || WAITING.has(first)) return null;
  if (REPL.has(p.key) && argv.length <= 1) return null;
  return "command";
}
// A terminal's name as RAM's HEAP shows it: its program's name, else its command's first word, else its pane's title; a
// sub-agent's with RAM's ↳.
function nameOf(t, pane) {
  const n = String(t?.program?.name || base(argvOf(t)[0]) || pane?.title || "terminal");
  return t?.parent ? `${n} \u21b3` : n;
}

// The rows under Whole Mac's empty process Inspector: each terminal of this machine (in a space with no machine) that
// RAM's HEAP shows, and each terminal Whole Mac records (TRACKED, its ids) that Herdr still has, in Herdr's order of
// spaces, tabs and panes. TERMS: Herdr's terminals(); PANES: panes(); SPACES: spaces(). Each {terminal, label ("&N name",
// as a HEAP row's drag names it), name, tab (its tab's place in its space, 1 first), space (the space's name), on
// (recorded), kind ("agent", "command", or null: recorded, nothing running in it now)}.
export function macRows(terms, paneList, spaceList, tracked) {
  const on = new Set(Array.isArray(tracked) ? tracked : []), byAddr = new Map(), out = [], seen = new Set();
  for (const t of Array.isArray(terms) ? terms : []) if (t && typeof t.address === "string" && t.address) byAddr.set(t.address, t);
  for (const s of Array.isArray(spaceList) ? spaceList : []) {
    if (!s || s.machine) continue;
    (Array.isArray(s.tabs) ? s.tabs : []).forEach((tab, i) => {
      for (const p of Array.isArray(paneList) ? paneList : []) {
        const id = p?.terminal;
        if (!tab || p.tab !== tab.id || typeof id !== "string" || !id || seen.has(id)) continue;
        const t = byAddr.get(id) ?? null, kind = heapKind(t);
        if (!kind && !on.has(id)) continue;
        seen.add(id);
        const name = nameOf(t, p);
        out.push({ terminal: id, label: `&${i + 1} ${name}`, name, tab: i + 1, space: String(s.name ?? ""), on: on.has(id), kind });
      }
    });
  }
  return out;
}

// Picture PIC as Whole Mac shows it once it knows the terminals it records (TRACKED, ids; null: not known yet, PIC as it
// is): a running process of a terminal it no longer records is shown ended (running false, `stopped`), at STOPS[T] (when
// the owner stopped it here, ms) or else the picture's time, so its cable goes after its KEEP and its rows stay, dimmed
// as an ended process's. PIC itself is never changed (a copy when anything is).
export function macEnded(pic, tracked, stops = {}) {
  if (!pic || !Array.isArray(tracked) || !Array.isArray(pic.procs)) return pic;
  const on = new Set(tracked);
  let changed = false;
  const procs = pic.procs.map(p => {
    if (!p || !p.running || typeof p.terminal !== "string" || on.has(p.terminal)) return p;
    changed = true;
    const at = Number.isFinite(stops?.[p.terminal]) ? stops[p.terminal] : Number.isFinite(pic.at) ? pic.at : null;
    return { ...p, running: false, ended: Number.isFinite(p.ended) ? p.ended : at, stopped: true };
  });
  return changed ? { ...pic, procs } : pic;
}

// The process Inspector's rows (words.js inspectSpace's D.procs, in their order) that are a recorded terminal's top row:
// for each terminal Whole Mac records (TRACKED), the first row of its processes (where its family starts). BYID: the
// picture's processes by id (their `terminal`). A Map: the row's process id -> its terminal.
export function topRows(rows, byId, tracked) {
  const on = new Set(Array.isArray(tracked) ? tracked : []), out = new Map(), done = new Set();
  if (!on.size) return out;
  for (const r of Array.isArray(rows) ? rows : []) {
    const t = byId?.get?.(String(r?.id))?.terminal;
    if (typeof t !== "string" || !on.has(t) || done.has(t)) continue;
    done.add(t);
    out.set(String(r.id), t);
  }
  return out;
}
