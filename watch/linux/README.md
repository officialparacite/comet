# comet's watcher on Linux

bpftrace (from the system's packages), run by systemd as root only while comet needs it, and comet's engine,
run as you. `CONTRACT.md` is the exact interface between the two: the files, the pipes, the want files and the
format of every line.

- Four kinds, each a bpftrace script of its own: `comet.bt` (the default kinds: files opened, made, renamed,
  deleted, linked, cut short, their mode or owner changed, and programs starting and ending), and three you can
  switch on in comet's settings, `comet-close.bt` (exact changes: whether a file opened to write was really
  changed), `comet-readdir.bt` (folder listings) and `comet-stat.bt` (file details). Each has a wide copy
  (`*-wide.bt`, made by `make-wide.sh`) that watches every account, for comet's "others".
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

Root runs only files root owns: bpftrace, `/usr/bin/sh` with `comet-watch`, and the scripts in
`/usr/local/libexec/comet`, which the install paste writes itself. Nothing in your home is read or run as root,
and nothing a program of yours can write is installed. Only root can change `/run/comet`, so no program of yours
can swap a pipe for a file or a link.

What it costs (measured in the trial on a 20-core PC, at its desktop's normal rate): the default kinds about 3% of
one core for bpftrace plus 0.8% in the kernel, and 290 MB at most while it compiles (about 150 MB of it its own,
the rest shared libraries). Exact changes add about 0.5%, file details about 4%, folder listings a little. Each kind
compiles for 2-4 s when it starts. On the Mac, eslogger takes 12-15% for the default kinds.

## Install, or update an install

One paste, which asks for your password once. It writes every file from its own text (root reads no file of
yours and needs nothing from the repo), installs bpftrace with pacman if it's missing (only when pacman would
install bpftrace alone), checks that each of the eight scripts loads (`bpftrace --dry-run`, about 30 s in all)
and installs nothing if one doesn't, makes `/run/comet`, enables and starts the four path units, prints their
states, writes `installed.sha256` and ends sudo's login (`/usr/bin/sudo -k`). If a step fails, or you press
Ctrl-C, it stops what it started (the path units it started are stopped and disabled) and says where; run it
again. On a PC that has it already, it replaces the files and restarts any watcher that runs.

Run it over `ssh -t` from Terminal.app on the Mac, or at a text console of the PC (Ctrl+Alt+F3), never in a
terminal your desktop started: there, any program running as you can freeze or kill root's part through your
user manager's cgroup (the paste checks `/proc/self/cgroup` and refuses). Check and run the same bytes in one
shell:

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
5. `exit` leaves the clean shell.

Install paste: 46,726 bytes, 1,341 lines, no newline at its end.

sha256 `e91a6f27a52e344b2d1fa91b7afe21e4bfd82e91b8f716a6d089ede0c03a83b0`

Then install the engine as you (no sudo; LW5 adds `install-engine.sh`). `comet-core doctor` checks all of the
above without root, as `CONTRACT.md` section 8 lists.

If you ran comet's bpftrace trial before, its files are separate (`/usr/local/libexec/comet-probe`,
`/run/comet-probe`); `/usr/bin/sudo /usr/bin/rm -rf /usr/local/libexec/comet-probe /run/comet-probe;
/usr/bin/sudo -k` removes them.

## Remove

The same way (`watch/linux/make-paste.sh remove > ~/comet-remove.txt`, the clean shell, the sha256 check,
`eval "$p"`). It disables the four path units, stops them and any watcher that runs, removes the units, the
tmpfiles conf, `/run/comet` and `/usr/local/libexec/comet`, and ends sudo's login. If a step fails, or you press
Ctrl-C, it stops there and says where; run it again. bpftrace stays
(`/usr/bin/sudo /usr/bin/pacman -R bpftrace` removes it).

Removal paste: 2,073 bytes, 51 lines, no newline at its end.

sha256 `47210e13c9af6012492053cd5e4c86135a43134fe1a2c94104dae2439917e2a8`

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
