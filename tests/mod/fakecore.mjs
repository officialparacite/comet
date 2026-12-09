// A fake comet-core for the stub's exec: it answers the commands of
// contract.md, in its JSON, and refuses anything else the way the real one
// does (an error line with code bad_args, exit code 1), so a call the mod
// makes that the engine wouldn't take fails here too.
//   next --space ID [--after SEQ] [--wait SECONDS] [--unfold PATH]...
//        a picture newer than SEQ (waits for one), the folded folders named by
//        --unfold listed with their files instead (`inside[PATH]`, else as many
//        untouched files as the folded entry counts); the engine keeps nothing
//        of them between calls
//   seen --space ID                                  the owner looked
//   always [ID on|off]                               the spaces watched all the time
//   settings | settings trail N | settings kind KIND on|off
//   doctor | version
// MODE: "ok"; "no_engine" (serve isn't running: next and seen fail with
// no_engine, the rest work: they edit files); "missing" (no comet-core:
// exec can't start it); "garbled" (it prints no JSON). `old`: a comet-core
// built before --unfold (it refuses the option, as any unknown one).
export const KINDS = [
  { kind: "close", name: "exact changes", on: false, installed: true, rate: null, cost: "about 14% of one core" },
  { kind: "write", name: "every write", on: false, installed: false, rate: null, cost: "about 10% of one core" },
  { kind: "readdir", name: "folder listings", on: false, installed: false, rate: null, cost: "a little" },
  { kind: "stat", name: "file details", on: false, installed: false, rate: null, cost: "a great many events" },
];

export function fakeCore(host, { spaces = [], always = [] } = {}) {
  const line = o => JSON.stringify({ comet: 1, ...o }) + "\n";
  const err = (code, message, help = "") => ({ code: 1, stdout: line({ kind: "error", code, message, help }), stderr: "" });
  const ok = o => ({ code: 0, stdout: line(o), stderr: "" });
  // A program's answer comes after the call, as a real process's would (a macrotask, not at once).
  const later = v => new Promise(r => setImmediate(() => r(v)));
  // The picture as `next --unfold LIST` gives it: each folded folder LIST names is listed with its
  // entries instead (a folded one among them that LIST names too, likewise).
  const unfolded = (pic, list) => {
    const want = new Set(list), out = [];
    const add = entries => {
      for (const e of entries) {
        if (!(e?.folder && e.folded && want.has(e.path))) { out.push(e); continue; }
        out.push({ path: e.path, folder: true, score: e.score ?? 0 });
        add(JSON.parse(JSON.stringify(core.inside[e.path] ?? Array.from({ length: e.count ?? 0 }, (_, i) => ({ path: `${e.path}/file_${String(i).padStart(4, "0")}` })))));
      }
    };
    add(pic.files ?? []);
    pic.files = out;
    return pic;
  };
  const core = {
    mode: "ok", old: false, spaces: new Set(spaces), pictures: [], waiting: [], always: new Set(always),
    settings: { trail: 8, kinds: KINDS.map(k => ({ ...k })) }, calls: [], refused: [], seen: [],
    // What a folded folder holds (PATH: its entries, in the picture's order), for --unfold; and the
    // --unfold list of every next call, in order.
    inside: {}, unfolds: [],
    // A picture the engine has now (in seq order): next calls waiting for a newer one get it.
    push(pic) {
      core.pictures.push(pic);
      for (const w of core.waiting.splice(0)) if (!w.drop) w.answer();
    },
    // The 20 s wait ran out: every waiting next gets the current picture (made now: its `at` is AT, when given).
    timeout(at) { for (const w of core.waiting.splice(0)) if (!w.drop) w.answer(true, at); },
    newest() { return core.pictures[core.pictures.length - 1] ?? null; },
    exec(args, _opts, rec) {
      core.calls.push(args);
      if (core.mode === "missing") return later().then(() => { throw new Error("No such file or directory (os error 2)"); });
      if (core.mode === "garbled") return later({ code: 0, stdout: "not json\n", stderr: "" });
      const [cmd, ...rest] = args;
      const refuse = why => { core.refused.push(args); return later(err("bad_args", why, "comet-core --help lists them")); };
      const opts = (allowed, list) => {
        const o = {};
        for (let i = 0; i < list.length; i++) {
          const k = list[i];
          if (!allowed.includes(k)) return null;
          if (i + 1 >= list.length) return null;
          o[k.slice(2)] = list[++i];
        }
        return o;
      };
      if (cmd === "next") {
        const o = { unfold: [] };
        for (let i = 0; i < rest.length; i += 2) {
          const k = rest[i], v = rest[i + 1];
          if (!["--space", "--after", "--wait", "--unfold"].includes(k) || (k === "--unfold" && core.old)) return refuse(`next: unknown option ${k}`);
          if (v === undefined) return refuse(`next: ${k} wants a value`);
          if (k === "--unfold") o.unfold.push(v);
          else if (o[k.slice(2)] !== undefined) return refuse(`next: ${k} given twice`);
          else o[k.slice(2)] = v;
        }
        if (!o.space) return refuse("next needs --space ID");
        if (o.after !== undefined && !/^\d+$/.test(o.after)) return refuse("--after wants a number");
        if (o.wait !== undefined && !/^\d+$/.test(o.wait)) return refuse("--wait wants seconds");
        if (core.mode === "no_engine") return later(err("no_engine", "comet-core serve isn't running", "start it: comet-core serve"));
        if (!core.spaces.has(o.space)) return later(err("no_space", `no space ${o.space}`));
        core.unfolds.push(o.unfold);
        const after = o.after === undefined ? -1 : Number(o.after);
        // The engine has one picture a space, the newest: it answers that one when it's newer than SEQ.
        const newer = () => { const p = core.newest(); return p && p.seq > after ? p : null; };
        const answer = (p, at) => ok({ kind: "picture", ...unfolded(JSON.parse(JSON.stringify(p)), o.unfold), ...(at === undefined ? {} : { at }) });
        const now = newer();
        if (now) return later(answer(now));
        return new Promise(resolve => {
          const w = { view: rec?.view, drop: false, answer: (late, at) => {
            const p = newer() ?? (late ? core.newest() : null);
            if (p) resolve(answer(p, late ? at : undefined)); else core.waiting.push(w);
          } };
          core.waiting.push(w);
        });
      }
      if (cmd === "seen") {
        const o = opts(["--space"], rest);
        if (!o || !o.space) return refuse("seen needs --space ID");
        if (core.mode === "no_engine") return later(err("no_engine", "comet-core serve isn't running"));
        core.seen.push(o.space);
        return later(ok({ kind: "seen", space: o.space }));
      }
      if (cmd === "always") {
        if (rest.length === 0) return later(ok({ kind: "always", spaces: [...core.always] }));
        if (rest.length !== 2 || !["on", "off"].includes(rest[1])) return refuse("always ID on|off");
        if (rest[1] === "on") core.always.add(rest[0]); else core.always.delete(rest[0]);
        return later(ok({ kind: "always", spaces: [...core.always] }));
      }
      if (cmd === "settings") {
        const s = core.settings, answer = () => later(ok({ kind: "settings", trail: s.trail, kinds: s.kinds.map(k => ({ ...k })) }));
        if (rest.length === 0) return answer();
        if (rest[0] === "trail" && rest.length === 2) {
          if (!/^\d+$/.test(rest[1]) || Number(rest[1]) < 2 || Number(rest[1]) > 50) return refuse("the trail is 2 to 50 files");
          s.trail = Number(rest[1]);
          return answer();
        }
        if (rest[0] === "kind" && rest.length === 3 && ["on", "off"].includes(rest[2])) {
          const k = s.kinds.find(x => x.kind === rest[1]);
          if (!k) return refuse(`no kind ${rest[1]}`);
          if (rest[2] === "on" && !k.installed) return later(err("not_installed", `${k.name}'s watcher isn't installed`));
          k.on = rest[2] === "on";
          return answer();
        }
        return refuse("settings [trail N | kind KIND on|off]");
      }
      if (cmd === "doctor" && rest.length === 0) return later(ok({ kind: "doctor", checks: [] }));
      if (cmd === "version" && rest.length === 0) return later(ok({ kind: "version", version: "0.1.0" }));
      return refuse(`no such command: ${cmd}`);
    },
  };
  host.core = core;
  return core;
}
