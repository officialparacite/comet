#!/usr/bin/env python3
"""Comet, phase 0: a fixture from a raw eslogger recording.

    python3 tests/scrub_recording.py RAW OUT --pid PID [--pid PID ...] [--from FIRST]
                                     [--write-pids FILE | --only-pids FILE]

Keeps only the events of the processes the given pids are (or started, at any
depth), as comet would show for one space, and makes them safe to keep:
- every exec's environment goes (it carries whatever tokens a shell had);
- the home folder becomes /Users/owner, and the temp folder
  /private/var/folders/00/owner/T (Linux: /home/owner, /tmp);
- the owner's login name becomes `owner` wherever it's left (nvim's temp
  folder is named after it);
- an event naming any word listed in COMET_PRIVATE_WORDS (a file outside the
  repo, one word a line: their work's names, so the repo never names them
  either; default ~/.local/state/comet-dev/private-words) is dropped, and
  counted.
OUT ending in .gz is written gzipped.
--from skips the lines before that line number (1 is the first).
--write-pids FILE writes every pid it kept events of, one a line; --only-pids
FILE keeps the events of those pids alone and follows no new ones (for a
recording with no fork or exec events, such as exact changes', cut to the
processes the main recording's cleaning kept).
Prints what it kept and dropped.
"""
import json
import os
import re
import sys



def forbidden():
    """The words no saved event may hold: the private list's (kept out of
    the repo)."""
    words = set()
    path = os.environ.get("COMET_PRIVATE_WORDS", os.path.expanduser("~/.local/state/comet-dev/private-words"))
    try:
        words |= {w.strip() for w in open(path) if w.strip() and not w.startswith("#")}
    except FileNotFoundError:
        pass
    return re.compile("|".join(re.escape(w) for w in sorted(words)), re.I) if words else re.compile(r"(?!x)x")


def main():
    args = sys.argv[1:]
    if len(args) < 3:
        sys.exit(__doc__)
    raw, out, pids, first, write_pids, only = args[0], args[1], set(), 1, None, None
    i = 2
    while i < len(args):
        if args[i] == "--pid":
            pids.add(int(args[i + 1])); i += 2
        elif args[i] == "--from":
            first = int(args[i + 1]); i += 2
        elif args[i] == "--write-pids":
            write_pids = args[i + 1]; i += 2
        elif args[i] == "--only-pids":
            only = {int(x) for x in open(args[i + 1]).read().split()}; i += 2
        else:
            sys.exit(f"scrub_recording: what's {args[i]!r}?")
    home = os.path.expanduser("~")
    tmp = os.path.realpath(os.environ.get("TMPDIR", "/tmp")).rstrip("/")
    swaps = [(tmp, "/private/var/folders/00/owner/T"), (tmp.replace("/private/var/", "/var/"), "/var/folders/00/owner/T"),
             (home, "/Users/owner" if home.startswith("/Users/") else "/home/owner")]
    import getpass
    login = getpass.getuser()

    def clean(x):
        if isinstance(x, str):
            for a, b in swaps:
                x = x.replace(a, b)
            return x.replace(login, "owner")
        if isinstance(x, list):
            return [clean(v) for v in x]
        if isinstance(x, dict):
            return {k: clean(v) for k, v in x.items()}
        return x

    FORBIDDEN = forbidden()
    tree, kept, dropped, n, seen = set(pids), 0, 0, 0, set()
    import gzip
    with open(raw, "rb") as fh, (gzip.open(out, "wt") if out.endswith(".gz") else open(out, "w")) as dst:
        for raw_line in fh:
            n += 1
            if n < first:
                continue
            e = json.loads(raw_line)
            proc = e.get("process") or {}
            pid = (proc.get("audit_token") or {}).get("pid")
            ev = e.get("event") or {}
            if only is not None:
                if pid not in only:
                    continue
            else:
                if pid not in tree and proc.get("ppid") in tree:
                    tree.add(pid)
                if pid not in tree:
                    continue
            seen.add(pid)
            if "fork" in ev:
                tree.add(ev["fork"]["child"]["audit_token"]["pid"])
            if "exec" in ev:
                ev["exec"]["env"] = []
            e = clean(e)
            text = json.dumps(e, ensure_ascii=False, separators=(",", ":"))
            if FORBIDDEN.search(text):
                dropped += 1
            else:
                dst.write(text + "\n")
                kept += 1
            if "exit" in ev:
                tree.discard(pid)   # its pid may come back as another program
    os.chmod(out, 0o644)
    if write_pids:
        with open(write_pids, "w") as fh:
            fh.write("".join(f"{p}\n" for p in sorted(seen)))
    print(f"{out}: kept {kept} events of {len(seen)} processes, dropped {dropped} naming the owner's work")


if __name__ == "__main__":
    main()
