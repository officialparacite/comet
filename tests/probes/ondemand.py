#!/usr/bin/env python3
"""Comet, phase 0 (Mac): does launchd start and stop the watcher on the want file?

    python3 tests/probes/ondemand.py

Needs the comet.pipes, comet.watch and comet.stop jobs installed
(watch/mac/README.md). Runs as you, no sudo (eslogger's CPU time comes from
`hc exec ps`, which runs outside the agent's sandbox), takes about 6 minutes
and leaves the watcher stopped. Checks, each PASS or FAIL with what it saw:
  1. the pipe job's work: /var/run/comet root's (755), events.pipe a pipe
     file that's yours (600), user/ your folder (700); nothing running
  2. reader first: open the pipe, make the want file, and events arrive
  3. how soon a file made here shows up in the stream
  4. at rest for 20 s: events and bytes a second, and eslogger's CPU
  5. a want file renewed every 20 s keeps eslogger running past two minutes
  6. stop: remove the want file and close the pipe: eslogger ends within
     seconds and launchd doesn't start it again (15 s)
  7. want file first, no reader: what launchd does meanwhile; events once a
     reader opens; then stop
  8. comet-core dying (its reader gone, the want file no longer renewed):
     eslogger ends and the want file goes within about two minutes
  9. afterwards: still a pipe, never a plain file; what eslogger said on stderr
"""
import os
import select
import stat as S
import subprocess
import tempfile
import time
import uuid

D = "/var/run/comet"
PIPE = f"{D}/events.pipe"
WANT = f"{D}/user/want"
results = []


def check(name, ok, said):
    ok = bool(ok)
    results.append(ok)
    print(f"{'PASS' if ok else 'FAIL'} {name}: {said}", flush=True)


def job():
    """launchd's word on comet.watch: (state, pid, runs)."""
    out = subprocess.run(["launchctl", "print", "system/comet.watch"], capture_output=True, text=True).stdout
    state = pid = runs = None
    for line in out.splitlines():
        s = line.strip()
        if s.startswith("state = ") and state is None:
            state = s[8:]
        elif s.startswith("pid = "):
            pid = int(s[6:])
        elif s.startswith("runs = "):
            runs = int(s[7:])
    return state, pid, runs


def esloggers():
    out = subprocess.run(["pgrep", "-f", "^/usr/bin/eslogger"], capture_output=True, text=True).stdout
    return [int(x) for x in out.split()]


def cpu(pid):
    """A process's CPU seconds so far (ps through Herdr's core: the agent's
    sandbox refuses ps)."""
    out = subprocess.run(["hc", "exec", "--", "/bin/ps", "-o", "time=", "-p", str(pid)], capture_output=True, text=True).stdout.strip()
    if not out:
        return None
    secs = 0.0
    for part in out.replace("-", ":").split(":"):
        secs = secs * 60 + float(part)
    return secs


def wait_for(fn, timeout, step=0.1):
    t0 = time.monotonic()
    while time.monotonic() - t0 < timeout:
        v = fn()
        if v:
            return v, time.monotonic() - t0
        time.sleep(step)
    return None, timeout


class Reader:
    """The pipe's reading end, opened at once (no writer needed), lines kept."""

    def __init__(self):
        self.fd = os.open(PIPE, os.O_RDONLY | os.O_NONBLOCK)
        self.buf, self.lines, self.bytes, self.got = b"", 0, 0, False

    def pump(self, seconds, look=None):
        """Reads for up to SECONDS; returns the arrival time of the first line
        holding LOOK (bytes), if given and seen."""
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            r, _, _ = select.select([self.fd], [], [], 0.05)
            if not r:
                continue
            try:
                chunk = os.read(self.fd, 1 << 20)
            except BlockingIOError:
                continue
            if not chunk:            # no writer (yet, or any more)
                time.sleep(0.05)
                continue
            now = time.monotonic()
            self.got = True
            self.bytes += len(chunk)
            self.buf += chunk
            *whole, self.buf = self.buf.split(b"\n")
            self.lines += len(whole)
            if look and any(look in w for w in whole):
                return now
        return None

    def first(self, timeout):
        t = time.monotonic()
        while not self.got and time.monotonic() - t < timeout:
            self.pump(0.2)
        return time.monotonic() - t

    def close(self):
        os.close(self.fd)


def stopped(timeout):
    return wait_for(lambda: not esloggers(), timeout)


def stat_of(path):
    try:
        st = os.lstat(path)
        return st.st_uid, oct(S.S_IMODE(st.st_mode)), "pipe" if S.S_ISFIFO(st.st_mode) else "folder" if S.S_ISDIR(st.st_mode) else "file"
    except FileNotFoundError:
        return None


def want():
    with open(WANT, "w"):
        pass


def main():
    me = os.getuid()
    if os.path.exists(WANT):
        os.remove(WANT)
    stopped(10)
    d, p, u = stat_of(D), stat_of(PIPE), stat_of(f"{D}/user")
    check("the pipe job's work", d == (0, "0o755", "folder") and p == (me, "0o600", "pipe") and u == (me, "0o700", "folder")
          and not esloggers(), f"{D} {d}, events.pipe {p}, user/ {u}; eslogger {esloggers()}, launchd {job()}")

    # 2. reader first
    r = Reader()
    want()
    lag = r.first(15)
    check("reader first: events arrive", r.got, f"first bytes {lag:.2f} s after the want file; eslogger {esloggers()}, launchd {job()}")

    # 3. a file made here, until its event arrives
    lags = []
    for _ in range(5):
        name = f"comet-ondemand-{uuid.uuid4().hex}"
        path = os.path.join(tempfile.gettempdir(), name)
        t = time.monotonic()
        with open(path, "w") as fh:
            fh.write("x")
        seen = r.pump(5, name.encode())
        os.remove(path)
        lags.append(None if seen is None else seen - t)
    check("a file made here shows up", all(x is not None for x in lags),
          "ms: " + ", ".join("-" if x is None else f"{x * 1000:.0f}" for x in lags))

    # 4. at rest
    pids = esloggers()
    c0 = cpu(pids[0]) if pids else None
    l0, b0, t = r.lines, r.bytes, time.monotonic()
    r.pump(20)
    dt = time.monotonic() - t
    c1 = cpu(pids[0]) if pids else None
    used = f"{(c1 - c0) / dt * 100:.1f}% of one core" if c0 is not None and c1 is not None else "CPU unknown"
    n = r.lines - l0
    check("at rest", n > 0, f"{n / dt:.0f} events/s, {(r.bytes - b0) / dt / 1e6:.2f} MB/s, "
          f"{(r.bytes - b0) / max(1, n):.0f} bytes an event; eslogger {used}")

    # 5. renewed: still running after two minutes
    c0, l0, t = cpu(pids[0]) if pids else None, r.lines, time.monotonic()
    while time.monotonic() - t < 130:
        r.pump(20)
        os.utime(WANT)
    dt = time.monotonic() - t
    c1 = cpu(pids[0]) if pids else None
    used = f"{(c1 - c0) / dt * 100:.1f}% of one core" if c0 is not None and c1 is not None else "CPU unknown"
    check("a renewed want file keeps it running", esloggers() == pids and os.path.exists(WANT),
          f"after {dt:.0f} s: eslogger {esloggers()} (was {pids}); {(r.lines - l0) / dt:.0f} events/s; eslogger {used}")

    # 6. stop
    os.remove(WANT)
    r.close()
    _, took = stopped(10)
    gone = not esloggers()
    time.sleep(15)
    check("stop: eslogger ends and stays ended", gone and not esloggers(),
          f"ended {took:.2f} s after the want file went; 15 s later: eslogger {esloggers()}, launchd {job()}")

    # 7. want file first, no reader
    want()
    time.sleep(3)
    before = (esloggers(), job())
    r = Reader()
    lag = r.first(15)
    os.remove(WANT)
    r.close()
    _, took = stopped(10)
    check("want file first: events once a reader opens", r.got and not esloggers(),
          f"before a reader, at 3 s: eslogger {before[0]}, launchd {before[1]}; first bytes {lag:.2f} s after the reader opened; "
          f"stopped in {took:.2f} s")
    time.sleep(5)

    # 8. comet-core dies: the reader goes, the want file stays, unrenewed
    r = Reader()
    want()
    r.first(15)
    r.close()
    t = time.monotonic()
    still = esloggers()
    _, took = wait_for(lambda: not esloggers() and not os.path.exists(WANT), 200, 1)
    check("comet-core dying: eslogger ends, the want file goes", not esloggers() and not os.path.exists(WANT),
          f"just after: eslogger {still}; ended {took:.0f} s after the reader died; want file there {os.path.exists(WANT)}; launchd {job()}")

    # 9. afterwards
    try:
        err = open(f"{D}/watch.err", errors="replace").read().strip().splitlines()
    except OSError as e:
        err = [f"(can't read: {e})"]
    check("still a pipe, nothing on stderr", stat_of(PIPE) == (me, "0o600", "pipe") and not err,
          f"events.pipe {stat_of(PIPE)}; watch.err {len(err)} lines {err[:2]}")

    print(f"\n{results.count(True)} of {len(results)} passed")


if __name__ == "__main__":
    try:
        main()
    finally:
        if os.path.exists(WANT):
            os.remove(WANT)
