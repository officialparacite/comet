# comet's watcher on the Mac

Apple's eslogger (`/usr/bin/eslogger`, part of macOS), run by launchd as root
only while comet needs it. Four jobs:

- `comet.pipes` runs at boot. It makes `/var/run/comet` (root's, 755) and in
  it, in this order, the pipes `events.pipe` and `close.pipe` (pipe files,
  yours, 600) and `user/` (your folder, 700).
- `comet.watch` runs eslogger with the default kinds of events, its output
  going into `events.pipe`, while `/var/run/comet/user/want` exists.
- `comet.watch.close` runs another eslogger with close events alone ("exact
  changes": whether a file opened for writing was really changed), into
  `close.pipe`, while `user/want-close` exists. Off by default: closes are
  over half of all the events the Mac makes.
- `comet.stop` ends a watcher once its want file is gone, or once comet-core
  stopped renewing it for over a minute (it then removes it). launchd runs it
  whenever `user/` changes, and once a minute.

comet-core opens its end of the pipe, then makes the want file, when a
monitor is open or a space is watched all the time, and touches the file
every 20 s while it wants the watcher. To stop eslogger, it removes the file.
If comet-core dies, the file stops being renewed and eslogger ends within
about two minutes. `/var/run` empties at every boot, the want file with it;
comet-core makes it again after you log in.

Why it's built so (phase 0, Dec 8 2026):
- eslogger must be the job's own program: macOS gives Endpoint Security only
  to a job whose program has Full Disk Access. Started from a `/bin/sh`
  script, eslogger was refused ("responsible process needs TCC Full Disk
  Access authorization").
- The want file lives in `user/`, which `comet.pipes` makes after the pipe,
  so the pipe is always there before eslogger can start. When the want file
  lived in your home, eslogger once started before the pipe was made, launchd
  made a plain file in its place, and eslogger wrote into it with nothing to
  stop it.
- eslogger doesn't end when its pipe's reader goes: it ignores the failed
  writes and carries on, and launchd never stops a running job when its
  PathState changes. Hence `comet.stop`.

Root runs only files root owns: eslogger, and `/bin/sh` with the scripts in
`comet.pipes`' and `comet.stop`'s job files; the job files are copied into
`/Library/LaunchDaemons`.
Nothing in your home is run as root. Root owns `/var/run/comet`, so no program
running as you can swap the pipe for a link; `user/` holds only the want file.

The `.in` files have your uid and gid left out; `fill.sh` writes them in.

## Install (once)

eslogger needs Full Disk Access (System Settings › Privacy & Security › Full
Disk Access, +, ⌘⇧G, `/usr/bin/eslogger`).

```sh
~/Desktop/Projects/comet/watch/mac/fill.sh ~/.local/state/comet-dev/install
cd ~/.local/state/comet-dev/install
sudo install -o root -g wheel -m 644 comet.pipes.plist comet.watch.plist comet.watch.close.plist comet.stop.plist /Library/LaunchDaemons/
sudo launchctl bootstrap system /Library/LaunchDaemons/comet.watch.plist
sudo launchctl bootstrap system /Library/LaunchDaemons/comet.watch.close.plist
sudo launchctl bootstrap system /Library/LaunchDaemons/comet.stop.plist
sudo launchctl bootstrap system /Library/LaunchDaemons/comet.pipes.plist
```

## Remove

```sh
for j in comet.stop comet.watch comet.watch.close comet.pipes; do sudo launchctl bootout system/$j; sudo rm -f /Library/LaunchDaemons/$j.plist; done
sudo rm -rf /var/run/comet
```

Phase 0's checks of all this (no sudo): `python3 tests/probes/ondemand.py` (starting and stopping),
`python3 tests/probes/cost.py` (what each watcher costs; each stops alone).
