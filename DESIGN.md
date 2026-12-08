# Comet: design

Comet is a space monitor for Herdr. It shows, as a live picture, what agents and other programs do to the files of one Herdr space, inside its project and outside it. Nothing is built yet. This document is the plan to build from.

## 0. How to read this

- **Decided:** the owner decided it, in their own words or by approving a picture or a suggestion. Build it as written.
- **Recommended:** the owner has seen it but not decided. It's the default plan. Confirm it before building the part that depends on it.
- **New:** first written here. Treat it as a starting point and ask before building on it.
- **The name is comet** (the owner's choice, Dec 7 2026). The engine is `comet-core`; the Herdr mod and layout are both `comet`.
- `mockup/mockup.png` is the agreed look, drawn by `mockup/make_mockup.py`. Match it.
- One example runs through the whole document, the same scene as the picture: the Herdr space **rift**, whose project folder is `~/Repos/rift`, 12 seconds after Kiro started `cargo test`, while the owner types in `src/main.rs` with nvim. Kiro has also run `cat ~/.ssh/id_ed25519`.
- §13 lists the open decisions, §14 says how the owner wants the work done, and the appendix lists the facts that were checked.

## 1. Goal

**Decided:**
- Show what's happening to a space "so I know exactly what an agent or a process is doing on a project": every file read or written, by which process (an agent, a command it ran, or anything else), including files outside the project.
- Visual, "not like htop output": a beautiful visual debugger. "If kiro is running I can see just the visuals to understand what's going on."
- Everything works in realtime.
- Mac and Linux are both full targets. Windows isn't.

## 2. What it looks like

**Decided** (the owner on the picture: "I like how it looks", then "It looks nice" for the dotted trails and "the meter makes sense"):
- **Its own layout.** The monitor is a Herdr layout for one space. The window shows a top bar, the map, the Inspector on the right and a hint line along the bottom. It shows no terminals.
- **Boxes are files**, inside a box for their folder. File boxes all have one size and sit in name order. The big frame is the project folder, titled with its path (`~/Repos/rift`). The folder's own files (Cargo.toml, README.md and so on) sit in a row at its bottom.
- **Color says what was done:** teal read, amber written, green new (created while watched), dark untouched. **Brightness says how recently**, and it fades. A box touched right now glows softly.
- **The meter says how often:** a thin bar along the bottom of each box, in the box's color, grows with how often the file was touched. Each folder has a bar under its name. Boxes never change size.
- **Folded folders** show a field of dots instead of their files. The dots light up where files are being touched, a badge gives the count, and a › sits before the name. `target` (git ignores it) and `.git` start folded.
- **Circles are processes**, with the name on a tag above. A circle sits at the bottom right of the file its process touched last. It glows while the process runs. A process that has ended stays a few seconds, dim.
- **Circles move** from file to file instead of jumping.
- **Trails are dotted.** Behind a moving circle, dots show where it was: small and faint at the oldest end, bigger and brighter toward the circle, and a larger dot on each file it passed.
- **Families share a color:** everything an agent started has the agent's color (Kiro violet). The owner's own terminals are white.
- **Repeats fold:** processes with one name and one parent are one circle with a count bubble (rustc with 12).
- **Outside:** a dashed area under the frame holds files outside the project: ~/.ssh/id_ed25519, $TMPDIR/rustdoctest (86 files), ~/.gitconfig, ~/.cargo/registry (1,204 files). A crossed-out eye with a number beside the word "outside" counts the library reads that aren't drawn.
- **Sensitive files** (~/.ssh and the like) always show, red with a glow. A red triangle with a count in the top bar counts them.
- **Hover and click:** the hint line says in words what the pointer is on ("~/.ssh/id_ed25519 · read 4 s ago by cat (pid 5120), which kiro ran · outside rift") and, on the right, what a click does. A click shows the thing in the Inspector.
- **The Inspector, for a process** (cargo in the picture): name and running time, the command, pid, parent chain (kiro › bash), tab (rift › tab 1), start time, how many files it read and wrote with how many of those were outside (↗), the last 30 seconds as bars (reads up in teal, writes down in amber), its children, and its files with counts and how long ago. **For a file:** who read or wrote it, how often and when.
- **The top bar:** room for macOS's window buttons, the space name, the red alert count, the always-watched mark (§4, not in the picture yet) and a **← RAM** button that goes back.

Colors (from the picture; RAM's theme):

| part | color |
|---|---|
| background | `#0a100d` |
| text | `#c8f7d3` |
| read | `#6fe3d3` |
| written | `#ffb547` |
| new | `#7ee2a0` |
| sensitive | `#ff6b6b` |
| Kiro's processes | `#b48cff` |
| the owner's own processes | `#e8efe9` |

The font is JetBrains Mono. Sizes, gaps, corners and the trail's dot spacing (10 px) are in make_mockup.py.

**New:** other agents get their own colors, in the order their terminals appear: `#6ec1ff`, `#ff8fd1`, `#f5e27a`, then round again.

## 3. How it behaves

**Decided:** it's realtime, circles move, trails are dotted, and the meter shows how often.

**Decided** (Dec 8 2026: "I can set trail count. With more trail count I can see a more detailed trail"): a trail holds the last N files its process touched, however long ago, its older dots fading with their age. N is a setting in comet's settings window (§9), from 2 to 50, 8 by default.

**Recommended** (sent to the owner, not decided):
- **A touch** is a process opening a file to read or write it. The 12 rustcs reading scan.rs are 12 touches. One save in nvim is 1 touch, however many blocks it writes.
- **The meter's score:** each touch adds 1, and the score halves every 10 minutes. So 16 touches 10 minutes ago weigh the same as 8 touches now. Reads and writes count the same, since the color already says which. A folder's score is its files' scores added up. The bar uses a log scale: every ten times more adds the same length. The busiest file in the project gets a full bar, and outside files and folders are each compared among themselves. The Inspector keeps plain numbers ("touched 16 times, last 10 min ago").
- **Realtime:** a box lights up about a tenth of a second after the touch.
- **Moving:** the box lights up at once and the circle arrives about 0.2 s later, so the movement never holds the picture back. When a process touches files faster than a circle can move (rustc reading 50 files a second), the circle heads straight for the newest file, and the trail still gets a dot on every file. The dots fill in behind the moving circle.

**New** (numbers to tune once it runs):
- Brightness is full at a touch and fades to a resting tint (15%) over 30 s. The soft glow means touched in the last second.
- An ended process stays 5 s, dim, then goes with its trail.
- **Library reads** are reads (never writes) of the system's own files and toolchains. They're counted but not drawn. Mac: `/System`, `/usr` (not `/usr/local`), `/Library`, `/Applications`, `/private/var/db`, `/opt/homebrew/Cellar`. Linux: `/usr`, `/lib`, `/lib64`, `/etc`, `/proc`, `/sys`, `/dev`. Both: `~/.rustup`, `~/.cache`, and each program reading its own executable and libraries. The list lives in the settings file (§7).
- **Sensitive places:** `~/.ssh`, `~/.gnupg`, `~/.aws`, `~/.config/gh`, `~/.netrc`, `~/.git-credentials`, `~/.docker/config.json`, `~/.kube/config`, `~/Library/Keychains`, and any `.env` or `.env.*` file in the project. Any read or write there is an alert. The list lives in the settings file too.
- **Outside grouping:** an outside file shows alone. When several touched files share a folder two levels below home or the temp folder, they show as one box named after that folder, with a count (`~/.cargo/registry`, `$TMPDIR/rustdoctest`).

## 4. Watching per space

**Decided** (the owner: "for some spaces I want to watch all time and for some only when I launch", then "Yes I like your suggestions" to these details):
- Each space has a "watch all the time" setting. Off is the default for new spaces: the space is watched only while its monitor is open. On means it's watched even while the owner works in RAM, so opening the monitor an hour later still shows that a cat Kiro ran read the SSH key.
- The setting lives in RAM's settings window, in a Monitor section with one row and a checkbox per space. In the monitor's top bar, a small mark shows the space is watched all the time, and a click on it flips the setting. It gets a key too (§13).
- One watcher serves every space. It runs while any space is set to on or any monitor is open. Events outside the watched spaces are thrown away at once.
- An always-on space keeps a short record per file and per process (who read or wrote it, how often, when), not every event, in memory only. Nothing about the owner's files is written to disk.
- Opening the monitor of an always-on space: the red triangle counts alerts since the owner last looked, and a click on a file or process shows its record in the Inspector.

## 5. The parts

**Decided:** a separate program does the heavy work, and the monitor only draws what it gives ("Should we have a separate space monitor written separately that takes care of the heavy load under the hood. The visuals uses that to draw."). One watcher serves every space (§4).

**Recommended** (the agent's answer to that question; the owner didn't object):
1. **The watcher** runs as root, because only root can learn which process opened which file. It passes the OS's file and process events on and does nothing else. Mac: Apple's eslogger (**Decided** Dec 8 2026, after phase 0 tried it beside Objective-See's FileMonitor and ProcessMonitor: "we'll go with eslogger then"). Linux: eBPF, through a bpftrace script.
2. **The engine, `comet-core`,** is a Rust program running as the owner, like rift. It works out which space each process belongs to, keeps the scores, trails and records, and builds the data for the picture.
3. **The monitor** is a Herdr mod in JavaScript (Herdr mods can only be JavaScript). It only draws what the engine gives it.

**New:** the engine hands the picture to the mod through a command, `comet-core next`, not a file, so nothing about the owner's files lands on disk (§4). Herdr's `exec` returns a program's output only when the program ends, and `next` fits that: it waits until there's something new, prints it and exits (§7).

## 6. The watcher

**Decided:** eslogger on the Mac (§5). **Recommended:** eBPF on Linux, which phase 0 checks on the PC. **New:** everything else in this section. The Mac's part is built (watch/mac) and was checked in phase 0; the appendix has what it found.

**Rules:**
- Root runs only files root owns. Nothing in the owner's home is ever run as root, so a program running as the owner can't use the watcher to become root.
- It only watches. eslogger's events and bpftrace's probes can't block anything.
- Installing it needs `sudo`, which agents can't run. The agent prepares the files and the exact commands, and the owner runs them.

**What it watches** (**Decided** Dec 8 2026; the owner: "We'll have default events. But we can enable more if we want", and "we'll keep the UI clean with sane defaults but give the user ability to toggle them if they want to"):
- On by default: files opened (to read or to write), made, renamed, deleted, linked, copied and cut short, a file's mode or owner changed (chmod, chown), and programs starting and ending.
- Off until switched on in comet's settings (§9): exact changes (each file's close, which says whether a file opened for writing was really changed; closes are over half of all the events a Mac makes), every write call, folder listings, and reads of a file's details (stat, a great many events).
- Left out: the rest of what the OS can report (logins, screen sharing, kernel extensions and the like), which says nothing about a project's files.
- One setting for every space: there's one watcher, so a kind costs the same whichever space shows it.
- Each kind that can be switched on has a watcher and a pipe of its own, so one left off costs nothing.

**Mac** (watch/mac, installed Dec 8 2026):
- Apple's eslogger (`/usr/bin/eslogger`, part of macOS) prints Endpoint Security's events as JSON lines modelled on `es_message_t`, each with a `schema_version` (1 on macOS 26.7). Apple's manual says the format isn't an API and may change between releases, so comet-core checks the version, and `doctor` says when an update changed it.
- It needs root and Full Disk Access, which goes to eslogger itself, so eslogger must be its launchd job's own program. Started from a `/bin/sh` script, it was refused ("responsible process needs TCC Full Disk Access authorization"), and giving `/bin/sh` Full Disk Access is out.
- Four jobs in `/Library/LaunchDaemons/`, all root's:
  - `comet.pipes`, at boot: makes `/var/run/comet` (root's, 755) and in it, in this order, a pipe file for each watcher (the owner's, 600: `events.pipe`, `close.pipe`, and so on) and `user/` (the owner's folder, 700).
  - `comet.watch`: eslogger with the default kinds (`open create rename unlink link clone copyfile truncate setmode setowner exec fork exit`) into `events.pipe`, while `/var/run/comet/user/want` exists (KeepAlive's PathState).
  - `comet.watch.<kind>`: one kind that can be switched on, into its own pipe, while `user/want-<kind>` exists. `comet.watch.close` is built; write, readdir and stat follow the same way.
  - `comet.stop`, run whenever `user/` changes and once a minute (ThrottleInterval 1): it removes a want file comet-core stopped renewing for over a minute, then ends with TERM each watcher whose want file is gone.
- Why so (phase 0): when the want file lived in the owner's home, eslogger once started before its pipe was made, so launchd made a plain file in the pipe's place (root's, readable by every account), and eslogger wrote into it with nothing to stop it. In `user/`, made after the pipes, a want file can't exist before its pipe. And eslogger doesn't end when its pipe's reader goes (it carries on, and writes again once a reader comes back), while launchd never stops a running job when its PathState turns false: hence `comet.stop`.
- `/var/run` empties at every boot, the want files with it. comet-core makes them again after the owner logs in.
- What it costs: eslogger sees every program's files, so its cost follows how busy the whole Mac is, not the space watched. In phase 0 the default kinds took 12-15% of one core at 700-800 events a second, and exact changes 14% more; the two together reached 31% while the Mac was busier. Only an Endpoint Security client of our own could watch less, and that needs an entitlement Apple grants to security vendors.

**Linux:**
- A bpftrace script, `/usr/local/libexec/comet/comet.bt` (owned by root), prints one line per event:
  - from `fentry:vmlinux:security_file_open`: the pid, the parent pid, the process name, the full path (`path(args.file->f_path)`), and read or write from the file's open flags
  - from `tracepoint:sched:sched_process_fork`, `sched_process_exec` and `sched_process_exit`: the process tree
  - creates, renames and deletes: probes chosen in phase 0
- bpftrace comes from the system's packages (pacman on the PC) and runs as root.
- To check in phase 0: that `path()` works on the PC's kernel, plus the same questions as on the Mac.

**Starting and stopping on demand:**
- comet-core wants a watcher while any space is watched all the time or any monitor is open. It opens its end of the watcher's pipe, then makes the watcher's want file, touches the file every 20 s while it wants the watcher, and removes it when it doesn't. If comet-core dies, the file stops being renewed, and the watcher ends within about two minutes.
- **Mac:** the jobs above. In phase 0 eslogger ran 0.2 s after its want file appeared, and ended 1.1 s after it went.
- **Linux:** a systemd path unit starts a service when the want file appears. The service runs bpftrace with its output going to `/run/comet/events.pipe`, a pipe file made at boot (systemd-tmpfiles can make one). Linux has no Full Disk Access, so a script may make the pipe and then become bpftrace. To check in phase 0 on the PC: all of this, and whether bpftrace, like eslogger, carries on when its reader goes.

**Known limit:** the pipes carry every user's events, and the engine drops other users' events by their uid. That's fine on single-user machines.

## 7. The engine: comet-core

**New**, built on §2 to §5.

**Where it runs:** as the owner, started at login by a user service (`~/Library/LaunchAgents/comet.engine.plist` on the Mac, `~/.config/systemd/user/comet.service` on Linux). It logs errors only, never file paths, so nothing about the owner's files reaches a log either.

**What it reads:**
- The watcher's pipes (§6): `events.pipe`, and the pipe of each kind switched on. Their lines are merged in the order of their own times (`time`), since eslogger's lines can come a few microseconds out of order.
- Herdr, for the spaces and their terminals:
  - `herdr-app ls`: each space's id, name and folder, and its tabs' terminal addresses
  - `hc get <terminal> --json`: the terminal's shell pid (`pid`) and its space (`labels["herdr.space"]`, the same id)
  - `hc ls --json`: which program each terminal runs (`agent` reads `kiro-cli` for Kiro, `zsh` for a plain shell)
  - `hc events --json`: its first line holds every terminal's record (`address`, `pid` = its shell, `labels` with `herdr.space` and `herdr.tab`, `foreground`), then comes a line per change (`created`, `foreground`, `finished`, `removed`; the appendix has their fields)
- Its settings: `~/.config/comet/settings.json` (the library and sensitive lists, the half-life, the trail length, the event kinds switched on) and `~/.config/comet/always.json` (the always-on spaces).

**What it works out:**
- **Families:** each Herdr terminal's shell is a root. A process belongs to the terminal (and space) whose shell is among its ancestors. The Mac's events list the ancestors. On Linux the engine keeps its own tree from fork events. A process is known by its pid plus its start time (`start_time`), since pids get reused; eslogger's pid version changes at every exec, so it can't be the key. On the Mac `/bin/sh` starts bash with the same arguments, so one shell command is two execs in a row: the process keeps its id and takes the newer name.
- **Written or only read:** a file counts as written when a process opens it to write (open's flags), makes it, cuts it short, renames something onto it, links or copies something to it, or changes its mode or owner. With exact changes on, an opening to write counts only once a close says the file changed.
- **Dropped at once:** every exec's environment (it can hold tokens), and other users' events.
- **Missed events:** eslogger drops events when comet-core falls behind (its queue in the kernel fills up). comet-core counts the gaps in `global_seq_num` and says how many were missed (§13).
- **Agent or owner:** a terminal running an agent colors its whole tree in that agent's color. Any other terminal is the owner's (white).
- **Inside or outside:** a path under the space's folder is inside. Anything else is outside.
- **Touches, scores, brightness, trails, folding, grouping, hidden library reads and alerts**, by the rules in §3.
- **The project's files:** it lists the space's folder once, following .gitignore (the `ignore` crate, as ripgrep does). Ignored folders and `.git` become folded entries with a file count. Creates, renames and deletes from the watcher keep the list current.
- **Records** for always-on spaces (§4), in memory only.

**Commands.** They print JSON. Run in a terminal, they write errors for people, as rift does.
- `comet-core serve`: the engine itself; the user service runs it. It makes, renews and removes the watchers' want files (§6). It listens on a socket, `~/.local/state/comet/sock`, in a folder only the owner can open (mode 700).
- `comet-core next --space ID [--after SEQ] [--wait 20]`: prints the space's newest picture as soon as there's one newer than SEQ, or the current one after 20 s. While a monitor keeps calling it, the space counts as open; 25 s without a call means the monitor closed.
- `comet-core seen --space ID`: the owner just looked (the monitor is closing). The alert count starts again from here.
- `comet-core always [ID on|off]`: shows or changes the always-on spaces. RAM's settings window and the monitor's mark run it.
- `comet-core replay EVENTS... --herdr HERDR.json`: runs recorded watcher lines and a recorded Herdr state through the same code, on a clock taken from the recording, and prints the pictures at the times asked for. Tests use it.
- `comet-core doctor`: checks every piece and says plainly what's missing (the watcher's files, Full Disk Access, events arriving, Herdr reachable, folder modes).

**The picture.** `next` prints one. `seq` grows by one each time something changed, at most 10 times a second.
```json
{
  "seq": 1842, "at": 1765112551234,
  "space": {"id": "sp…", "name": "rift", "folder": "/Users/owner/Repos/rift", "always": false},
  "files": [
    {"path": "src", "folder": true, "score": 93.0},
    {"path": "src/main.rs", "did": "write", "last": 1765112551100, "score": 7.0},
    {"path": "src/patch.rs"},
    {"path": "target", "folder": true, "folded": true, "count": 2341, "score": 2341.0, "cells": [0.1, 0.8]}
  ],
  "outside": [
    {"path": "~/.ssh/id_ed25519", "did": "read", "last": 1765112547200, "score": 1.0, "sensitive": true},
    {"path": "~/.cargo/registry", "count": 1204, "did": "read", "last": 1765112550200, "score": 1204.0}
  ],
  "procs": [
    {"id": "4710@1765112539000", "pid": 4710, "name": "cargo", "argv": ["cargo", "test"],
     "terminal": "t3", "tab": "1", "agent": "kiro", "parent": "4702@1765112538100",
     "running": true, "started": 1765112539000, "ended": null, "count": 1,
     "at": "target",
     "trail": [["Cargo.lock", 1765112543000], ["Cargo.toml", 1765112544000], ["~/.cargo/registry", 1765112550000]],
     "read": 1530, "written": 2427, "read_out": 1204, "written_out": 86,
     "last30": {"read": [0, 3], "written": [0, 1]},
     "files": [["target/", 2341, 1765112551200], ["~/.cargo/registry", 1204, 1765112550200]]}
  ],
  "alerts": [{"path": "~/.ssh/id_ed25519", "proc": "5120@1765112546900", "at": 1765112547200}],
  "unseen": 1,
  "hidden_reads": 14920,
  "missed": 0
}
```
- `files` lists every file and folder of the project, each folder before its files. A file never touched has only its path.
- `did` is the last thing done: `read`, `write` or `new`. Brightness comes from `last`.
- A folded folder's `cells` are its dot field, each between 0 and 1.
- `last30` has 30 one-second buckets, oldest first. The example is cut short.
- Repeats folded into one circle have a `count` above 1.
- `missed` counts the events the watcher dropped since the monitor opened.

## 8. The monitor (the mod)

Built to match §2. The choices in this section are **New**.

- **One block, one view.** The layout `layouts/comet.json` has one block for the whole window, running the mod `comet`. The view draws the top bar, the map, the Inspector and the hint line itself, each as a nested view (Herdr's retained nested views, `set_props`), so a change redraws only its part.
- **Which space:** the one shown when the monitor opens (the active one in `spaces()`).
- **Getting pictures:** a task loops `exec` of `comet-core next --space ID --after SEQ`, keeps the newest picture, and redraws the parts that changed. Run comet-core by its full path, since Herdr's PATH may not include `~/.local/bin` (check how RAM's Rift panel finds rift). Without comet-core, the map shows one line saying the engine isn't running, and the hint line says how to install it.
- **Not on screen, no calls:** showing another layout ends the monitor's mod copy (Herdr drops every mod copy of a layout it leaves: its `close()` runs, with 250 ms, and its pending `exec`s go with it), so it stops calling `next` by itself. Coming back starts a fresh copy.
- **Drawing:** the mod lays out every box itself, with absolute positions from the picture's `files` and `outside`, as make_mockup.py does, when a picture arrives. Trails and folded fields are dashed strokes in `window.paint_path` layers: a path for each step of a trail, and a folded field's grid as one path of dashed rows, with its lit cells as small boxes. In phase 0 that built a 300-box map with 15 circles in 4.9 ms of Herdr's engine, against 22 ms with every dot its own element and over 50 ms (refused) with the dots as round shapes in paths. Herdr's dashes have square ends, so round dots stay only where there are few: those beside each circle, and the one on each file a trail passed.
- **Moving circles:** each circle is an element with `.spring("left")` and `.spring("top")` (damping 1, no overshoot), so Herdr moves it natively between renders, with no JavaScript per frame. Its element id must be its process's id (`.id(...)`): without one a spring follows the element's place in the tree, which shifts as other circles come and go. A circle's first draw puts it in place at once, and with macOS's Reduce motion on it jumps. How it looks on screen waits for the PC.
- **Hover and click:** every hovered part has an id, because Herdr redraws a hover light at once only on parts with an id. The view keeps the hint line's text and the selection.
- **Speed:** Herdr refuses a render that takes over 50 ms, and its JavaScript runs about 4 times slower than node. Read Herdr's host data once per render, do the layout math when a picture arrives (not in render), and aim for under 15 ms.
- **The mark** in the top bar runs `comet-core always ID on|off`.
- **Settings:** a gear in the top bar opens comet's settings window (§9).
- **← RAM** runs `layout.switch` to the layout the monitor was opened from (`shared("comet.back")`), or to `ram` when that's unknown.
- **Closing:** when the monitor's view closes, it runs `comet-core seen --space ID`.

## 9. Opening, closing and RAM

**Decided:** it opens as its own layout for one space. RAM's settings window gets the Monitor section, the top bar gets the mark, and ← RAM goes back.

**Decided** (Dec 8 2026, "sounds good"): comet has a settings window of its own, opened from a gear in its top bar and laid out like RAM's and Herdr's. *Watch* lists the event kinds of §6, each with what it costs on this machine; *Map* holds the trail length (§3). RAM's settings window keeps only the Monitor section. The owner's rule for it, and for every option to come: "keep the UI clean with sane defaults but give the user ability to toggle them".

**New:**
- **A key:** suggested `^b M`, which is free in keys.json's prefix section today. It opens the monitor for the space on screen; pressed again, it goes back. keys.json gets `"shift-m": "prefix.monitor"` in `mod:prefix`. The prefix mod handles `monitor`: in the monitor it goes back; elsewhere it stores the shown layout's name in `comet.back` and runs `layout.switch {name: "comet"}`.
- **The command palette:** `mods/comet/mod.json` gets `"palette": [{"title": "Space monitor", "command": "layout.switch", "args": {"name": "comet"}, "words": "monitor files processes"}]`.
- **RAM's settings window:** a Monitor section with one row per space and a "Watch all the time" checkbox. It reads `comet-core always` and runs `comet-core always ID on|off`. Without comet-core, the section shows one line saying it isn't installed. This changes RAM, so RAM's own tests and rules apply (§14).
- The owner's Herdr config repo lets the new mod in with a `!/mods/comet/` line in its .gitignore.

## 10. Files and folders

**New:**
```
comet/               this folder (~/Desktop/Projects/comet)
  DESIGN.md          this document
  AGENTS.md          where a building agent starts
  mockup/            the agreed picture and the script that draws it
  core/              comet-core, a Rust crate
  watch/             the root part: watch/mac (the launchd jobs' .in files, fill.sh, a README), Linux's systemd files and comet.bt
  mod/               the Herdr mod (mods/comet) and layouts/comet.json
  tests/             recordings (fixtures/), the workload script, phase 0's probes (probes/), the mod's stub tests
```
Installed:
- `~/.local/bin/comet-core`, linked to the release build, as rift is
- `/usr/local/libexec/comet/comet.bt`, owned by root (Linux; nothing on the Mac, whose eslogger is the system's)
- `/Library/LaunchDaemons/comet.pipes.plist`, `comet.watch.plist`, `comet.watch.<kind>.plist` and `comet.stop.plist`, and `/var/run/comet/` made at boot (Mac); `/etc/systemd/system/comet-watch.path` and `comet-watch.service`, plus a tmpfiles.d entry for the pipe (Linux)
- `~/Library/LaunchAgents/comet.engine.plist` (Mac), `~/.config/systemd/user/comet.service` (Linux)
- `~/.config/comet/settings.json` and `always.json`; `~/.local/state/comet/` (mode 700) for the socket (the Mac's want files are in `/var/run/comet/user/`)
- `~/.config/herdr-app/mods/comet/` and `~/.config/herdr-app/layouts/comet.json`

## 11. Tests

**New:**
- **Never touch the owner's secrets.** Tests point the sensitive list at temp folders and never read the real `~/.ssh` or any other real secret.
- **No names in recordings.** A recording keeps only the processes comet would show. Before it's saved, the home folder becomes `/Users/owner` (Mac) or `/home/owner` (Linux), the temp folder `/private/var/folders/00/owner/T`, every exec's environment is emptied, and an event still naming the owner or their work is dropped, so no username or work name lands in the repo.
- **Engine, in Rust** (**Decided** Dec 8 2026: "let's write tests in rust too. Yes comet-core will use rust's speed and concurrency"): `cargo test` for the rules (score halving, families, inside or outside, grouping, folding, trails, alerts), and replay tests, also in Rust, that run `comet-core replay` over the recordings in `tests/fixtures/` and compare the pictures with saved answers. The workload checker and the recording cleaner phase 0 wrote in Python move into Rust. The recordings: phase 0's (the workload, and a `cargo test` in a temp copy of rift, on each machine), and phase 1's of the mockup's scene, each with a hand-written Herdr state that marks one terminal as Kiro's.
- **A workload script,** `tests/workload.sh`: in a temp project it reads, writes, creates, renames and deletes known files, runs a child that reads a fake secret, and starts 12 copies of one command. Phase 0 runs it under each watcher to check that every event arrives with the right process, parent and path.
- **The mod:** node tests with a strict stub like RAM's (it refuses what Herdr refuses), fed with saved pictures. They check: boxes in name order and one size, colors, meters, folded fields, outside grouping, circles at their last file, count bubbles, dim ended processes, trail dots, hint line texts, the Inspector's content, ← RAM and the mark.
- **The real app:** on the Linux PC's test copy of Herdr, never the owner's own window. Check the rift scene live during a real `cargo test` with screenshots against the picture, render times from Herdr's counters, and CPU while idle and while busy.

## 12. Build order

**New.** Ask the owner before each phase, and stop after it for their hand test.

- **Phase 0, answers first.** Settle every "check in phase 0" item:
  - the Mac's tools with root and Full Disk Access (the owner runs the sudo steps)
  - the bpftrace script on the PC
  - `hc events` lines, and whether space ids survive a Herdr restart
  - launchd and systemd starting and stopping on the want file
  - what a layout switch does to the monitor's mod copy
  - a probe mod on the PC's test copy: springs, the time of one `exec` round trip, the render time of a 300-box map with 15 circles

  Save the recordings in `tests/fixtures/`. **Done when** each answer is written into the appendix, and anything an answer breaks in this design has been brought to the owner. **Done on the Mac** (Dec 8 2026; the appendix has the answers). Waiting for the PC: the bpftrace script, systemd starting and stopping it, the probe mod's springs on screen, one `exec` round trip, GUI frame times, and the PC's recordings.
- **Phase 1, the engine on recordings.** Everything in §7 except live input, driven by `replay`. It starts by recording the mockup's scene in a temp copy of rift, with a fake secret (no sudo needed: a want file starts the watcher). **Done when** the replay tests pass on the Mac's recordings (and the PC's once it has them), and the scene's picture tells the mockup's story: cargo on target with its trail, rustc with 12 on scan.rs, kiro on err.rs, and cat on the fake secret with one alert.
- **Phase 2, live.** `serve`, Herdr input, the root jobs (prepared files, the owner's sudo), `doctor` and the user service. **Done when**, on each machine, `comet-core next --space <rift's id>` prints a live picture during a real `cargo test`, `doctor` finds nothing missing, and removing the want files stops the watchers (§6).
- **Phase 3, the monitor.** §8, first against saved pictures, then live. **Done when** the stub tests pass, the real app on the PC shows the rift scene matching the mockup, renders stay under 15 ms, and the owner has tried it.
- **Phase 4, Herdr and RAM.** The layout file, the palette entry, the key, ← RAM, the mark and RAM's Monitor section, set up on both machines. **Done when** the owner has tried it on the Mac, and on the PC when it's there.
- **Phase 5, install.** A README whose one prompt installs every tool: eslogger's Full Disk Access or bpftrace, the root jobs (the owner runs sudo), comet-core, the mod and the layout. **Done when** an install from the prompt works on the PC.

## 13. Open decisions

Each has a suggestion.
1. **Keys inside the monitor** (every click needs a key, and every key a click). Suggested:
   - `j`/`k`: the next or previous box
   - `[`/`]`: the next or previous running circle
   - `l`/`h`: unfold or fold the folder under the selection
   - `Enter`: open the file in `$EDITOR`, as Files does
   - `w`: turn watching all the time on or off
   - `o`: comet's settings, as RAM's `^b o`
   - `Esc`: clear the selection
   - `^b M`: go back
2. **Big projects** (a folder with hundreds of files, or a map bigger than the window). Suggested: a folder with more than 40 files starts folded, and a click or `l` unfolds it. Folders inside folders are boxes inside boxes, three levels deep; deeper ones start folded.
3. **Deleted and renamed files.** Suggested: a deleted file's box stays 10 s with its name crossed out, then goes. A renamed file keeps its history under its new name.
4. **Processes from outside the space** that touch its project (another space's agent, Spotlight, a backup tool). Suggested: gray circles marked as outside, without trails.
5. **Which machine first.** Suggested: whichever passes phase 0 first. The engine and the look are the same on both.
6. **The half-life** (§3). Suggested: 10 minutes.
7. **Missed events** (§7). Suggested: when the watcher dropped events because comet-core fell behind, a small count in the top bar ("missed 120"), its hint saying why.
8. **Spaces on another machine** (Herdr's spaces over ssh). The watcher here can't see another machine's files. Suggested: their monitor says it watches this machine only; comet on that machine could watch there later.
9. **Square dashes** (§8). Suggested: settle once we see the trails on screen.

## 14. How the owner wants the work done

- Ask before starting each phase ("go"), and stop after each one for the owner's hand test.
- Show any change to this document in chat before writing it.
- Give every question a suggested answer, in plain words with an example.
- Nothing internal goes into these files. Commits use the owner's personal identity, `officialparacite <184021683+officialparacite@users.noreply.github.com>`. No work alias, work email or internal links appear anywhere, pictures included.
- Never test in the owner's live Herdr window. Real-app tests run on the Linux PC's test copy. The PC isn't always there, so note what waits for it.
- Root and sudo steps are the owner's to run. The agent prepares them and checks the result.
- Rust for the engine and its tests (the owner, Dec 8 2026: "let's write tests in rust too"), bash for small scripts.
- A clean UI with sane defaults; anything more goes in settings (the owner: "keep the UI clean with sane defaults but give the user ability to toggle them").
- No backward compatibility while it's being built: change formats outright and update every reader.
- Saved notes to read first (Kiro memory titles): herdr-space-monitor-idea, no-testing-in-live-herdr-window, herdr-real-app-tests-on-linux-pc, herdr-mod-runtime-rules, herdr-mod-dev-facts, herdr-mod-files-and-tools-facts, herdr-mod-drag-and-real-tests, visual-cues-over-words-in-panels, herdr-app-config-preferences, ram-one-meaning-per-key-everywhere, group-layout-buttons-into-menus, mode-keys-toggle-off-and-open-plain, omniwm-avoid-keybind-conflicts, herdr-ram-layout, ram-tests-and-mutations, rift-diff-reviewer-tool, layout-install-includes-all-tools, user-deploys-and-commits-agent-verifies, personal-repos-use-officialparacite-identity, bash-for-cli-tools-python-for-tests, kiro-shell-long-jobs-background, no-backward-compat-while-building.

## Appendix: facts checked (on the owner's Mac unless noted)

### Phase 0's answers, on the Mac (Dec 8 2026; Herdr 0.1.20, hc 0.1.23, macOS 26.7)

**Space ids survive restarts.** A space's id is `sp` and 32 random hex digits, made when the space is (model.rs `fresh_id`). Herdr's core keeps the spaces in its document `herdr-app` (mirror_sync.rs `doc.get`/`doc.set`), saved in `~/.local/state/herdr-core/default/docs.json`, so the id stays across app and core restarts until the space is deleted. Checked: the 7 ids `herdr-app ls` gives are the 7 in that file.

**`hc events --json`.** The first line is a snapshot, `{channel, seq, terminals: [...]}`, each terminal's whole record (`address`, `pid` = its shell, `labels` with `herdr.space` and `herdr.tab`, `foreground` `{argv, cwd, name, pid}`, `state`, `created_ms`, ...). Then one JSON-RPC line per change, `{jsonrpc, method: "event", params: {type, terminal, seq, data}}`. Seen with a hidden test terminal: `created` (data: the whole record), `foreground` (`{argv, cwd, name, pid}`), `finished` (`{exit_code, finished_ms, reason, signal}`) and `removed` (`{}`). With `--doc herdr-app` the spaces document's changes come too, as type `doc`, but the first line doesn't carry the document: read that with `herdr-app ls`.

**A layout switch ends the monitor's copy.** Showing another layout drops every mod copy of the old one (window.rs `switch_layout` → `drop_layout_copies`: "Another layout: its mods start fresh"): its `close()` runs, with 250 ms, and its pending `exec`s go with it. Coming back starts a fresh copy.

**Springs** (crates/herdr-shell/src/materialize.rs, gpui-base `motion::spring`): `.spring("left" | "top", {response, damping, epsilon})` moves an element natively, frame by frame, with no JavaScript per frame. It works only on absolute pixel values, and it's keyed by the element's `.id()` (without one, by its place in the tree). The first value is taken at once (no glide in from 0); a new target mid-move keeps the position and the speed; with macOS's Reduce motion on, it jumps.

**Drawing speed** in Herdr's own engine (its QuickJS, under `herdr-app check`; tests/probes/render/run.sh). The building only, not GPUI's layout and painting, which need the real app:

| what | ms | elements |
|---|---|---|
| parse a 35 KB picture (300 files, 15 processes) | 0.43 | |
| place 300 boxes | 0.32 | |
| the whole view, every dot (trails, folded fields) a div | 22 | 9,916 |
| the same, dots as circles in `window.paint_path` layers | over 50 (refused) | |
| the same, dots as dashed strokes (a path per trail step) | 4.9 | 1,498 |
| only the 300 file boxes | 2.1 | 901 |
| only the circles and their dashed trails | 2.0 | 301 |

Herdr's paths have square ends (GPUI's default; a mod can't set round caps).

**eslogger, against the workload** (tests/workload.sh, checked by tests/check_workload.py, Dec 8 15:17-15:47): all 40 checks. Reads and writes told apart (open's `fflag`: 1 read, 10 write and append, 1026 write and truncate), renames with both names, deletes, hard links, the copy (`cp` here: create, truncate, write, close), new files and folders, an editor-style save, a fake secret read by a child of a step, and 12 copies of one command, each its own pid with the same parent. Names with a quote, backslashes or a newline, and a command full of them, came through exactly. All 440,489 lines were JSON. Times are in nanoseconds.
- A close says whether the file changed (`modified`), and it was right every time: true after writes and truncation, false after reads and after an open for writing that wrote nothing. Descriptors a shell copied close more than once; the last close says. A write event comes for every write call (dd's 64 writes made 64).
- The whole Mac's events, by kind, with write: close 39%, open 31%, write 27%, the rest 3%; about 2.1 KB an event.
- `cargo test` in a temp copy of rift (touch src/scan.rs, then the run, 3.4 s): 14,572 events from cargo's 144 processes, 4,300 a second; mostly close and open, then write, create, link (cargo hard-links its outputs), unlink, rename and clone. On this Mac git's hooks run inside it too.
- macOS's `/bin/sh` starts bash with the same arguments, so one shell command is two execs in a row.
- The pid version (`audit_token.pidversion`) changes at every exec, so a process is its pid and its `start_time`.
- Lines can come a few microseconds out of time order (an exec after the closes that followed it): order by `time` (or `mach_time`).
- An exec carries the program's environment (`env`), which can hold tokens.
- A file made reached the stream 4-265 ms later (read by a Python reader, 820-3,300 events a second then).

**Objective-See's FileMonitor 1.3.0 and ProcessMonitor 1.5.0** (December 2020; signed, notarized, their Endpoint Security profiles good until 2038) never started under launchd: when their parent is launchd they open their app window instead (main.m: `if(1 == getppid()) NSApplicationMain(...)`), so they run only from a terminal. Their sources showed more: no clone, copyfile, truncate or fork; an open's or a close's path only (no read or write, no changed); JSON written by hand, with paths not escaped and arguments only `"`-escaped, so a backslash, a quote or a newline breaks a line; empty arguments dropped; no start time or pid version.

**Starting and stopping on demand** (tests/probes/ondemand.py and cost.py; the jobs in watch/mac):
- Try 1: the want file in `~/.local/state/comet`, a job making the pipe at load. The owner's paste ran in under a second, so eslogger started before its pipe existed: launchd made a plain file (root's, 644) in the pipe's place, and eslogger wrote 1 GB into it in 6 minutes with nothing to stop it.
- Try 2: a `/bin/sh` script making the pipe and then becoming eslogger. macOS refused eslogger: "Failed to create ES client: Not permitted to create an ES Client, responsible process needs TCC Full Disk Access authorization". launchd tried again every 10 s while the want file was there.
- Try 3: the want file in `/var/run/comet/user/`. launchd noticed it though the job was loaded before that folder existed; events came 0.2 s after the want file. But eslogger doesn't end when its pipe's reader goes: it carries on, and writes again once a reader comes back. Nor does launchd stop a running job when its PathState turns false.
- Try 4: `comet.stop`. eslogger ended once its want file went (10-25 s later, launchd's throttle between runs) and 65 s after a reader died whose want file wasn't renewed.
- Try 5, the final set: as §6. Each watcher ended alone 1.1 s after its want file went, and neither started again.
- What eslogger cost (its CPU time read with `ps` through `hc exec`): without write, with close: 20-31% of one core at 1,500-3,300 events a second, and 16% over 140 s at 1,009 a second. The default kinds alone: 15.4% at 820 events a second (open is 94% of them). With exact changes too: 11.6% (694 events a second) plus 13.8% for the close watcher (976 a second).

**Fixtures** (tests/fixtures, made by tests/scrub_recording.py): the workload's 3,803 events (`mac-workload.jsonl`, with its manifest) and the cargo test's 14,227 (`mac-cargo-test.jsonl`). Both carry close and write events (recorded before they left the default set). 345 events of the Mac's work git hooks were left out.

### Checked before phase 0 (Dec 7 2026)

**Herdr 0.1.20:**
- One window shows one layout at a time. `layout.switch {name?}` shows `layouts/<name>.json`, or the next layout.
- A layout file's root sets `titlebar`, `traffic_lights` (RAM's: `[18, 18]`), `theme` and `font`. Blocks name a mod with `content: {mod, props}` and have a `size` in `px` or `weight` (layouts/ram.json).
- `"palette"` in mod.json adds command-palette entries: `[{title, command, args, words}]` (Herdr's AGENTS.md).
- Elements can animate later changes of `opacity`, `width`, `height`, `left` and `top` on their own, with `.transition(property, ms | {duration, delay, easing})` and `.spring(property, {response, damping, epsilon})` (gpui-kit.d.ts; not yet tried in a mod).
- `exec` returns `{code, stdout, stderr}` only when the program ends: at most 8 MiB, a 30 s timeout by default, 10 min at most. The `net` module is TCP only (`connect(host, port)`). `watchFolder` waits for changes under a folder.
- A render over 50 ms is refused. Herdr's JavaScript ran about 4 times slower than node (measured with RAM).
- `window.paint_path(path, background)` makes a drawn layer that can be placed like any element (mods/win98/kit.js).
- Free `^b` keys today (keys.json `mod:prefix`): e q t u B E M O Q U V Y Z.

**Herdr's commands:**
- `herdr-app ls`: `spaces` [{id, name, folder, machine, active, tabs [{id, name, active, settled, terminals [{terminal, pane, app, name, status, sub_agents}]}]}] and `recent`.
- `hc ls --json`: `terminals` [{address, agent, cwd, state, status, turn, where}]. `agent` reads `kiro-cli` or `zsh` here.
- `hc get <t> --json`: has `pid`, `labels` (`herdr.space` is the space's id; also `herdr.tab` and `where`), `foreground` {argv, cwd, name, pid} and `parent`.
- `hc events --json`: "Follow fact changes as they happen (one JSON line each when piped)".

**Objective-See's tools** (objective-see.org/products/utilities.html; checked Dec 7, not used: phase 0's answers above say why):
- FileMonitor "monitors file events (such as creation, modifications, and deletions)". Options: `-pretty`, `-skipApple`, `-filter <name>` (a suffix match on the file or process path). It needs root, and the app that starts it needs Full Disk Access. It must stay in its bundle. Events are one JSON object per line (example in §6).
- ProcessMonitor reports process start, fork and exit, with pid, path, ancestors, arguments, environment and signing information. It has the same options and needs.

**zoxide's scores** (github.com/ajeetdsouza/zoxide/wiki/Algorithm), behind the meter's score: a folder's score starts at 1 and each visit adds 1. When ranking, the score is ×4 if the last visit was within the hour, ×2 within a day, ÷2 within a week and ÷4 if older. When all the scores together pass a limit, every score shrinks and folders below 1 are removed.
