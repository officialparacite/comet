#!/usr/bin/env bash
# The launch agent's check: run it once watch/mac/install-engine.sh has
# installed the agent (and the watcher's jobs are installed), from a terminal
# in Herdr. Through the agent's own serve (the installed copy, run by launchd,
# answering on ~/.local/state/comet/sock) it prints:
#   - the agent as launchd has it (`launchctl print`: state, runs, last exit
#     code, spawn type);
#   - doctor's counts, and the names of the checks that aren't ok;
#   - the time from a file written in a temp folder of this terminal's space
#     to the first picture that shows it, for AGENT_CHECK_WRITES writes (5).
# Counts and times only: no path, no space name. It removes its temp folder
# (the space stays open in comet for 25 s after, as a monitor that closed).
#   tests/agent-check.sh
#     AGENT_CHECK_WRITES      how many writes to time (5)
#     COMET_LAUNCHCTL, COMET_HC, COMET_HERDR_APP   as comet-core takes them (the script's own tests)
set -euo pipefail
bin=$HOME/.local/bin/comet-core
launchctl=${COMET_LAUNCHCTL:-/bin/launchctl}
writes=${AGENT_CHECK_WRITES:-5}
say() { echo "agent-check: $*" >&2; }

[ -x "$bin" ] || { say "comet-core isn't installed: watch/mac/install-engine.sh"; exit 1; }
[ -n "${HC_TERMINAL_ID:-}" ] || { say "run it from a terminal in Herdr (HC_TERMINAL_ID isn't set)"; exit 1; }
hc=${COMET_HC:-$(command -v hc || echo "$HOME/.local/bin/hc")}

# launchd's view of the agent.
agent=$("$launchctl" print "gui/$(id -u)/comet.engine" 2> /dev/null | sed -n \
  -e 's/^[[:space:]]\(state = .*\)/\1/p' -e 's/^[[:space:]]\(runs = .*\)/\1/p' \
  -e 's/^[[:space:]]\(last exit code = .*\)/\1/p' -e 's/^[[:space:]]\(last terminating signal = .*\)/\1/p' \
  -e 's/^[[:space:]]\(spawn type = .*\)/\1/p' | paste -sd ';' - | sed 's/;/, /g') || true
echo "agent: ${agent:-not loaded}"
case $agent in
  *"state = running"*) ;;
  *)
    echo "FAIL: the agent isn't running (watch/mac/install-engine.sh says why)"
    exit 1
    ;;
esac

# doctor, as the agent's serve answers it.
"$bin" doctor 2> /dev/null | python3 -c '
import json, sys
c = json.load(sys.stdin)["checks"]
skipped = [x["name"] for x in c if x.get("skipped")]
bad = [x["name"] for x in c if not x["ok"] and not x.get("skipped")]
print(f"doctor: {len(c) - len(bad) - len(skipped)} of {len(c)} ok, {len(skipped)} skipped" + ("; not ok: " + ", ".join(bad) if bad else ""))' ||
  echo "doctor: no answer"

# This terminal's space, and the folder the engine watches for it (the
# picture's space.folder: the one Herdr names the space after, not
# herdr-app ls's `folder`, which is where the space was made).
space=$("$hc" get "$HC_TERMINAL_ID" --json | python3 -c 'import json, sys; print(json.load(sys.stdin)["labels"]["herdr.space"])') ||
  { say "hc get didn't say this terminal's space"; exit 1; }
folder=$("$bin" next --space "$space" --wait 20 2> /dev/null | python3 -c '
import json, sys
p = json.load(sys.stdin)
print(p["space"]["folder"] if p.get("kind") == "picture" else "")') || true
[ -n "$folder" ] && [ -d "$folder" ] || { say "comet-core next didn't give this space's folder"; exit 1; }
tmp=$(mktemp -d "$folder/comet-agent-check.XXXXXX")
trap 'rm -rf "$tmp"' EXIT

set +e
AGENT_BIN=$bin AGENT_SPACE=$space AGENT_TMP=$tmp AGENT_FOLDER=$folder AGENT_WRITES=$writes python3 - << 'EOF'
import json, os, statistics, subprocess, sys, time

bin_, space, tmp, folder = os.environ["AGENT_BIN"], os.environ["AGENT_SPACE"], os.environ["AGENT_TMP"], os.environ["AGENT_FOLDER"]
writes = int(os.environ["AGENT_WRITES"])
# How the picture spells the temp folder: from the space's folder.
rel = os.path.relpath(os.path.realpath(tmp), os.path.realpath(folder))

def next_(after, wait):
    args = [bin_, "next", "--space", space, "--wait", str(wait), "--unfold", rel] + (["--after", str(after)] if after is not None else [])
    r = subprocess.run(args, capture_output=True, text=True)
    try:
        return json.loads(r.stdout)
    except ValueError:
        return {"kind": "error", "code": "bad_answer", "message": "not one JSON line"}

started = time.monotonic()
pic = next_(None, 10)
if pic.get("kind") != "picture":
    print(f"FAIL the first picture: {pic.get('code')}: {pic.get('message')}")
    sys.exit(1)
print(f"first picture after {time.monotonic() - started:.2f} s")
seq = pic["seq"]
# Let serve want the watcher and eslogger start before the first write.
time.sleep(1.5)
took = []
for i in range(writes):
    name = f"f{i}.txt"
    t0 = time.time() * 1000
    with open(os.path.join(tmp, name), "w") as f:
        f.write("x\n")
    deadline = time.monotonic() + 10
    shown = None
    while shown is None and time.monotonic() < deadline:
        pic = next_(seq, 2)
        if pic.get("kind") != "picture":
            print(f"FAIL next: {pic.get('code')}: {pic.get('message')}")
            sys.exit(1)
        seq = pic["seq"]
        for b in pic["files"]:
            if b["path"] in (f"{rel}/{name}", rel) and b.get("last", 0) >= t0 - 50:
                shown = time.time() * 1000 - t0
                break
    took.append(shown)
    time.sleep(0.3)
seen = [t for t in took if t is not None]
print(f"writes: {len(seen)} of {writes} writes shown")
if seen:
    print(f"a write to its picture: median {statistics.median(seen):.0f} ms, fastest {min(seen):.0f} ms, slowest {max(seen):.0f} ms")
sys.exit(0 if len(seen) == writes else 1)
EOF
status=$?
set -e
if [ "$status" = 0 ]; then
  echo "PASS: the agent's serve showed every write"
else
  echo "FAIL: see above"
fi
exit "$status"
