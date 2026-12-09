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

And one launch agent, yours: `comet.engine` runs comet-core's installed copy,
`~/.local/libexec/comet/comet-core serve`, from login on, as you, and starts
it again if it dies.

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

The pastes below run every program by its full path, `sudo` included: sudo
keeps your PATH, and its first folders (`~/.local/bin`, Homebrew's) are ones
your programs can write, so a `launchctl` dropped there would run as root.
The install paste also copies the job files, as root, into a folder only root
can write (`/usr/bin/mktemp -d`), prints them from there and installs those
copies: the files `fill.sh` wrote are yours, and a program of yours could
change them while sudo waits for your password.

eslogger's errors go to `/var/run/comet/watch.err` (and `watch.close.err`,
`watch.write.err` ...), root's files that anyone can read (644), so `comet-core
doctor` can read them. They can hold only eslogger's own messages (its
strings: an ES client it couldn't make, for want of Full Disk Access among
others; event kinds it doesn't know; an event it couldn't handle; never an
event's paths or programs), and they're empty while it works.

The `.in` files have your uid, gid and home left out; `fill.sh` writes them
in.

## Install, or update an install

eslogger needs Full Disk Access (System Settings › Privacy & Security › Full
Disk Access, +, ⌘⇧G, `/usr/bin/eslogger`). Every watcher runs that same
program, so it's needed once.

The root jobs, in one paste (it asks for your password once; on a Mac that
has the jobs already, it loads their new files):

```sh
(d=$(/usr/bin/mktemp -d) && ~/Desktop/Projects/comet/watch/mac/fill.sh "$d" > /dev/null && /usr/bin/sudo /bin/sh -c '
set -e
PATH=/usr/bin:/bin:/usr/sbin:/sbin
daemons=/Library/LaunchDaemons run=/var/run/comet
watchers="comet.watch comet.watch.close comet.watch.write comet.watch.readdir comet.watch.stat"
jobs="comet.pipes $watchers comet.stop"
t=$(/usr/bin/mktemp -d /private/tmp/comet-jobs.XXXXXXXX)
clean() { /bin/rm -rf "$t"; }
trap clean EXIT
for j in $jobs; do
  /bin/cp "$1/$j.plist" "$t/$j.plist"
  /usr/bin/plutil -lint -s "$t/$j.plist"
  [ "$(/usr/bin/plutil -extract Label raw -o - "$t/$j.plist")" = "$j" ] || { echo "comet: $j.plist names another job" >&2; exit 1; }
  echo "== $j, as root will run it:"
  /usr/bin/plutil -p "$t/$j.plist"
done
for j in $jobs; do /usr/bin/install -o root -g wheel -m 644 "$t/$j.plist" "$daemons/$j.plist"; done
for j in comet.stop $watchers comet.pipes; do
  if /bin/launchctl print "system/$j" > /dev/null 2>&1; then /bin/launchctl bootout "system/$j"; fi
done
up() {
  n=0
  until /bin/launchctl bootstrap system "$daemons/$1.plist"; do
    n=$((n + 1))
    [ "$n" -lt 5 ] || { echo "comet: launchd would not load $1" >&2; exit 1; }
    /bin/sleep 1
  done
}
up comet.pipes
n=0
until /bin/launchctl print system/comet.pipes | /usr/bin/grep -q "last exit code = 0$"; do
  n=$((n + 1))
  [ "$n" -lt 50 ] || { echo "comet: comet.pipes did not end well" >&2; exit 1; }
  /bin/sleep 0.2
done
for k in events close write readdir stat; do [ -p "$run/$k.pipe" ] || { echo "comet: $k.pipe is not there" >&2; exit 1; }; done
[ -d "$run/user" ] && [ ! -L "$run/user" ] || { echo "comet: user/ is not there" >&2; exit 1; }
/bin/rm -f "$run"/user/want*
for j in $watchers; do up "$j"; done
up comet.stop
for j in $jobs; do
  /bin/launchctl print "system/$j" | /usr/bin/sed -n -e "s/^[[:space:]]\(state = .*\)/$j: \1/p" -e "s/^[[:space:]]\(last exit code = .*\)/$j: \1/p"
done' sh "$d"; s=$?; [ -z "$d" ] || /bin/rm -rf "$d"; exit $s)
```

It prints each job file as root installs it, loads `comet.pipes` and waits
until it has made the pipes and `user/`, removes any want file left in
`user/` (a watcher loaded with its want file there starts at once), loads the
watchers, then `comet.stop`, and prints each job's state: `not running` is
right for all of them while no monitor is open (`comet.pipes` with `last exit
code = 0`). A step that fails stops it with its error; it can be run again.

The engine, no sudo (build it first: `cd ~/Desktop/Projects/comet/core &&
cargo build --release`):

```sh
~/Desktop/Projects/comet/watch/mac/install-engine.sh
```

It copies the release build to `~/.local/libexec/comet/comet-core` (a folder
of yours, 755, outside the folders macOS protects: launchd may refuse to start
a program kept under `~/Desktop`, `~/Documents` or `~/Downloads`, "Operation
not permitted", even through a link), links `~/.local/bin/comet-core` to that
copy (the mod and RAM run that link), installs the agent, loads it, and prints
its state and last exit code from `launchctl print gui/$(id -u)/comet.engine`,
saying plainly when it isn't running (with serve.err's last lines). Run it again
after each build: the agent runs the copy, not the build. Then `comet-core
doctor` checks every piece: the jobs (their files and what launchd loaded),
the pipes and `user/` with their owners and modes, the watcher's errors,
events arriving (Full Disk Access), the agent (loaded, running, its last exit
code), each open space's folder, Herdr, the copy and the link.

The agent's `ProcessType` is `Interactive`: the monitor's picture comes within
a tenth of a second of a change, and launchd's default for a job without one
throttles its CPU and disk a little when the Mac is busy, which would delay it.
serve itself is idle between events.

**Desktop access.** serve lists the folder of each space whose monitor is open
or that's watched all the time. For a space under `~/Desktop`, `~/Documents` or
`~/Downloads`, macOS asks the first time whether comet-core may open it
("comet-core" would like to access files in your Desktop folder): Allow. If it
was refused, the space's map stays empty and `comet-core doctor` says which
space's folder couldn't be listed; switch comet-core on in System Settings ›
Privacy & Security › Files and Folders (its Desktop Folder), or give it Full
Disk Access (System Settings › Privacy & Security › Full Disk Access, +, ⌘⇧G,
`~/.local/libexec/comet/comet-core`). macOS knows a program by its signature,
which every build changes, so it may ask again after an update.

## Remove

The engine first (no sudo): it boots the agent out, stops a `comet-core serve`
you started by hand, and removes the copy, the link and `~/.local/state/comet`
(the socket, serve.err and serve's lock). Your settings in `~/.config/comet`
stay. A serve that holds its lock but doesn't answer (stopped with Ctrl-Z) is
said, and nothing is removed until it has ended.

```sh
~/Desktop/Projects/comet/watch/mac/install-engine.sh --remove
```

Then the root jobs:

```sh
/usr/bin/sudo /bin/sh -c '
set -e
PATH=/usr/bin:/bin:/usr/sbin:/sbin
daemons=/Library/LaunchDaemons run=/var/run/comet
for j in comet.stop comet.watch comet.watch.close comet.watch.write comet.watch.readdir comet.watch.stat comet.pipes; do
  if /bin/launchctl print "system/$j" > /dev/null 2>&1; then /bin/launchctl bootout "system/$j"; fi
  /bin/rm -f "$daemons/$j.plist"
done
/bin/rm -rf "$run"
echo "comet: the watcher is removed"'
```

What stays: eslogger's Full Disk Access, and comet-core's line in Files and
Folders if macOS asked (System Settings › Privacy & Security › Full Disk
Access, or Files and Folders: select it, then −).

Phase 0's checks of all this (no sudo): `python3 tests/probes/ondemand.py` (starting and stopping),
`python3 tests/probes/cost.py` (what each watcher costs; each stops alone).
