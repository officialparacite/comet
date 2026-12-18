#!/usr/bin/env python3
"""The owner's `ls` case (part ENG-2C3), written as both watchers would see it.

His `ls` is `eza --long --header --icons --git`. Space herdr-ram's project is ~/Desktop/Projects/herdr-ram (its first
terminal, t1, sits there: the folder comet takes as the project); its terminal t2 (a plain zsh, pid 7100) runs eza twice: first in ~/projects, outside the project (scene "outside",
pid 7200), then in the project's own folder (scene "own", pid 7300, 5 s later). Both folders hold the same layout:
files, hidden files, subfolders, a git repo with one commit, an ignored log and a symlink.

What eza does in a folder X (the steps follow eza's and libgit2's own order, as a strace of eza on the owner's PC
showed them, `tests/fixtures/eza-case.expect.json` says each one): it reads its libraries; reads X's details;
libgit2 finds and opens the repo (.git's details, objects/, refs/, HEAD, config, ~/.gitconfig, the branch);
eza lists X and reads the details of every entry it shows (not the dot files without --all), the link's target
too; lists each subfolder (the folder icon); libgit2's status reads the index, the excludes and .gitignore,
lists every folder of the work tree and reads every entry's details there (the dot files too: .env among them),
and reads HEAD's commit and trees; then the time zone. Failed lookups make no event on either system.

Written here: eza-case.jsonl (eslogger's lines, schema 1, only the fields comet-core reads and a few more),
eza-case-events.bt, eza-case-stat.bt and eza-case-readdir.bt (the Linux watcher's lines, CONTRACT.md §7),
eza-case.herdr.json and eza-case-linux.herdr.json, eza-case.files.json (the project's files) and
eza-case.expect.json: for each scene and system, every path eza touched, a folder or not, and whether it's a
library read (the engine counts those in hidden_reads). Run from tests/fixtures: python3 eza-case.py
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SYS = {
    "mac": {"home": "/Users/owner", "uid": 503, "shell": "/bin/zsh", "eza": "/opt/homebrew/Cellar/eza/0.23.4/bin/eza",
            "libs": ["/opt/homebrew/Cellar/libgit2/1.9.1/lib/libgit2.1.9.dylib", "/opt/homebrew/Cellar/libssh2/1.11.1/lib/libssh2.1.dylib",
                     "/opt/homebrew/Cellar/openssl@3/3.6.0/lib/libcrypto.3.dylib"],
            "tz": "/private/var/db/timezone/tz/2025b.1.0/zoneinfo/Asia/Kolkata"},
    "linux": {"home": "/home/owner", "uid": 1000, "shell": "/usr/bin/zsh", "eza": "/usr/bin/eza",
              "libs": ["/etc/ld.so.cache", "/usr/lib/libgcc_s.so.1", "/usr/lib/libc.so.6"],
              "tz": "/usr/share/zoneinfo/Asia/Kolkata"},
}
PROJECT = "Desktop/Projects/herdr-ram"
ARGS = ["eza", "--long", "--header", "--icons", "--git"]
FILE, DIR, LINK = 0o100644, 0o040755, 0o120777
# The layout, as eza sees it: name -> kind (and its git state).
TOP = ["README.md", "app.log", "crate", "data.csv", "docs", "empty", "link-to-notes", "notes.txt", "run.sh", "src", "untracked.txt"]
DOTS = [".env", ".git", ".gitignore", ".hidden"]
DIRS = {"crate", "docs", "empty", "src", "crate/src", "src/lib"}
INNER = {"crate": ["Cargo.toml", "src"], "crate/src": ["main.rs"], "docs": ["guide.md"], "empty": [], "src": ["lib", "main.py", "tool.js"], "src/lib": ["helper.txt"]}
OBJECTS = [".git/objects/3f/1a2b4c5d6e7f8091a2b3c4d5e6f708192a3b4c", ".git/objects/9c/4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f",
           ".git/objects/4b/825dc642cb6eb9a060e54bf8d69288fbee4904"]


def kind_of(rel):
    if rel == "link-to-notes":
        return LINK
    return DIR if rel in DIRS else FILE


def actions(s, x):
    """What eza does in folder X (absolute): (what, path, mode) in its order; what is open, stat or list."""
    a = []
    for lib in s["libs"]:
        a.append(("open", lib, FILE))
    # (`/`'s details: the PC's strace of eza showed one.)
    a.append(("stat", "/", DIR))
    a.append(("stat", x, DIR))
    # libgit2 finds the repo, checks it's one, reads its HEAD, its config and the user's, and the branch.
    a += [("stat", f"{x}/.git", DIR), ("stat", f"{x}/.git/objects", DIR), ("stat", f"{x}/.git/HEAD", FILE), ("stat", f"{x}/.git/refs", DIR),
          ("open", f"{x}/.git/HEAD", FILE), ("open", f"{x}/.git/config", FILE), ("open", f"{s['home']}/.gitconfig", FILE),
          ("open", f"{x}/.git/refs/heads/main", FILE)]
    # The listing, and each entry's details (no dot files without --all); the link's target.
    a.append(("list", x, DIR))
    for name in TOP:
        a.append(("stat", f"{x}/{name}", kind_of(name)))
    a.append(("stat", f"{x}/notes.txt", FILE))
    for d in ["crate", "docs", "empty", "src"]:
        a.append(("list", f"{x}/{d}", DIR))
    # libgit2's status: the index, the excludes, .gitignore; every folder listed, every entry's details.
    a += [("open", f"{x}/.git/index", FILE), ("open", f"{x}/.git/info/exclude", FILE), ("open", f"{x}/.gitignore", FILE)]
    a.append(("list", x, DIR))
    for name in sorted(TOP + DOTS):
        if name == ".git":
            continue
        a.append(("stat", f"{x}/{name}", kind_of(name)))
    for d in ["crate", "crate/src", "docs", "empty", "src", "src/lib"]:
        a.append(("list", f"{x}/{d}", DIR))
        for name in INNER[d]:
            rel = f"{d}/{name}"
            a.append(("stat", f"{x}/{rel}", kind_of(rel)))
    for o in OBJECTS:
        a.append(("open", f"{x}/{o}", FILE))
    a.append(("open", s["tz"], FILE))
    return a


# ---------------------------------------------------------------- eslogger's lines

def iso(ns):
    s, f = divmod(ns, 1_000_000_000)
    import datetime
    t = datetime.datetime.fromtimestamp(s, datetime.timezone.utc)
    return t.strftime("%Y-%m-%dT%H:%M:%S") + f".{f:09d}Z"


def iso_us(ns):
    s, f = divmod(ns, 1_000_000_000)
    import datetime
    t = datetime.datetime.fromtimestamp(s, datetime.timezone.utc)
    return t.strftime("%Y-%m-%dT%H:%M:%S") + f".{f // 1000:06d}Z"


class Mac:
    def __init__(self, s):
        self.s, self.seq, self.lines = s, 1000, []

    def proc(self, pid, ppid, start, exe):
        u = self.s["uid"]
        return {"audit_token": {"pid": pid, "ruid": u, "euid": u, "auid": u, "pidversion": pid * 10}, "ppid": ppid, "original_ppid": ppid,
                "start_time": iso_us(start), "executable": {"path": exe, "stat": {"st_mode": 0o100755}}, "is_platform_binary": False}

    def line(self, t, proc, kind, body, etype):
        self.seq += 1
        self.lines.append({"schema_version": 1, "time": iso(t), "event_type": etype, "version": 10, "global_seq_num": self.seq,
                           "process": proc, "event": {kind: body}})

    def run(self, t, shell, pid, x):
        s = self.s
        sh = self.proc(7100, 7000, shell, s["shell"])
        child = self.proc(pid, 7100, t, s["shell"])
        self.line(t, sh, "fork", {"child": child}, 11)
        t += 200_000
        eza = self.proc(pid, 7100, t - 200_000, s["eza"])
        self.line(t, child, "exec", {"target": eza, "args": ARGS}, 9)
        for what, path, mode in actions(s, x):
            t += 150_000
            f = {"path": path, "stat": {"st_mode": mode}}
            if what == "open":
                self.line(t, eza, "open", {"fflag": 1, "file": f}, 10)
            elif what == "stat":
                self.line(t, eza, "stat", {"target": f}, 54)
            else:
                self.line(t, eza, "readdir", {"target": f}, 70)
        t += 300_000
        self.line(t, eza, "exit", {"stat": 0}, 15)
        return t


# ---------------------------------------------------------------- the Linux watcher's lines

BOOT_NS = 1_000_000_000_000          # 1,000 s after boot ...
WALL = "2026-12-13T13:09:59.000000+0000"   # ... is this wall time.
WALL_NS = int(__import__("datetime").datetime(2026, 12, 13, 13, 9, 59, tzinfo=__import__("datetime").timezone.utc).timestamp()) * 1_000_000_000


class Linux:
    def __init__(self, s):
        self.s = s
        self.out = {"events": [], "stat": [], "readdir": []}
        self.seq = {"events": 0, "stat": 0, "readdir": 0}

    def boot(self, wall_ns):
        return BOOT_NS + (wall_ns - WALL_NS)

    def line(self, pipe, k, t, pid, start, ppid, comm, rest):
        self.seq[pipe] += 1
        u = self.s["uid"]
        self.out[pipe].append(f"{k} 3 {self.seq[pipe]} {self.boot(t)} {pid} {self.boot(start)} {ppid} {u} {u} {u} {len(comm)}:{comm} {rest}")

    def run(self, t, shell, pid, x):
        s = self.s
        self.line("events", "f", t, 7100, shell, 7000, "zsh", f"{pid} {self.boot(t)} 7100")
        t += 200_000
        argv = "".join(f"{a}\0" for a in ARGS).encode()
        hexed = "".join(f"\\x{b:02x}" for b in argv)
        exe = s["eza"]
        self.line("events", "x", t, pid, t - 200_000, 7100, "zsh", f"1 {len(exe)}:{exe} {len(ARGS)} {len(argv)} {hexed}")
        for what, path, mode in actions(s, x):
            t += 150_000
            n = len(path.encode())
            if what == "open":
                self.line("events", "o", t, pid, t, 7100, "eza", f"0 {mode:o} {n}:{path}")
            elif what == "stat":
                self.line("stat", "S", t, pid, t, 7100, "eza", f"{mode:o} {n}:{path}")
            else:
                self.line("readdir", "D", t, pid, t, 7100, "eza", f"{n}:{path}")
        t += 300_000
        self.line("events", "e", t, pid, t, 7100, "eza", "0")
        return t

    def fix_starts(self, starts):
        """Every line's START is its process's start (the line above used its own time as a stand-in)."""
        for pipe, lines in self.out.items():
            fixed = []
            for l in lines:
                w = l.split(" ")
                pid = int(w[4])
                if pid in starts:
                    w[5] = str(self.boot(starts[pid]))
                fixed.append(" ".join(w))
            self.out[pipe] = fixed

    def write(self, base):
        for pipe, lines in self.out.items():
            version = 2 if pipe == "events" else 1
            head = f"# comet {version} kind={pipe} uid={self.s['uid']} wide=0 boot_ns={BOOT_NS} wall={WALL}"
            with open(os.path.join(HERE, f"{base}-{pipe}.bt"), "w") as f:
                f.write("\n".join([head] + lines) + "\n")


# ---------------------------------------------------------------- Herdr's state, the project, the truth

def herdr(s, note):
    """Space herdr-ram, two tabs: t1 (zsh, pid 7050) in the project, the space's first terminal, so the project is
    the space's folder as Herdr shows it; t2 (zsh, pid 7100) in ~/projects, where eza runs."""
    proj, out = f"{s['home']}/{PROJECT}", f"{s['home']}/projects"
    sp, tabs = "sp3e2c3a1b2c3d4e5f60718293a4b5c6d", ["tb3e2c3a1b2c3d4e5f60718293a4b5c6d", "tb3e2c3b1b2c3d4e5f60718293a4b5c6d"]
    term = lambda t, pane: {"terminal": t, "pane": pane, "app": "zsh", "name": "zsh", "status": "idle", "sub_agents": []}
    hc = lambda a, cwd, n: {"address": a, "agent": "zsh", "cwd": cwd, "state": "live", "status": "idle", "turn": 0, "where": f"herdr-ram / {n}"}
    ev = lambda a, pid, cwd, tab, n, ms: {"address": a, "pid": pid, "labels": {"herdr.space": sp, "herdr.tab": tab, "where": f"herdr-ram / {n}"},
                                         "foreground": {"argv": ["zsh"], "cwd": cwd, "name": "zsh", "pid": pid}, "state": "live",
                                         "status": {"app": "zsh", "state": "idle"}, "created_ms": ms}
    return {
        "note": note,
        "herdr-app ls": {"spaces": [{"id": sp, "name": "herdr-ram", "folder": proj, "machine": None, "active": True,
                                     "tabs": [{"id": tabs[0], "name": "1", "active": False, "settled": True, "terminals": [term("t1", 1)]},
                                              {"id": tabs[1], "name": "2", "active": True, "settled": True, "terminals": [term("t2", 2)]}]}],
                         "recent": []},
        "hc ls --json": {"terminals": [hc("t1", proj, 1), hc("t2", out, 2)]},
        "hc events --json": {"channel": None, "seq": 0, "terminals": [ev("t1", 7050, proj, tabs[0], 1, 1797167200000),
                                                                      ev("t2", 7100, out, tabs[1], 2, 1797167300000)]},
    }


def files():
    f = {"README.md": "# herdr-ram\n", "notes.txt": "alpha\nbeta\n", "data.csv": "id,name\n1,ant\n", "run.sh": "#!/usr/bin/env bash\n",
         "app.log": "a log line\n", "untracked.txt": "new\n", ".hidden": "hidden\n", ".env": "FAKE_TOKEN=not-a-real-secret\n",
         ".gitignore": "*.log\nout/\n", "crate/Cargo.toml": "[package]\nname = \"tiny\"\n", "crate/src/main.rs": "fn main() {}\n",
         "docs/guide.md": "# Guide\n", "src/main.py": "print(1)\n", "src/tool.js": "console.log(1)\n", "src/lib/helper.txt": "help\n",
         ".git/HEAD": "ref: refs/heads/main\n", ".git/config": "[core]\n\tbare = false\n", ".git/index": None, ".git/info/exclude": None,
         ".git/refs/heads/main": "3f1a2b4c5d6e7f8091a2b3c4d5e6f708192a3b4c\n", "empty/": None}
    for o in OBJECTS:
        f[o] = None
    return {"note": "The project's files when eza-case begins (eza-case.py): the same layout as ~/projects, a symlink aside "
                    "(the starting files can't make one: its details read is a file's, Node::Link).", "files": f}


def truth(s, x, library):
    """Every path eza touched in X: path -> {folder, library}."""
    out = {}
    for what, path, mode in actions(s, x):
        lib = any(path == p or path.startswith(p.rstrip("/") + "/") for p in library)
        out[path] = {"folder": mode == DIR, "library": lib}
    return out


def main():
    expect = {}
    t0 = WALL_NS + 1_000_000_000      # 13:10:00
    shell_start = WALL_NS - 60_000_000_000
    mac, linux = Mac(SYS["mac"]), Linux(SYS["linux"])
    for name, w in [("mac", mac), ("linux", linux)]:
        s = SYS[name]
        outside, own = f"{s['home']}/projects", f"{s['home']}/{PROJECT}"
        library = {"mac": ["/System", "/usr", "/Library", "/Applications", "/private/var/db", "/opt/homebrew/Cellar", "/bin", "/sbin", "/private/etc"],
                   "linux": ["/usr", "/lib", "/lib64", "/etc", "/proc", "/sys", "/dev"]}[name]
        starts = {7200: t0, 7300: t0 + 5_000_000_000, 7100: shell_start}
        end1 = w.run(t0, shell_start, 7200, outside)
        end2 = w.run(t0 + 5_000_000_000, shell_start, 7300, own)
        if name == "linux":
            w.fix_starts(starts)
        expect[name] = {"home": s["home"], "project": own, "outside": {"folder": outside, "end_ns": end1, "touched": truth(s, outside, library)},
                        "own": {"folder": own, "end_ns": end2, "touched": truth(s, own, library)}}
    with open(os.path.join(HERE, "eza-case.jsonl"), "w") as f:
        for l in mac.lines:
            f.write(json.dumps(l, separators=(",", ":")) + "\n")
    linux.write("eza-case")
    note = ("Hand-written Herdr state for the owner's `ls` case (eza-case.py): the space herdr-ram, its project ~/{p} (its "
            "first terminal t1, a plain zsh, sits there), and its terminal t2, a plain zsh (pid 7100) sitting in ~/projects, "
            "outside the project, where eza runs. The ids are made up.").format(p=PROJECT)
    for name, fn in [("mac", "eza-case.herdr.json"), ("linux", "eza-case-linux.herdr.json")]:
        with open(os.path.join(HERE, fn), "w") as f:
            json.dump(herdr(SYS[name], note), f, indent=2)
            f.write("\n")
    with open(os.path.join(HERE, "eza-case.files.json"), "w") as f:
        json.dump(files(), f, indent=2)
        f.write("\n")
    with open(os.path.join(HERE, "eza-case.settings.json"), "w") as f:
        f.write('{"kinds": ["stat", "readdir"]}\n')
    with open(os.path.join(HERE, "eza-case.expect.json"), "w") as f:
        json.dump(expect, f, indent=1, sort_keys=True)
        f.write("\n")


if __name__ == "__main__":
    main()
