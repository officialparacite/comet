#!/usr/bin/env python3
"""make-fixtures.py: writes tests/fixtures/NAME.txt, streams in the line format of comet's Linux watcher
(watch/linux/CONTRACT.md 7), and NAME.expected.jsonl beside each: its counts on the first line, then every
record a reader should get from it. Made up, not recorded: no one's real paths or commands (the stand-in home
is /home/owner). Each record is formatted here as the scripts' printf calls print it (bpftrace's %o is octal
with no 0 in front, %rx every byte as \\xNN in lowercase, N:BYTES a string with its length in bytes), and the
reader in check-format.py is written apart from this, so a disagreement between the two shows.

The streams cover each kind of line, the strings the format must carry (spaces, quotes, backslashes, a newline,
UTF-8 and a byte that isn't, a path cut at its front, a walked path cut at 64 levels, pseudo files, a file
deleted while open), long arguments cut at 1020 bytes, a SEQ gap, compile warnings before the header, a second
run in the same stream, a header of a version no reader knows, bad lines, and a line cut short at the end. The
events kind's streams are version 2 (its r lines say DIRS); the bad stream also holds a version 1 run, whose
r lines have no DIRS (the watcher before it), as the other kinds' streams still say 1."""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "fixtures")
H = b"/home/owner"
P = H + b"/project"
WALL0 = "2026-12-13T01:37:40.%06d+0100"


def s(v):
    return b"%d:%s" % (len(v), v)


class Stream:
    def __init__(self):
        self.data = bytearray()
        self.recs = []
        self.counts = {"skipped": 0, "bad": 0, "comments": 0, "beats": 0, "runs": 0, "refused": 0,
                       "gaps": 0, "partial": 0, "cut": 0, "pseudo": 0}
        self.seq = {}
        self.t = 0

    def raw(self, b, count=None):
        self.data += b
        if count:
            self.counts[count] += b.count(b"\n") if count == "skipped" else 1

    def header(self, kind, uid=1000, wide=0, boot=5_000_000_000, version=1):
        """A run's header; versions 1 and 2 are known (2: the events kind's, its r lines with DIRS)."""
        wall = WALL0 % (boot // 1000 % 1_000_000)
        self.data += b"# comet %d kind=%s uid=%d wide=%d boot_ns=%d wall=%s\n" % (
            version, kind.encode(), uid, wide, boot, wall.encode())
        if version in (1, 2):
            self.counts["runs"] += 1
            self.recs.append({"header": {"kind": kind, "uid": uid, "wide": wide, "boot_ns": boot, "wall": wall}})
            self.seq = {}
            self.t = boot
        else:
            self.counts["refused"] += 1

    def beat(self, boot):
        self.data += b"# h boot_ns=%d wall=%s\n" % (boot, (WALL0 % (boot // 1000 % 1_000_000)).encode())
        self.counts["beats"] += 1
        self.recs.append({"beat": boot})

    def ev(self, k, fields, pid=4242, start=4_900_000_000, ppid=4200, uid=1000, euid=1000, luid=1000,
           comm=b"cargo", cpu=3, gap=0, t=None):
        """One event line. fields: (name, value, how) after the eleven common fields; how is u (unsigned),
        d (signed), o (octal), s (a string, bytes), x (ARGS bytes) or op (a letter)."""
        q = self.seq.get(cpu, 0) + 1 + gap
        self.counts["gaps"] += gap
        self.seq[cpu] = q
        self.t = t if t is not None else self.t + 1_000_000
        head = b"%s %d %d %d %d %d %d %d %d %d %s" % (
            k.encode(), cpu, q, self.t, pid, start, ppid, uid, euid, luid, s(comm))
        rec = {"k": k, "cpu": cpu, "seq": q, "t": self.t, "pid": pid, "start": start, "ppid": ppid,
               "uid": uid, "euid": euid, "luid": luid, "comm": comm.decode()}
        parts = [head]
        for name, v, how in fields:
            if how in ("u", "d"):
                parts.append(b"%d" % v)
                rec[name] = v
            elif how == "o":
                parts.append(b"%o" % v)
                rec[name] = v
            elif how == "op":
                parts.append(v.encode())
                rec[name] = v
            elif how == "s":
                parts.append(s(v))
                try:
                    rec[name] = v.decode("utf-8")
                except UnicodeDecodeError:
                    rec[name] = {"hex": v.hex()}
                if name == "path" and k in "oCDSt" and not v.startswith(b"/"):
                    self.counts["pseudo" if v[:1].isalpha() and b":[" in v else "cut"] += 1
                elif name in ("path", "from", "to") and v.startswith(b"?"):
                    self.counts["cut"] += 1
            elif how == "x":
                parts.append(b"".join(b"\\x%02x" % c for c in v))
                rec[name] = v.decode("utf-8")
        self.data += b" ".join(parts) + b"\n"
        self.recs.append(rec)

    def write(self, name):
        with open(os.path.join(OUT, name + ".txt"), "wb") as f:
            f.write(self.data)
        with open(os.path.join(OUT, name + ".expected.jsonl"), "w", encoding="utf-8") as f:
            f.write(json.dumps({"counts": self.counts}, sort_keys=True) + "\n")
            for r in self.recs:
                f.write(json.dumps(r, sort_keys=True, ensure_ascii=True) + "\n")


def args(*a):
    return b"".join(x + b"\0" for x in a)


def events():
    st = Stream()
    # bpftrace's compile warnings come on stdout before the header (the trial's main.txt): three lines here
    st.raw(b"/usr/local/libexec/comet/comet.bt:130:17-37: WARNING: Expression of type: uint64 being cast\n"
           b"  $al = (int64)(curtask->mm->arg_end - $as);\n"
           b"                ~~~~~~~~~~~~~~~~~~~~\n", "skipped")
    st.header("events", version=2)
    st.beat(5_000_500_000)
    # a shell runs cargo: fork, exec of the rustup proxy, then the toolchain cargo on the same pid
    st.ev("f", [("child", 4243, "d"), ("childstart", 5_010_000_000, "u"), ("childppid", 4242, "d")],
          pid=4242, comm=b"zsh", start=4_000_000_000, ppid=4100)
    st.ev("o", [("flags", 1 | 16, "d"), ("mode", 0o100755, "o"), ("path", H + b"/.cargo/bin/cargo", "s")],
          pid=4243, start=5_010_000_000, ppid=4242, comm=b"zsh")
    st.ev("x", [("how", 1, "d"), ("exe", H + b"/.cargo/bin/cargo", "s"), ("argc", 3, "d"),
                ("arglen", len(args(b"cargo", b"build", b"--release")), "u"),
                ("args", args(b"cargo", b"build", b"--release"), "x")],
          pid=4243, start=5_010_000_000, ppid=4242, comm=b"cargo")
    # a #! script: its own open (FLAGS 16), then the interpreter as EXE
    st.ev("o", [("flags", 1 | 16, "d"), ("mode", 0o100755, "o"), ("path", P + b"/build.sh", "s")],
          pid=4250, comm=b"make")
    st.ev("x", [("how", 1, "d"), ("exe", b"/usr/bin/bash", "s"), ("argc", 2, "d"),
                ("arglen", len(args(b"/bin/sh", P + b"/build.sh")), "u"),
                ("args", args(b"/bin/sh", P + b"/build.sh"), "x")], pid=4250, comm=b"build.sh")
    # opens: read, written and made, O_TRUNC then its t (walked), O_APPEND
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", P + b"/src/main.rs", "s")])
    st.ev("o", [("flags", 2 | 4, "d"), ("mode", 0o100644, "o"), ("path", P + b"/target/new.o", "s")])
    st.ev("o", [("flags", 2 | 8, "d"), ("mode", 0o100644, "o"), ("path", P + b"/Cargo.lock", "s")])
    st.ev("t", [("path", P + b"/Cargo.lock", "s")])
    st.ev("o", [("flags", 2 | 32, "d"), ("mode", 0o100644, "o"), ("path", P + b"/build.log", "s")])
    # names: a folder (its mode as made), a symlink and its text, a fifo, a delete, a rename that replaced,
    # a NOREPLACE rename, a folder's rename (DIRS 1), an exchange of a file with a folder (DIRS 2: the one at
    # TO), a hard link, chmod, chown of the group only, a refused unlink
    st.ev("c", [("mode", 0o40755, "o"), ("path", P + b"/target/release", "s"), ("target", b"", "s")])
    st.ev("c", [("mode", 0o120777, "o"), ("path", P + b"/latest", "s"), ("target", b"target/release", "s")],
          comm=b"ln")
    st.ev("c", [("mode", 0o10644, "o"), ("path", P + b"/fifo", "s"), ("target", b"", "s")], comm=b"mkfifo")
    st.ev("u", [("mode", 0o100644, "o"), ("path", P + b"/target/old.o", "s")], comm=b"rm")
    st.ev("r", [("flags", 0, "u"), ("existed", 1, "u"), ("dirs", 0, "u"), ("from", P + b"/Cargo.lock.tmp", "s"),
                ("to", P + b"/Cargo.lock", "s")])
    st.ev("r", [("flags", 1, "u"), ("existed", 0, "u"), ("dirs", 0, "u"), ("from", P + b"/a.txt", "s"),
                ("to", P + b"/b.txt", "s")], comm=b"mv")
    st.ev("r", [("flags", 1, "u"), ("existed", 0, "u"), ("dirs", 1, "u"), ("from", H + b"/.config", "s"),
                ("to", H + b"/.config.bak", "s")], comm=b"mv")
    st.ev("r", [("flags", 2, "u"), ("existed", 1, "u"), ("dirs", 2, "u"), ("from", P + b"/notes.txt", "s"),
                ("to", P + b"/notes", "s")], comm=b"mv")
    st.ev("l", [("from", P + b"/target/x.rcgu.o", "s"), ("to", P + b"/target/deps/x.rcgu.o", "s")],
          comm=b"rustc")
    st.ev("m", [("mode", 0o100600, "o"), ("path", P + b"/secret.txt", "s")], comm=b"chmod")
    st.ev("w", [("nuid", -1, "d"), ("ngid", 998, "d"), ("path", P + b"/shared.txt", "s")], comm=b"chgrp")
    st.ev("F", [("op", "u", "op"), ("ret", -13, "d"), ("path", P + b"/locked/file", "s")], comm=b"rm")
    st.beat(5_001_500_000)
    # strings the format must carry whole
    st.ev("o", [("flags", 2 | 4, "d"), ("mode", 0o100644, "o"), ("path", P + b"/line\nbreak.txt", "s")],
          comm=b"touch")
    st.ev("o", [("flags", 2 | 4, "d"), ("mode", 0o100644, "o"),
                ("path", P + b'/odd "quote" \\back\\slash name.txt', "s")], comm=b"touch")
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", P + "/über ☄.txt".encode(), "s")],
          comm=b"cat")
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", P + b"/latin1-\xe9.txt", "s")],
          comm=b"cat")
    # a path over 1,023 bytes comes cut at its front, with no marker; a walked one deeper than 64 levels
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", b"roject/vlong/" + b"x" * 1010, "s")],
          comm=b"cat")
    st.ev("u", [("mode", 0o100644, "o"), ("path", b"?" + b"/d" * 64, "s")], comm=b"rm")
    # pseudo files, and a file deleted while open
    st.ev("o", [("flags", 1 | 2, "d"), ("mode", 0o600, "o"), ("path", b"anon_inode:[eventfd]", "s")],
          comm=b"node")
    st.ev("o", [("flags", 1, "d"), ("mode", 0o10600, "o"), ("path", b"pipe:[123456]", "s")], comm=b"rustc")
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", P + b"/gone.txt (deleted)", "s")],
          comm=b"cat")
    # a linker line: 5,600 bytes of arguments, the first 1,020 kept
    long_args = args(b"cc", *[b"-Wl,%s/target/release/deps/lib%04d.rlib" % (P, i) for i in range(120)])
    st.ev("x", [("how", 1, "d"), ("exe", b"/usr/bin/cc", "s"), ("argc", 121, "d"), ("arglen", len(long_args), "u"),
                ("args", long_args[:1020], "x")], pid=4260, comm=b"cc")
    # his sudo: root, login uid his
    st.ev("x", [("how", 1, "d"), ("exe", b"/usr/bin/systemctl", "s"), ("argc", 2, "d"),
                ("arglen", len(args(b"systemctl", b"status")), "u"), ("args", args(b"systemctl", b"status"), "x")],
          pid=4270, uid=0, euid=0, luid=1000, comm=b"systemctl")
    # an exec as execve was given it (HOW 0), and two ends: exit 1 and SIGKILL
    st.ev("x", [("how", 0, "d"), ("exe", b"./target/debug/tiny", "s"), ("argc", 1, "d"),
                ("arglen", 20, "u"), ("args", args(b"./target/debug/tiny"), "x")], pid=4280, comm=b"tiny")
    st.ev("e", [("code", 256, "d")], pid=4280, comm=b"tiny")
    # lines were lost on CPU 3: SEQ jumps by 3
    st.ev("e", [("code", 9, "d")], pid=4243, start=5_010_000_000, ppid=4242, comm=b"cargo", gap=3)
    # another CPU has its own SEQ; an orphan reparented (PPID 1), its login uid unset
    st.ev("e", [("code", 0, "d")], pid=4290, ppid=1, luid=4294967295, cpu=11, comm=b"sleep")
    st.beat(5_002_500_000)
    # the reader stayed while the run ended and the path unit started the next: a new header, SEQ from 1
    st.header("events", boot=9_000_000_000, version=2)
    st.beat(9_000_400_000)
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", P + b"/src/lib.rs", "s")], comm=b"rg")
    st.beat(9_001_400_000)
    st.write("events")


def close():
    st = Stream()
    st.header("close")
    st.beat(5_000_500_000)
    st.ev("C", [("changed", 1, "d"), ("opener", 4242, "u"), ("path", P + b"/build.log", "s")])
    st.ev("C", [("changed", 0, "d"), ("opener", 4242, "u"), ("path", P + b"/touched.txt", "s")], comm=b"touch")
    # closed by a child that inherited the file, and by a kernel worker (another account's process)
    st.ev("C", [("changed", 1, "d"), ("opener", 4242, "u"), ("path", P + b"/.git/index.lock", "s")],
          pid=4300, comm=b"git")
    st.ev("C", [("changed", 1, "d"), ("opener", 4242, "u"), ("path", P + b"/out.bin", "s")],
          pid=88, ppid=2, uid=0, euid=0, luid=4294967295, comm=b"kworker/u40:3")
    st.beat(5_001_500_000)
    st.write("close")


def readdir():
    st = Stream()
    st.header("readdir")
    st.ev("D", [("path", P + b"/src", "s")], comm=b"rg")
    st.ev("D", [("path", P, "s")], comm=b"ls")
    st.beat(5_000_500_000)
    st.write("readdir")


def stat():
    st = Stream()
    st.header("stat")
    st.ev("S", [("mode", 0o100644, "o"), ("path", P + b"/Cargo.toml", "s")])
    st.ev("S", [("mode", 0o40755, "o"), ("path", P + b"/src", "s")])
    st.ev("S", [("mode", 0o120777, "o"), ("path", P + b"/latest", "s")], comm=b"ls")
    st.beat(5_000_500_000)
    st.write("stat")


def wide():
    st = Stream()
    st.header("events", wide=1, version=2)
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", P + b"/src/main.rs", "s")])
    # another account and a system service: only wide mode prints them
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", b"/home/other/notes.txt", "s")],
          pid=5100, uid=1001, euid=1001, luid=1001, comm=b"vim")
    st.ev("x", [("how", 1, "d"), ("exe", b"/usr/lib/systemd/systemd-timesyncd", "s"), ("argc", 1, "d"),
                ("arglen", len(args(b"/usr/lib/systemd/systemd-timesyncd")), "u"),
                ("args", args(b"/usr/lib/systemd/systemd-timesyncd"), "x")],
          pid=600, ppid=1, uid=974, euid=974, luid=4294967295, comm=b"systemd-timesyn")
    st.beat(5_000_500_000)
    st.write("wide")


def bad():
    st = Stream()
    st.raw(b"some other line before any header\n", "skipped")
    # a version 1 run (the watcher before DIRS): its r lines have none
    st.header("events")
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", P + b"/a.txt", "s")])
    st.ev("r", [("flags", 1, "u"), ("existed", 0, "u"), ("from", H + b"/.ssh", "s"), ("to", H + b"/.ssh-old", "s")],
          comm=b"mv")
    st.raw(b"o 3 2 not-a-number\n", "bad")
    st.raw(b"Z 3 3 5000000000 1 1 1 1000 1000 1000 3:zzz\n", "bad")
    st.raw(b"# a comment line, which a reader ignores\n", "comments")
    st.raw(b"WARNING: Unable to attach probe: fexit:vmlinux:vfs_mknod. Skipping.\n", "bad")
    # a header of a version no reader knows: its run is refused, its lines skipped until the next header
    st.header("events", version=3, boot=6_000_000_000)
    st.raw(b"o 0 1 6000000001 1 1 1 1000 1000 1000 2:sh 1 100644 9:/etc/host\n", "skipped")
    st.header("events", boot=7_000_000_000)
    st.ev("o", [("flags", 1, "d"), ("mode", 0o100644, "o"), ("path", P + b"/b.txt", "s")])
    # the stream ends inside a line (a writer that died mid-write): the length says more bytes come
    st.raw(b"o 3 2 7000000002 4242 4900000000 4200 1000 1000 1000 3:cat 1 100644 40:/home/owner/proj", "partial")
    st.write("bad")


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".txt") or f.endswith(".expected.jsonl"):
            os.remove(os.path.join(OUT, f))
    for make in (events, close, readdir, stat, wide, bad):
        make()
    print("make-fixtures.py: wrote", ", ".join(sorted(f for f in os.listdir(OUT) if f.endswith(".txt"))))


if __name__ == "__main__":
    main()
