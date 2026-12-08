#!/usr/bin/env python3
"""Comet, phase 0: does a watcher report what tests/workload.sh did?

    python3 tests/check_workload.py ROOT [--es FILE] [--fm FILE] [--pm FILE] [--dump STEP]

ROOT is the folder workload.sh printed (its manifest names each step's pid).
--es is eslogger's recording, --fm FileMonitor's, --pm ProcessMonitor's (JSON
lines, as each tool prints them; .gz files are read as such). For every step it says what each watcher
reported about the step's files, from the step's own process (and the ones it
started), then what each recording could and couldn't say: lines that aren't
JSON, whether an open says read or write, whether a close says the file
changed, whether a process can be told from an older one with its pid, and
exact names and arguments. --dump STEP prints that step's events as each tool
gave them, cut down to the fields that matter.

It reads only the workload's own events: other programs' events in a
recording are counted, never printed.
"""
import json
import sys
from collections import defaultdict

ODD = 'odd "quote" \\back\\slash.txt'
NL = "line\nbreak.txt"
ESC_SCRIPT = 'printf "%s\\n" "a\\\\b \\"c\\" \\\\d" > "$0"\n: second line of the script'

# What each step should make a watcher report: (step, who, kinds, paths).
# who: "self" (the step's own process) or "child" (one it started). kinds: any
# of these counts. Paths: "p:" from ROOT/project, "r:" from ROOT.
EXPECT = [
    ("read", "self", {"open-read"}, ["p:src/a.txt"]),
    ("append", "self", {"open-write", "write"}, ["p:src/b.txt"]),
    ("create", "self", {"create"}, ["p:src/new.txt"]),
    ("write-many", "self", {"create", "write"}, ["p:src/big.bin"]),
    ("open-write", "self", {"open-write"}, ["p:src/c.txt"]),
    ("truncate", "self", {"open-write"}, ["p:src/d.txt"]),
    ("rename", "self", {"rename"}, ["p:src/old.txt", "p:src/renamed.txt"]),
    ("delete", "self", {"unlink"}, ["p:src/gone.txt"]),
    ("copy", "self", {"clone", "copyfile", "create", "open-read", "open-write"}, ["p:src/copyme.txt", "p:src/copied.txt"]),
    ("link", "self", {"link"}, ["p:src/linkme.txt", "p:src/linked.txt"]),
    ("mkdir", "self", {"create"}, ["p:src/newdir"]),
    ("rmdir", "self", {"unlink"}, ["p:src/newdir"]),
    ("save", "self", {"create", "open-write", "write"}, ["p:src/a.txt.tmp"]),
    ("save", "child", {"rename"}, ["p:src/a.txt.tmp", "p:src/a.txt"]),
    ("secret", "child", {"open-read"}, ["r:fakehome/.ssh/id_ed25519"]),
    ("outside", "self", {"open-write", "write"}, ["r:outside/notes.txt"]),
    ("odd-name", "self", {"create"}, ["p:src/" + ODD]),
    ("newline-name", "self", {"create"}, ["p:src/" + NL]),
    ("escapes", "self", {"create", "open-write", "write"}, ["p:src/esc.txt"]),
] + [("walk", "self", {"open-read"}, [f"p:src/walk{i}.txt"]) for i in range(1, 6)] \
  + [(f"many-{i:02d}", "self", {"open-read"}, ["p:src/a.txt"]) for i in range(1, 13)]

FWRITE = 0x2


def first(d, *keys):
    for k in keys:
        if isinstance(d, dict) and k in d:
            d = d[k]
        else:
            return None
    return d


def es_events(line):
    """eslogger's line as (kind, pid, ppid, paths, extra)."""
    e = json.loads(line)
    body = e.get("event") or {}
    name = next(iter(body), "?")
    b = body.get(name) or {}
    proc = e.get("process") or {}
    pid = first(proc, "audit_token", "pid")
    extra = {"pidversion": first(proc, "audit_token", "pidversion"), "start": proc.get("start_time"),
             "exe": first(proc, "executable", "path"), "time": e.get("time"), "schema": e.get("schema_version")}
    paths = []

    def fp(x):
        return first(x, "path") if isinstance(x, dict) else None

    def dest(x):
        if not isinstance(x, dict):
            return None
        if "existing_file" in x:
            return fp(x["existing_file"])
        if "new_path" in x:
            n = x["new_path"]
            return f"{fp(n.get('dir'))}/{n.get('filename')}"
        return None
    kind = name
    if name == "open":
        extra["fflag"] = b.get("fflag")
        kind = "open-write" if (b.get("fflag") or 0) & FWRITE else "open-read"
        paths = [fp(b.get("file"))]
    elif name in ("write", "truncate"):
        paths = [fp(b.get("target"))]
    elif name == "close":
        extra["modified"] = b.get("modified")
        paths = [fp(b.get("target"))]
    elif name == "create":
        paths = [dest(b.get("destination"))]
    elif name == "rename":
        paths = [fp(b.get("source")), dest(b.get("destination"))]
    elif name == "unlink":
        paths = [fp(b.get("target"))]
    elif name == "link":
        paths = [fp(b.get("source")), f"{fp(b.get('target_dir'))}/{b.get('target_filename')}"]
    elif name == "clone":
        paths = [fp(b.get("source")), f"{fp(b.get('target_dir'))}/{b.get('target_name')}"]
    elif name == "copyfile":
        paths = [fp(b.get("source")), fp(b.get("target_file")) or f"{fp(b.get('target_dir'))}/{b.get('target_name')}"]
    elif name == "exec":
        extra["args"] = b.get("args")
        extra["target"] = first(b, "target", "executable", "path")
    elif name == "fork":
        extra["child"] = first(b, "child", "audit_token", "pid")
    elif name == "exit":
        extra["stat"] = b.get("stat")
    return kind, pid, proc.get("ppid"), [p for p in paths if p], extra


def os_events(line):
    """FileMonitor's or ProcessMonitor's line as (kind, pid, ppid, paths, extra)."""
    e = json.loads(line)
    name = str(e.get("event", "?")).replace("ES_EVENT_TYPE_NOTIFY_", "").lower()
    f = e.get("file") or {}
    proc = f.get("process") or e.get("process") or {}
    paths = [p for p in (f.get("source"), f.get("destination")) if p]
    extra = {"ancestors": proc.get("ancestors"), "exe": proc.get("path"), "time": e.get("timestamp")}
    if name == "exec":
        extra["args"] = proc.get("arguments")
    return ("open" if name == "open" else name), proc.get("pid"), proc.get("ppid"), paths, extra


PARSERS = {"es": es_events, "fm": os_events, "pm": os_events}
NAMES = {"es": "eslogger", "fm": "FileMonitor", "pm": "ProcessMonitor"}


def load(tool, path, roots):
    """Every line of a recording: the workload's events kept, the rest counted."""
    parse, events, bad, bad_ours, total = PARSERS[tool], [], 0, [], 0
    import gzip
    with (gzip.open(path, "rb") if path.endswith(".gz") else open(path, "rb")) as fh:
        for raw in fh:
            total += 1
            text = raw.decode("utf-8", "replace")
            try:
                kind, pid, ppid, paths, extra = parse(text)
            except (ValueError, AttributeError, TypeError):
                bad += 1
                if any(r in text for r in roots):
                    bad_ours.append(text[:300])
                continue
            events.append((total, kind, pid, ppid, paths, extra))
    return {"total": total, "bad": bad, "bad_ours": bad_ours, "events": events}


def main():
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    root, recs, dump = args[0].rstrip("/"), {}, None
    i = 1
    while i < len(args):
        if args[i] in ("--es", "--fm", "--pm"):
            recs[args[i][2:]] = args[i + 1]; i += 2
        elif args[i] == "--dump":
            dump = args[i + 1]; i += 2
        else:
            sys.exit(f"check_workload: what's {args[i]!r}?")
    steps, workload = {}, None
    for line in open(f"{root}/manifest.tsv"):
        name, pid, ppid = line.rstrip("\n").split("\t")
        if name == "workload":
            workload = int(pid)
        else:
            steps[name] = int(pid)
    roots = [root, root.replace("/private/var/", "/var/")]
    full = lambda p: f"{root}/project/{p[2:]}" if p.startswith("p:") else f"{root}/{p[2:]}"
    loaded = {t: load(t, f, roots) for t, f in recs.items()}

    # Which process started which: from forks, execs and the events' own ppids.
    parent = {}
    for t, L in loaded.items():
        for _, kind, pid, ppid, _, extra in L["events"]:
            if kind == "fork" and extra.get("child"):
                parent[extra["child"]] = pid
            elif pid and ppid and pid not in parent:
                parent[pid] = ppid

    def under(pid, top):
        seen = 0
        while pid and seen < 64:
            pid = parent.get(pid); seen += 1
            if pid == top:
                return True
        return False

    def owner(pid):
        """The step whose process this is (or started it)."""
        for name, spid in steps.items():
            if pid == spid:
                return name, "self"
        for name, spid in steps.items():
            if under(pid, spid):
                return name, "child"
        return None, None

    # Per tool: each step's events, by (who, path) -> kinds.
    seen = {t: defaultdict(lambda: defaultdict(set)) for t in loaded}
    mine = {t: [] for t in loaded}
    for t, L in loaded.items():
        for ev in L["events"]:
            _, kind, pid, _, paths, _ = ev
            step, who = owner(pid)
            if not step:
                continue
            mine[t].append((step, who, ev))
            for p in paths:
                seen[t][(step, who)][p].add(kind)

    tools = list(loaded)
    print(f"workload {root}\nsteps {len(steps)}, the workload's pid {workload}\n")
    print("step / who / what should be reported".ljust(60) + "".join(NAMES[t].ljust(30) for t in tools))
    for step, who, kinds, paths in EXPECT:
        for p in paths:
            fp = full(p)
            cells = []
            for t in tools:
                got = seen[t][(step, who)].get(fp, set())
                hit = got & kinds
                vague = "open" in got and kinds & {"open-read", "open-write"}
                mark = "yes" if hit else ("open (read or write?)" if vague else "MISSING")
                cells.append(f"{mark}: {','.join(sorted(got)) or '-'}"[:29].ljust(30))
            label = f"{step} / {who} / {'|'.join(sorted(kinds))} {p[2:]!r}"
            print(label[:59].ljust(60) + "".join(cells))

    print()
    for t in tools:
        L = loaded[t]
        print(f"== {NAMES[t]}: {L['total']} lines, {L['bad']} not JSON ({len(L['bad_ours'])} of those the workload's)")
        for b in L["bad_ours"][:3]:
            print("   not JSON:", b.replace("\n", "\\n")[:200])
        evs = [ev for _, _, ev in mine[t]]
        kinds = defaultdict(int)
        for ev in evs:
            kinds[ev[1]] += 1
        print("   the workload's events by kind:", dict(sorted(kinds.items())))
        writes = sum(1 for s, w, ev in mine[t] if s == "write-many" and ev[1] == "write")
        print(f"   write-many (dd, 64 writes of 4 KB): {writes} write events")
        execs = [ev for s, w, ev in mine[t] if s == "escapes" and ev[1] == "exec"]
        want = ["/bin/sh", "-c", ESC_SCRIPT, "src/esc.txt"]
        for ev in execs[:2]:
            a = ev[5].get("args")
            print(f"   escapes' exec args exact: {a == want or a == ['sh', '-c', ESC_SCRIPT, 'src/esc.txt']} ({json.dumps(a)[:120]})")
        has = lambda key: any(ev[5].get(key) is not None for ev in evs)
        print(f"   open says read or write: {has('fflag')}; close says changed: {has('modified')}; "
              f"pid version or start time: {has('pidversion') or has('start')}; ancestors: {has('ancestors')}")
        if dump:
            for s, w, ev in mine[t]:
                if s == dump:
                    n, kind, pid, ppid, paths, extra = ev
                    small = {k: v for k, v in extra.items() if k in ("fflag", "modified", "args", "child", "stat", "pidversion", "time")}
                    print(f"   [{n}] {w} pid {pid} ppid {ppid} {kind} {json.dumps(paths)[:160]} {json.dumps(small)[:200]}")
        print()


if __name__ == "__main__":
    main()
