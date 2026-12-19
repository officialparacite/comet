# comet's watcher on Linux

bpftrace (from the system's packages), run by systemd as root only while comet needs it, and comet's engine,
run as you. `CONTRACT.md` is the exact interface between the two: the files, the pipes, the want files and the
format of every line.

- Four kinds, each a bpftrace script of its own: `comet.bt` (the default kinds: files opened, made, renamed,
  deleted, linked, cut short, their mode or owner changed, and programs starting and ending), and three you can
  switch on in comet's settings, `comet-close.bt` (exact changes: whether a file opened to write was really
  changed), `comet-readdir.bt` (folder listings) and `comet-stat.bt` (file details). Each has a wide copy
  (`*-wide.bt`, made by `make-wide.sh`) that watches every account, for comet's "others". Any program running as
  you can switch the wide copies on, by making `/run/comet/user/want-others` and reading a pipe; while one runs,
  its pipe carries every account's file names and program arguments, root's included, never environments or file
  contents.
- The scripts print only what your account does: a process whose real, effective or login uid is yours (so your
  sudo shows, as on the Mac). The filter runs in the kernel. They never read a program's environment, only its
  arguments.
- `comet-watch@KIND.path` starts `comet-watch@KIND.service` while `/run/comet/user/want-KIND` exists, a file
  comet-core makes as you. The service runs the launcher, `comet-watch`, root's own sh script: it checks the
  kind's pipe, waits until comet-core opens it, then becomes bpftrace writing into it. When comet-core closes the
  pipe, bpftrace dies at its next write (a heartbeat comes every second). So there's no stop job and no want file
  to renew, unlike the Mac.
- `/run/comet` is made at every boot by systemd-tmpfiles (`/etc/tmpfiles.d/comet.conf`): root's folder, a pipe
  per kind that is yours (600), a `watch-KIND.err` per kind that anyone can read, and `user/` (yours, 700).
- `user/` is yours, on `/run`, and systemd watches it as root. What that costs: a program of yours can fill
  `/run` through it (`/run` is a share of RAM where root's services keep their state; they fail to write there
  until the file goes or the PC restarts), and a link named `want-KIND` starts that watcher whenever its target
  exists as root sees it, so the program learns whether a path it can't read exists, at most about ten times a
  minute per kind (the start limit). With `user_allow_other` on in `/etc/fuse.conf`, a program of yours could
  also mount a FUSE file system on `user/` that hangs systemd (and with it logins and service starts) when it
  looks there, so the install paste refuses then and `comet-core doctor` warns. A later round may drop the want files, which closes all three
  (`CONTRACT.md` section 3).

Root runs only files root owns: bpftrace, `/usr/bin/sh` with `comet-watch`, and the scripts in
`/usr/local/libexec/comet`, which the install paste writes itself. The paste refuses unless every folder above
them (`/`, `/usr`, `/usr/local`, `/usr/local/libexec` and comet's own) is root's and writable by root alone, since
whoever can write one of them could put a file of theirs where root runs comet's; `comet-core doctor` checks them
again later. Nothing in your home is read or run as root, and nothing a program of yours can write is installed.
Only root can change `/run/comet`, so no program of yours can swap a pipe for a file or a link.

The service runs bpftrace as root with every capability and the whole file system, while it formats names and
arguments other accounts choose. LW4 tries these settings in `comet-watch@.service`, one at a time, each kept only
if a real start still gives the marker, the header and events: `NoNewPrivileges=yes`,
`CapabilityBoundingSet=CAP_BPF CAP_PERFMON CAP_SYS_RESOURCE CAP_SYS_ADMIN` (then without `CAP_SYS_ADMIN`),
`ProtectSystem=strict` with `ReadWritePaths=/run/comet`, `ProtectHome=yes`, `PrivateTmp=yes`, `PrivateNetwork=yes`,
`RestrictAddressFamilies=AF_UNIX`, `RestrictNamespaces=yes`, `LockPersonality=yes`, `RestrictRealtime=yes`,
`RestrictSUIDSGID=yes`, `SystemCallArchitectures=native` and `UMask=0077` (`CONTRACT.md` section 4).

What it costs (measured in the trial on a 20-core PC, at its desktop's normal rate): the default kinds about 3% of
one core for bpftrace plus 0.8% in the kernel, and 290 MB at most while it compiles (about 150 MB of it its own,
the rest shared libraries). Exact changes add about 0.5%, file details about 4%, folder listings a little. Each kind
compiles for 2-4 s when it starts. On the Mac, eslogger takes 12-15% for the default kinds.

## Install, or update an install

One paste, which asks for your password once. It writes every file from its own text (root reads no file of
yours and needs nothing from the repo), installs bpftrace with pacman if it's missing (only when pacman would
install bpftrace alone), checks that each of the eight scripts loads (`bpftrace --dry-run`, about 30 s in all)
and installs nothing if one doesn't, makes `/run/comet`, enables and starts the four path units, prints their
states, writes `installed.sha256` and ends sudo's login (`/usr/bin/sudo -k`). It stops before it installs a file
when a folder above its files isn't root's alone, or when `/etc/fuse.conf` turns on `user_allow_other` (both
above), and says how to go on. If a step fails, or you press Ctrl-C, it stops and disables the path units it started, asks systemd
what is left, and says where it stopped and which units are still enabled or running, if any; run it again. On a
PC that has it already, it replaces the files and restarts any watcher that runs.

Run it over `ssh -t` from Terminal.app on the Mac, or at a text console of the PC (Ctrl+Alt+F3), never in a
terminal your desktop started: there, any program running as you can freeze or kill root's part through your
user manager's cgroup (the paste checks `/proc/self/cgroup` and refuses).

Over ssh or at a console, a program of yours can still stop or end the whole session through logind
(`loginctl kill-session`), root's part with it, and then `sudo -k` doesn't run either (the ssh connection goes,
and sudo's login was tied to it). It can't make root run anything of yours or change what the paste writes: it
leaves at most a part-done install of the paste's own files and its temp folder in `/run` (a stop during a
dry-run also keeps that script's probes attached until the session goes on or ends; if pacman was installing
bpftrace, pacman's lock stays, and pacman names it); run it again. This paste holds no system switch that a
cut-short run would leave on, so it runs in your session. A later paste that holds one while it runs (like the
trial's BPF statistics switch) should move root's part out of the session with
`/usr/bin/systemd-run --scope --quiet --collect -- /usr/bin/sh -c '...'`, tested on its own first.

Check and run the same bytes in one shell:

1. Get the paste's text into a file, for example from a comet checkout:
   `watch/linux/make-paste.sh install > ~/comet-install.txt`. Where it comes from doesn't matter: step 3 checks it.
2. Start a shell that reads no startup file (`~/.inputrc` included) and keeps none of your environment, whose
   exported functions could stand in for printf or eval:

       exec /usr/bin/env -i HOME="$HOME" TERM="$TERM" /usr/bin/bash --norc --noprofile --noediting

3. Read the file once, and check its sha256:

       p=$(/usr/bin/cat ~/comet-install.txt); printf '%s' "$p" | /usr/bin/sha256sum

   All 64 digits must be the ones below as GitHub's page for this file shows them (or as the review gave them),
   not as a copy of this file on your computer shows them: your programs can change your files, this one and
   `make-paste.sh` included.
4. Run what you checked: `eval "$p"`. It ends with one line: `comet: installed. ...` or `comet: FAILED at ...`.
5. `exit` leaves the clean shell, and the ssh connection with it: step 2's `exec` replaced your login shell.

Install paste: 48,715 bytes, 1,367 lines, no newline at its end.

sha256 `af3eb83532b8970f9fe6c656be4146ec12deb908bace26ddaa0d540a77014b9e`

Then install the engine as you (no sudo; LW5 adds `install-engine.sh`). `comet-core doctor` checks all of the
above without root, as `CONTRACT.md` section 8 lists.

If you ran comet's bpftrace trial before, its files are separate (`/usr/local/libexec/comet-probe`,
`/run/comet-probe`); `/usr/bin/sudo /usr/bin/rm -rf /usr/local/libexec/comet-probe /run/comet-probe;
/usr/bin/sudo -k` removes them. Type it in step 2's clean shell, over `ssh -t`.

## Remove

The same way (`watch/linux/make-paste.sh remove > ~/comet-remove.txt`, the clean shell, the sha256 check,
`eval "$p"`). It disables the four path units, stops them and any watcher that runs, removes the units, the
tmpfiles conf, `/run/comet` and `/usr/local/libexec/comet`, and ends sudo's login. If a step fails, or you press
Ctrl-C, it stops there and says where; run it again. If a FUSE file system of yours is mounted on
`/run/comet/user`, unmount it first (`fusermount3 -u /run/comet/user`), or the removal stops there. bpftrace stays
(`/usr/bin/sudo /usr/bin/pacman -R bpftrace` removes it).

Removal paste: 2,096 bytes, 53 lines, no newline at its end.

sha256 `67889a9dc3d676c9fea54b5debe09db707e8f64b10ea2ee229a2fdd4b19ae8c6`

## The files here

| file | what |
|---|---|
| `CONTRACT.md` | the interface with comet-core: kinds, files, `/run/comet`, the units and launcher, the want files, the stream |
| `comet.bt`, `comet-close.bt`, `comet-readdir.bt`, `comet-stat.bt` | the scripts |
| `*-wide.bt` | their wide copies, made by `make-wide.sh` (`--check` says whether they're current) |
| `comet-watch.in` | the launcher (`@UID@` and `@GID@` filled in by the paste) |
| `comet-watch@.path.in`, `comet-watch@.service.in` | the units |
| `comet-tmpfiles.conf.in` | `/etc/tmpfiles.d/comet.conf` |
| `make-paste.sh` | prints the install paste, the removal paste, or (`hashes UID GID`) the sha256 of each file as installed |
| `check-bt.sh` | the no-root compile check of the scripts (Linux, a user namespace; see its header) |
| `tests/check-format.py` | the scripts' lines against `CONTRACT.md` section 7, and the fixtures read by a reference reader |
| `tests/make-fixtures.py`, `tests/fixtures/` | made-up streams in the format, with what a reader should get from each |
| `tests/check-pastes.sh` | this file's sha256 and sizes against `make-paste.sh`, and the shell checks of both pastes |
| `tests/sim/` | both pastes and the launcher run as you with stand-ins for systemd, bpftrace and pacman (`run-sim.sh`, Linux) |
