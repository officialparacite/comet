# comet's watcher on the Mac

Apple's eslogger (`/usr/bin/eslogger`, part of macOS), run by launchd as root
only while comet needs it, and comet's engine, run as you. Seven root jobs:

- `comet.pipes` runs at boot. It makes `/var/run/comet` (root's, 755) and in
  it, in this order, a pipe for each watcher whose job is installed
  (`events.pipe`, `close.pipe`, `write.pipe`, `readdir.pipe`, `stat.pipe`:
  pipe files, yours, 600) and `user/` (your folder, 700). comet-core takes a
  kind's pipe being there to mean its watcher is installed.
- `comet.watch` runs eslogger with the default kinds of events, its output
  going into `events.pipe`, while `/var/run/comet/user/want` exists.
- `comet.watch.close`, `comet.watch.write`, `comet.watch.readdir` and
  `comet.watch.stat` each run another eslogger with one kind alone, into its
  own pipe, while its want file (`user/want-close`, `want-write`,
  `want-readdir`, `want-stat`) exists: exact changes (whether a file opened
  for writing was really changed), every write, folder listings, and file
  details. Each is off until you switch it on in comet's settings
  (`comet-core settings kind KIND on`); closes alone are over half of all the
  events the Mac makes.
- `comet.stop` ends a watcher once its want file is gone, or once comet-core
  stopped renewing it for over a minute (it then removes it). launchd runs it
  whenever `user/` changes, and once a minute.

And one launch agent, yours: `comet.engine` runs `~/.local/bin/comet-core
serve` from login on, as you, and starts it again if it dies.

comet-core opens its end of a pipe, then makes the want file, when a monitor
is open or a space is watched all the time (and that kind is switched on),
and touches the file every 20 s while it wants the watcher. To stop eslogger,
it removes the file. If comet-core dies, the file stops being renewed and
eslogger ends within about two minutes. `/var/run` empties at every boot, the
want files with it; comet-core makes them again after you log in.

Why it's built so (phase 0, Dec 8 2026):
- eslogger must be the job's own program: macOS gives Endpoint Security only
  to a job whose program has Full Disk Access. Started from a `/bin/sh`
  script, eslogger was refused ("responsible process needs TCC Full Disk
  Access authorization").
- The want files live in `user/`, which `comet.pipes` makes after the pipes,
  so a pipe is always there before its eslogger can start. When the want
  file lived in your home, eslogger once started before the pipe was made,
  launchd made a plain file in its place, and eslogger wrote into it with
  nothing to stop it.
- eslogger doesn't end when its pipe's reader goes: it ignores the failed
  writes and carries on, and launchd never stops a running job when its
  PathState changes. Hence `comet.stop`.

Root runs only files root owns: eslogger, and `/bin/sh` with the scripts in
`comet.pipes`' and `comet.stop`'s job files; the job files are copied into
`/Library/LaunchDaemons`. Nothing in your home is run as root. Root owns
`/var/run/comet`, so no program running as you can swap a pipe for a link;
`user/` holds only the want files.

The `.in` files have your uid, gid and home left out; `fill.sh` writes them
in.

## Install, or update an install

eslogger needs Full Disk Access (System Settings › Privacy & Security › Full
Disk Access, +, ⌘⇧G, `/usr/bin/eslogger`). Every watcher runs that same
program, so it's needed once.

The root jobs, in one paste (it asks for your password once; on a Mac that
has the jobs already, it loads their new files):

```sh
d=$(mktemp -d) && ~/Desktop/Projects/comet/watch/mac/fill.sh "$d" > /dev/null && cd "$d" && sudo /bin/sh -c '
  install -o root -g wheel -m 644 comet.pipes.plist comet.watch.plist comet.watch.close.plist comet.watch.write.plist comet.watch.readdir.plist comet.watch.stat.plist comet.stop.plist /Library/LaunchDaemons/
  for j in comet.watch comet.watch.close comet.watch.write comet.watch.readdir comet.watch.stat comet.stop comet.pipes; do
    launchctl bootout system/$j 2>/dev/null
    launchctl bootstrap system /Library/LaunchDaemons/$j.plist || { sleep 2; launchctl bootstrap system /Library/LaunchDaemons/$j.plist; }
  done'; cd - > /dev/null; rm -rf "$d"
```

The engine, no sudo (build it first: `cd ~/Desktop/Projects/comet/core &&
cargo build --release`):

```sh
~/Desktop/Projects/comet/watch/mac/install-engine.sh
```

It links `~/.local/bin/comet-core` to the release build and loads the agent.
Run it again after a change to the agent's file. Then `comet-core doctor`
checks every piece: the jobs, the pipes and `user/` with their owners and
modes, events arriving (Full Disk Access), Herdr, the socket's folder, the
agent and the link.

## Remove

```sh
~/Desktop/Projects/comet/watch/mac/install-engine.sh --remove
sudo /bin/sh -c 'for j in comet.stop comet.watch comet.watch.close comet.watch.write comet.watch.readdir comet.watch.stat comet.pipes; do launchctl bootout system/$j 2>/dev/null; rm -f /Library/LaunchDaemons/$j.plist; done; rm -rf /var/run/comet'
```

Phase 0's checks of all this (no sudo): `python3 tests/probes/ondemand.py` (starting and stopping),
`python3 tests/probes/cost.py` (what each watcher costs; each stops alone).
