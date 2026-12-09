#!/usr/bin/env bash
# Phase 2's live check (DESIGN.md §12): comet-core serve on the watcher's real
# pipes, watching the Herdr space the calling terminal is in, while a real
# cargo test runs in a temp copy of a small project. Run it from a Kiro
# terminal in Herdr, once the watcher's jobs are installed
# (watch/mac/README.md) and comet-core's release build is there:
#   tests/live-check.sh [--exact]
#     --exact          exact changes on too (the close watcher)
#     LIVE_PROJECT     a git checkout to copy and test (default ~/Repos/rift)
#     LIVE_TIMEOUT     seconds the cargo test may take (default 600)
#     COMET_RUN, COMET_HC   as comet-core takes them (the script's own tests)
# It prints only counts, circle names and timings: no path, no space name.
# Its serve has a state and a settings folder of its own (temp, comet's
# defaults), so the owner's settings stay as they are. At the end it stops
# serve, checks that the want files went and the watcher's lines stopped,
# and removes the temp folder: nothing is saved. It refuses to run beside
# another serve (one reader a pipe) or a want file someone else made.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bin=$here/../core/target/release/comet-core
project=${LIVE_PROJECT:-$HOME/Repos/rift}
timeout=${LIVE_TIMEOUT:-600}
exact=0
for a in "$@"; do
  case $a in
    --exact) exact=1 ;;
    *) echo "usage: tests/live-check.sh [--exact]" >&2; exit 2 ;;
  esac
done
run=${COMET_RUN:-/var/run/comet}
export COMET_RUN=$run
say() { echo "live-check: $*" >&2; }

[ -x "$bin" ] || { say "no release build: (cd core && cargo build --release) first"; exit 1; }
[ -p "$run/events.pipe" ] && [ -d "$run/user" ] || { say "the watcher's jobs aren't installed (watch/mac/README.md)"; exit 1; }
[ "$exact" = 0 ] || [ -p "$run/close.pipe" ] || { say "--exact: the close watcher isn't installed"; exit 1; }
[ -n "${HC_TERMINAL_ID:-}" ] || { say "run it from a terminal in Herdr (HC_TERMINAL_ID isn't set)"; exit 1; }
[ -d "$project/.git" ] || { say "LIVE_PROJECT isn't a git checkout"; exit 1; }
hc=${COMET_HC:-$(command -v hc || echo "$HOME/.local/bin/hc")}
space=$("$hc" get "$HC_TERMINAL_ID" --json | python3 -c 'import json, sys; print(json.load(sys.stdin)["labels"]["herdr.space"])') ||
  { say "hc get didn't say this terminal's space"; exit 1; }
# The launch agent's serve answers on the real socket (doctor only asks how it is).
checks=$("$bin" doctor --quick 2> /dev/null || true)
engine=$(python3 -c 'import json, sys; print([c["ok"] for c in json.loads(sys.argv[1])["checks"] if c["name"] == "engine"][0])' "$checks" 2> /dev/null || echo unknown)
if [ "$engine" != False ]; then
  say "comet-core serve may be running already (doctor's engine check: $engine): stop it first (launchctl bootout gui/$(id -u)/comet.engine; watch/mac/install-engine.sh starts the agent again after)"
  exit 1
fi
for w in "$run"/user/want*; do
  [ -e "$w" ] || continue
  say "a want file is there already (another reader of the pipes?): not running beside it"
  exit 1
done

work=$(mktemp -d "${TMPDIR:-/tmp}/comet-live.XXXXXX")
work=$(cd "$work" && pwd -P)
serve_pid=
cleanup() {
  if [ -n "$serve_pid" ]; then
    kill -TERM "$serve_pid" 2> /dev/null || true
    wait "$serve_pid" 2> /dev/null || true
  fi
  rm -f "$run/user/want" "$run/user/want-close"
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

# The project's copy, its crates fetched before anything is watched.
git clone -q "$project" "$work/project"
(cd "$work/project" && cargo fetch -q)
mkdir -m 700 "$work/state" "$work/config"
export COMET_STATE=$work/state COMET_CONFIG=$work/config
[ "$exact" = 0 ] || "$bin" settings kind close on > /dev/null

"$bin" serve 2> "$work/serve.err" &
serve_pid=$!
for _ in $(seq 1 100); do
  [ -S "$work/state/sock" ] && break
  kill -0 "$serve_pid" 2> /dev/null || { say "serve ended at once: $(head -c 300 "$work/serve.err")"; exit 1; }
  sleep 0.1
done
# It reads the pipes only with their lock: another serve holding it (one
# with a state folder of its own) would leave this one seeing nothing.
lock=
for _ in $(seq 1 50); do
  lock=$(printf '{"op":"status"}\n' | /usr/bin/nc -U -w 2 "$work/state/sock" 2> /dev/null | python3 -c 'import json, sys; print(json.load(sys.stdin).get("pipe_lock"))' 2> /dev/null) || lock=
  [ "$lock" = held ] && break
  sleep 0.1
done
[ "$lock" = held ] || { say "serve can't read the watcher's pipes (pipe_lock: ${lock:-unknown}): another comet-core serve reads them; stop it first"; exit 1; }

# Polls the pictures while the cargo test runs: a line a second, then a
# summary. Its exit code is 0 when cargo's circle showed in this terminal's
# family.
set +e
LIVE_BIN=$bin LIVE_SPACE=$space LIVE_TERMINAL=$HC_TERMINAL_ID LIVE_COPY=$work/project LIVE_TIMEOUT=$timeout LIVE_RUN=$run python3 - <<'EOF'
import json, os, signal, statistics, subprocess, sys, time

bin_, space, term, run = os.environ["LIVE_BIN"], os.environ["LIVE_SPACE"], os.environ["LIVE_TERMINAL"], os.environ["LIVE_RUN"]
t0 = time.monotonic()

def next_(after, wait):
    args = [bin_, "next", "--space", space, "--wait", str(wait)] + (["--after", str(after)] if after is not None else [])
    start = time.monotonic()
    r = subprocess.run(args, capture_output=True, text=True)
    try:
        return json.loads(r.stdout), time.monotonic() - start
    except ValueError:
        return {"kind": "error", "code": "bad_answer", "message": "not one JSON line"}, 0.0

def name(c):
    return c["name"] + (f" ×{c['count']}" if c.get("count", 1) > 1 else "")

# The first picture: serve lists the space's folder, then wants the watcher.
pic, took = next_(None, 30)
if pic.get("kind") != "picture":
    print(f"FAIL the first picture: {pic.get('code')}: {pic.get('message')}")
    sys.exit(1)
print(f"first picture after {took:.2f} s ({len(pic['files'])} boxes listed)")
time.sleep(1.5)
print("want file: " + ("there" if os.path.exists(os.path.join(run, "user", "want")) else "MISSING"))

env = dict(os.environ, CARGO_BUILD_JOBS=os.environ.get("CARGO_BUILD_JOBS", "3"))
cargo_wall_ms = time.time() * 1000
cargo_start = time.monotonic()
cargo = subprocess.Popen(["cargo", "test", "-q"], cwd=os.environ["LIVE_COPY"], env=env,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
deadline = cargo_start + float(os.environ["LIVE_TIMEOUT"])
seq, pictures, lags = pic["seq"], 0, []
most, first_cargo, agent = {}, None, None
peak_running, last_print, missed, alerts, ended_at = 0, 0.0, 0, 0, None
try:
    while True:
        now = time.monotonic()
        if ended_at is None and cargo.poll() is not None:
            ended_at = now
        if ended_at is not None and now - ended_at > 3:
            break
        if now > deadline:
            print(f"cargo test still running after {os.environ['LIVE_TIMEOUT']} s: stopped")
            break
        pic, _ = next_(seq, 2)
        if pic.get("kind") != "picture":
            print(f"FAIL next: {pic.get('code')}: {pic.get('message')}")
            sys.exit(1)
        if pic["seq"] == seq:
            continue
        seq, pictures = pic["seq"], pictures + 1
        procs = pic["procs"]
        running = [c for c in procs if c.get("running")]
        peak_running = max(peak_running, len(running))
        for c in procs:
            most[c["name"]] = max(most.get(c["name"], 0), c.get("count", 1))
            mine = c.get("terminal") == term and not c.get("outside")
            if c["name"] == "cargo" and mine and c.get("started", 0) >= cargo_wall_ms - 1000 and first_cargo is None:
                first_cargo, agent = time.monotonic() - cargo_start, c.get("agent")
        # How old the newest touch a picture shows is when it comes: the
        # watcher, the pipe, the 50 ms hold and the tenth-of-a-second slot.
        touched = [b["last"] for b in pic["files"] + pic["outside"] if "last" in b]
        if touched and pic["at"] - max(touched) < 2000:
            lags.append(pic["at"] - max(touched))
        missed, alerts = pic.get("missed", 0), len(pic.get("alerts", []))
        if time.monotonic() - last_print >= 1:
            last_print = time.monotonic()
            inside = sum(1 for f in pic["files"] if f.get("did"))
            out_files = sum(f.get("count", 1) for f in pic["outside"])
            shown = ", ".join(name(c) for c in running[:8]) + (" …" if len(running) > 8 else "")
            print(f"{time.monotonic() - t0:6.1f} s  seq {seq:5}  circles {len(procs):3}, running {len(running):3}: {shown or '-'}"
                  f"  | inside {inside} touched | outside {len(pic['outside'])} boxes, {out_files} files | missed {missed}")
finally:
    if cargo.poll() is None:
        os.killpg(cargo.pid, signal.SIGTERM)
        cargo.wait()
cargo_secs = (ended_at or time.monotonic()) - cargo_start

print()
print(f"pictures: {pictures} new ones in {cargo_secs:.1f} s of cargo test (exit {cargo.returncode})")
if lags:
    print(f"a picture's newest touch was {statistics.median(lags):.0f} ms old when it came (median), {max(lags):.0f} ms at most")
print("cargo's circle: " + (f"in a picture {first_cargo:.2f} s after it started, agent {agent}" if first_cargo is not None
                            else "NEVER in this terminal's family"))
print("circles seen: " + ", ".join(sorted(f"{n} (up to ×{m})" if m > 1 else n for n, m in most.items())))
print(f"running at once: up to {peak_running}; alerts: {alerts}; events the watcher dropped: {missed}")
sys.exit(0 if first_cargo is not None else 1)
EOF
status=$?
set -e

# doctor beside this serve (its state folder): which checks pass.
"$bin" doctor 2> /dev/null | python3 -c '
import json, sys
c = json.load(sys.stdin)["checks"]
bad = [x["name"] for x in c if not x["ok"]]
print(f"doctor: {len(c) - len(bad)} of {len(c)} ok" + ("; not ok: " + ", ".join(bad) if bad else ""))' || echo "doctor: no answer"

# serve lets the watchers go: its want files go, and eslogger's lines stop
# (comet.stop ends it). The pipes are read a while to see them stop.
kill -TERM "$serve_pid"
wait "$serve_pid" 2> /dev/null || true
serve_pid=
left=0
for w in "$run"/user/want*; do [ -e "$w" ] && left=$((left + 1)); done
echo "want files left after serve stopped: $left"
pipes=("$run/events.pipe")
[ "$exact" = 0 ] || pipes+=("$run/close.pipe")
python3 - "${pipes[@]}" <<'EOF'
import os, select, sys, time
for pipe in sys.argv[1:]:
    fd = os.open(pipe, os.O_RDWR | os.O_NONBLOCK)
    t0 = time.monotonic()
    last = None
    while time.monotonic() - t0 < 20:
        r, _, _ = select.select([fd], [], [], 0.2)
        if r:
            try:
                if os.read(fd, 1 << 16):
                    last = time.monotonic()
            except BlockingIOError:
                pass
        if time.monotonic() - (last or t0) >= 2:
            break
    else:
        print(f"{os.path.basename(pipe)}: lines still came 20 s after serve let it go (comet.stop didn't end its watcher)")
        os.close(fd)
        continue
    print(f"{os.path.basename(pipe)}: " + (f"the last line came {last - t0:.1f} s after serve let it go" if last else "no line after serve let it go"))
    os.close(fd)
EOF
if [ "$status" = 0 ] && [ "$left" = 0 ]; then
  echo "PASS: a live picture showed the cargo test in this terminal's family"
else
  echo "FAIL: see above"
  status=1
fi
exit "$status"
