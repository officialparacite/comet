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
`comet.pipes`' and `comet.stop`'s job files, which the install paste itself
writes into `/Library/LaunchDaemons`. Nothing in your home is run as root, and
nothing a program of yours can write is installed. Root owns `/var/run/comet`,
so no program running as you can swap a pipe for a link; `user/` holds only
the want files.

The pastes below run every program by its full path, `sudo` included: sudo
keeps your PATH, and its first folders (`~/.local/bin`, Homebrew's) are ones
your programs can write, so a `launchctl` dropped there would run as root.
The install paste carries the text of every job file, and root writes them
itself into a folder only root can write (`/usr/bin/mktemp -d`), your uid and
gid filled in from what sudo says of you (`SUDO_UID`, `SUDO_GID`: plain
numbers, not root's 0), then lints them, prints what each runs and installs
those. It reads no file of yours (none in the repo, none in your temp
folder), so no program of yours can change what root installs while sudo
waits for your password, and it needs nothing from the repo: you can run it
from anywhere. `watch/mac/make-paste.sh` prints it from the `.in` files, so
the two can't drift (the tests check that the paste below is its output, and
that the sha256 beside it is the output's). Both pastes end with
`/usr/bin/sudo -k`, which ends sudo's login whether the script worked or not
(otherwise, for 5 minutes, sudo runs anything typed into that terminal as
root without asking for the password again).

eslogger's errors go to `/var/run/comet/watch.err` (and `watch.close.err`,
`watch.write.err` ...), root's files that anyone can read (644), so `comet-core
doctor` can read them. They can hold only eslogger's own messages (its
strings: an ES client it couldn't make, for want of Full Disk Access among
others; event kinds it doesn't know; an event it couldn't handle; never an
event's paths or programs), and they're empty while it works.

The `.in` files have your uid, gid and home left out: the install paste fills
in your uid and gid as root writes the files (root's jobs know nothing else of
you), and `fill.sh` fills in the launch agent's file, which
`install-engine.sh` installs.

## Install, or update an install

eslogger needs Full Disk Access (System Settings › Privacy & Security › Full
Disk Access, +, ⌘⇧G, `/usr/bin/eslogger`). Every watcher runs that same
program, so it's needed once.

The root jobs, in one paste (it asks for your password once; on a Mac that
has the jobs already, it loads their new files). Run it in a new Terminal.app
window, never in a Herdr terminal: any program running as you can type into a
Herdr terminal and read its screen, so it could run sudo there itself while
sudo still remembers your password, or change what `/usr/bin/sudo` means in
that shell before you paste.

Copy it with the block's copy button on GitHub's page for this file
(github.com/officialparacite/comet, `watch/mac/README.md`), and just before
you paste it, run `/usr/bin/pbpaste | /usr/bin/shasum -a 256` in that window.
It must say the sha256 below as GitHub's page shows it, not as a copy of this
file on your Mac does: your programs can change your files, this one and
`make-paste.sh` included. (`watch/mac/make-paste.sh | shasum -a 256` gives the
same value from the `.in` files: that only shows the files agree.)

sha256 `851358a10642c367103b5fa074cb224fd9521abe88ec670f3210f2e85b24718f`

```sh
/usr/bin/sudo /bin/sh -c '
set -e
PATH=/usr/bin:/bin:/usr/sbin:/sbin
daemons=/Library/LaunchDaemons run=/var/run/comet
watchers="comet.watch comet.watch.close comet.watch.write comet.watch.readdir comet.watch.stat"
jobs="comet.pipes $watchers comet.stop"
uid=${SUDO_UID:-} gid=${SUDO_GID:-}
for n in "$uid" "$gid"; do
  case $n in "" | *[!0-9]* | 0*) echo "comet: SUDO_UID and SUDO_GID name no account of yours: run this from your own account, not as root" >&2; exit 1 ;; esac
done
t=$(/usr/bin/mktemp -d /private/tmp/comet-jobs.XXXXXXXX)
tried= finished=
end() {
  s=$?
  if [ -z "$finished" ]; then
    for j in $tried; do /bin/launchctl bootout "system/$j" > /dev/null 2>&1 || true; done
  fi
  /bin/rm -rf "$t"
  exit $s
}
trap end EXIT
trap "exit 1" INT TERM HUP QUIT
write() { /usr/bin/sed -e "s/@UID@/$uid/g" -e "s/@GID@/$gid/g" > "$t/$1.plist"; }
write comet.pipes <<"PLIST"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>comet.pipes</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/sh</string>
    <string>-c</string>
    <string>set -e; d=/var/run/comet; u=$d/user; /usr/bin/install -d -o root -g wheel -m 755 "$d"; for n in events close write readdir stat; do case $n in events) j=comet.watch;; *) j=comet.watch.$n;; esac; p=$d/$n.pipe; if [ -L "$p" ] || { [ -e "$p" ] &amp;&amp; [ ! -p "$p" ]; }; then /bin/rm -f "$p"; fi; if [ -f "/Library/LaunchDaemons/$j.plist" ]; then [ -p "$p" ] || /usr/bin/mkfifo -m 600 "$p"; /usr/sbin/chown @UID@:@GID@ "$p"; /bin/chmod 600 "$p"; else /bin/rm -f "$p"; fi; done; if [ -L "$u" ] || { [ -e "$u" ] &amp;&amp; [ ! -d "$u" ]; }; then /bin/rm -f "$u"; fi; /usr/bin/install -d -o @UID@ -g @GID@ -m 700 "$u"</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
PLIST
write comet.watch <<"PLIST"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>comet.watch</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/eslogger</string>
    <string>open</string>
    <string>create</string>
    <string>rename</string>
    <string>unlink</string>
    <string>link</string>
    <string>clone</string>
    <string>copyfile</string>
    <string>truncate</string>
    <string>setmode</string>
    <string>setowner</string>
    <string>exec</string>
    <string>fork</string>
    <string>exit</string>
  </array>
  <key>StandardOutPath</key>
  <string>/var/run/comet/events.pipe</string>
  <key>StandardErrorPath</key>
  <string>/var/run/comet/watch.err</string>
  <key>KeepAlive</key>
  <dict>
    <key>PathState</key>
    <dict>
      <key>/var/run/comet/user/want</key>
      <true/>
    </dict>
  </dict>
</dict>
</plist>
PLIST
write comet.watch.close <<"PLIST"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>comet.watch.close</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/eslogger</string>
    <string>close</string>
  </array>
  <key>StandardOutPath</key>
  <string>/var/run/comet/close.pipe</string>
  <key>StandardErrorPath</key>
  <string>/var/run/comet/watch.close.err</string>
  <key>KeepAlive</key>
  <dict>
    <key>PathState</key>
    <dict>
      <key>/var/run/comet/user/want-close</key>
      <true/>
    </dict>
  </dict>
</dict>
</plist>
PLIST
write comet.watch.write <<"PLIST"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>comet.watch.write</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/eslogger</string>
    <string>write</string>
  </array>
  <key>StandardOutPath</key>
  <string>/var/run/comet/write.pipe</string>
  <key>StandardErrorPath</key>
  <string>/var/run/comet/watch.write.err</string>
  <key>KeepAlive</key>
  <dict>
    <key>PathState</key>
    <dict>
      <key>/var/run/comet/user/want-write</key>
      <true/>
    </dict>
  </dict>
</dict>
</plist>
PLIST
write comet.watch.readdir <<"PLIST"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>comet.watch.readdir</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/eslogger</string>
    <string>readdir</string>
  </array>
  <key>StandardOutPath</key>
  <string>/var/run/comet/readdir.pipe</string>
  <key>StandardErrorPath</key>
  <string>/var/run/comet/watch.readdir.err</string>
  <key>KeepAlive</key>
  <dict>
    <key>PathState</key>
    <dict>
      <key>/var/run/comet/user/want-readdir</key>
      <true/>
    </dict>
  </dict>
</dict>
</plist>
PLIST
write comet.watch.stat <<"PLIST"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>comet.watch.stat</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/eslogger</string>
    <string>stat</string>
  </array>
  <key>StandardOutPath</key>
  <string>/var/run/comet/stat.pipe</string>
  <key>StandardErrorPath</key>
  <string>/var/run/comet/watch.stat.err</string>
  <key>KeepAlive</key>
  <dict>
    <key>PathState</key>
    <dict>
      <key>/var/run/comet/user/want-stat</key>
      <true/>
    </dict>
  </dict>
</dict>
</plist>
PLIST
write comet.stop <<"PLIST"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>comet.stop</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/sh</string>
    <string>-c</string>
    <string>for x in comet.watch:want comet.watch.close:want-close comet.watch.write:want-write comet.watch.readdir:want-readdir comet.watch.stat:want-stat; do j=${x%%:*}; w=/var/run/comet/user/${x#*:}; if [ -f "$w" ] &amp;&amp; [ ! -L "$w" ] &amp;&amp; [ -n "$(/usr/bin/find "$w" -mmin +1 2&gt;/dev/null)" ]; then /bin/rm -f "$w"; fi; if [ ! -e "$w" ] &amp;&amp; [ ! -L "$w" ]; then /bin/launchctl kill TERM "system/$j" &gt;/dev/null 2&gt;&amp;1 || true; fi; done; exit 0</string>
  </array>
  <key>WatchPaths</key>
  <array>
    <string>/var/run/comet/user</string>
  </array>
  <key>StartInterval</key>
  <integer>60</integer>
  <key>ThrottleInterval</key>
  <integer>1</integer>
</dict>
</plist>
PLIST
for j in $jobs; do
  /usr/bin/plutil -lint -s "$t/$j.plist"
  [ "$(/usr/bin/plutil -extract Label raw -o - "$t/$j.plist")" = "$j" ] || { echo "comet: $j.plist names another job" >&2; exit 1; }
  echo "== $j, as root will run it:"
  i=0
  while a=$(/usr/bin/plutil -extract "ProgramArguments.$i" raw -o - "$t/$j.plist" 2> /dev/null); do
    echo "  $a"
    i=$((i + 1))
  done
done
for j in comet.stop comet.pipes $watchers; do /usr/bin/install -o root -g wheel -m 644 "$t/$j.plist" "$daemons/$j.plist"; done
for j in $watchers comet.stop comet.pipes; do
  if /bin/launchctl print "system/$j" > /dev/null 2>&1; then
    /bin/launchctl bootout "system/$j" || { echo "comet: launchd would not boot out $j" >&2; exit 1; }
  fi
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
removed=0 left=0
for w in "$run"/user/want*; do
  if [ -L "$w" ] || [ -f "$w" ]; then
    /bin/rm -f "$w"
    removed=$((removed + 1))
  elif [ -e "$w" ]; then
    left=$((left + 1))
  fi
done
[ "$removed" = 0 ] || echo "comet: want files left in $run/user, removed: $removed"
[ "$left" = 0 ] || echo "comet: want* in $run/user that are neither files nor links, left as they are: $left (remove them yourself: a watcher runs while its want file is there)" >&2
up comet.stop
for j in $watchers; do
  tried="$tried $j"
  up "$j"
done
finished=1
for j in $jobs; do
  /bin/launchctl print "system/$j" | /usr/bin/sed -n -e "s/^[[:space:]]\(state = .*\)/$j: \1/p" -e "s/^[[:space:]]\(last exit code = .*\)/$j: \1/p"
done'; /usr/bin/sudo -k
```

It writes each job file, prints what root will run, installs the files
(`comet.stop`'s first, so the one in `/Library/LaunchDaemons` always stops
every watcher there), boots out the jobs launchd has loaded (the watchers,
then `comet.stop`, then `comet.pipes`), loads `comet.pipes` and waits until it
has made the pipes and `user/`, removes any want file left in `user/` and
says how many (a watcher loaded with its want file there starts at once;
anything there that is neither a file nor a link is left and counted, never
named, since its name is your programs' to choose), loads `comet.stop`, then
the watchers, and prints each job's state: `not running` is right for all of
them while no monitor is open (`comet.pipes` with `last exit code = 0`). Last,
`/usr/bin/sudo -k` ends sudo's login; close the window when it's done.

A step that fails stops it with its error (a bootout launchd refuses names
its job), and so do Ctrl-C, Ctrl-\ and closing the window. While it boots out
the old jobs, `comet.stop` goes only after every watcher, so a watcher still
loaded is still stopped when its want file goes; while it loads the new ones,
it boots out each watcher it had loaded (`comet.stop` is loaded before them).
Either way no watcher is left running with nothing to stop it, and it can be
run again.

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
its state and last exit code from `launchctl print gui/$(id -u)/comet.engine`.
It says "installed" only once the agent's serve answers on its socket (with the
pid launchd shows) and still runs a second later; otherwise it says what it
saw (another serve answering, serve.err's last lines). Run it again after each
build: the agent runs the copy, not the build. Then `comet-core doctor` checks
every piece: the jobs (their files and what launchd loaded, each held against
comet's own jobs, which comet-core has built in), the pipes and `user/` with
their owners and modes, the watcher's errors, events arriving (Full Disk
Access), the agent (loaded, running, its last exit code), each open space's
folder, Herdr, the copy and the link.

The agent's `ProcessType` is `Interactive`: the monitor's picture comes within
a tenth of a second of a change, and launchd's default for a job without one
throttles its CPU and disk a little when the Mac is busy, which would delay it.
serve itself is idle between events.

**Desktop access.** serve lists the folder of each space whose monitor is open
or that's watched all the time. For a space under `~/Desktop`, `~/Documents` or
`~/Downloads`, macOS asks the first time whether comet-core may open it
("comet-core" would like to access files in your Desktop folder): Allow. Until
you answer, that space's monitor says comet-core is still looking for its
folder, and the other spaces go on as ever. If it was refused, the space's map
stays empty and `comet-core doctor` says which
space's folder couldn't be listed; switch comet-core on in System Settings ›
Privacy & Security › Files and Folders (its Desktop Folder), or give it Full
Disk Access (System Settings › Privacy & Security › Full Disk Access, +, ⌘⇧G,
`~/.local/libexec/comet/comet-core`). macOS knows a program by its signature,
which every build changes, so it may ask again after an update.

## Remove

The engine first (no sudo): it boots the agent out, stops a `comet-core serve`
you started by hand, and removes the copy, the link and `~/.local/state/comet`
(the socket, serve.err, serve's lock, caught.json and `history/`, History's
files, with every command line it kept). Your settings in `~/.config/comet`
stay. A serve that holds its lock but doesn't answer (stopped with Ctrl-Z) is
said, and nothing is removed until it has ended.

```sh
~/Desktop/Projects/comet/watch/mac/install-engine.sh --remove
```

Then the root jobs, in a new Terminal.app window too, copied from GitHub's page
and checked as the install paste is (`/usr/bin/pbpaste | /usr/bin/shasum -a
256` just before you paste it):

sha256 `913e9c6403218c58115cdd4f3cb4ba960acbeb8c54f908cf8eb4fc481bc0b89c`

```sh
/usr/bin/sudo /bin/sh -c '
set -e
PATH=/usr/bin:/bin:/usr/sbin:/sbin
daemons=/Library/LaunchDaemons run=/var/run/comet
for j in comet.watch comet.watch.close comet.watch.write comet.watch.readdir comet.watch.stat comet.stop comet.pipes; do
  if /bin/launchctl print "system/$j" > /dev/null 2>&1; then
    /bin/launchctl bootout "system/$j" || { echo "comet: launchd would not boot out $j" >&2; exit 1; }
  fi
  /bin/rm -f "$daemons/$j.plist"
done
/bin/rm -rf "$run"
echo "comet: the watcher is removed"'; /usr/bin/sudo -k
```

It boots out each watcher and removes its file, then `comet.stop`'s, then
`comet.pipes`', then `/var/run/comet`, and ends sudo's login. If a step fails
(a bootout launchd refuses names its job) or you stop it, it stops there with
`comet.stop` still loaded and its file in place, so a watcher left loaded is
still stopped when its want file goes, at every boot too; run it again.

What stays: eslogger's Full Disk Access, and comet-core's line in Files and
Folders if macOS asked (System Settings › Privacy & Security › Full Disk
Access, or Files and Folders: select it, then −).

Phase 0's checks of all this (no sudo): `python3 tests/probes/ondemand.py` (starting and stopping),
`python3 tests/probes/cost.py` (what each watcher costs; each stops alone).
