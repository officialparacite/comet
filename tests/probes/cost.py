#!/usr/bin/env python3
"""Comet, phase 0 (Mac): what each watcher costs, and that each stops alone.

    python3 tests/probes/cost.py

Needs comet.pipes, comet.watch, comet.watch.close and comet.stop installed
(watch/mac/README.md). Runs as you, no sudo; about 3 minutes. Each check PASS
or FAIL with what it saw:
  1. both pipes there; nothing running
  2. the main watcher alone at rest for 60 s: events a second, and its CPU;
     a chmod made here comes through; no close events in it
  3. with "exact changes" too, 60 s: each watcher's events a second and CPU
  4. the close watcher stops alone (its want file removed), within seconds
  5. the main one stops (its want file removed), within seconds; neither
     starts again
"""
import json
import os
import subprocess
import sys
import tempfile
import time
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ondemand import D, check, cpu, results, stat_of, wait_for  # noqa: E402

import select  # noqa: E402

PIPES = {"main": f"{D}/events.pipe", "close": f"{D}/close.pipe"}
WANTS = {"main": f"{D}/user/want", "close": f"{D}/user/want-close"}
JOBS = {"main": "comet.watch", "close": "comet.watch.close"}


def pid_of(job):
    out = subprocess.run(["launchctl", "print", f"system/{job}"], capture_output=True, text=True).stdout
    for line in out.splitlines():
        if line.strip().startswith("pid = "):
            return int(line.strip()[6:])
    return None


class Readers:
    """Both pipes' reading ends; lines counted per pipe, by event kind."""

    def __init__(self):
        self.fd = {k: os.open(p, os.O_RDONLY | os.O_NONBLOCK) for k, p in PIPES.items()}
        self.buf = {k: b"" for k in PIPES}
        self.lines = {k: 0 for k in PIPES}
        self.kinds = {k: {} for k in PIPES}
        self.found = set()

    def pump(self, seconds, look=None):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            r, _, _ = select.select(list(self.fd.values()), [], [], 0.05)
            for k, fd in self.fd.items():
                if fd not in r:
                    continue
                try:
                    chunk = os.read(fd, 1 << 20)
                except BlockingIOError:
                    continue
                if not chunk:
                    continue
                self.buf[k] += chunk
                *whole, self.buf[k] = self.buf[k].split(b"\n")
                self.lines[k] += len(whole)
                for w in whole:
                    i = w.find(b'"event":{"')
                    if i >= 0:
                        name = w[i + 10:w.find(b'"', i + 10)].decode()
                        self.kinds[k][name] = self.kinds[k].get(name, 0) + 1
                    if look and look in w:
                        self.found.add((k, w))
            if not r:
                time.sleep(0.01)

    def close(self):
        for fd in self.fd.values():
            os.close(fd)


def measure(r, seconds, which):
    pids = {k: pid_of(JOBS[k]) for k in which}
    c0 = {k: cpu(p) if p else None for k, p in pids.items()}
    l0 = dict(r.lines)
    t = time.monotonic()
    while time.monotonic() - t < seconds:      # the want files renewed as comet-core will (the stop job ends a watcher
        r.pump(min(15, seconds - (time.monotonic() - t)))   # whose want file goes a minute unrenewed)
        for w in WANTS.values():
            if os.path.exists(w):
                os.utime(w)
    dt = time.monotonic() - t
    c1 = {k: cpu(p) if p else None for k, p in pids.items()}
    out = {}
    for k in which:
        pct = (c1[k] - c0[k]) / dt * 100 if c0[k] is not None and c1[k] is not None else None
        out[k] = ((r.lines[k] - l0[k]) / dt, pct, pids[k])
    return out


def main():
    me = os.getuid()
    for w in WANTS.values():
        if os.path.exists(w):
            os.remove(w)
    time.sleep(3)
    pipes = {k: stat_of(p) for k, p in PIPES.items()}
    check("both pipes, nothing running", all(v == (me, "0o600", "pipe") for v in pipes.values())
          and not any(pid_of(j) for j in JOBS.values()), f"{pipes}; pids {[pid_of(j) for j in JOBS.values()]}")

    r = Readers()
    open(WANTS["main"], "w").close()
    wait_for(lambda: pid_of(JOBS["main"]), 10)
    r.pump(3)
    name = f"comet-cost-{uuid.uuid4().hex}"
    path = os.path.join(tempfile.gettempdir(), name)
    open(path, "w").close()
    os.chmod(path, 0o640)
    r.pump(2, name.encode())
    os.remove(path)
    kinds = sorted({next(iter(json.loads(w)["event"])) for k, w in r.found if k == "main"})
    m = measure(r, 60, ["main"])
    ev, pct, pid = m["main"]
    check("the main watcher alone", pct is not None and "setmode" in kinds and "close" not in r.kinds["main"],
          f"{ev:.0f} events/s, {pct:.1f}% of one core (pid {pid}); the chmod'ed file came as {kinds}; "
          f"its events by kind: {dict(sorted(r.kinds['main'].items(), key=lambda kv: -kv[1]))}")

    open(WANTS["close"], "w").close()
    wait_for(lambda: pid_of(JOBS["close"]), 10)
    r.pump(3)
    m = measure(r, 60, ["main", "close"])
    check("with exact changes too", all(m[k][1] is not None for k in m),
          "; ".join(f"{k}: {m[k][0]:.0f} events/s, {m[k][1]:.1f}% of one core" for k in m if m[k][1] is not None))

    os.remove(WANTS["close"])
    t = time.monotonic()
    _, took = wait_for(lambda: not pid_of(JOBS["close"]), 15)
    check("the close watcher stops alone", not pid_of(JOBS["close"]) and pid_of(JOBS["main"]),
          f"ended {took:.1f} s after its want file went; main still {pid_of(JOBS['main'])}")

    os.remove(WANTS["main"])
    _, took = wait_for(lambda: not pid_of(JOBS["main"]), 15)
    r.close()
    time.sleep(10)
    check("the main one stops; neither starts again", not any(pid_of(j) for j in JOBS.values()),
          f"main ended {took:.1f} s after its want file went; 10 s later pids {[pid_of(j) for j in JOBS.values()]}")
    print(f"\n{results.count(True)} of {len(results)} passed")


if __name__ == "__main__":
    try:
        main()
    finally:
        for w in WANTS.values():
            if os.path.exists(w):
                os.remove(w)
