#!/usr/bin/env python3
"""check-format.py [--stream FILE...]: the line format of comet's Linux watcher (watch/linux/CONTRACT.md,
section 7), checked from both ends.

With no arguments it checks:
  1. the scripts: every printf in watch/linux/*.bt that prints an event line prints the fields CONTRACT.md 7.4
     lists, in that order, with as many arguments as conversions; every script prints the header and the
     heartbeat of 7.2 and 7.3 with its own kind and wide flag; each script prints only its own kinds;
  2. the fixtures: every tests/fixtures/*.txt, read by the parser below (a reference reader that follows the
     contract, by lengths, never by splitting), gives the records and counts of its .expected.jsonl, which
     make-fixtures.py writes from the records it formatted (so the two ends are written apart).
With --stream FILE... it reads real recordings (LW4) by the contract and prints their counts.
Exit 0 when everything matches."""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LINUX = os.path.dirname(HERE)
FIXTURES = os.path.join(HERE, "fixtures")

# CONTRACT.md 7.4: the eleven fields every event line starts with (after K), and each kind's own.
COMMON = [("cpu", "%llu"), ("seq", "%llu"), ("t", "%llu"), ("pid", "%u"), ("start", "%llu"), ("ppid", "%d"),
          ("uid", "%llu"), ("euid", "%u"), ("luid", "%u"), ("comm", "%llu:%s")]
KINDS = {
    "o": [("flags", "%d"), ("mode", "%o"), ("path", "%llu:%s")],
    "c": [("mode", "%o"), ("path", "%llu:%s"), ("target", "%llu:%s")],
    "u": [("mode", "%o"), ("path", "%llu:%s")],
    "r": [("flags", "%llu"), ("existed", "%llu"), ("dirs", "%llu"), ("from", "%llu:%s"), ("to", "%llu:%s")],
    "l": [("from", "%llu:%s"), ("to", "%llu:%s")],
    "t": [("path", "%llu:%s")],
    "m": [("mode", "%o"), ("path", "%llu:%s")],
    "w": [("nuid", "%lld"), ("ngid", "%lld"), ("path", "%llu:%s")],
    "F": [("op", "OP"), ("ret", "%d"), ("path", "%llu:%s")],
    "f": [("child", "%d"), ("childstart", "%llu"), ("childppid", "%d")],
    "x": [("how", "%d"), ("exe", "%llu:%s"), ("argc", "%d"), ("arglen", "%lld"), ("args", "%rx")],
    "e": [("code", "%d")],
    "C": [("changed", "%d"), ("opener", "%llu"), ("path", "%llu:%s")],
    "D": [("path", "%llu:%s")],
    "S": [("mode", "%o"), ("path", "%llu:%s")],
}
# version 1's lines (the header's first number): the same but for r, which had no DIRS
KINDS_V1 = dict(KINDS, r=[f for f in KINDS["r"] if f[0] != "dirs"])
VERSIONS = {b"1": KINDS_V1, b"2": KINDS}
# each script: its kind, the kinds of line it prints, the version its header says (events' r lines say DIRS
# from version 2 on; the other kinds' lines are the same in both versions, so they still say 1)
SCRIPT_KINDS = {"comet": ("events", set("oculrtmwFfxe"), 2), "comet-close": ("close", {"C"}, 1),
                "comet-readdir": ("readdir", {"D"}, 1), "comet-stat": ("stat", {"S"}, 1)}
# what a conversion may be written as in a script (a signed and an unsigned decimal print the same digits
# for the values each field can hold; F's op is a letter or %s, its ret %d or %lld)
SAME = {"%llu": {"%llu", "%u"}, "%u": {"%u", "%llu"}, "%d": {"%d", "%lld"}, "%lld": {"%lld", "%d"},
        "%o": {"%o"}, "%llu:%s": {"%llu:%s"}, "%rx": {"%rx"}, "OP": {"%s", "u", "d", "c", "l", "r", "m", "w", "t"}}
OPS = set("udclrmwt")
HEADER = re.compile(rb"# comet (\S+) kind=(\S+) uid=(\d+) wide=([01]) boot_ns=(\d+) wall=(\S+)\n")
BEAT = re.compile(rb"# h boot_ns=(\d+) wall=(\S+)\n")


# ---------------------------------------------------------------- 1. the scripts

def printf_calls(text):
    """(line number, format string, argument count) of each printf in a script, comments left out."""
    body = "\n".join("" if re.match(r"\s*//", line) else line for line in text.split("\n"))
    out = []
    for m in re.finditer(r'\bprintf\(', body):
        i = m.end()
        depth, args, start, strings = 1, [], i, False
        j = i
        while depth:
            ch = body[j]
            if strings:
                if ch == "\\":
                    j += 2
                    continue
                if ch == '"':
                    strings = False
            elif ch == '"':
                strings = True
            elif ch in "([":
                depth += 1
            elif ch in ")]":
                depth -= 1
                if depth == 0:
                    args.append(body[start:j])
            elif ch == "," and depth == 1:
                args.append(body[start:j])
                start = j + 1
            j += 1
        fmt = args[0].strip()
        assert fmt.startswith('"') and fmt.endswith('"'), fmt
        out.append((body.count("\n", 0, m.start()) + 1, fmt[1:-1], len(args) - 1))
    return out


def conversions(fmt):
    """The conversions of a format, as written: %llu:%s counts as one (a string with its length)."""
    return re.findall(r"%llu:%s|%rx|%lld|%llu|%[duos]", fmt)


def check_scripts():
    problems = []
    names = sorted(f for f in os.listdir(LINUX) if f.endswith(".bt"))
    seen = set()
    for name in names:
        base = name[:-3]
        wide = base.endswith("-wide")
        script = base[:-5] if wide else base
        if script not in SCRIPT_KINDS:
            problems.append(f"{name}: not a script this check knows")
            continue
        seen.add(base)
        kind, letters, version = SCRIPT_KINDS[script]
        text = open(os.path.join(LINUX, name), encoding="utf-8").read()
        printed, header, beat = set(), 0, 0
        for line, fmt, nargs in printf_calls(text):
            convs = conversions(fmt)
            want = sum(2 if c == "%llu:%s" else 1 for c in convs)
            if want != nargs:
                problems.append(f"{name}:{line}: {want} values in the format, {nargs} arguments")
            if fmt.startswith("# comet "):
                header += 1
                exp = f"# comet {version} kind={kind} uid=%d wide={1 if wide else 0} boot_ns=%llu wall=%s\\n"
                if fmt != exp:
                    problems.append(f"{name}:{line}: header {fmt!r}, not {exp!r}")
                continue
            if fmt.startswith("# h "):
                beat += 1
                if fmt != "# h boot_ns=%llu wall=%s\\n":
                    problems.append(f"{name}:{line}: heartbeat {fmt!r}")
                continue
            if fmt.startswith("# comet-error "):
                continue
            k = fmt[:1]
            if k not in KINDS or fmt[1:2] != " " or not fmt.endswith("\\n"):
                problems.append(f"{name}:{line}: a line the contract doesn't have: {fmt!r}")
                continue
            printed.add(k)
            words = fmt[2:-2].split(" ")
            spec = [c for _, c in COMMON] + [c for _, c in KINDS[k]]
            if len(words) != len(spec):
                problems.append(f"{name}:{line}: {k} has {len(words)} fields, the contract {len(spec)}")
                continue
            for i, (w, s) in enumerate(zip(words, spec)):
                if w not in SAME[s]:
                    field = (COMMON + KINDS[k])[i][0]
                    problems.append(f"{name}:{line}: {k} field {i + 1} ({field}) is {w}, the contract {s}")
        if header != 1:
            problems.append(f"{name}: {header} header printfs, not 1")
        if beat != 1:
            problems.append(f"{name}: {beat} heartbeat printfs, not 1")
        if printed != letters:
            problems.append(f"{name}: prints {''.join(sorted(printed))}, the contract {''.join(sorted(letters))}")
        if "interval:s:1 {" not in text:
            problems.append(f"{name}: no interval:s:1 heartbeat probe")
    for script in SCRIPT_KINDS:
        for b in (script, script + "-wide"):
            if b not in seen:
                problems.append(f"{b}.bt is missing")
    return problems, len(names)


# ---------------------------------------------------------------- 2. the reader

class Bad(Exception):
    pass


def num(b, i, signed):
    j = i
    if signed and j < len(b) and b[j:j + 1] == b"-":
        j += 1
    k = j
    while k < len(b) and 48 <= b[k] <= 57:
        k += 1
    if k == j:
        raise Bad(f"a number at {i}")
    return int(b[i:k]), k


def field(b, i, conv):
    if conv in ("%llu", "%u"):
        return num(b, i, False)
    if conv in ("%d", "%lld"):
        return num(b, i, True)
    if conv == "%o":
        k = i
        while k < len(b) and 48 <= b[k] <= 55:
            k += 1
        if k == i:
            raise Bad(f"an octal number at {i}")
        return int(b[i:k], 8), k
    if conv == "OP":
        if i < len(b) and chr(b[i]) in OPS:
            return chr(b[i]), i + 1
        raise Bad(f"an operation letter at {i}")
    if conv == "%llu:%s":
        n, k = num(b, i, False)
        if b[k:k + 1] != b":":
            raise Bad(f"no colon after a length at {k}")
        if k + 1 + n > len(b):
            raise EOFError
        return b[k + 1:k + 1 + n], k + 1 + n
    if conv == "%rx":
        k = b.find(b"\n", i)
        if k < 0:
            raise EOFError
        raw = b[i:k]
        if len(raw) % 4 or not re.fullmatch(rb"(\\x[0-9a-fA-F]{2})*", raw):
            raise Bad("ARGS that aren't \\xNN bytes")
        return bytes(int(raw[p + 2:p + 4], 16) for p in range(0, len(raw), 4)), k
    raise ValueError(conv)


def text(v):
    """A string field for JSON: text when it is UTF-8, else its bytes in hex."""
    try:
        return v.decode("utf-8")
    except UnicodeDecodeError:
        return {"hex": v.hex()}


def read_stream(b):
    """The records of a stream and its counts, as CONTRACT.md 7 reads it."""
    recs, counts = [], {"skipped": 0, "bad": 0, "comments": 0, "beats": 0, "runs": 0, "refused": 0,
                        "gaps": 0, "partial": 0, "cut": 0, "pseudo": 0}
    i, run, seq, kinds = 0, None, {}, KINDS
    while i < len(b):
        nl = b.find(b"\n", i)
        if b.startswith(b"# comet ", i) and nl >= 0:
            m = HEADER.fullmatch(b[i:nl + 1])
            if m and m.group(1) in VERSIONS:
                kinds = VERSIONS[m.group(1)]
                run = {"kind": m.group(2).decode(), "uid": int(m.group(3)), "wide": int(m.group(4)),
                       "boot_ns": int(m.group(5)), "wall": m.group(6).decode()}
                counts["runs"] += 1
                recs.append({"header": run})
                seq = {}
            else:
                # a version this reader doesn't know, or no header: what follows is skipped until the next
                counts["refused" if m else "bad"] += 1
                run = None
            i = nl + 1
            continue
        if run is None:
            if nl < 0:
                counts["partial"] += 1
                break
            counts["skipped"] += 1
            i = nl + 1
            continue
        if b.startswith(b"# ", i) and nl >= 0:
            m = BEAT.fullmatch(b[i:nl + 1])
            if m:
                counts["beats"] += 1
                recs.append({"beat": int(m.group(1))})
            else:
                counts["comments"] += 1
            i = nl + 1
            continue
        try:
            k = chr(b[i])
            if k not in kinds or b[i + 1:i + 2] != b" ":
                raise Bad("not an event line")
            r, j = {"k": k}, i + 2
            spec = COMMON + kinds[k]
            for n, (name, conv) in enumerate(spec):
                v, j = field(b, j, conv)
                r[name] = v
                end = b"\n" if n == len(spec) - 1 else b" "
                if j >= len(b):
                    raise EOFError
                if b[j:j + 1] != end:
                    raise Bad(f"{name} not followed by {end!r}")
                j += 1
            last = seq.get(r["cpu"])
            if last is not None and r["seq"] > last + 1:
                counts["gaps"] += r["seq"] - last - 1
            seq[r["cpu"]] = max(r["seq"], last or 0)
            for name in ("path", "from", "to"):
                v = r.get(name)
                if isinstance(v, bytes) and k in "oCDSt" and not v.startswith(b"/") and name == "path":
                    counts["pseudo" if re.match(rb"[a-z_]+:\[", v) else "cut"] += 1
                elif isinstance(v, bytes) and v.startswith(b"?"):
                    counts["cut"] += 1
            for name, v in list(r.items()):
                if isinstance(v, bytes):
                    r[name] = text(v)
            recs.append(r)
            i = j
        except EOFError:
            counts["partial"] += 1
            break
        except Bad:
            counts["bad"] += 1
            if nl < 0:
                break
            i = nl + 1
    return recs, counts


def check_fixtures():
    problems, n = [], 0
    for name in sorted(os.listdir(FIXTURES)):
        if not name.endswith(".txt"):
            continue
        n += 1
        stream = open(os.path.join(FIXTURES, name), "rb").read()
        exp_path = os.path.join(FIXTURES, name[:-4] + ".expected.jsonl")
        lines = [json.loads(x) for x in open(exp_path, encoding="utf-8")]
        exp_counts, exp_recs = lines[0]["counts"], lines[1:]
        recs, counts = read_stream(stream)
        if counts != exp_counts:
            problems.append(f"{name}: counts {counts}, expected {exp_counts}")
        if len(recs) != len(exp_recs):
            problems.append(f"{name}: {len(recs)} records, expected {len(exp_recs)}")
        for i, (a, e) in enumerate(zip(recs, exp_recs)):
            if a != e:
                problems.append(f"{name}: record {i + 1} differs: read {a}, expected {e}")
                break
    return problems, n


def main():
    if sys.argv[1:2] == ["--stream"]:
        for f in sys.argv[2:]:
            recs, counts = read_stream(open(f, "rb").read())
            kinds = {}
            for r in recs:
                if "k" in r:
                    kinds[r["k"]] = kinds.get(r["k"], 0) + 1
            print(f"{f}: {counts}; events by kind {dict(sorted(kinds.items()))}")
        return 0
    p1, ns = check_scripts()
    p2, nf = check_fixtures()
    for p in p1 + p2:
        print("FAIL " + p)
    print(f"check-format.py: {ns} scripts, {nf} fixtures: {len(p1) + len(p2)} problems")
    return 1 if p1 or p2 else 0


if __name__ == "__main__":
    sys.exit(main())
