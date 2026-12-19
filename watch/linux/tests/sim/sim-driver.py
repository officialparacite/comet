#!/usr/bin/env python3
"""sim-driver.py PASTES_DIR [SCENARIO...]: runs comet's Linux install and removal pastes and its launcher as
the owner, with stand-ins (make-sim.py, fake-*), every step and failure path, and prints PASS and FAIL lines.
Run it on a Linux machine (it needs setsid, mkfifo, GNU stat and coreutils' timeout), in a folder of its own:
each scenario gets SIMDIR/runs/NAME. PASTES_DIR holds install.txt and remove.txt (make-paste.sh's output),
comet-watch.in and make-paste.sh (for the hashes of what the install writes).

Root's script runs in a session of its own, as under sudo's pty, and Ctrl-C, Ctrl-\\ and hangups are sent to
its process group, as a terminal does. Every process a scenario starts carries SIM=its folder in its
environment; what is left running afterwards is reported and stopped by pid (never by name)."""
import hashlib
import os
import shutil
import signal
import stat
import subprocess
import sys
import time

SIMDIR = os.path.dirname(os.path.abspath(__file__))
PASTES = os.path.abspath(sys.argv[1])
ONLY = set(sys.argv[2:])
RUNS = os.path.join(SIMDIR, "runs")
UID, GID = os.getuid(), os.getgid()
KINDS = ["events", "close", "readdir", "stat"]
SCRIPTS = ["comet", "comet-close", "comet-readdir", "comet-stat", "comet-wide", "comet-close-wide",
           "comet-readdir-wide", "comet-stat-wide"]
results = []
# Arch's /etc/fuse.conf as fuse3 installs it (user_allow_other off)
ARCH_FUSE = """# The file /etc/fuse.conf allows for the following parameters:
#
# user_allow_other - Using the allow_other mount option works fine as root, but
# in order to have it work as a regular user, you need to set user_allow_other
# in /etc/fuse.conf as well. (This option allows users to use the allow_other
# option.) You need allow_other if you want users other than the owner to access
# a mounted fuse. This option must appear on a line by itself. There is no value,
# just the presence of the option.

#user_allow_other


# mount_max = n - this option sets the maximum number of mounts.
# Currently (2014) it must be typed exactly as shown
# (with a single space before and after the equals sign).

#mount_max = 1000
"""
# a locale whose words GNU stat prints in German (LANGUAGE needs a locale that isn't C; en_US.UTF-8 is the PC's)
DE = {"LANG": "en_US.UTF-8", "LANGUAGE": "de"}


def check(sc, cond, what):
    results.append((sc, bool(cond), what))
    print(f"{'PASS' if cond else 'FAIL'} {sc}: {what}", flush=True)


def new_sim(name):
    sim = os.path.join(RUNS, name)
    shutil.rmtree(sim, ignore_errors=True)
    os.makedirs(os.path.join(sim, "tmp"))
    os.makedirs(os.path.join(sim, "bin"))
    # what a systemd system has already: /etc/systemd/system and /etc/tmpfiles.d
    os.makedirs(os.path.join(sim, "units"))
    os.makedirs(os.path.join(sim, "tmpfiles.d"))
    shutil.copy(os.path.join(SIMDIR, "fake-bpftrace"), os.path.join(sim, "bin", "bpftrace"))
    with open(os.path.join(sim, "cgroup"), "w") as f:
        f.write("0::/user.slice/user-%d.slice/session-9.scope\n" % UID)
    with open(os.path.join(sim, "lockdown"), "w") as f:
        f.write("[none] integrity confidentiality\n")
    # /, /usr and /usr/local as the install's folder check sees them in the sim (make-sim.py), each 755
    os.makedirs(os.path.join(sim, "up", "usr", "local"))
    for d in ("up", "up/usr", "up/usr/local"):
        os.chmod(os.path.join(sim, d), 0o755)
    with open(os.path.join(sim, "fuse.conf"), "w") as f:
        f.write(ARCH_FUSE)
    return sim


def env_for(sim, **kw):
    e = {"PATH": "/usr/bin", "HOME": os.environ["HOME"], "LANG": "C.UTF-8", "SIM": sim, "SIMDIR": SIMDIR,
         "SIMU": str(UID), "SIMG": str(GID), "SUDO_UID": str(UID), "SUDO_GID": str(GID),
         "SIM_BT": os.path.join(sim, "bin", "bpftrace"), "SIM_CGROUP": os.path.join(sim, "cgroup"),
         "SIM_LOCKDOWN": os.path.join(sim, "lockdown")}
    for k, v in kw.items():
        if v is None:
            e.pop(k, None)
        else:
            e[k] = v
    return e


def ours(sim):
    """pids of live processes that carry SIM=sim (this scenario's), but not this driver."""
    key = b"SIM=" + sim.encode() + b"\0"
    pids = []
    for d in os.listdir("/proc"):
        if not d.isdigit() or int(d) == os.getpid():
            continue
        try:
            env = open(f"/proc/{d}/environ", "rb").read()
            st = open(f"/proc/{d}/stat").read()
        except OSError:
            continue
        if key in env + b"\0" and st.rsplit(")", 1)[1].split()[0] != "Z":
            pids.append(int(d))
    return pids


def leftovers(sc, sim):
    left = ours(sim)
    for p in left:
        try:
            os.kill(p, signal.SIGKILL)
        except OSError:
            pass
    check(sc, not left, f"nothing left running ({len(left)} stopped by pid)" if left else "nothing left running")


def text(sim, name):
    try:
        return open(os.path.join(sim, name), errors="replace").read()
    except OSError:
        return ""


def as_from_a_terminal():
    """In each child before it runs: SIGINT, SIGQUIT and SIGHUP at their defaults, as a shell started from a
    terminal has them. A driver started in the background (`cmd &` ignores SIGINT and SIGQUIT, nohup SIGHUP)
    would pass them on ignored, and a non-interactive sh can't trap a signal ignored when it started: Ctrl-C
    would do nothing."""
    for s in (signal.SIGINT, signal.SIGQUIT, signal.SIGHUP):
        signal.signal(s, signal.SIG_DFL)


def run_root(script, sim, env, events=(), limit=90):
    """Root's script in its own session; events: (condition, signal) pairs, each sent to its process group
    once its condition (a function of the output so far) holds. Returns rc, stdout, stderr, seconds."""
    out, err = os.path.join(sim, "out.txt"), os.path.join(sim, "err.txt")
    with open(out, "wb") as fo, open(err, "wb") as fe:
        t0 = time.time()
        p = subprocess.Popen(["/usr/bin/sh", os.path.join(SIMDIR, script)], env=env, stdin=subprocess.DEVNULL,
                             stdout=fo, stderr=fe, start_new_session=True, preexec_fn=as_from_a_terminal)
        pending = list(events)
        while p.poll() is None and time.time() - t0 < limit:
            if pending:
                cond, sig = pending[0]
                if cond(text(sim, "out.txt") + text(sim, "err.txt") + text(sim, "calls.txt")):
                    try:
                        os.killpg(p.pid, sig)
                    except OSError:
                        pass
                    pending.pop(0)
                    continue
            time.sleep(0.05)
        if p.poll() is None:
            os.killpg(p.pid, signal.SIGKILL)
            p.wait()
            rc = "killed after %d s" % limit
        else:
            rc = p.returncode
    return rc, text(sim, "out.txt"), text(sim, "err.txt"), time.time() - t0


def mode(path):
    try:
        st = os.lstat(path)
    except OSError:
        return None
    kind = "dir" if stat.S_ISDIR(st.st_mode) else "fifo" if stat.S_ISFIFO(st.st_mode) else \
        "file" if stat.S_ISREG(st.st_mode) else "link" if stat.S_ISLNK(st.st_mode) else "other"
    return f"{kind} {stat.S_IMODE(st.st_mode):o}"


def sha(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest()


def expected_hashes():
    out = subprocess.run(["bash", os.path.join(PASTES, "make-paste.sh"), "hashes", str(UID), str(GID)],
                         capture_output=True, text=True, check=True).stdout
    return {line.split("  ", 1)[1]: line.split("  ", 1)[0] for line in out.strip().split("\n")}


def sim_path(sim, real):
    for a, b in (("/usr/local/libexec/comet", "/libexec/comet"), ("/etc/systemd/system", "/units"),
                 ("/etc/tmpfiles.d", "/tmpfiles.d")):
        if real.startswith(a):
            return sim + b + real[len(a):]
    raise ValueError(real)


def ctl(sim, what, unit):
    return os.path.exists(os.path.join(sim, "ctl", what, unit))


def nothing_installed(sc, sim):
    check(sc, not os.path.exists(os.path.join(sim, "libexec")), "nothing installed in lib")
    check(sc, not os.listdir(os.path.join(sim, "units")) and not os.listdir(os.path.join(sim, "tmpfiles.d")),
          "no unit file or tmpfiles conf written")
    check(sc, not os.listdir(os.path.join(sim, "tmp")), "root's temp folder removed")
    check(sc, not any(ctl(sim, w, f"comet-watch@{k}.path") for k in KINDS for w in ("enabled", "active")),
          "no path unit enabled or started")


def installed_ok(sc, sim, exp):
    lib = os.path.join(sim, "libexec", "comet")
    check(sc, mode(lib) == "dir 755", f"lib is a folder, 755 ({mode(lib)})")
    bad = [r for r, h in exp.items() if not os.path.exists(sim_path(sim, r)) or sha(sim_path(sim, r)) != h]
    check(sc, not bad, f"all {len(exp)} files as make-paste.sh hashes says" + (f": not {bad}" if bad else ""))
    modes = {r: mode(sim_path(sim, r)) for r in exp}
    check(sc, all(m == "file 644" for m in modes.values()), "every file 644")
    inst = text(sim, "libexec/comet/installed.sha256").strip().split("\n")
    got = sorted(x.split("  ", 1)[0] for x in inst if x)
    check(sc, got == sorted(exp.values()), f"installed.sha256 holds the {len(exp)} hashes")
    run = os.path.join(sim, "run")
    lay = [mode(run) == "dir 755", mode(run + "/user") == "dir 700"]
    lay += [mode(f"{run}/{k}.pipe") == "fifo 600" for k in KINDS]
    lay += [mode(f"{run}/watch-{k}.err") == "file 644" for k in KINDS]
    check(sc, all(lay), "/run/comet: folder 755, four pipes 600, four .err 644, user/ 700")
    check(sc, all(ctl(sim, "enabled", f"comet-watch@{k}.path") and ctl(sim, "active", f"comet-watch@{k}.path")
                  for k in KINDS), "the four path units enabled and started")
    check(sc, not os.listdir(os.path.join(sim, "tmp")), "root's temp folder removed")


def calls(sim):
    return [x for x in text(sim, "calls.txt").split("\n") if x]


def order_ok(sc, sim):
    c = calls(sim)
    try:
        dr = c.index("systemctl daemon-reload")
        idx = [[c.index(f"systemctl {v} comet-watch@{k}.{u}") for v, u in
                (("reset-failed", "path comet-watch@%s.service" % k), ("enable --quiet", "path"),
                 ("restart", "path"), ("try-restart", "service"))] for k in KINDS]
        tmp = c.index(next(x for x in c if x.startswith("systemd-tmpfiles --create")))
        ok = tmp < dr and all(dr < a < b < d < e for a, b, d, e in idx)
    except (ValueError, StopIteration):
        ok = False
    check(sc, ok, "tmpfiles, then daemon-reload, then per kind reset-failed, enable, restart, try-restart")


# ---------------------------------------------------------------- the install paste

def install(name, **kw):
    sim = new_sim(name)
    return sim, env_for(sim, **kw)


def sc_normal(exp):
    sc = "i1 normal"
    sim, env = install("i1")
    rc, out, err, secs = run_root("sim-install.sh", sim, env)
    check(sc, rc == 0, f"exit 0 ({rc}, {secs:.1f} s)")
    check(sc, out.count("loads (0 warnings)") == 8, "all 8 scripts load, 0 warnings each")
    check(sc, "comet: installed." in out and not err.strip(), "says installed, nothing on stderr")
    check(sc, "bpftrace v0.27.0 (sim), kernel" in out, "names bpftrace and the kernel")
    installed_ok(sc, sim, exp)
    order_ok(sc, sim)
    check(sc, out.count("its watcher inactive") == 4, "prints each path unit's state and its watcher's")
    leftovers(sc, sim)
    # again, over the first install (an update): the same files, the running watchers restarted
    sc = "i2 again"
    os.makedirs(os.path.join(sim, "ctl", "active"), exist_ok=True)
    open(os.path.join(sim, "ctl", "active", "comet-watch@close.service"), "w").close()
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 0 and "comet: installed." in out, f"exit 0 and installed ({rc})")
    installed_ok(sc, sim, exp)
    check(sc, text(sim, "restarted.txt").split() == ["comet-watch@close.service"],
          "the running watcher (close) restarted with the new files, no other")
    leftovers(sc, sim)


def sc_bad_uid():
    for i, (u, g) in enumerate([("", "1000"), ("0", "0"), ("abc", "1000"), ("01000", "1000"), (str(UID), "1x"),
                                (None, None)]):
        sc = f"i3.{i + 1} SUDO_UID={u!r} SUDO_GID={g!r}"
        sim, env = install(f"i3-{i}", SUDO_UID=u, SUDO_GID=g)
        rc, out, err, _ = run_root("sim-install.sh", sim, env)
        check(sc, rc == 1 and "SUDO_UID and SUDO_GID name no account of yours" in err, f"refused ({rc})")
        check(sc, "FAILED" not in err and not os.path.exists(os.path.join(sim, "calls.txt")),
              "before anything: no trap message, no call")
        nothing_installed(sc, sim)


def sc_cgroup():
    for i, cg in enumerate([f"0::/user.slice/user-{UID}.slice/user@{UID}.service/app.slice/app-term.scope\n", ""]):
        sc = f"i4.{i + 1} cgroup {cg.strip() or 'empty'}"
        sim, env = install(f"i4-{i}")
        open(os.path.join(sim, "cgroup"), "w").write(cg)
        rc, out, err, _ = run_root("sim-install.sh", sim, env)
        check(sc, rc == 1 and "runs under your user manager" in err and "ssh -t" in err, f"refused ({rc})")
        nothing_installed(sc, sim)


def sc_dry():
    sc = "i5 a script does not load"
    sim, env = install("i5", SIM_DRYFAIL="comet-stat.bt")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1, f"exit 1 ({rc})")
    check(sc, "comet-stat.bt does not load (exit 1), so nothing is installed" in err and "ERROR: sim" in err,
          "names the script and what bpftrace said")
    check(sc, "FAILED at checking that each script loads" in err and "this run started no watcher unit" in err,
          "the last line says where and that no unit started")
    nothing_installed(sc, sim)
    leftovers(sc, sim)

    sc = "i6 a dry-run hangs"
    sim, env = install("i6", SIM_DRYHANG="comet-close.bt", SIM_DT="2", SIM_DK="1")
    rc, out, err, secs = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1 and "comet-close.bt does not load (exit 124: it ran over 120 s)" in err,
          f"stopped by its timeout, exit 124 ({rc}, {secs:.1f} s)")
    nothing_installed(sc, sim)
    leftovers(sc, sim)

    sc = "i7 Ctrl-C during a dry-run"
    sim, env = install("i7", SIM_DRYHANG="comet-readdir.bt")
    rc, out, err, secs = run_root("sim-install.sh", sim, env,
                                  [(lambda t: "comet-close.bt loads" in t, signal.SIGINT)])
    check(sc, rc == 1 and secs < 10, f"ends at once ({rc}, {secs:.1f} s)")
    check(sc, "FAILED at checking that each script loads" in err, "the last line says where")
    nothing_installed(sc, sim)
    leftovers(sc, sim)

    sc = "i15 a script loads with a warning"
    sim, env = install("i15", SIM_DRYWARN="comet.bt")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 0 and "comet: comet.bt loads (1 warnings)" in out, f"installs and counts it ({rc})")
    leftovers(sc, sim)


def sc_pacman():
    sc = "i9.1 bpftrace from pacman"
    sim, env = install("i9-1")
    env["SIM_BT"] = os.path.join(sim, "bin", "bpftrace-from-pacman")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    c = calls(sim)
    check(sc, rc == 0 and "comet: installed." in out, f"installs ({rc})")
    check(sc, c[:2] == ["pacman -Sp --needed --noconfirm --print-format %n bpftrace",
                        "pacman -S --needed --noconfirm --noprogressbar bpftrace"], "asks pacman first, then installs")
    leftovers(sc, sim)

    sc = "i9.2 pacman would upgrade more"
    sim, env = install("i9-2", SIM_SP="bpftrace llvm-libs")
    env["SIM_BT"] = os.path.join(sim, "bin", "bpftrace-from-pacman")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1 and "pacman would also install or upgrade other packages" in err, f"refused ({rc})")
    check(sc, not any(x.startswith("pacman -S ") for x in calls(sim)), "pacman -S never ran")
    nothing_installed(sc, sim)

    sc = "i9.3 no bpftrace and no pacman"
    sim, env = install("i9-3")
    env["SIM_BT"] = os.path.join(sim, "bin", "bpftrace-none")
    env["SIM_PACMAN"] = os.path.join(sim, "bin", "pacman-none")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1 and "install bpftrace 0.27 or later with your package manager" in err, f"refused ({rc})")
    nothing_installed(sc, sim)

    sc = "i9.4 pacman fails"
    sim, env = install("i9-4", SIM_PACMAN_FAIL="1")
    env["SIM_BT"] = os.path.join(sim, "bin", "bpftrace-from-pacman")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1 and "FAILED at installing bpftrace (pacman)" in err, f"stops there ({rc})")
    nothing_installed(sc, sim)


def sc_system():
    sc = "i13.1 locked down"
    sim, env = install("i13-1")
    open(os.path.join(sim, "lockdown"), "w").write("none integrity [confidentiality]\n")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1 and "locked down (confidentiality)" in err, f"refused ({rc})")
    nothing_installed(sc, sim)

    sc = "i13.2 no BTF"
    sim, env = install("i13-2", SIM_BTF="/nonexistent/vmlinux")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1 and "needs a kernel built with BTF" in err, f"refused ({rc})")
    nothing_installed(sc, sim)

    sc = "i12 tmpfiles makes a pipe wrong"
    sim, env = install("i12", SIM_TMPFILES_BAD="close.pipe:644")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1 and f"close.pipe is not as it should be (fifo {UID} {GID} 644)" in err, f"refused ({rc})")
    check(sc, "this run started no watcher unit (the units of an earlier install are as they were)" in err and not any(
        ctl(sim, "enabled", f"comet-watch@{k}.path") for k in KINDS), "before any unit")
    leftovers(sc, sim)


def disarmed(sc, sim, kinds):
    check(sc, not any(ctl(sim, w, f"comet-watch@{k}.path") for k in kinds for w in ("enabled", "active")),
          f"the path units it started ({' '.join(kinds)}) disabled and stopped")
    check(sc, all(f"systemctl stop comet-watch@{k}.service" in calls(sim) for k in kinds),
          "and their watchers stopped")


def sc_units():
    sc = "i10 systemctl fails after some units started"
    sim, env = install("i10", SIM_CTL_FAIL="restart:comet-watch@readdir.path")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1 and "FAILED at starting the path units (systemctl)" in err and
          "the watcher units it started are stopped and disabled" in err, f"stops and says so ({rc})")
    disarmed(sc, sim, ["events", "close", "readdir"])
    check(sc, not any(x.endswith("comet-watch@stat.path") for x in calls(sim)), "never touched stat")
    leftovers(sc, sim)

    sc = "i11 a path unit is not active"
    sim, env = install("i11", SIM_CTL_PATHSTATE="failed")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 1 and "comet-watch@events.path is not enabled and active" in err, f"refused ({rc})")
    disarmed(sc, sim, KINDS)
    leftovers(sc, sim)

    sc = "i8 Ctrl-C twice while it stops the units"
    sim, env = install("i8", SIM_CTL_FAIL="restart:comet-watch@stat.path", SIM_CTL_SLOW="1")
    rc, out, err, secs = run_root("sim-install.sh", sim, env, [
        (lambda t: "stopping the watcher units this run started" in t, signal.SIGINT),
        (lambda t: "disable --now comet-watch@close.path" in t, signal.SIGINT),
        (lambda t: "disable --now comet-watch@readdir.path" in t, signal.SIGQUIT)])
    check(sc, rc == 1, f"exit 1 ({rc}, {secs:.1f} s)")
    disarmed(sc, sim, KINDS)
    check(sc, "FAILED at starting the path units" in err, "the last line still comes")
    leftovers(sc, sim)

    sc = "i14 hangup while it starts the units"
    sim, env = install("i14", SIM_CTL_SLOW="0.5", SIM_CTL_SLOWSTART="0.5")
    rc, out, err, _ = run_root("sim-install.sh", sim, env, [
        (lambda t: "restart comet-watch@close.path" in t, signal.SIGHUP)])
    check(sc, rc == 1 and "FAILED at starting the path units" in err, f"stops ({rc})")
    disarmed(sc, sim, [k for k in KINDS if f"systemctl enable --quiet comet-watch@{k}.path" in calls(sim)])
    leftovers(sc, sim)

    sc = "i19 a path unit it can't disable, a watcher that won't stop"
    sim, env = install("i19", SIM_CTL_FAIL="restart:comet-watch@stat.path disable:comet-watch@close.path",
                       SIM_CTL_STUCK="comet-watch@events.service")
    os.makedirs(os.path.join(sim, "ctl", "active"))
    open(os.path.join(sim, "ctl", "active", "comet-watch@events.service"), "w").close()
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    last = (err.strip().split("\n") or [""])[-1]
    check(sc, rc == 1 and last == "comet: FAILED at starting the path units (systemctl) (exit 1): still enabled or "
          "running, or systemd did not say: comet-watch@events.service comet-watch@close.path(enabled) "
          "comet-watch@close.path; run it again, or the removal paste", f"names what is left ({rc}: {last[:160]})")
    check(sc, "stopped and disabled" not in err, "never says they are stopped and disabled")
    leftovers(sc, sim)

    sc = "i20 systemd gives no answer when asked what is left"
    sim, env = install("i20", SIM_CTL_FAIL="restart:comet-watch@close.path",
                       SIM_CTL_SILENT="is-active:comet-watch@events.path is-enabled:comet-watch@close.path")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    last = (err.strip().split("\n") or [""])[-1]
    check(sc, rc == 1 and last.endswith("did not say: comet-watch@events.path(unknown) comet-watch@close.path(unknown);"
                                        " run it again, or the removal paste"), f"says it doesn't know ({rc}: {last[-120:]})")
    leftovers(sc, sim)

    sc = "i10b the last line when every unit it started is stopped and disabled"
    sim, env = install("i10b", SIM_CTL_FAIL="restart:comet-watch@close.path")
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    last = (err.strip().split("\n") or [""])[-1]
    check(sc, rc == 1 and last == "comet: FAILED at starting the path units (systemctl) (exit 1): the watcher units it "
          "started are stopped and disabled (systemd says so), any others are as they were; run it again",
          f"says so ({rc}: {last[:120]})")
    check(sc, sum(1 for x in calls(sim) if x.startswith("systemctl is-")) == 6,
          "after asking systemd: is-enabled and two is-active for each of the two kinds it started")
    leftovers(sc, sim)


def lib_empty(sc, sim):
    lib = os.path.join(sim, "libexec", "comet")
    check(sc, os.path.isdir(lib) and not os.listdir(lib), "lib made, but no file in it")
    check(sc, not os.listdir(os.path.join(sim, "units")) and not os.listdir(os.path.join(sim, "tmpfiles.d")),
          "no unit file or tmpfiles conf written")
    check(sc, not os.listdir(os.path.join(sim, "tmp")), "root's temp folder removed")
    check(sc, not any(ctl(sim, w, f"comet-watch@{k}.path") for k in KINDS for w in ("enabled", "active")),
          "no path unit enabled or started")


def sc_folders(exp):
    def up(sim, *p):
        return os.path.join(sim, "up", *p)

    def link_usr(sim):
        os.rename(up(sim, "usr"), up(sim, "usr-real"))
        os.symlink(up(sim, "usr-real"), up(sim, "usr"))

    def libexec_757(sim):
        os.makedirs(os.path.join(sim, "libexec"))
        os.chmod(os.path.join(sim, "libexec"), 0o757)

    for i, (label, prep, kw, words) in enumerate([
            ("/usr/local writable by its group", lambda sim: os.chmod(up(sim, "usr", "local"), 0o775), {},
             "/up/usr/local is not a folder only root can change (directory %d 775)" % UID),
            ("/usr/local/libexec writable by others", libexec_757, {},
             "/libexec is not a folder only root can change (directory %d 757)" % UID),
            ("folders of another account", None, {"SIMU": str(UID + 1)},
             "/up is not a folder only root can change (directory %d 755)" % UID),
            ("/usr a link", link_usr, {}, "/up/usr is not a folder only root can change (symbolic link %d 777)" % UID)]):
        sc = f"i16.{i + 1} {label}"
        sim, env = install(f"i16-{i}", **kw)
        if prep:
            prep(sim)
        rc, out, err, _ = run_root("sim-install.sh", sim, env)
        check(sc, rc == 1 and (sim + words) in err and "and root would run comet from it: give it to root" in err,
              f"refused, says which and why ({rc}: {err.strip()[:150]})")
        check(sc, "FAILED at installing the files" in err and "this run started no watcher unit" in err,
              "the last line says where, no unit started")
        lib_empty(sc, sim)
        leftovers(sc, sim)

    sc = "i16.5 setgid and sticky folders, no group or other write"
    sim, env = install("i16-5")
    os.chmod(up(sim, "usr"), 0o2755)
    os.chmod(up(sim, "usr", "local"), 0o1755)
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 0 and "comet: installed." in out, f"installs ({rc}: {err.strip()[:150]})")
    installed_ok(sc, sim, exp)
    leftovers(sc, sim)


def sc_fuse():
    for i, (label, conf, refuse) in enumerate([
            ("user_allow_other on", "user_allow_other\n", True),
            ("on, with spaces and a comment", "mount_max = 1000\n  user_allow_other  # for sshfs\n", True),
            ("off, as Arch installs it", ARCH_FUSE, False),
            ("no /etc/fuse.conf", None, False)]):
        sc = f"i17.{i + 1} fuse.conf: {label}"
        sim, env = install(f"i17-{i}")
        if conf is None:
            os.remove(os.path.join(sim, "fuse.conf"))
        else:
            open(os.path.join(sim, "fuse.conf"), "w").write(conf)
        rc, out, err, _ = run_root("sim-install.sh", sim, env)
        if refuse:
            check(sc, rc == 1 and "turns on user_allow_other, which lets a program of yours mount a FUSE file system "
                  "on %s/run/user that can hang systemd (PID 1)" % sim in err and "turn it off" in err,
                  f"refused, says why and how to go on ({rc})")
            check(sc, "FAILED at checking this computer" in err, "the last line says where")
            nothing_installed(sc, sim)
        else:
            check(sc, rc == 0 and "comet: installed." in out, f"installs ({rc}: {err.strip()[:150]})")
        leftovers(sc, sim)


def sc_locale(exp):
    sc = "i18 a German locale"
    said = subprocess.run(["/usr/bin/stat", "-c", "%F", "/"], env={"PATH": "/usr/bin", **DE}, capture_output=True,
                          text=True).stdout.strip()
    check(sc, said not in ("directory", ""), f"GNU stat translates its words in it here ({said})")
    sim, env = install("i18", **DE)
    rc, out, err, _ = run_root("sim-install.sh", sim, env)
    check(sc, rc == 0 and "comet: installed." in out, f"installs ({rc}: {err.strip()[:150]})")
    installed_ok(sc, sim, exp)
    leftovers(sc, sim)

    sc = "l11 the launcher in a German locale"
    sim = new_sim("l11")
    layout(sim)
    read_run(sc, sim, "events", "comet.bt", 0, **DE)
    leftovers(sc, sim)


# ---------------------------------------------------------------- the removal paste

def sc_remove(exp):
    sc = "r1 remove an install"
    sim, env = install("r1")
    rc0, *_ = run_root("sim-install.sh", sim, env)
    os.makedirs(os.path.join(sim, "ctl", "active"), exist_ok=True)
    open(os.path.join(sim, "ctl", "active", "comet-watch@events.service"), "w").close()
    open(os.path.join(sim, "calls.txt"), "w").close()
    rc, out, err, _ = run_root("sim-remove.sh", sim, env)
    check(sc, rc0 == 0 and rc == 0 and "comet: the watcher is removed" in out, f"exit 0 and says so ({rc0}, {rc})")
    left = [p for p in ("units/comet-watch@.path", "units/comet-watch@.service", "tmpfiles.d/comet.conf", "run",
                        "libexec/comet", "libexec") if os.path.lexists(os.path.join(sim, p))]
    left += [p for p in ("units", "tmpfiles.d") if not os.path.isdir(os.path.join(sim, p))]
    check(sc, not left, "units, tmpfiles conf, /run/comet, lib and its empty parent gone" +
          (f": left {left}" if left else ""))
    check(sc, not os.listdir(os.path.join(sim, "ctl", "enabled")) and not os.listdir(os.path.join(sim, "ctl", "active")),
          "every unit disabled and stopped")
    c = calls(sim)
    try:
        last_dis = max(c.index(f"systemctl disable --quiet comet-watch@{k}.path") for k in KINDS)
        path_stops = [c.index(f"systemctl stop comet-watch@{k}.path") for k in KINDS]
        svc_stop = c.index("systemctl stop comet-watch@events.service")
        ok = last_dis < min(path_stops) and max(path_stops) < svc_stop < c.index("systemctl daemon-reload")
        ok = ok and not any(f"systemctl stop comet-watch@{k}.service" in c for k in ("close", "readdir", "stat"))
    except ValueError:
        ok = False
    check(sc, ok, "disables the path units, stops them, then the running watcher (only it), then daemon-reload")
    check(sc, not os.path.exists(os.path.join(sim, "units", "paths.target.wants", "comet-watch@events.path")),
          "no paths.target.wants link left")
    leftovers(sc, sim)

    sc = "r2 remove with nothing installed"
    rc, out, err, _ = run_root("sim-remove.sh", sim, env)
    check(sc, rc == 0 and "comet: the watcher is removed" in out, f"exit 0 again ({rc})")
    check(sc, calls(sim)[-2:] == ["systemctl daemon-reload", "systemctl reset-failed comet-watch@*"],
          "only daemon-reload and reset-failed")

    sc = "r3 a watcher that won't stop"
    sim, env = install("r3")
    run_root("sim-install.sh", sim, env)
    os.makedirs(os.path.join(sim, "ctl", "active"), exist_ok=True)
    open(os.path.join(sim, "ctl", "active", "comet-watch@close.service"), "w").close()
    env["SIM_CTL_STUCK"] = "comet-watch@close.service"
    rc, out, err, _ = run_root("sim-remove.sh", sim, env)
    check(sc, rc == 1 and "comet-watch@close.service is still active" in err and
          "FAILED at stopping the path units, then the watchers" in err,
          f"stops and names it ({rc})")
    check(sc, os.path.exists(os.path.join(sim, "units", "comet-watch@.service")) and
          os.path.exists(os.path.join(sim, "libexec", "comet", "comet.bt")), "its files stay (run it again)")
    leftovers(sc, sim)

    sc = "r4 Ctrl-C during the removal, then again"
    sim, env = install("r4")
    run_root("sim-install.sh", sim, env)
    env["SIM_CTL_SLOW"] = "1"
    rc, out, err, secs = run_root("sim-remove.sh", sim, env, [
        (lambda t: "systemctl stop comet-watch@close.path" in t, signal.SIGINT)])
    check(sc, rc == 1 and "FAILED at stopping the path units, then the watchers" in err, f"stops ({rc}, {secs:.1f} s)")
    env.pop("SIM_CTL_SLOW")
    rc, out, err, _ = run_root("sim-remove.sh", sim, env)
    check(sc, rc == 0 and not os.path.exists(os.path.join(sim, "run")), f"the second run removes it all ({rc})")
    leftovers(sc, sim)

    sc = "r6 units still running after their files went (a removal cut short)"
    sim, env = install("r6")
    run_root("sim-install.sh", sim, env)
    for f in ("comet-watch@.path", "comet-watch@.service"):
        os.remove(os.path.join(sim, "units", f))
    rc, out, err, _ = run_root("sim-remove.sh", sim, env)
    check(sc, rc == 0 and "comet: the watcher is removed" in out, f"exit 0 ({rc})")
    check(sc, not os.listdir(os.path.join(sim, "ctl", "active")), "stops the path units by their state anyway")
    check(sc, not os.listdir(os.path.join(sim, "units", "paths.target.wants")), "and removes their wants links")

    sc = "r5 removal refuses a desktop terminal"
    sim, env = install("r5")
    run_root("sim-install.sh", sim, env)
    open(os.path.join(sim, "cgroup"), "w").write(f"0::/user.slice/user-{UID}.slice/user@{UID}.service/app.slice/x.scope\n")
    rc, out, err, _ = run_root("sim-remove.sh", sim, env)
    check(sc, rc == 1 and "runs under your user manager" in err and os.path.exists(os.path.join(sim, "run")),
          f"refused, nothing removed ({rc})")


# ---------------------------------------------------------------- the launcher

def layout(sim):
    run = os.path.join(sim, "run")
    os.makedirs(os.path.join(run, "user"))
    os.chmod(run, 0o755)
    os.chmod(os.path.join(run, "user"), 0o700)
    for k in KINDS:
        os.mkfifo(os.path.join(run, f"{k}.pipe"), 0o600)
    os.makedirs(os.path.join(sim, "libexec", "comet"))
    return run


def launch(sim, kind, **kw):
    env = env_for(sim, SIM_UID=str(UID), SIM_GID=str(GID), **kw)
    err = open(os.path.join(sim, "watch.err"), "wb")
    return subprocess.Popen(["/usr/bin/sh", os.path.join(SIMDIR, "sim-launcher.sh"), kind], env=env,
                            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=err,
                            preexec_fn=as_from_a_terminal)


def refused(sc, sim, kind, rc_want, words):
    p = launch(sim, kind)
    try:
        rc = p.wait(10)
    except subprocess.TimeoutExpired:
        p.kill()
        rc = "hung"
    e = text(sim, "watch.err")
    check(sc, rc == rc_want and words in e, f"exit {rc_want} and says {words!r} ({rc}: {e.strip()[:150]})")


def read_run(sc, sim, kind, script, wide, **kw):
    p = launch(sim, kind, **kw)
    time.sleep(1.0)
    check(sc, p.poll() is None and not os.path.exists(os.path.join(sim, "bpftrace.pid")),
          "waits in open() for a reader, bpftrace not started")
    # nonblocking, so a launcher that refused (no writer ever comes) can't hang the sim
    fd = os.open(os.path.join(sim, "run", f"{kind}.pipe"), os.O_RDONLY | os.O_NONBLOCK)
    data, t0 = b"", time.time()
    while data.count(b"\n") < 4 and time.time() - t0 < 5:
        try:
            chunk = os.read(fd, 4096)
        except BlockingIOError:
            chunk = b""
        if chunk:
            data += chunk
        else:
            time.sleep(0.02)
    lines = data.decode(errors="replace").split("\n") + ["", "", ""]
    check(sc, lines[0] == "__BPFTRACE_NOTIFY_PROBES_ATTACHED", "bpftrace has __BPFTRACE_NOTIFY_PROBES_ATTACHED")
    check(sc, lines[1].startswith(f"# comet 1 kind={kind} uid={UID} wide={wide} "), f"header: {lines[1][:60]}")
    check(sc, lines[2].startswith("# h "), "then heartbeats")
    pid_script = text(sim, "bpftrace.pid").split()
    check(sc, pid_script[1:] == [os.path.join(sim, "libexec", "comet", script)] and int(pid_script[0]) == p.pid,
          f"runs {script} as the same pid (exec)")
    os.close(fd)
    t1 = time.time()
    try:
        rc = p.wait(5)
    except subprocess.TimeoutExpired:
        p.kill()
        rc = "still running"
    check(sc, rc == -signal.SIGPIPE, f"the reader closes: it dies of SIGPIPE ({rc}) in {time.time() - t1:.1f} s")
    check(sc, not text(sim, "watch.err").strip(), "nothing on stderr")


def sc_launcher():
    sim = new_sim("l1")
    layout(sim)
    refused("l1 an unknown kind", sim, "others", 2, "no such kind: others")
    refused("l1b no kind", sim, "", 2, "no such kind")

    sim = new_sim("l2")
    os.chmod(layout(sim), 0o775)
    refused("l2 /run/comet with mode 775", sim, "events", 1, "is not the folder of root with mode 755 (it is: directory")

    sim = new_sim("l3")
    run = layout(sim)
    os.remove(os.path.join(run, "close.pipe"))
    refused("l3 no pipe", sim, "close", 1, "close.pipe is not a pipe of uid")
    check("l3 no pipe", not os.path.lexists(os.path.join(run, "close.pipe")), "makes no file in its place")

    sim = new_sim("l4")
    run = layout(sim)
    os.remove(os.path.join(run, "stat.pipe"))
    open(os.path.join(run, "stat.pipe"), "w").close()
    refused("l4 a plain file for a pipe", sim, "stat", 1, "(it is: regular empty file")
    check("l4 a plain file for a pipe", os.path.getsize(os.path.join(run, "stat.pipe")) == 0, "writes nothing into it")

    sim = new_sim("l5")
    run = layout(sim)
    os.chmod(os.path.join(run, "events.pipe"), 0o644)
    refused("l5 a pipe with mode 644", sim, "events", 1, "with mode 600 (it is: fifo")

    for name, kind, script in (("l6 events", "events", "comet.bt"), ("l9 readdir", "readdir", "comet-readdir.bt"),
                               ("l9 stat", "stat", "comet-stat.bt")):
        sim = new_sim(name.split()[0] + "-" + kind)
        layout(sim)
        read_run(name, sim, kind, script, 0)
        leftovers(name, sim)

    sim = new_sim("l7")
    run = layout(sim)
    open(os.path.join(run, "user", "want-others"), "w").close()
    read_run("l7 wide: want-others is a file", sim, "close", "comet-close-wide.bt", 1)

    sim = new_sim("l8")
    run = layout(sim)
    open(os.path.join(sim, "elsewhere"), "w").close()
    os.symlink(os.path.join(sim, "elsewhere"), os.path.join(run, "user", "want-others"))
    read_run("l8 a link named want-others", sim, "events", "comet.bt", 0)

    sim = new_sim("l8b")
    run = layout(sim)
    os.mkdir(os.path.join(run, "user", "want-others"))
    read_run("l8b a folder named want-others", sim, "events", "comet.bt", 0)

    sc = "l10 stopped while it waits for a reader"
    sim = new_sim("l10")
    layout(sim)
    p = launch(sim, "events")
    time.sleep(0.5)
    p.send_signal(signal.SIGINT)
    try:
        rc = p.wait(5)
    except subprocess.TimeoutExpired:
        p.kill()
        rc = "hung"
    check(sc, rc == -signal.SIGINT, f"SIGINT (systemctl stop) ends it at once ({rc})")
    leftovers(sc, sim)


def main():
    os.makedirs(RUNS, exist_ok=True)
    exp = expected_hashes()
    groups = {"normal": lambda: sc_normal(exp), "uid": sc_bad_uid, "cgroup": sc_cgroup, "dry": sc_dry,
              "pacman": sc_pacman, "system": sc_system, "units": sc_units, "folders": lambda: sc_folders(exp),
              "fuse": sc_fuse, "locale": lambda: sc_locale(exp), "remove": lambda: sc_remove(exp),
              "launcher": sc_launcher}
    for g, f in groups.items():
        if not ONLY or g in ONLY:
            f()
    bad = [r for r in results if not r[1]]
    print(f"sim-driver.py: {len(results) - len(bad)} PASS, {len(bad)} FAIL")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
