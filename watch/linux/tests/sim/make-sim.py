#!/usr/bin/env python3
"""make-sim.py INSTALL_PASTE REMOVE_PASTE LAUNCHER_IN OUTDIR: the two pastes and the launcher of comet's Linux
watcher, made to run as the owner with stand-ins, to check their own logic (not bpftrace, not systemd, not
root). Writes OUTDIR/sim-install.sh and OUTDIR/sim-remove.sh (each paste's root script) and
OUTDIR/sim-launcher.sh (the launcher filled with SIM_UID and SIM_GID).

Only the root script's own lines change; the files it writes (the heredocs) stay byte for byte, so what the
sim installs can be checked against `make-paste.sh hashes`:
- the folders root writes go under $SIM (lib $SIM/libexec/comet, units $SIM/units, the tmpfiles conf
  $SIM/tmpfiles.d/comet.conf, /run/comet $SIM/run, root's temp folder $SIM/tmp);
- systemctl, systemd-tmpfiles, pacman and bpftrace are the stand-ins beside this script (fake-*); install
  runs without -o root -g root; root's uid and gid in the stat checks are the owner's ($SIMU, $SIMG);
- /proc/self/cgroup, /sys/kernel/btf/vmlinux and /sys/kernel/security/lockdown can be swapped for files
  (SIM_CGROUP, SIM_BTF, SIM_LOCKDOWN), /etc/fuse.conf is $SIM/fuse.conf (or SIM_FUSE); the dry-runs' timeout
  is SIM_DK and SIM_DT (5 and 120);
- the folders above root's files that the install checks (/ /usr /usr/local /usr/local/libexec, then lib) are
  $SIM/up, $SIM/up/usr, $SIM/up/usr/local and $SIM/libexec, word by word, so a folder dropped from the list
  is dropped in the sim too; "root" in their check is the owner ($SIMU).
Each substitution must apply at least once, so a change in the paste that drops one fails here."""
import re
import sys

install, remove, launcher_in, out = sys.argv[1:5]


def root_of(paste):
    a = paste.index("/usr/bin/sh -c '") + len("/usr/bin/sh -c '")
    b = paste.rindex("' comet-")
    return paste[a:b]


UP = {"/": "$SIM/up", "/usr": "$SIM/up/usr", "/usr/local": "$SIM/up/usr/local", "/usr/local/libexec": "$SIM/libexec"}


def folders(m):
    return "for d in " + " ".join(UP.get(w, w) for w in m.group(1).split()) + "; do"


def sub(text, rep):
    """Substitutions outside the heredocs only; the heredocs are kept as they are. An old that is a compiled
    pattern is replaced by its function (re.sub, line by line)."""
    lines = text.split("\n")
    parts, cur, inside = [], [], False
    for line in lines:
        if not inside:
            cur.append(line)
            if line.endswith('<< "EOF_COMET"'):
                parts.append(("code", "\n".join(cur)))
                cur, inside = [], True
        else:
            if line == "EOF_COMET":
                parts.append(("doc", "\n".join(cur)))
                cur, inside = [line], False
            else:
                cur.append(line)
    parts.append(("code", "\n".join(cur)))
    used = {old: 0 for old, _ in rep}
    res = []
    for kind, t in parts:
        if kind == "code":
            for old, new in rep:
                if isinstance(old, re.Pattern):
                    t, n = old.subn(new, t)
                    used[old] += n
                else:
                    used[old] += t.count(old)
                    t = t.replace(old, new)
        res.append(t)
    for old, n in used.items():
        assert n >= 1, f"no {old!r} in the paste"
    return "\n".join(res)


common = [
    ("/proc/self/cgroup", "${SIM_CGROUP:-/proc/self/cgroup}"),
    ("/usr/bin/systemctl ", "$SIMDIR/fake-systemctl "),
]
inst = sub(root_of(open(install).read()), [
    ("lib=/usr/local/libexec/comet units=/etc/systemd/system conf=/etc/tmpfiles.d/comet.conf run=/run/comet bt=/usr/bin/bpftrace",
     "lib=$SIM/libexec/comet units=$SIM/units conf=$SIM/tmpfiles.d/comet.conf run=$SIM/run bt=${SIM_BT:-$SIM/bin/bpftrace}"),
    ("for x in /usr/bin/systemctl /usr/bin/systemd-tmpfiles ", "for x in $SIMDIR/fake-systemctl $SIMDIR/fake-tmpfiles "),
    ("/usr/bin/systemd-tmpfiles --create", "$SIMDIR/fake-tmpfiles --create"),
    ("[ -r /sys/kernel/btf/vmlinux ]", "[ -r ${SIM_BTF:-/sys/kernel/btf/vmlinux} ]"),
    ("/usr/bin/cat /sys/kernel/security/lockdown", "/usr/bin/cat ${SIM_LOCKDOWN:-/sys/kernel/security/lockdown}"),
    ("/etc/fuse.conf", "${SIM_FUSE:-$SIM/fuse.conf}"),
    ("[ -x /usr/bin/pacman ]", "[ -x ${SIM_PACMAN:-$SIMDIR/fake-pacman} ]"),
    ("/usr/bin/pacman -Sp ", "$SIMDIR/fake-pacman -Sp "),
    ("/usr/bin/pacman -S --needed", "$SIMDIR/fake-pacman -S --needed"),
    ("/usr/bin/mktemp -d /run/comet-install.XXXXXXXX", "/usr/bin/mktemp -d $SIM/tmp/comet-install.XXXXXXXX"),
    ("/usr/bin/install -d -o root -g root -m 755 ", "/usr/bin/install -d -m 755 "),
    ("/usr/bin/install -o root -g root ", "/usr/bin/install "),
    ("/usr/bin/timeout -k 5 120 ", "/usr/bin/timeout -k ${SIM_DK:-5} ${SIM_DT:-120} "),
    ('"directory 0 0 755"', '"directory $SIMU $SIMG 755"'),
    ('"regular file 0 0 644" | "regular empty file 0 0 644"', '"regular file $SIMU $SIMG 644" | "regular empty file $SIMU $SIMG 644"'),
    (re.compile(r"^for d in (.*); do$", re.M), folders),
    ('"directory 0 "', '"directory $SIMU "'),
] + common)
rem = sub(root_of(open(remove).read()), [
    ("lib=/usr/local/libexec/comet units=/etc/systemd/system conf=/etc/tmpfiles.d/comet.conf run=/run/comet",
     "lib=$SIM/libexec/comet units=$SIM/units conf=$SIM/tmpfiles.d/comet.conf run=$SIM/run"),
    ("[ -d /usr/local/libexec ]", "[ -d $SIM/libexec ]"),
    ("--ignore-fail-on-non-empty /usr/local/libexec", "--ignore-fail-on-non-empty $SIM/libexec"),
] + common)
lines = [x for x in open(launcher_in).read().split("\n") if not x.startswith("#")]
lau = "\n".join(lines).replace("@UID@", "${SIM_UID}").replace("@GID@", "${SIM_GID}")
for old, new in [("lib=/usr/local/libexec/comet run=/run/comet", "lib=$SIM/libexec/comet run=$SIM/run"),
                 ('"directory 0 0 755"', '"directory $SIMU $SIMG 755"'),
                 ("exec /usr/bin/bpftrace ", "exec $SIMDIR/fake-bpftrace ")]:
    assert lau.count(old) == 1, old
    lau = lau.replace(old, new)
head = 'SIMDIR=$(cd "$(dirname "$0")" && pwd)\n'
for name, text in (("sim-install.sh", inst), ("sim-remove.sh", rem), ("sim-launcher.sh", lau)):
    with open(f"{out}/{name}", "w") as f:
        f.write(head + text + "\n")
print("make-sim.py: wrote sim-install.sh, sim-remove.sh, sim-launcher.sh")
