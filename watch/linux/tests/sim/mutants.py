#!/usr/bin/env python3
"""mutants.py: planted bugs in the pastes and the launcher, each of which the sim must catch. For each one it
copies watch/linux into a temp folder under this one, plants the bug (one text replacement, which must apply
exactly once), runs run-sim.sh with the scenario group that should see it, and says "caught" when that run
has a FAIL, "MISSED" when it passes. Linux only, as run-sim.sh."""
import os
import shutil
import subprocess
import sys
import tempfile

SIM = os.path.dirname(os.path.abspath(__file__))
LINUX = os.path.dirname(os.path.dirname(SIM))
MUTANTS = [
    ("end() lets a second signal in", "make-paste.sh", "units",
     '  s=$?\n  trap "" INT TERM HUP QUIT\n  set +e\n  [ -z "$dry" ]', '  s=$?\n  set +e\n  [ -z "$dry" ]'),
    ("a script that does not load is installed", "make-paste.sh", "dry",
     '    /usr/bin/grep -m 8 -e ERROR -e error "$t/dry-$f.txt" | /usr/bin/cut -c 1-300 >&2 || :\n    exit 1\n',
     '    /usr/bin/grep -m 8 -e ERROR -e error "$t/dry-$f.txt" | /usr/bin/cut -c 1-300 >&2 || :\n'),
    ("a failure leaves the started path units on", "make-paste.sh", "units",
     '  armed="$armed $k"\n', ''),
    ("the uid check lets 0 through", "make-paste.sh", "uid",
     '"" | *[!0-9]* | 0*)', '"" | *[!0-9]*)'),
    ("the desktop-terminal check is gone", "make-paste.sh", "cgroup",
     'case $cg in "" | *"/user@"*) echo "comet: this shell runs under your user manager (a terminal your desktop started), whose processes could freeze or kill the root part: run it over ssh -t (Terminal.app on the Mac) or at a text console" >&2; exit 1 ;; esac\nlib=/usr/local/libexec/comet units=/etc/systemd/system conf=/etc/tmpfiles.d/comet.conf run=/run/comet bt=',
     'lib=/usr/local/libexec/comet units=/etc/systemd/system conf=/etc/tmpfiles.d/comet.conf run=/run/comet bt='),
    ("pacman may pull in other packages", "make-paste.sh", "pacman",
     'case $need in "" | bpftrace) ;;', 'case $need in *) ;;'),
    ("a pipe with the wrong mode is accepted", "make-paste.sh", "system",
     '  [ "$x" = "fifo $uid $gid 600" ] || { echo "comet: $run/$k.pipe', '  [ -n "$x" ] || { echo "comet: $run/$k.pipe'),
    ("the removal stops only units whose files are there", "make-paste.sh", "remove",
     'for u in path service; do\n  for k in $kinds; do\n    a=$(/usr/bin/systemctl show -p ActiveState --value "comet-watch@$k.$u")\n    case $a in "" | inactive | failed) ;; *) /usr/bin/systemctl stop "comet-watch@$k.$u" ;; esac\n  done\ndone\n',
     ''),
    ("the launcher follows a link named want-others", "comet-watch.in", "launcher",
     '/usr/bin/stat -c %F -- "$run/user/want-others"', '/usr/bin/stat -L -c %F -- "$run/user/want-others"'),
    ("the launcher takes any pipe mode", "comet-watch.in", "launcher",
     'if [ "$f" != "fifo $uid $gid 600" ]; then', 'if [ "${f%% *}" != fifo ]; then'),
    ("the launcher has no ready marker", "comet-watch.in", "launcher",
     'export __BPFTRACE_NOTIFY_PROBES_ATTACHED=1\n', ''),
    # the review of the pastes (LW-A2): the folders above root's files, fuse.conf, the locale, end()'s report
    ("the folder check doesn't stop the install", "make-paste.sh", "folders",
     'then run this again" >&2; exit 1 ;; esac\ndone\n', 'then run this again" >&2 ;; esac\ndone\n'),
    ("the folder check lets group write through", "make-paste.sh", "folders",
     '"directory 0 "[0-7][0145][0145] | "directory 0 "[0-7][0-7][0145][0145])',
     '"directory 0 "[0-7][0-7][0145] | "directory 0 "[0-7][0-7][0-7][0145])'),
    ("the folder check lets others write", "make-paste.sh", "folders",
     '"directory 0 "[0-7][0145][0145] | "directory 0 "[0-7][0-7][0145][0145])',
     '"directory 0 "[0-7][0145][0-7] | "directory 0 "[0-7][0-7][0145][0-7])'),
    ("the folder check takes any owner", "make-paste.sh", "folders",
     '"directory 0 "[0-7][0145][0145] |', '"directory "*" "[0-7][0145][0145] |'),
    ("the folder check skips /usr/local", "make-paste.sh", "folders",
     'for d in / /usr /usr/local /usr/local/libexec "$lib"; do', 'for d in / /usr /usr/local/libexec "$lib"; do'),
    ("the folder check follows a link", "make-paste.sh", "folders",
     'x=$(/usr/bin/stat -c "%F %u %a" -- "$d")', 'x=$(/usr/bin/stat -L -c "%F %u %a" -- "$d")'),
    ("the fuse.conf check is gone", "make-paste.sh", "fuse",
     'if /usr/bin/grep -qs "^[[:space:]]*user_allow_other" /etc/fuse.conf; then', 'if false; then'),
    ("the fuse.conf check takes a # line for on", "make-paste.sh", "fuse",
     '"^[[:space:]]*user_allow_other"', '"user_allow_other"'),
    ("the install keeps the caller's locale", "make-paste.sh", "locale",
     'PATH=/usr/bin\nLC_ALL=C\nexport LC_ALL\numask 022\nuid=', 'PATH=/usr/bin\numask 022\nuid='),
    ("the launcher keeps systemd's locale", "comet-watch.in", "locale",
     'PATH=/usr/bin\nLC_ALL=C\nexport LC_ALL\n', 'PATH=/usr/bin\n'),
    ("end() never says what is left", "make-paste.sh", "units",
     'elif [ -n "$left" ]; then', 'elif false; then'),
    ("end() takes no answer from systemd for stopped", "make-paste.sh", "units",
     '"") left="$left comet-watch@$k.$u(unknown)" ;; ', '"") ;; '),
]


def main():
    caught = 0
    for name, path, group, old, new in MUTANTS:
        tmp = tempfile.mkdtemp(prefix="mutant.", dir=SIM)
        try:
            copy = os.path.join(tmp, "linux")
            shutil.copytree(LINUX, copy, ignore=shutil.ignore_patterns("runs", "mutant.*"))
            f = os.path.join(copy, path)
            text = open(f).read()
            if text.count(old) != 1:
                print(f"BROKEN {name}: the text to change is there {text.count(old)} times")
                continue
            open(f, "w").write(text.replace(old, new))
            r = subprocess.run(["bash", os.path.join(copy, "tests", "sim", "run-sim.sh"), group],
                               capture_output=True, text=True)
            fails = [x for x in r.stdout.split("\n") if x.startswith("FAIL")]
            if fails:
                caught += 1
                print(f"caught {name} ({len(fails)} FAIL, first: {fails[0][5:120]})")
            else:
                print(f"MISSED {name} ({r.stdout.strip().split(chr(10))[-1][:100]} {r.stderr.strip()[:200]})")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    print(f"mutants.py: {caught} of {len(MUTANTS)} caught")
    return 0 if caught == len(MUTANTS) else 1


if __name__ == "__main__":
    sys.exit(main())
