# comet's Linux watcher: the contract between the watch side and the engine

The watch side (`watch/linux/`: bpftrace scripts, root's files and the install paste) and comet-core's Linux reader
(`core/src/bt.rs`, pipes.rs, procs.rs, doctor.rs) meet here. Everything below is what the watch side promises. The
engine reads the pipes as the owner and never needs root. Where the Mac differs, the difference is named.

Sources: the bpftrace trial on the owner's PC (run 20261212-200740 UTC, kernel 7.2.15, bpftrace 0.27.0, systemd 262) and
the plan made from it. "Checked" means the trial or a no-root check showed it; "expected" means it follows from
systemd's or bpftrace's documentation and is checked live after the install (LW4).

## 1. The kinds

| kind (instance) | script | pipe | want file | what it prints |
|---|---|---|---|---|
| `events` | `comet.bt` | `/run/comet/events.pipe` | `/run/comet/user/want-events` | the default kinds: `o c u r l t m w F f x e` |
| `close` | `comet-close.bt` | `/run/comet/close.pipe` | `/run/comet/user/want-close` | exact changes: `C` |
| `readdir` | `comet-readdir.bt` | `/run/comet/readdir.pipe` | `/run/comet/user/want-readdir` | folder listings: `D` |
| `stat` | `comet-stat.bt` | `/run/comet/stat.pipe` | `/run/comet/user/want-stat` | file details: `S` |

- The kind names are the engine's (`paths::PIPES`). Linux has no `write` kind (every write call): `write.pipe` is
  never made, so the engine sees it as not installed, as on a Mac without that job.
- **Differs from the Mac:** the default kinds' want file is `want-events`, not `want`. A systemd template takes the
  file's name from its instance (`want-%i`), so every kind has the same rule. `paths.rs`'s `want()` needs a Linux
  branch.
- The four pipes are always made together: a kind's pipe being there means its watcher is installed.
- Each kind has its own bpftrace process, so a kind that is off costs nothing.

## 2. Root's files (installed by the one paste, `make-paste.sh install`)

| path | owner, mode | what |
|---|---|---|
| `/usr/local/libexec/comet/` | root, 755 | |
| `/usr/local/libexec/comet/comet-watch` | root, 644 | the launcher (§4), the owner's uid and gid written in; the unit runs it as `/usr/bin/sh comet-watch KIND`, so it has no `#!` line |
| `/usr/local/libexec/comet/comet.bt`, `comet-close.bt`, `comet-readdir.bt`, `comet-stat.bt` | root, 644 | the scripts |
| `/usr/local/libexec/comet/comet-wide.bt`, `comet-close-wide.bt`, `comet-readdir-wide.bt`, `comet-stat-wide.bt` | root, 644 | the same scripts with the account filter off (§6) |
| `/usr/local/libexec/comet/installed.sha256` | root, 644 | `sha256sum` lines (`HASH  /full/path`) of the launcher, the eight scripts, the two units and the tmpfiles conf, written once they are installed |
| `/etc/systemd/system/comet-watch@.path` | root, 644 | `PathExists=/run/comet/user/want-%i` starts `comet-watch@%i.service` |
| `/etc/systemd/system/comet-watch@.service` | root, 644 | runs `comet-watch %i` (§4) |
| `/etc/tmpfiles.d/comet.conf` | root, 644 | makes `/run/comet` at boot (§3) |

- Enabled (and started by the paste): `comet-watch@events.path`, `comet-watch@close.path`,
  `comet-watch@readdir.path`, `comet-watch@stat.path` (`WantedBy=paths.target`).
- The scripts as installed are the repo's files without their whole-line `//` comments (the paste carries them
  that way), so their sha256 differs from the repo files'. `make-paste.sh hashes UID GID` prints the sha256 of each
  file as the paste installs it for that account, so doctor (or a test) can compare `installed.sha256` with what
  this comet would install.
- bpftrace is `/usr/bin/bpftrace` from the system's packages (pacman on Arch), 0.27 or later.
- The install refuses unless every folder above comet's files is root's and not writable by group or others:
  `/`, `/usr`, `/usr/local`, `/usr/local/libexec` and `/usr/local/libexec/comet`, by lstat (a link there is
  refused too). Whoever can write one of them can rename comet's folder and put a launcher of theirs where the
  unit's ExecStart points, which root then runs. Doctor checks the same folders (§8): a later chown comes after
  the paste.

## 3. /run/comet (made by systemd-tmpfiles at boot and by the paste)

| path | type, owner, mode |
|---|---|
| `/run/comet/` | folder, root, 755 |
| `/run/comet/events.pipe`, `close.pipe`, `readdir.pipe`, `stat.pipe` | FIFO, the owner (uid and gid), 600 |
| `/run/comet/watch-events.err`, `watch-close.err`, `watch-readdir.err`, `watch-stat.err` | file, root, 644 |
| `/run/comet/user/` | folder, the owner, 700: the want files |

- Order: the pipes and `.err` files come before `user/`, so a want file can't exist before its pipe. On Linux that
  is only a second guard: the launcher refuses to run if its pipe isn't a FIFO, and it never makes one (§4).
- Root owns `/run/comet`, so no program of the owner's can swap a pipe for a file or a link.
- **What `user/` costs.** It is the owner's folder on root's `/run` (his `/run/user/UID` is a mount of its own;
  this is on `/run` itself), and PID 1 watches it for the four path units. Any program of the owner's can:
  - fill `/run` through it, up to its size (a share of RAM) or its inode limit
    (`cat /dev/zero > /run/comet/user/x`). Root's services that keep their state in `/run` (logind, udev, sudo,
    systemd itself) then fail to write there until the file goes or the PC restarts;
  - learn whether any path exists as root sees it: PathExists follows a link, so a link `user/want-KIND` to a
    root-only path starts that kind's service exactly when the target exists, and `systemctl is-active` shows
    it without root. Each yes costs a start, so the start limit (§4) caps the answers at about ten a minute per
    kind;
  - with `user_allow_other` on in `/etc/fuse.conf`, mount a FUSE file system on `user/` (fusermount3 is
    setuid) that receives root's lookups and leaves them unanswered. PID 1 then blocks the next time a path unit
    looks there (one watcher ending is enough), and every systemctl call, login and service start waits with
    it; a reinstall's tmpfiles and stat, and the removal's `rm -rf`, hang the same way. So the install paste
    refuses while `user_allow_other` is on, and doctor warns (§8). Without it the kernel refuses root at once
    (EACCES): PID 1 sees no want file (the owner's own loss), and the removal stops at the mount point until he
    unmounts it.
- **Later: no want files.** Dropping them closes all three. The launcher already waits in open() at no cost, so
  the services could start at boot (`WantedBy=multi-user.target`, `Restart=always`, `RestartSec=1`, the start
  limit kept), the engine would start a kind by opening its pipe and stop it by closing it, and wide mode would
  become a second pipe and service per kind. Nothing of the owner's would be left on `/run`, and nothing for
  PID 1 to resolve in his folder. That changes this contract (§4-§6, what LW-B builds on) and needs its own
  review: a note for a later round, not this one.
- `/run` empties at every boot, the want files with it.
- `watch-KIND.err` holds the stderr of that kind's latest run: the launcher's sentences and bpftrace's messages.
  systemd truncates it at each start. It's empty while things work (bpftrace runs with `-q`). bpftrace's runtime
  warnings land there, such as `WARNING: File name too long` with `helper: d_path, retcode: -36` for a path over
  1,023 bytes. It is capped at 16 MB (the unit's LimitFSIZE: at the cap bpftrace dies of SIGXFSZ).
- Compile warnings would go to stdout, into the pipe, before the header (the trial's main.txt). The scripts have
  none (`check-bt.sh` checks), but the reader skips everything before the header anyway (§7).

## 4. Starting and stopping

**The units** (`comet-watch@.path`, `comet-watch@.service`):
- The path unit starts `comet-watch@KIND.service` while `/run/comet/user/want-KIND` exists (PathExists: any file;
  a link counts only if its target exists). It doesn't look at the file's time, so **want files need no renewal on
  Linux**. A path unit never stops its service when the file goes.
- The service: `Type=simple`, `ExecStart=/usr/bin/sh /usr/local/libexec/comet/comet-watch %i`, `IgnoreSIGPIPE=no`,
  `KillSignal=SIGINT`, `TimeoutStopSec=10`, `Restart=no`, `StandardOutput=null`,
  `StandardError=truncate:/run/comet/watch-%i.err`, `LimitCORE=0`, `LimitFSIZE=16M`, `MemoryMax=1G`,
  `StartLimitIntervalSec=60`, `StartLimitBurst=10`.
- **Not yet: a sandbox.** The service runs bpftrace as root with every capability and the whole file system,
  while it formats bytes other accounts choose (in wide mode every account's file names, `comm` and arguments; in
  default mode the names of their files that the owner's programs open, list or stat). Only a real start shows
  what bpftrace still needs (the paste's dry-runs run outside the unit), so LW4 tries these in
  `comet-watch@.service` one at a time, each kept only if a real start still gives the ready marker, the header
  and events, with the workload's paths unchanged:
  - `NoNewPrivileges=yes`;
  - `CapabilityBoundingSet=CAP_BPF CAP_PERFMON CAP_SYS_RESOURCE CAP_SYS_ADMIN`, then the same without
    `CAP_SYS_ADMIN`;
  - `ProtectSystem=strict` with `ReadWritePaths=/run/comet`;
  - `ProtectHome=yes` and `PrivateTmp=yes` (path() and the hand walk resolve in the kernel, in the traced
    process's context, so the printed paths shouldn't change: expected, and the workload shows it);
  - `PrivateNetwork=yes` and `RestrictAddressFamilies=AF_UNIX`;
  - `RestrictNamespaces=yes`, `LockPersonality=yes`, `RestrictRealtime=yes`, `RestrictSUIDSGID=yes`,
    `SystemCallArchitectures=native` and `UMask=0077`.

**The launcher** (`comet-watch KIND`, root's sh, with `LC_ALL=C` set first, so stat's words such as `directory`
and `fifo` stay English whatever locale systemd starts it with; both pastes' root scripts set it too):
1. Refuses an unknown kind, and refuses unless `/run/comet` is root's folder (755) and `/run/comet/KIND.pipe` is a
   FIFO of the owner's uid and gid with mode 600. It says why in the `.err` file and exits 1.
2. Opens the pipe for writing. **This blocks until a reader opens the other end**: no compile and no CPU before
   then. A launcher blocked here is an idle sh (about 1-2 MB) and the service shows `active (running)`.
3. Once the open returns, looks at `/run/comet/user/want-others` without following a link (`stat`, no `-L`): a
   plain file there means wide (§6).
4. Becomes bpftrace: `exec /usr/bin/bpftrace -B line -q /usr/local/libexec/comet/SCRIPT UID`, its stdout the pipe,
   with `__BPFTRACE_NOTIFY_PROBES_ATTACHED=1` in its environment (§7.1). The pid stays the same (`MainPID` is the
   launcher's, then bpftrace's).

**What ends a run:**
- **The reader closing.** bpftrace's next write (a heartbeat comes every second) raises SIGPIPE, and it ends within
  about a second (checked in the trial: 0.2 s with 0.1 s ticks). systemd counts SIGPIPE as a clean exit. This is the
  stop on Linux: **no `comet.stop` job and no renewal**. bpftrace never runs on deaf, since the unit never ignores
  SIGPIPE (with it ignored, the trial's bpftrace ran on and sent a new reader nothing).
- `systemctl stop` (shutdown, the removal paste): SIGINT, bpftrace detaches and exits; SIGKILL after 10 s.
- A failure: a script that doesn't load, the launcher's refusal, the 16 MB `.err` cap, 1 GB of memory.
- When a run ends while its want file still exists, the path unit starts the service again at once (systemd.path:
  "monitored paths are checked immediately again, and the service accordingly restarted instantly"). The new
  launcher then blocks in open() until a reader comes.

**The start limit:** every start counts, clean or not. The 11th start of one kind within 60 s fails it: the
service gets `Result=start-limit-hit` and its path unit fails with `unit-start-limit-hit`, and only root can reset
them (`systemctl reset-failed comet-watch@KIND.service comet-watch@KIND.path`, then
`systemctl start comet-watch@KIND.path`). This stops a script that fails to load from compiling again and again.
So the engine must not close and reopen one kind's pipe more than about 5 times a minute (a wide switch at most
every 10 s, say). An engine that dies and restarts costs one start per wanted kind (the restart that blocks in
open(); the new engine's open wakes that same launcher).

## 5. What the engine does

**To start a kind:** make or remove `user/want-others` first (§6), open the pipe's read end (`O_RDONLY|O_NONBLOCK`,
then poll), then make `user/want-KIND` (an empty plain file). The order of the last two doesn't matter on Linux: a
launcher waits in open() for the reader either way.

**To stop a kind:** remove `user/want-KIND` first, then close the read end. Closed first, the run ends while the
want file is still there, and the path unit starts a launcher that then waits for nothing (harmless, but a start).

**At start:** remove want files a dead engine left (plain files and links only, as on the Mac). A launcher may be
blocked in open() from before: it stays so, at no cost, until the next reader of that pipe, which it then serves.

**Never open a pipe's read end except to read the watcher.** Opening one (doctor included) wakes a blocked launcher:
a compile (about 4 s of one core, 200-290 MB) for nothing, and a start. doctor checks pipes with `lstat` only.

**Reading:**
- Before the first writer arrives, `read()` returns 0 and `poll()` says nothing. After a writer has gone, `poll()`
  reports POLLHUP until the next writer comes, so a reader that keeps the fd must not spin on POLLHUP (sleep and
  poll again, or reopen). An fd opened `O_RDWR` (Linux allows it on a FIFO) never sees EOF and stops the POLLHUP,
  because it counts as a writer; then a dead watcher shows only as missing heartbeats, and closing it still
  stops bpftrace. The engine picks one.
- One open read end can see several runs: when a run ends and the path unit starts the next, the new bpftrace
  writes into the same FIFO. **A header starts a new run** (§7).
- The pipe holds 64 KB; the engine may raise it with `F_SETPIPE_SZ` up to `/proc/sys/fs/pipe-max-size` (1 MB by
  default). A reader that falls behind makes bpftrace block on write; its ring buffer then fills and the kernel drops
  records, which show as SEQ gaps (§7). Memory stays bounded.

**After closing, before reopening** (a wide switch, or any restart on purpose): wait until the old run has ended,
or the reopen hands it a reader again and it never sees SIGPIPE. Read `systemctl show -p MainPID --value
comet-watch@KIND.service` before closing, then poll every 100 ms until it differs (or is 0), for at most 3 s.
`systemctl show` needs no root.

## 6. Wide mode ("others")

- The engine makes `/run/comet/user/want-others` (a plain file) while `show.others` is on and it wants a watcher.
  It starts nothing by itself: there's no `comet-watch@others.path`.
- Each launcher looks at it once, after its open() returns. To switch a running kind, close its read end, wait for
  its run to end (§5), and reopen. The next header's `wide=` says which script runs: if it isn't the one asked
  for (the file changed in between), switch again.
- The cost is about 1 s plus a compile (about 4 s) of missed time per kind, and one start each.
- While it's on, the pipes carry every account's events with their arguments (never environments: the scripts
  read only the argument area of a new program), and any program of the owner's can make the file. The engine
  still drops other accounts' lines unless `show.others` is on; the uid fields say whose a line is.
- Init (the view of the whole computer, folder `/`) needs nothing extra: the default scripts already see every path
  the owner's processes touch, inside the space or not.

## 7. The stream

Text lines, each ending in `\n`. Strings are `N:BYTES`: a decimal byte count, a colon, then exactly N raw bytes,
which may hold spaces and newlines (never NUL). **Parse by lengths, never by splitting lines or fields after a
string starts.** Numbers are decimal unless noted. Lines from one run come in about T order (§7.5).

### 7.1 Before the header

Skip everything until the first line starting `# comet `. bpftrace prints compile warnings there (none expected).
Count what was skipped.

One line there means something: `__BPFTRACE_NOTIFY_PROBES_ATTACHED`, which bpftrace 0.27 prints on stdout once every
probe is attached, just before it prints the header and the events it holds (its `begin` output is printed after
it). The moment it is read (the engine's own CLOCK_BOOTTIME) is when events became complete: events with an earlier
T may be missing. It is a hook of bpftrace's own tests, not a documented API (expected; LW4 checks it): without it,
use the first heartbeat (§7.2).

### 7.2 The header (first line of every run)

    # comet 2 kind=events uid=1000 wide=0 boot_ns=123456789012 wall=2026-12-13T01:37:40.123456+0100

- The format's version: `2` for `events` (its `r` lines say DIRS, §7.4), `1` for `close`, `readdir` and `stat`
  (their lines are the same in both). Version 1's `r` lines have no DIRS (the watcher before it): a reader takes
  both, and refuses (and says) a version it doesn't know.
- `kind=` one of §1's; `uid=` the owner's uid the launcher passed; `wide=` 0 or 1 (§6); `boot_ns=` CLOCK_BOOTTIME
  at that moment; `wall=` bpftrace's wall clock for that boot time (`%Y-%m-%dT%H:%M:%S.%f%z`).
- The header is printed by bpftrace's `begin`, which runs before the other probes attach. **Events can be missing
  until the first heartbeat**: count the time from the open to the first `# h` after the header as missed (the
  trial's attaches took about 36 ms; the compile before the header takes about 4 s for `comet.bt`, 2 s for the
  others).
- A new header in the same stream is a new run (a new bpftrace): reset the SEQ of every CPU.

### 7.3 The heartbeat

    # h boot_ns=123457789012 wall=2026-12-13T01:37:41.123456+0100

- Every second (`interval:s:1`), in every script. It maps boot time to wall time (wall minus boot), bounds the stop
  (a closed reader is noticed at the next heartbeat), and shows a watcher is alive: no heartbeat for over 3 s
  means the run has ended or stalls.
- Other lines starting `# ` are comments (none are printed now); ignore them.

### 7.4 Event lines

Every event line starts with the same eleven fields:

    K CPU SEQ T PID START PPID UID EUID LUID N:COMM

| field | meaning |
|---|---|
| K | the kind letter (below) |
| CPU | the CPU the probe ran on |
| SEQ | 1, 2, 3 ... per CPU and per run: a gap means lines were lost (count them as missed). A repeat (two probes interleaved on one CPU) is possible but wasn't seen; don't treat it as an error |
| T | CLOCK_BOOTTIME ns of the event; the same clock in every pipe, so the pipes merge on T |
| PID | the process (thread group) id |
| START | the start time of the process's group leader, boot ns: with PID, the process's identity across pid reuse |
| PPID | the current parent's process id (Linux reparents orphans, so keep the family from `f`) |
| UID, EUID | the real and effective uid |
| LUID | the login uid (the audit login id of the session, kept across sudo); 4294967295 when unset |
| COMM | the thread's name, up to 15 bytes (node renames its main thread: name a program by its `x` line's EXE) |

The fields after them, by kind:

| line | fields after COMM | meaning |
|---|---|---|
| `o` | `FLAGS MODE N:PATH` | opened. FLAGS: 1 read, 2 write, 4 made by this open, 8 O_TRUNC, 16 opened to be run (the exec's own open), 32 O_APPEND. MODE: the file's mode in octal with its type bits (100644 a file, 40755 a folder, 20620 a device ...) |
| `c` | `MODE N:PATH N:TARGET` | made: a folder (MODE 40xxx, its mode as made), a symlink (120777, TARGET its text), a FIFO, socket or device (the mode asked for). TARGET is `0:` but for symlinks. Regular files made by open() are `o` lines with FLAGS 4 |
| `u` | `MODE N:PATH` | deleted (unlink or rmdir); MODE what it was |
| `r` | `FLAGS EXISTED DIRS N:FROM N:TO` | renamed. FLAGS: renameat2's (1 NOREPLACE, 2 EXCHANGE, 4 WHITEOUT; coreutils mv tries NOREPLACE first). EXISTED 1: something was at TO and was replaced. DIRS (version 2 on; read from the inodes' modes in the rename's security hook, before it): 1 what was at FROM is a folder (a folder moved), 2 what was at TO is (a folder replaced, or in an EXCHANGE the folder now at FROM). Version 1's `r` has no DIRS |
| `l` | `N:FROM N:TO` | hard-linked: TO is a new name of FROM |
| `t` | `N:PATH` | cut short (truncate, ftruncate, or an open with O_TRUNC that cut a file) |
| `m` | `MODE N:PATH` | chmod: the new mode, with type bits |
| `w` | `UID GID N:PATH` | chown: the new owner and group, -1 for one left as it was |
| `F` | `OP RET N:PATH` | the kernel refused an operation after its security check (OP one of `u d c l r m w t`, RET the negative errno). No change happened: drop it |
| `f` | `CHILD CHILDSTART CHILDPPID` | forked a process (threads are not shown); CHILDSTART is the child's START |
| `x` | `HOW N:EXE ARGC ARGLEN ARGS` | ran a program, same PID and START. HOW 1: EXE is the full path of the file run (from its own open); 0: EXE is the path as execve was given it. ARGC: the argument count. ARGLEN: the argument area's size in bytes. ARGS: its first min(ARGLEN, 1020) bytes, each printed as `\x` and two hex digits (lowercase; accept either), the arguments separated by NUL bytes. Never the environment. For a `#!` script EXE is the interpreter, and the script's own path came just before as an `o` with FLAGS 16 on the same PID |
| `e` | `CODE` | the process ended (its last thread). CODE is the kernel's exit_code: the exit status times 256, or the signal number (plus 128 when it dumped core) |
| `C` | `CHANGED OPENER N:PATH` | (`close` only) the last reference to a regular file opened to write went. CHANGED 1: written, cut short or written through a mapping meanwhile. OPENER: the pid that opened it. The line's own PID is the closer's, which can be a child that inherited the fd, or another account's process. Nothing names the descriptor: when one process has a file open to write more than once, comet-core gives the first close that says changed the newest opening, the next the newest left, so the read's and the write's times can be each other's (the row's kinds stay right) |
| `D` | `N:PATH` | (`readdir` only) a process started listing a folder (its first getdents64 at offset 0) |
| `S` | `MODE N:PATH` | (`stat` only) a process read a file's details (stat, lstat, fstat, statx) |

### 7.5 Paths, order and other details

- **Paths** are bytes, as the process sees them (its root and its mounts). They are at most 1,023 bytes.
  - From `path()` (`o`, `t` of a truncate(2) by path, `C`, `D`, `S`): one that doesn't start with `/` is cut (a
    path over 1,023 bytes comes cut at the front, with no marker, plus a `File name too long` line in the `.err`)
    or a pseudo file (`anon_inode:[eventfd]`, `pipe:[123]`, `socket:[123]`). Count them, never match them to a
    space. A file deleted while open ends in ` (deleted)` there.
  - Walked by hand (`c`, `u`, `r`, `l`, `m`, `w`, `t` of ftruncate and O_TRUNC): one starting with `?` is cut
    (deeper than 64 levels or over 1,022 bytes); the rest is its tail.
  - Neither kind is ever cut silently at the end: strings print whole or as above (`str_trunc_trailer` is off,
    so N always matches the bytes printed). A symlink's TARGET over 1,023 bytes is cut at the end.
- **Order:** T, not arrival. In the trial 0.2% of lines came before an earlier T, by 4 ms at most: a 50 ms hold is
  plenty.
- **Which processes:** a line is printed when the process's uid, euid or login uid is the owner's (so his sudo's
  root processes are in, as on the Mac with auid), or any process in wide mode. The filter runs in the kernel. `C`
  lines name the closer, whoever it is.
- **Lost events:** SEQ gaps per CPU, plus missed time: a run's compile, the time to its first heartbeat, the time
  between a run's end and the next header, and a stalled heartbeat.

## 8. What doctor can check without root

- `/usr/bin/bpftrace --version` (0.27 or later), `uname -r` (say when the kernel changed since the last check, and
  run the live self-test), `/sys/kernel/btf/vmlinux` readable, `/sys/kernel/security/lockdown` (readable by anyone:
  `[none]` or `[integrity]` are fine, `[confidentiality]` stops bpftrace).
- Each file in §2: its owner, mode and type (root's, not writable by group or others), and its sha256 against
  `installed.sha256` (all of them are readable by anyone: `sha256sum -c` works without root). Against
  `make-paste.sh hashes` it says whether the installed watcher is this comet's or older.
- Every folder above them, `/`, `/usr`, `/usr/local`, `/usr/local/libexec` and `/usr/local/libexec/comet`, by
  `lstat`: a folder (not a link), root's, not writable by group or others (the install's check, §2). This
  matters more over time than at the install: a later `chown -R` of `/usr/local` (to run `npm -g` without sudo,
  say) gives any program of the owner's root through comet, and the sha256 list sits in the same folder.
- `/etc/fuse.conf` (readable by anyone): warn when a line starts, after any blanks, with `user_allow_other`
  (`grep '^[[:space:]]*user_allow_other'`), with §3's reason (a FUSE mount on `user/` can hang systemd); the
  install paste refuses then.
- Types and modes by number (`st_mode`), never by `stat`'s words, which follow the locale.
- §3 with `lstat`: `/run/comet` root's 755; each pipe a FIFO of his, 600; `user/` his, 700; each `.err` root's 644
  and whether it's empty (name its lines' kinds: `WARNING`, `ERROR`, `Lost N events`, the launcher's
  `comet-watch:` sentences).
- `systemctl is-enabled` and `is-active` of each `comet-watch@KIND.path`, and `systemctl show -p
  ActiveState,SubState,Result,ExecMainCode,ExecMainStatus,NRestarts,MainPID comet-watch@KIND.service`. A path
  unit in `failed` with `unit-start-limit-hit` gets the reset sentence of §4 (root's).
- Whether a kind runs or waits: `/proc/MAINPID/comm` is `sh` while the launcher waits in open() (its `cmdline` is
  `/usr/bin/sh /usr/local/libexec/comet/comet-watch KIND`) and `bpftrace` once it runs (anyone may read both). Its memory and CPU: `/proc/MAINPID/status` (VmRSS, RssAnon,
  RssFile) and `/proc/MAINPID/stat`.
- The live self-test (LW5) is the only check of whether each kind's events really arrive. A later kernel can inline
  a function a probe attaches to, and the probe then loads but never fires (the trial found three).

## 9. Fixtures

`watch/linux/tests/fixtures/` holds streams in this format (written by `tests/make-fixtures.py`, not recorded:
no one's real paths), each with its expected parse as JSON lines, and `tests/check-format.py` is a reference
parser that reads them by this contract and checks that every `printf` in the scripts prints the fields §7.4 lists,
in order. Real recordings come in LW4; LW2's own fixtures come from the trial's workload lines, scrubbed.
