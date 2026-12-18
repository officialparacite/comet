# comet-core

Comet's engine (DESIGN.md §7). It turns the watcher's file and process events into the pictures
comet's Herdr mod draws: which files of a space were read, written or made, by which processes,
inside the project and outside it. `comet-core serve` runs it live, on the watcher's pipes and
Herdr; the mod asks it for pictures with `comet-core next`. `replay` runs it on recorded events
(the tests).

## Build and test

```sh
cargo build --release            # target/release/comet-core and comet-scrub
cargo test                       # the rules, replay over tests/fixtures, serve, doctor and the install on fakes
```

`tests/serve.rs` runs serve on a fake system in a temp folder: fake pipes, fake `hc` and
`herdr-app` scripts, the test writing eslogger's lines itself. `tests/install.rs` and
`tests/doctor.rs` (the Mac's) run watch/mac/README.md's sudo pastes, `install-engine.sh` and
doctor on a fake Mac (`tests/fake/`): a pretend root folder, a fake home, and a fake `launchctl`
that loads, prints and refuses as the real one does (its print copies the Mac's, line for line), and
runs each job as launchd would: a watcher while its want file is there, comet.stop's own script
whenever the names in `user/` change. None of them uses the real
`/var/run/comet`, `/Library/LaunchDaemons`, `~/Library/LaunchAgents`, `~/.config/comet` or
`~/.local/state/comet`, or the real launchd. serve's speed test prints what it measured:

```sh
cargo test --release --test serve serve_speed -- --nocapture       # COMET_SPEED_EVENTS=200000 for more
```

`tests/serve_lag.rs` plays a busy Mac's stream into serve (a cargo build and its tests: the
family's processes coming and going, launchd's children, processes whose parent no one names,
root's events), with a probe write every half second and a monitor asking `next --changes`, and
checks each write shows within a second and a half and every answer's `behind_ms` and
`backlog`. Its probe (ignored) prints the lag and serve's CPU at the rates `COMET_LAG_FAM`,
`COMET_LAG_OPENS`, `COMET_LAG_BG`, `COMET_LAG_ORPHANS`, `COMET_LAG_ROOT`, `COMET_LAG_SECS` and
`COMET_LAG_OUTSIDE` give (`COMET_LAG_TASKSET=CPU` pins serve to one CPU); `tests/lag_probe.rs`
(ignored) counts what the engine would wait on in the Mac's recordings:

```sh
cargo test --release --test serve_lag probe -- --ignored --nocapture
cargo test --release --test lag_probe -- --ignored --nocapture
```

Two listing tests make 100,000 and 1,000,000 empty files in a temp folder (removed after), so
they run only when asked:

```sh
cargo test --lib -- --ignored big_tree --nocapture --test-threads=1
```

`cargo test` checks the saved answers in `tests/fixtures/answers/`. When a change to the engine
changes a picture on purpose, write them again and read what changed before keeping it:

```sh
COMET_ANSWERS=write cargo test
git diff ../tests/fixtures/answers
```

## Live

```sh
comet-core serve
comet-core next --space ID [--after SEQ [--run RUN]] [--wait SECONDS] [--unfold PATH]... [--changes]
comet-core seen --space ID
comet-core open [--space ID]
comet-core close --space ID
comet-core always [ID on|off]
comet-core track --space mac [--terminal T on|off]
comet-core ls PATH [--space ID]
comet-core settings [trail N | kind KIND on|off | trail-style lines|dots | box-life SECONDS|never
                    | places fixed|packed | rank busiest|recent | grid-motion on|off
                    | start TICKS | feed TICKS | tick SECONDS|stopped | show KEY on|off]
comet-core execs [--after N [--run RUN]] [--wait SECONDS]
comet-core doctor [--quick]
```

Every answer is one JSON line on stdout, starting `{"comet":1,"kind":...`; an error is
`{"comet":1,"kind":"error","code":CODE,"message":TEXT,"help":TEXT}` with exit code 1 (in a
terminal, written for people). The codes: `no_engine` (serve isn't running), `no_space`,
`other_machine` (the space is on another machine: comet watches this one), `bad_args`,
`bad_settings`, `running` (another serve runs on this state folder: the second serve says so and
ends well, exit 0), `io` (a file or folder couldn't be read or written, or `next` ran past its wait
while the space's folder was still being looked for or listed, or serve has too many connections
open at once).

- **`serve`** is the engine. Its launch agent runs the installed copy,
  `~/.local/libexec/comet/comet-core`, at login (`watch/mac/install-engine.sh`).
  It listens on `~/.local/state/comet/sock` (the folder made mode 700), reads Herdr (`hc events
  --json` and `hc events --json --doc herdr-app` as children, started again when they end;
  `herdr-app ls` and `hc ls --json` again when the spaces' document changes, a terminal is made or
  removed, a fresh snapshot comes, and every minute; `hc ls` alone when a terminal's program in
  front changes; a terminal's record with `hc get` when it restarted, was lost or its labels
  changed; a heartbeat reads nothing), and reads each watcher's pipe that is there and switched
  on. A space's folder is its first terminal's live folder's checkout top, found as git finds it
  (folders.rs, off the engine's thread): looked up again only when the events it takes show git
  changing a file that look asked (HEAD, the branch's ref, packed-refs, commondir, a `.git` on the
  way up: made, written, renamed or deleted; a read or a stat, comet-core's own among them, is no
  change) or renaming or deleting a folder above one (the main checkout moved under a worktree),
  never at each read of Herdr's spaces (SHOW-E6, the lead's call on design item 22, its exact rule
  after the review of SHOW-E6, SHOW-E7): at once after the stream may have lost an event (a gap
  in a watcher's numbers, its numbers begun again, a want file taken away, the events watcher
  starting), but no sooner than 5 s after the last look; 30 s after the last look while no events
  watcher reads (not wanted, or no line since it started, as eslogger without Full Disk Access);
  10 minutes after it while one reads and has lost nothing (another account's git on Linux, a
  network file system). A look asks git's files by their real paths, as the watchers name them (a
  worktree's `commondir` `../..`, a submodule's relative `gitdir:` and a `.git` link followed: the
  review's finding 4), and a path changed while its look was out has it looked up again. Each look
  asks a file's metadata once (every metadata call in folders.rs goes through one counted
  function), 2 in a plain checkout and 4 in a linked worktree, a file read again included. A space is watched while its monitor calls `next` (25 s without a call: closed), while it's
  open by `open` (until `close`), or while
  it's watched all the time; then serve opens the pipe, makes the want file, renews it every 20 s
  by the wall clock (made again at once when comet.stop took it away, as after a sleep: that time
  is counted in status's `missed_ms`), and removes it when no space needs the watcher, and when it
  stops (TERM, INT or HUP). Anything else in a want file's place (a link, a pipe) is replaced by a
  plain file, never followed. It sees settings.json and always.json change within a second, and
  takes them only when they're plain files of at most 1 MiB, the owner's, in a folder of the
  owner's, that no other account can change (others may read them): else the last good ones stay
  and status's `settings_why` and `always_why` say why (null while the file is used). It
  logs errors only, on stderr, never a path. An error that ends it goes to stderr too, besides its
  JSON on stdout (under the agent: serve.err, which doctor reads). One serve runs a state folder:
  it holds a lock on `serve.lock` beside the socket, and a socket that takes a connection is
  another serve's (one whose `serve.lock` was removed, or one stopped with Ctrl-Z): a second says
  `running` and ends well (exit 0, so launchd's KeepAlive doesn't start it again). One reads the
  pipes (a lock on the watcher's `user/`): a serve that finds it taken (by a serve with a state
  folder of its own, or doctor reading a pipe), or no `user/` yet, runs on reading no pipe and
  tries again every 5 s (status's `pipe_lock`: `held`, `busy`, `waiting`). Spaces' folders are
  looked for (their real paths) on threads of their own, never on its engine's thread: macOS may
  hold the first look inside `~/Desktop` up until the owner answers its prompt, and meanwhile the
  other spaces are pictured, the want files renewed, TERM taken; such a space is watched once its
  folder is known. Its queues hold a few batches of the pipes' lines: an engine that falls behind
  stops reading, and what eslogger then drops shows in `missed` (every queue serve has is bounded:
  16 batches read and not parsed, 64 parsed and not taken, the merger's ~50,000 events, the process
  tree's 4,096 processes kept). Nothing on the events' path waits on another program: a process
  first seen with no parent kept (it started before serve, or its parent's fork never came) finds
  its family through the system's process tree, read a process at a time by a system call
  (libproc's `proc_pidinfo` on the Mac, `/proc/PID/stat` on Linux) and kept a second, where it
  ran `/bin/ps -A` up to once a second before Dec 13 2026, each run a process spawn that on a busy
  Mac held every event behind it for a second or more (status's `spawned` counts the programs
  serve has started: Herdr's commands only). Exact changes' 2 s waits (a close
  ahead of its opening, a program's openings past its exit, a file renamed before its close came)
  run on a clock that never steps, as the merger's hold does.
- **The listing** of a space's folder (when its watching starts, on a thread of its own) is
  bounded: a folder that starts folded (git ignores it, `.git`, deeper than 3 levels, over 40
  files) is one box whose files are counted, never listed, up to 100,000 a folder (the picture:
  `"count": 100000, "more": true`); folders are listed breadth first while their entries fit in
  50,000 boxes, the rest fold; a listing reads at most 1,000,000 entries in 2 s, and the folded
  folders it didn't get to aren't counted (`"count": null`). The home folder or `/` as a space's
  folder lists one level, every folder in it folded and not counted; macOS's protected folders
  (`~/Desktop`, `~/Documents`, `~/Downloads`, `~/Pictures`, `~/Movies`, `~/Music`, `~/Library`,
  `~/.Trash`, other users' homes, other volumes) are never read unless the space's folder is
  inside one. Inside a folded folder only the files touched while watched have boxes (in a folder
  the listing folded, 20,000 at most, the least recently touched let go beyond them; a folder made
  while watched keeps every file made in it until it's deleted); files made and deleted there move
  its count. A folder moved onto a name where the record still has a folder (an empty one
  replaced, or one whose removal the engine didn't take: events dropped while it fell behind,
  another account's dropped with Other accounts' programs off) crosses that one out as it lands:
  what was in it shows crossed out its 10 s in the moved folder, with its history, as after a
  removal seen, then goes (part ENG-2C12: it stayed in the record for good, out of every picture,
  a whole build's `target` at each rebuild). One moved in from outside the project (or from
  inside a folded folder) crosses it out too, and what the disk has comes back with its history
  at every depth: each folder in it is read as a new one, listed or folded, so its new files show
  and a folded one counts what the disk has; inside a folded folder, where nothing is listed,
  each touched entry the record held there (one with a history or a sensitive mark) is looked up
  on disk and stays with its history if it's there, a sensitive file with its alerts: one
  `lstat` each, and one for each folder on its way before it's gone into (a link there is a
  file, never gone through), within bounds of their own (20,000 lookups, 50 ms; past them the
  rest shows crossed out); and a folded folder the moved one lands in, onto a folder whose
  removal the engine didn't take, is counted again from disk within a moved folder's bounds
  (20,000 entries, 50 ms), which helps a folded folder of fewer entries (past them, and in one
  counting 20,000 files already, which isn't read again, its count goes on counting the files
  the old folder held that nothing touched). The rest
  shows crossed out its 10 s, then goes (part ENG-2C13: the old one's entries were drawn as
  there, beside the moved folder's; part ENG-2C14: below its first level and inside folded
  folders, what the disk has was drawn removed). A picture carries touched files with their exact
  paths: one inside a folded folder
  (and a folder listed there with readdir on) is an entry of its own right after its folded
  folder's, in path order (a folder's own right after it; a deleted one crossed out its 10 s), and
  each outside file is a box of its own (`~/.cargo/registry/src/x/a.rs`, never a box for its
  folder with a count). With listings or file details on, a folder outside the project that a
  program of the space listed or read the details of is a box of its own too (`"folder": true`,
  read, its `who` rows: an outside file's rules, a sensitive place by the folder rules alone),
  and the space's own folder listed or read is the entry at path `""`, first of `files`; a folder
  read that no listing had and nobody was seen making is folded, `"why": ["unlisted"]`, its
  count not known (`null`); folders touched inside folded folders keep boxes of their own
  20,000 at most, as files there do (part ENG-2C3). The folded folder's entry carries its count (every file in it, touched
  or not), `more`, `why`, and a touch (`did`, `last`, `who`) only of its own: the folder itself
  listed (readdir on), while
  that listing is in the window below; its files' touches are their own entries, never summed
  into it too; its untouched files stay counted, never listed. A picture sends a touch only
  inside the window: the monitor's longest Row life (5 minutes) plus its longest History (30
  minutes), from the touch; an older touch is left out and not counted (a sensitive file and one
  an alert names are sent whatever their age). Of those it sends at most 4,000 touched entries,
  `files` and `outside` together (a folded folder's own entry isn't one): sensitive ones, those
  an alert names and each circle's newest (the one its own last touch is the newest of, `who`)
  whatever the cap, then the crossed-out ones, the newest deletes first, then the others, the
  newest first; at one time the space's before outside ones, then in the engine's order (the
  order it first recorded them in). `files_left` and `outside_left`, beside the lists, count the
  touched entries the cap left out (0 when none, however old the record), and those the record
  let go to stay bounded (outside boxes past 20,000, folders touched inside folded folders past
  20,000) while a picture could still have sent them: one left out isn't in
  the picture, but a file or folder of a folder shown open (not crossed out) is sent as an
  untouched one (no `did`, `last` or `who`); a
  crossed-out one isn't sent, file or folder (a folder's crossed-out contents go with it; what
  under it the picture still sends comes at its exact path, as inside a folded folder). Trails,
  `places`, a circle's `at` and `files` name the exact files the picture sends with their touch.
  The mac-scene fixture's cargo build at its end (1,711 entries in `files`, 1,788 in `outside`,
  every one sent) was 867 KB before `score` and the folds' dots left the entries (820 KB since),
  about 4 ms to build and write in a release build; 40,000 files made in a node_modules made
  while watched, 701 KB (4,000 sent; 637 KB since), about 20 ms. serve's status gives each space's `listing`: `{"state":
  "listing"|"done"|"cut"|"failed", "nodes": N, "counted": N, "why": TEXT|null}` (null when it
  isn't watched; `listing` with a why while its folder is still being looked for), and a listing
  cut or failed is logged once, by the space's name.
- **A file's `who` rows** (`[circle, did, touches, last, kinds, run, kind runs]`; `kinds` and `kind runs`
  only when sent, so `[circle, did, touches, last, run]` at the least; the newest first, 5 at most):
  one row a program (circle) that touched the file: `did` the most it did (read < write < new; a
  delete counts as a write), `touches` how many times (one program's touches of one file within
  a second are one), `last` its newest touch, and `kinds` (part SHOW-E6, for the monitor's kind
  chips: the review of SHOW-M5, its finding 4) the newest time of each kind it did while its row
  is kept, only the kinds it did, by the picture's own words, a delete its own kind as `places`
  name it: `{"read":1796784320479,"write":1796784321802,"gone":1796784323005}`. So a file Kiro
  read and then edited has one Kiro row, `write`, with both times. `did` is the most of the
  kinds and `last` the newest of their times. A row that did one kind only, its `did`, at its
  `last`, leaves `kinds` out (four elements: the lead's amendment of Dec 13 2026, from the review
  of SHOW-E6, as 78% of the rows sent only repeated `did` and `last`); one that only deleted the
  file (`did` "write", kind `gone`) always sends it. Readers take a row of four as one kind,
  `did`, at `last`. The times go with the row: a rename brings them
  with the history (onto a file that was there nothing was made new, so a `new` time is a
  `write` time, as `did` is capped), and so does a save through a backup on its way home (the
  file made again is written, not new; with Backups in saves on, the backup's own rows say
  `new` at the rename and `gone` at the delete), a folder moved, in the project or across its
  edge, keeps them; a run joining its name's circle (Every run its own comet) and two histories
  meeting join them kind by kind; a process turning into another program takes its own to its
  new circle's row (the old row keeps what it had, as its `did` and `last` do); a row let go (past
  the 5 newest circles, or Other accounts' programs turned off) takes them with it, and a program
  touching the file again starts a row with that touch's alone. With exact changes on, an opening
  to write is a read (as `did` says) until its close says the file changed, and then a write at
  the opening's time, no read; only a row's newest opening waits for its close, an older one that
  changed nothing staying a read (two runs of one program, or one process opening the file
  twice: the review of SHOW-E6, its finding 1), and a close that comes after its program's exit
  (its pipe behind the exit's) still finds the opening, kept for the 2 s the engine waits for
  closes (its finding 2). A row whose kinds changed is a changed entry in a changes answer
  (its `v` moves). `run` (part ENG-2C8) is the key (`pid@ms`, as a family root's circle id
  spells it) of the run that made its newest touch, whatever circle it's in now (a process that
  became another program left its old rows naming it), a string after the kinds object
  (null if not known); `kind runs`, sent only when a kind's newest touch was another run's, is an
  object of those kinds, each that run's key (`{"read": "3001@1796731731000"}`: build 1 read
  Cargo.lock, build 2 wrote it). A touch keeps its run's key while its row is kept, after the run
  ended and its process was let go; the engine keeps each key while a row names it (the upkeep
  lets go of the others), and a touch's run goes with its time through every way rows and kinds
  move (a rename's history, a save's way home, a run joining its name's circle, a process
  becoming another program, an opening a close said changed the file). A key is `pid@ms`, ms its
  start: on the Mac since 1970 (the kernel's own start, the same in every run), on Linux on the
  boot clock (part ENG-2C9), so a process keeps its key across engine restarts within one boot on
  both systems whatever the wall clock did; read it as a name, not a time.
- **A circle's runs** (parts ENG-2C8 and ENG-2C9): a circle stands for every run of its name under
  its parent (named by its newest, dated by its earliest shown), so each proc entry also lists its
  runs, `"runs": [RUN, ...]`. First its shown runs, `{"key", "up", "started", "ended", "argc",
  "argv", "exe", "real", "script"}`: processes it stands for now (running, or ended within 5 s:
  the ones `count` counts), oldest first: every one a sent row names, the newest others with them
  up to 64, and every one on the way up from a run the picture lists (past 64 if need be;
  `"runs_left": N` the rest, sent only when N > 0); `up` is the key of the process that started
  it, `ended` only once it ended, the command line cut as the circle's, the program's files as the
  circle's (each left out when not known). Then the runs no circle shows any more that a sent row
  names, or that started a run listed, oldest first: `{"key", "up", "ended", "argc", "argv",
  "shown": false}`, `argv` its first two words (each cut at 256 characters with `…`), `argc` all
  it had: in the circle its process is in or was in last (else the circle of the first row naming
  it, or the one above its child's; none when the picture has no such circle: a family root's own
  starter). So every key a row names has an entry somewhere in the picture's circles, and the walk
  up from it goes through them. An idle terminal's entry sends none; a record (`count` 0) lists
  only runs not shown. An outsider's circles (`"outside": true`: a program of another space's
  terminal, or of none, touching this space) are top circles sent with no `parent`, `terminal`,
  `tab` or `agent`, each one's id its way down from its family's root by names
  (`30@30/kiro-cli/rg`), the root's its key alone (no `/`): the walk stops below such a root, as
  below a terminal's shell, and at and below one whose last part is an agent's program (part
  ENG-2C10), or whose `real` is in a folder named exactly `kiro-cli`: Kiro CLI 3.10 runs as
  `chat-cli-3.10.0` and `node`, from `~/Library/Application Support/kiro-cli/`, its launcher from
  `~/.toolbox/tools/kiro-cli/` (part ENG-2C11). A dot-folder or another folder named after Kiro
  never counts: the Kiro IDE runs its Java language server as `~/.kiro/extensions/…/bin/java` and
  keeps its data in `~/Library/Application Support/Kiro/` (part ENG-2C13).
- **Settings › Show** (part SHOW-E, Dec 12 2026; the owner: "We can't lie to users. We can have sane
  defaults but should not hide things from user"): six switches, each off at first (off is the
  rule as it was), each showing what one of the engine's rules holds back. settings.json's `show`
  keeps only those that are on (`{"show": {"library": true}}`; an engine from before them refuses
  a file holding `show`, so a rollback breaks nothing while every switch is off); a value that
  isn't a boolean, or a key that isn't one of the six (but an old `values`, passed over), is refused where it is in the file (`show.library is "yes": it's true
  (library reads drawn as dim rows) or false (counted, not drawn) at line 1 column 25`).
  `comet-core settings show KEY on|off` changes that key alone (off removes it, and `show` with
  its last key); every settings answer carries `"show": {six booleans}` and `"show_why": {six:
  null|TEXT}` (null when the switch can act here; on Linux `others` says why not yet: its wide
  mode isn't checked on a real install, so the monitor doesn't offer it, though serve acts on
  it, asking for the watcher's wide copies with `want-others`). A change counts a new seq in
  every record (serve takes it within a second); doctor's settings line names each switch on.
  - `library` (Library reads): a library read is recorded as a read like any (its entry, its
    `who`, the circle's counts, trail and `at`), the entry flagged `"library": true` while every
    touch it has had was one (any other touch ends it for good); it's no place (never in
    `places`, so never one of a circle's newest 50), and the budget sends library entries last,
    after every other touch (`lib_left`, only while it's on, counts those cut, of `files_left`
    and `outside_left`). `hidden_reads` stops growing while it's on.
  - `repeats` (Every run its own comet): each process placed gets a circle of its own,
    `{up}/{name}@{pid}@{start}` (an outsider's way down with `@{pid}@{start}`), `count` 1; at the
    flip every running process is placed again by the new rule, parents first, with what it did
    (as an exec moves one). A run's circle whose processes all ended joins its name's circle
    (`{up}/{name}`, made if need be) at the first whole second 5 s after its end (so a burst's
    runs join once a second, SHOW-E4): its processes, counts, trail, places and
    their counts, its children (under the name's circle, each joined into a child of its key
    there) and every `who` row and alert naming it go there (this runs after the switch went off
    too). One its process left (an exec, or the flip while it runs) joins its name's once nothing
    below it runs or ended within those 5 s. A file's `who` keeps the rows of its 5 newest circles as they'd be with the switch off
    (a name's runs and its circle as one, as new as the newest of them), so every run's row of a
    name among them stays until the run joins, and the name's row then counts every run's
    touches, as the one circle does with the switch off; a picture sends the newest 5 rows. A
    touch that lets no group come or go keeps that order without sorting (SHOW-E3): a burst of
    2,500 runs of one program reading the same 100 files takes the engine 1.4 times as long as
    with the switch off (6.7 times when every touch sorted them all). A burst past its first join
    (4,000 runs in 8 s reading 50 files) joins its runs in a pass a second, each looking up
    each row once (SHOW-E4): 1.6 times the switch off ticked as serve ticks it and 1.9 times
    ticked at every event as a replay is.
  - `backups` (Backup files in saves): a save through a backup still brings the history home,
    and the backup gets its own touches too (made by the rename, at its time, by the renaming
    process; deleted, crossed out its 10 s), with its places, and `"backup_of": PATH` (the file
    saved, as the picture spells paths), until anything touches that path again (a real file made
    there). Off: `held.backups` counts each such save. A second save through a backup within the
    first backup's crossed-out 10 s is one as the first was, and an outside file saved so reads
    written, as a project file does, on or off. A real file deleted at the backup's name within
    its crossed-out 10 s before the save keeps its own rows: its box's history and its
    processes' parts stay its own while the save brings the file's home (SHOW-E3).
  - `shells` (Shells and idle terminals): every terminal of the space (Whole Mac: the ones it
    tracks) open now is in every picture: its shell's circle flagged `"shell": true`, or, when
    none of its processes is in the picture, an entry made as the picture is built (`"idle":
    true, "shell": true`, no files, no places; its id the shell's key when the shell is known,
    else `term:ADDRESS@CREATED_MS`, its name what `hc ls` says runs there, else `shell`; `pid` 0
    while Herdr hasn't given the terminal's shell pid). Off: `held.idle` counts those terminals.
  - `others` (Other accounts' programs): events of processes whose real, effective and audit uids
    are all others' than the owner's are taken, as outsiders' (touching only the space's files);
    such a process never walks the system's process tree for its family, nor shares a circle with an owner's
    process: its way down's first part carries its account (`1@1~_spotlight/mdworker_shared`).
    Off: dropped, and `held.others` counts each one that would have touched a watched space's
    files (of the kinds the engine takes; never Whole Mac's). Off after on: their circles are let
    go at once (no row names them; the files keep what was done), but one an alert names (it
    stays until the alerts are cleared).
  - `devices` (Devices): a device, a named pipe or a socket touched by its path (opened, its
    details read, made, removed or renamed) by a program of the space's families, or inside the
    project by anyone, is an entry at its path flagged `"device": true` while every touch it had
    was a device's: never a library read, no place, no alert. Off: `held.devices` counts each
    such touch.
  Command lines are whole: a process entry's `argv` and each `execs` entry's `argv` are the
  command line as typed, every word whole, cut only as pictures cut a long word (16 words, 256
  characters a word, ending in `…`); nothing in them is masked or held back. `argc` (a process
  entry's, a run's, an `execs` entry's) is every word the program had, those `argv` leaves out
  too: on Linux the watcher's ARGC, since its exec line holds the first 1,020 bytes of the words
  at most (the last one it cut ending in `…`; part ENG-2C10), never fewer than the words the line
  gave (part ENG-2C11). An old
  settings.json's `show.values` is passed over whatever its value (doctor's settings line says
  so), and the next `comet-core settings` change writes the file without it; `settings show
  values on|off` is refused. An exec's environment is never kept or shown.
  Every picture (Whole Mac's and changes answers too) carries `show` (the switches it was built
  with: the monitor draws a picture by its own) and `held` (`{"others": N, "backups": N, "idle":
  N, "devices": N, "details": N}`: `details` counts the folders opened (O_DIRECTORY) while Watch ›
  File details is off, each a details read the record didn't take; the watcher isn't asked for
  stats then, so only these come; with Watch's readdir kind on, a folder its opener lists within
  the second is its listing's read, not counted, and an open waits 2 s for that listing before it
  counts: part ENG-2C9; a listing that came first, on its own pipe, is kept 2 s for the open behind
  it: part ENG-2C10; whatever File details or readdir say by the open, and only in the spaces
  watched as the listing came, so a space watched since counts the open, as an open waiting counts
  only in the spaces watched as it came: part ENG-2C11); a change of `held` alone counts a seq at
  most once in 5 s (it
  rides on any other seq meanwhile). A process entry whose real or effective uid isn't the owner's carries `"account":
  NAME` (the effective one's, its number when it has no name), whatever the switches: the
  owner's `sudo` command says `root`.
- **`next`** prints the space's picture (DESIGN.md §7) as soon as there's one newer than SEQ, or
  the current one after the wait (20 s, at most 60). `at` is when it was made. Every answer, a
  whole picture or a changes answer (below), ends with how far behind the engine is as it's sent:
  `behind_ms`, now less the time of the newest event the engine has applied, in milliseconds,
  on a clock that stands still while the machine sleeps and is never set (the Mac: eslogger's
  `mach_time` against CLOCK_UPTIME_RAW; Linux: each line's boot time on CLOCK_MONOTONIC, from
  readings of the two clocks, bt.rs `Read`; sys.rs `uptime_ns`), so a wake
  reads no sleep's length and a clock set back or forward hides no lag and makes none,
  while events are still waiting (lines read and not applied, or the watcher's own lines coming
  over a second after their time: its queue behind, which serve can't count, until a second after
  such a line), else 0; `backlog`, the lines serve has read from the watcher's pipes and not
  applied yet (not parsed, parsed and queued, or held by the merger); and `lag_s`, the seconds the
  mod's lag badge shows (0: none), `behind_ms`'s whole seconds rounded down once the lag counts
  as over 2,000 (serve.rs `LAG_SHOWN_MS`), else 0. The lag counts as over it once it has read over
  it for 200 ms at every look (`LAG_RISE`), so a reading over the line for milliseconds shows no
  badge; the way back counts at once. The mod draws the badge from `lag_s` alone and computes no
  seconds itself; `behind_ms` is the reading itself, which its late copies go by. They're the
  engine's state when the answer goes out (two callers at one seq may read different ones), count
  no seq of their own and are in no digest; status says them too. A steady stream keeps `backlog`
  above 0 and `behind_ms` around 50-150 (the merger holds each event 50 ms). A `--changes` caller
  sends the `lag_s` it drew from its last answer (`--lag-drawn N`, 0 for none; the socket's
  `"lag_drawn"`), and is answered at its own seq, though the seq hasn't moved, as soon as `lag_s`
  isn't that: half a second after it asked at the soonest (`LAG_TICK`), and at once when `lag_s`
  is 0 (the badge it drew should go). So the badge counts every second at the mod's pace, and two
  monitors of one space (one in a hidden window, asking every 2 s) are each answered by their own
  (a changes answer at its own seq with nothing set or gone, from the picture its series keeps:
  nothing is built or kept for it, and serve keeps nothing of what it told; a whole-picture caller
  gets none). The watcher counts as late once two batches in a row came over a second after their
  own time, each by its newest line (one alone, as a lone exec eslogger sent late, says nothing
  of its queue; a batch with no timed line between ends the row), for a second after the last
  such pair, each pipe its own. Linux's watcher beats each second in T order with its lines, and
  each beat gets its time on the lag's clock as a line does: one on time ends its pipe's late
  stretch at once (nothing waits a second behind it: a drained backlog shows no badge for the
  hold's second), and a late one is a late line (a late watcher with few events, each alone
  between beats, reads late, as late as its newest beat). `behind_ms` above
  0 with `backlog` near 0 means the watcher is late, not comet-core. While the engine itself is a second or more behind (its last batch merged waited a
  second or more inside comet-core, from its read to its merge) with lines waiting beyond the
  merger's hold, a newer picture is answered at most once a second (a wait that runs out is
  answered on time, and starts no hold): a busy space's picture is the dearest thing the engine's
  thread makes, and the events go first. A late watcher alone holds nothing back. A replay's pictures carry none of the three. Its `run` names
  the numbering `seq` is of: the space's record, another when serve starts again and when the
  record does (the space closed and opened again, or its folder moved). Give it back with `--run`
  beside `--after`: a SEQ of another record (`--run` another's), or one newer than the record's
  newest, is none of this record's pictures, so the picture comes at once and each circle's
  `places` are every one since the record began. Without `--run`, SEQ is taken as this record's
  (a restart between two calls can then pass for no change). `--unfold PATH`
  (any number, as the picture spells it): a folder the engine folds, its own entries listed in
  this picture and its own folders still folded by the usual rules, so `target` opens a level at
  a time. A folded folder's entries aren't kept until a call names it: serve reads it then, off
  its engine thread, and the picture after that call's (the monitor asks again) lists them; it
  lets them go 30 s after the last call that named the folder. Any other PATH (not there, a
  file, a folder deleted or never folded) is no matter, never an error. While the space's
  folder is still being looked for or listed (or Herdr not read yet), it waits up to 5 s past its
  wait, then answers `io`, saying which. The picture's `space.home` and `space.tmp` are the
  owner's home and temp folders, absolute, as serve resolved them (their real paths, no `/` at
  the end; a replay's `--home` and `--tmp`): what its paths' `~/…` and `$TMPDIR/…` stand for, so
  the monitor can draw them at their real places (`/Users/o`, `/private/var/folders/xy/z/T`).
  Paths are spelled as before: a space's own files from its folder (`src/main.rs`), others
  `~/…`, `$TMPDIR/…` or whole (`/usr/lib/libz.dylib`). The picture's `space.open` is true while the space is
  open by `open` (until `close`), and `space.depth` says how many folders deep its deepest file is
  (`src/a/b/c.rs`: 3; 0 when every file is straight in the space's folder), counting the files the
  listing listed or was told of and those the counts of its folded folders passed, within the
  listing's limits (a folder not counted adds nothing), and leaving out the files under `.git` and
  under folders git ignores: the monitor's nesting goes up to it. `space.depth_all` counts those
  too: with `src/a/b/c.rs` and `target/debug/build/x/out/gen.rs`, depth is 3 and depth_all 5. Both
  are null for a space whose folder is the home folder or `/` (one level listed, nothing counted).
  Each folder box the engine folds (drawn folded, or drawn open because `--unfold` named it) has
  `why`, its reasons in this order: `deep` (more than 3 levels down), `big`
  (more than 40 files straight in it), `ignored` (git ignores it, or a folder it's in), `git`
  (`.git`, or in it), `guarded` (one of macOS's protected folders, or in one), `unreadable` (it
  couldn't be read), `home` (the space's folder is the home folder or `/`), `unlisted` (none of
  those: the listing stopped before it, it came from inside a folded folder, or it was unfolded and
  let go). `target` gives `["ignored"]`; `src/a/b/gen`, 4 levels down where git ignores `gen/`,
  gives `["deep","ignored"]`.
- **`next --changes`** (the socket's next with `"changes": true`): pictures of what changed. A
  caller that has picture SEQ of RUN asks `--after SEQ --run RUN --changes`; while serve still
  knows SEQ (a picture of this record's series for the same `--unfold` folders, in any order:
  the newest, however old, or one the next replaced in the last 60 s, among the newest 600; one
  this very call built, as for a caller whose `--unfold` folders changed at an unchanged seq, is
  none) and changes are the smaller answer (fewer entries set and paths gone together than the
  whole picture has entries: after a quiet spell past the 35-minute window the paths aged out
  would outweigh it), it answers kind `changes`:
  every field of a picture as it would be for that caller, but `files` and `outside`, each
  `{"set": [ENTRY, ...], "gone": [PATH, ...]}`, and `procs`, `{"set": [ENTRY, ...], "gone":
  [ID, ...]}` (`set`: every entry whose sent form differs from what picture SEQ sent or that it
  didn't send, whole, in the picture's order; `gone`: the paths, or the procs' ids, picture SEQ
  sent that this one doesn't, and maybe some that came and went since: no matter), and beside
  them `"after": SEQ`, `files_n`, `outside_n` and `procs_n` (how many entries the whole
  picture's lists hold) and `digest`: 8 lowercase hex digits, the XOR over every entry of the
  whole picture's `files`, `outside` and `procs` of FNV-1a 32-bit over the UTF-16 code units of
  `L:KEY\0v` (`L` is `f`, `o` or `p`, KEY the path or the proc's `id`, `v` in decimal). A proc's
  sent form leaves out three fields that move without a change: `places` and `skipped` (what it
  did since the caller's picture, so `set` also holds every proc with places since SEQ, whatever
  its `v`) and `last30`'s move with time (each whole second its counts move one place toward the
  start; a wall clock gone back a second or more gives every proc a new `v`). So a caller keeps
  each proc not in `set` as it had it, but with `places` `[]`, `skipped` 0 and both `last30`
  lists moved k places (k the whole seconds between the two pictures' `at`: the first k counts
  go, k zeros come at the end), and orders its procs as a picture does: by `started`, then by
  `id` in UTF-16 code units (JavaScript's `<`). Otherwise (no `--after`, no
  `--run` or another, a seq it never pictured or too old, a record begun again) a whole picture,
  kind `picture`. Every entry of both carries `"v": SEQ`, the seq its sent form last changed
  (the first picture with it as it is). A picture is built once for its seq (and `--unfold`
  folders): every `--changes` caller at that seq gets it, its time too, the 20 s wait running
  out included (what came since, not counted yet, is in the next seq's). Whatever changes what a
  picture carries counts a new seq, so a caller waiting on a quiet space gets it at once (serve's
  next tick, a tenth of a second at most): besides the record's own changes (an alert, `seen`,
  the alerts cut to their 200), the space watched all the time or not, open or not, the events
  the watcher missed since its monitor opened (at most once a second: they grow at every tick
  while the engine is behind, so the first counts at once, then one a second, the newest a
  second after the one before), the space's name and folder, and the tab and agent of each of
  its terminals open now and of each terminal its circles' processes run in (Whole Mac's
  tracked ones, one moved to another space; a terminal that closes counts as it leaves). Time
  alone counts too, at its moment: each circle's `last30` moves on a second at each whole
  second while a touch is in it (so a seq each second for the 30 s after the record's newest
  touch, then none), and a circle's count drops a process 5 s after it ended (a seq then).
  After a wall clock stepped back (an NTP step, a VM snapshot), the touches before the step are
  ahead of the clock, out of `last30` until it comes to them: while the newest is more than
  30 s ahead, a seq comes each second while a touch is in `last30` and at the second the next
  one ahead comes back into it, none in between (an hour back: none for the hour); 30 s ahead
  or less, a seq each second until the newest is 30 s old, as before.
  Three don't count at their moment: a touch past the 35-minute window counts none (the monitor
  ages its rows on its own clock); a deleted file's box past its 10 s counts at serve's next
  upkeep (10 s late at most); and the touches a wall clock step back brings into `last30`, or
  that come back into it later, when nothing was due at the step (no touch in the 30 s before
  it, no process end in the 5 s): the step counts no seq of its own, so they show from the next
  seq counted for another reason and move on from there.
  serve keeps, per entry,
  the seq it last changed and, per path that left, the seq it left, while a picture of the
  window can need them, 50,000 of those tombstones at most (past them the oldest go with the
  pictures before them, whose callers get a whole picture); a series no call asked for in 2
  minutes (the window and the longest wait) goes at serve's next upkeep (every 10 s), and if it
  held the record's seq the seq moves on (a caller still holding its picture gets a whole
  one), so an always-on space whose monitor closed keeps its record, not its series. Each
  upkeep moves the other series' windows on too, so a quiet space keeps its newest picture and
  what that needs, and a series gives back the room a burst took once the window is past it. The
  review's install (40,000 files made in 8 s) kept at most 40,006 entries in a
  series, 36,002 of them tombstones, about 9 MB. At the scene's busiest second a changes answer
  after the picture 0.1 s before was 52 KB (most of it `procs`, which came whole before SHOW-E2),
  the whole picture 706 KB; 9.5 s into the install, 130 KB against 664 KB. With procs as changes
  (SHOW-E2, the scene a picture every 0.1 s, each asked after the one before, then its quiet
  tail to +25 s: SHOW-E3, release): the busiest changes answer is 92 KB with every Show switch
  off (17 KB of it procs; 14 KB on average over the scene and its quiet tail, 22 KB over the
  scene alone; the tail's 18 KB at most). With Every run its own comet on, the busiest is the
  cargo run's join at the first whole second 5 s after the build (+20.0 s), which renames every
  file's rustc row (`…/cargo@PID@START/rustc` to `…/cargo/rustc`): 769 KB, answered whole (as
  many entries changed as the picture has), and 839 KB with every switch on, whole too (SHOW-E4;
  827 KB as changes when the runs joined 5 s after, +19.8 s); before the runs join, 154 KB and
  277 KB (757 KB when procs came whole). The whole picture is 831 KB, 1,403 KB and 1,583 KB.
  Each `who` row's per-kind times (SHOW-E6) add about 14% to the scene's whole picture with
  every switch off (948 KB) and 8% with all on (1,717 KB); its busiest changes answer is 106 KB
  off and 947 KB on (the join, whole), 15 KB and 53 KB on average; the cargo test's recording
  is 389 KB whole (343 KB before) and 100 KB at most as changes (93 KB before), 7 KB on average.
  serve's cost
  for the first call at a seq (building, keeping, the line) was 2.3 ms there and 10.7 ms here
  (a picture and its line without `--changes`: 3.6 and 11.4 ms), 0.1 ms for every call after
  it at that seq.
  Without `--changes`, nothing changes: no `v`, a picture built for each call.
- **`seen`**: the owner looked; the alert count starts again from now.
- **`open --space ID`** opens the space's monitor until **`close --space ID`**, whether or not
  anything calls `next`: the space is watched (its folder looked for and listed at once), its
  record kept, `seen` working as ever; the 25 s rule closes only spaces not opened so (one whose
  folder is still being looked for stays open, unwatched, its `next` answering `io` as above).
  `close` closes it however it was opened: the `next` calls waiting on it are answered at once
  (their picture says `"open": false`), and a space not watched all the time forgets its record
  and is watched no more; one watched all the time stays watched. `open` alone lists the open
  ones. All three answer
  `{"comet":1,"kind":"open","spaces":[{"id":ID,"name":NAME,"since":MS,"unseen":N,"always":B},...]}`:
  every open space after the change, oldest first, then every space watched all the time that
  isn't open, in Herdr's order (`"since": null`: not open; one Herdr doesn't have on this machine
  isn't listed), each once, with the alerts not seen yet (0 while its folder is still being looked
  for or listed) and `always`, whether it's watched all the time. Listing a space opens nothing,
  so RAM's icon can count a watched space's alerts without its being marked. serve keeps them in `open.json` in its state folder (mode
  600, written whole through a temp file of its own) and reads it as it starts, so a restart of
  serve or of the Mac closes nothing (their records start again, as every record does then, each
  once its folder is found again); a space Herdr no longer has, or that isn't on this machine any
  more, is closed and leaves the list. As serve starts, they wait up to 5 s for Herdr's spaces,
  then answer `io`. Without serve: `no_engine`.
- **Whole Mac** is the space `mac` (named "Init": the owner's name for it since Dec 13 2026, which
  every word the engine says to the user uses, the code and this file still saying Whole Mac; its
  folder `/`, on this machine, with no terminals of its own) that serve adds after Herdr's own
  spaces at every read of Herdr; when Herdr has a space of its own with the id `mac`, that space
  stays Herdr's and there's no Whole Mac. It
  opens, closes and is listed as any space (open.json keeps it open across restarts). A space is
  found by its id before its name, so `--space mac` names Whole Mac (or Herdr's space with that
  id), never a Herdr space only named `mac`: name that one by its id. Whole Mac records only what
  the terminals `track` names run: every process forked below a tracked terminal's shell (the
  terminal's family, as for any space; one older than serve placed through the system's process tree), from when the
  terminal is tracked until it's turned off, with every path they touch anywhere, spelled from
  `/` without its slash (`Users/o/notes.txt`; an alert's `from` too). Its top level is listed one
  level, every folder folded, as for any space whose folder is `/`; library reads are hidden and
  sensitive files alert as in any space, and with readdir on a listing in the library places
  (the system's own folders: `/System`, `/usr` but `/usr/local`, `/Library`, `/Applications`,
  `/private/etc`, ...) is hidden too, counted in `hidden_reads` as a library read is. Every other process's events are left out whatever they
  are (opens, writes, renames, links, deletes, folders made, listings). Work a tracked program
  hands to launchd (`open -a`, XPC helpers, `brew services`) isn't of its family, so Whole Mac
  doesn't see it. Once a terminal is turned off, what Whole Mac recorded of it stays, and each
  process it holds of that terminal keeps the name and command line it had then, and its
  terminal's tab and agent as Herdr had them then, whatever it runs next and whatever Herdr says
  next (an `exec ssh host` typed in its shell shows nothing of ssh; claude started there after
  Kiro shows nowhere in Whole Mac). Tracked again, nothing it ran meanwhile shows at once: each
  shows what it runs from its first event while tracked, its end aside (one that ended meanwhile
  stays as it was kept), as a process first seen then shows its command line once it acts. Whole
  Mac wants the watcher only while it tracks a terminal: open with none tracked, it starts no
  eslogger.
- **`track --space mac [--terminal T on|off]`** lists the terminals Whole Mac tracks, or tracks T
  (`on`) or no longer (`off`), and answers
  `{"comet":1,"kind":"track","space":"mac","terminals":[T,...],"why":TEXT|null}`: the tracked ones
  after the change, in the order they were tracked, and `why` status's `track_why` (null when
  they're what track.json keeps). T is a terminal's address as `hc ls --json` names it
  (`t3`): 1 to 256 bytes, each a letter, a digit or `. _ : -`; 64 at most. Another space, a
  terminal without `on` or `off` (or the other way round), an address of another shape and a 65th
  are `bad_args`, nothing changed; once Herdr's spaces are read with one of Herdr's own as `mac`,
  `no_space`, nothing written. Without serve: `no_engine`. A tracked terminal is its address and
  the time Herdr made it (`created_ms`): serve binds the address to its terminal's time as soon as
  Herdr's last read (with hc's snapshot) has it, at the `on` or at the next read, and at every
  read of Herdr (before it takes another event) stops tracking one Herdr no longer has (closed,
  or never there: one tracked before Herdr has it is dropped then) or has again with another time
  (its numbering started again: another terminal), writing the file again; a terminal whose shell
  finished but that Herdr keeps stays tracked. So a reset of Herdr's numbering never tracks a
  new terminal, and closed terminals don't fill the 64. serve keeps the list in `track.json` in
  its state folder (`{"terminals":[T,...],"created":{T:MS,...}}`, `created` left out while
  empty; a file of addresses alone, as earlier serves wrote, is read and bound at Herdr's next
  read), written by serve alone, whole, mode 600, through a
  temp file of its own renamed over the old one (a link there is replaced, never followed), and
  read once as it starts by settings.json's rules (a plain file of at most 1 MiB, the owner's, in
  a folder of the owner's, that no other account can change; a link to such a file is read
  through); an entry that isn't an address, comes twice or comes past the 64th is left out as it's
  read. A track.json serve won't take leaves Whole Mac tracking none: serve's log says so once
  (with no path), status's `track_why` says why (null when it was taken, and once a change has
  written serve's own list) and so does doctor's settings line, with what to do; the next change
  writes serve's own list over it, none of the refused file's entries in it. A change serve can't
  write (a full disk, the state folder made unwritable) is Whole Mac's all the same, not the
  file's: serve's log says so once, and `track_why` and the answer's `why` say "track.json can't be
  written: if serve starts again, Init goes back to the terminals the file last kept" until a
  change is written.
- **`ls PATH [--space ID]`** (the monitor's tree from `/`: opening a folder lists its real
  files): one level of the folder PATH, given whole (`/usr/lib`) or as pictures spell paths
  outside a space (`~`, `~/…`, `$TMPDIR`, `$TMPDIR/…`; anything else is `bad_args`), answered
  by serve off its engine thread:
  `{"comet":1,"kind":"ls","path":PATH,"entries":[{"name":N,"dir":B},...],"more":N,"why":null}`
  (`path` as asked). Names only: the folder's own entries as `readdir` gives them, each a folder
  or not (`dir`), never a file read, so a sensitive file is listed by its name like any other; a
  link is listed as a link (`"dir": false`), never followed. At most 2,000 entries, the first by
  name; `more` counts the rest (at most 1,000,000 names read, in at most 2 s: past either, `more`
  counts those read). A link on the way to PATH is followed there, a name at a time. Refused,
  with `"entries": []` and `why` a sentence (no path): macOS's protected folders and what's in
  them (the listing's: `~/Desktop`, `~/Documents`, `~/Downloads`, `~/Pictures`, `~/Movies`,
  `~/Music`, `~/Library`, `~/.Trash`, other users' homes (the home folder's neighbours, `Shared`
  aside), other volumes), each refused before anything inside it is looked at, unless the folder
  of a space serve watches (as its listing found it) is inside one: every watched space lends its
  folder, whichever space asks (`--space` is still taken). They're known by what they
  are, not by how PATH spells them: each name on the way is held, by its device and inode
  (lstat, a look in its folder, never inside it), against the protected folders' own (lstat of
  the folders themselves, once an `ls`), so `~/DESKTOP`, a way spelled in capitals and
  `/System/Volumes/Data/Users/<owner>/Documents` are `~/Desktop` and `~/Documents`, and
  `/System/Volumes/Data/Volumes/<disk>` is `/Volumes/<disk>` (a name in `/Volumes` is refused
  before it's looked at); a folder on a device other than the home folder's, `/`'s and `/dev`'s
  (another volume such as `/System/Volumes/VM`, an autofs, network or FUSE mount such as
  `/home`'s, which may hang) is another volume too, unless a space's folder is on it. On Linux
  nothing is protected (no device is refused either): the owner rule below and the kernel's
  permissions are all there is. Refused too: a folder that belongs to another account (root's,
  the system's, are listed), a PATH not there ("not there") or not a folder ("not a folder"),
  and one that can't be read. A `--space` serve doesn't know is `no_space`;
  a space not watched yet lends no folder. Without serve: `no_engine`.
- **`always`** and **`settings`** edit `always.json` and `settings.json` themselves (serve need not
  run): the folder's `.lock` locked while one is changed (a change waits 3 s at most for another,
  then says `io`), the file written as open.json is (a temp file of its own, mode 600, synced,
  renamed over the old one), so two changes at once both land; the folder is made mode 700. They
  read only a plain file of at most 1 MiB (a link to one is followed). A file comet can't use is
  refused with what's wrong where the file has it, and "fix or remove" it. A change refuses a file
  serve wouldn't take (another account's, or one others can change, or in such a folder) with
  serve's sentence and what to do, and writes nothing: it never makes such a file the owner's own.
  `always`'s answer is `{"comet":1,"kind":"always","spaces":[ID,...],"why":TEXT|null}`: `why` as
  the settings answer's (null when serve would take always.json). `settings` lists the kinds (close "exact changes", write "every
  write", readdir "folder listings", stat "file details"): `installed` (its pipe is there), `rate`
  (events a second over the last minute while it's on and serve reads it, else null), `cost`;
  and `not_watched`, what no watcher delivers yet, item by item (`["a file's times set (touch on
  a file that's there: utimensat)", ...]`): doctor's last line, "not watched", says the same
  list (doctor.rs `NOT_WATCHED`, its one copy), and Settings › Watch's line draws it.
  It also keeps the monitor's view (the engine doesn't use these; the monitor reads them from the
  answer, which carries them all): `trail_style` ("lines", the default, or "dots": `settings
  trail-style lines|dots`), `box_life_s` (how long a box stays in the touched view after its last
  touch: 10 to 3600 seconds, or null for never; 60: `settings box-life SECONDS|never`), `places`
  ("fixed", the default: boxes at their place in the whole space, or "packed": `settings places
  fixed|packed`), `rank` (which comets the comet count keeps: "busiest" over the last 10 s, the
  default, or "recent", the most recently active: `settings rank busiest|recent`) and
  `grid_motion` (the dot grid twinkles: false by default; `settings grid-motion on|off`), and a
  box's ticks to live, `ticks` `{"start": 60, "feed": 20, "tick_s": 1}` as shared comet.ticks has
  them (a new box's ticks, each touch's, a tick's seconds or null for stopped; each one of the
  monitor's steps: start 10, 20, 30, 60, 120, 300 or 600, `settings start N`; feed 5, 10, 20, 30 or
  60, `settings feed N`; tick 0.25, 0.5, 1, 2, 5 or 10, `settings tick SECONDS|stopped`; settings.json
  keeps the keys changed under `ticks`, the rest are the defaults). A value
  it can't be is refused, saying what it can be: settings.json's with `bad_settings`, a
  command's with `bad_args` (nothing written). `why` is null when serve would take settings.json,
  else why it won't (serve's rule and its sentence, status's `settings_why`, with no path), so the
  monitor's settings window can warn.
- **`execs [--after N [--run RUN]] [--wait SECONDS]`** (RAM's HEAP): the programs started in the terminals of
  the spaces comet records now (open, or watched all the time: the rule pictures follow; a
  terminal's family only, no other process's command; a space's execs go with its record), as
  comet's watcher saw their exec, while the watcher already runs (serve never starts it for this).
  Each exec is numbered as the engine takes it (1, 2, ...), and the answer's `seq` is the newest
  number (0: none yet), its `run` the serve that numbered them (serve's start, in µs: under 2^53,
  so JavaScript reads it whole; a serve started again numbers from 1 under another run): `--after
  N` lists those numbered after N, in their numbers' order, of the last 10 s, the newest 100 at
  most; `skipped` counts every one numbered after N that isn't listed (older than 10 s, dropped
  past the 256 kept, its space's record gone, or past the newest 100). Always ask `--after` the
  last answer's `seq` and `--run` its `run`: then none is missed unknowingly, a late exec, two in
  one millisecond and a restart of serve between two calls included. With a `--run` of another
  serve, none of this serve's is taken as seen: every one kept is listed (the newest 100) and
  `skipped` counts every other one it numbered (older than 10 s or dropped past the 256 included).
  Without `--after`, or with a number newer than the newest: every one kept, `skipped` those of
  them not listed. Without `--run`, N is taken as this run's (after a restart, the new
  run's first N would be missed, uncounted). With
  `--wait`, it answers as soon as there's one to list or count (or at the wait's end, at most 60 s).
  Each is `{"seq": N, "at": MS, "pid", "ppid", "name", "argv" (the command line whole, as typed:
  cut only as pictures cut one), "argc", "terminal", "space", "ended": MS|null}`.
  `{"comet":1,"kind":"execs","seq":NEWEST,"run":RUN,"at":MS,"watching":true,"why":null,
  "execs":[...],"skipped":N}`; while the watcher isn't running (no comet view or always-watched
  space wants it, or its events stopped coming), at once `"watching": false`, `why` in words, no
  execs, and every one after N in `skipped`. Without serve: `no_engine` (ask again as before: a
  serve started since is another run, so N names none of its execs).
  Command lines, whole (in `execs` and in pictures alike): every word as typed, `env
  GITHUB_TOKEN=ghp_x1 gh api /user` and `bash -c 'API_KEY=x3 ./deploy'` included; `execs`
  keeps each command's first 16 words, each cut at 256 characters as pictures cut it.
- **`doctor`** checks every piece and says what's missing: the watcher's jobs (their files in
  `/Library/LaunchDaemons`, root's, and what launchd loaded, through `launchctl print
  system/JOB`: every job loaded, each file and each loaded job held against comet's own job, the
  `.in` files built into comet-core (every key of the file; the file launchd loaded, what it runs,
  with what, its input, output and errors, as whom, from where, with what environment, what starts
  it (PathState, WatchPaths, a run interval), its minimum runtime, properties (runatload,
  keepalive), umask and nice, and any line comet's jobs don't print, named), comet.stop stopping
  and comet.pipes making the pipe of every kind installed, a watcher running with no want file),
  its folder, the pipes and `user/` with
  their owners and modes, the errors eslogger wrote (`watch*.err`), the state folder, the engine
  (reading the pipes, or why not), the launch
  agent (its file runs the installed copy, and `launchctl print gui/UID/comet.engine`: loaded,
  running, how it last ended, a serve that keeps ending, serve.err's last line), events arriving
  once a want file is there (Full Disk Access; with serve running serve wants the watcher a few
  seconds, else doctor opens the pipe and makes the want file itself, never following what's
  there, and removes it after, Ctrl-C or TERM included; `--quick` skips this and says
  `skipped`), each open or always-on
  space's folder as serve listed it (`listing` in its status; what to do when macOS refused it),
  Herdr answering, the installed copy and its link, the settings (the monitor's view only where it
  isn't comet's default: "; the monitor: trails as dots, boxes never go"; and track.json, which
  serve reads only as it starts: with serve running, what it tracks from status's `track_why`
  (the file refused as it started, or a change it couldn't write), and the file as it is now, by
  the rules serve takes it by, for serve's next start: refused, why, what to do, and that serve
  then tracks none of its terminals in Init). The engine's line counts the open spaces ("2 spaces open, Init among them").
  Each check is `{"name", "ok",
  "say"}`, and a check not made this time has `"skipped": true` (and `ok` false). One line a
  check in a terminal.

```sh
$ comet-core next --space sp1 --after 1 --wait 2
{"comet":1,"kind":"picture","seq":10,"run":1796784258810124,"at":1796784320832,"space":{"id":"sp1",...},
 "files":[{"path":"Cargo.toml","did":"read","last":1796784320479,"who":[...]},...],
 "procs":[...,{"id":"4242@1796784258810/cargo","name":"cargo","argv":["cargo","test"],"count":5,...}],...}
$ comet-core seen --space sp1
{"comet":1,"kind":"seen","space":"sp1"}
$ comet-core open --space sp1
{"comet":1,"kind":"open","spaces":[{"id":"sp1","name":"demo","since":1796784258810,"unseen":0,
 "always":false},{"id":"sp4","name":"notes","since":null,"unseen":2,"always":true}]}
$ comet-core close --space sp1
{"comet":1,"kind":"open","spaces":[{"id":"sp4","name":"notes","since":null,"unseen":2,"always":true}]}
$ comet-core settings kind close on
{"comet":1,"kind":"settings","trail":8,"trail_style":"lines","box_life_s":60,"places":"fixed",
 "rank":"busiest","grid_motion":false,"kinds":[{"kind":"close","name":"exact changes","on":true,
 "installed":true,"rate":null,"cost":"about 14% of one core"},...],"why":null}
$ comet-core settings box-life never
{"comet":1,"kind":"settings","trail":8,"trail_style":"lines","box_life_s":null,...}
$ comet-core settings box-life 5
{"comet":1,"kind":"error","code":"bad_args","message":"a box goes 10 to 3600 seconds after its
 last touch, or never, not 5",...}
$ comet-core doctor --quick
MISSING watcher's jobs: comet.watch.write: the file is there but launchd hasn't loaded it; comet.stop, as loaded, doesn't stop comet.watch.write: watch/mac/README.md's install paste installs and loads them all (it needs sudo)
ok      launch agent: comet.engine runs ~/.local/libexec/comet/comet-core serve (pid 4501), as its file says
skipped events: skipped (--quick): no want file made to see events come
...
```

The socket's requests, one JSON line each way (`src/proto.rs`): `{"op":"next","space":ID,
"after":SEQ,"run":RUN,"wait":20,"unfold":[...]}`, `{"op":"execs","after":N,"run":RUN,"wait":20}`,
`{"op":"seen","space":ID}`, `{"op":"open","space":ID}`
(`{"op":"open"}` alone lists), `{"op":"close","space":ID}`,
`{"op":"ls","path":PATH,"space":ID}` (`space` may be left out),
`{"op":"track","space":"mac","terminal":T,"on":true|false}` (`{"op":"track","space":"mac"}` alone
lists), `{"op":"status"}` (what serve is doing: its pipes, rates, spaces, memory, connections,
`settings_why`, `always_why`, `track_why`) and `{"op":"probe","kind":"events","wait":8}`
(doctor's). A request is one line of at most 64 KiB, sent within 5 s of connecting; an answer the
client doesn't take within 5 s is dropped; serve keeps 32 connections at once and answers one more
at once with `io`.

Places and programs, for tests and odd setups: `$COMET_CONFIG` (`~/.config/comet`),
`$COMET_STATE` (`~/.local/state/comet`), `$COMET_RUN` (`/var/run/comet`),
`$COMET_LAUNCH_DAEMONS`, `$COMET_LAUNCH_AGENTS`, `$COMET_BIN` (`~/.local/bin`), `$COMET_HC` and
`$COMET_HERDR_APP` (else found by full path: PATH, `~/.local/bin`, Homebrew's folders, Herdr's
own). Timings: `$COMET_RENEW_MS` (20000), `$COMET_IDLE_MS` (25000), `$COMET_MAINTAIN_MS` (10000),
`$COMET_LISTING_MS` (5000: how long past its wait `next` waits for a folder still being looked
for or listed), `$COMET_PROBE_MS` (8000), `$COMET_FIRSTS_MS` (3000: how often the first terminal
of each space watched is read again with `hc get`, so the space's folder follows where it is), `$COMET_FOLDER_HOLD_MS` (10000: how long a space's new folder must hold before its record starts again there; tests set it short), and for tests `$COMET_SLOW_LISTING_MS` (each listing
that much slower), `$COMET_SLOW_BATCH_MS` (each batch of a pipe's lines that much slower), `$COMET_SLOW_PARSE_MS`
(each job's parse that much slower: lines in transit longer),
`$COMET_SLOW_FOLDER` and `$COMET_SLOW_FOLDER_MS` (that space's folder takes that long to look
for, as when macOS asks the owner whether comet-core may open it), `$COMET_LIST_NODES`,
`$COMET_LIST_PER_FOLDER`, `$COMET_LIST_ENTRIES` (the listing's caps, smaller) and
`$COMET_CLOCK_FILE` (a file holding milliseconds added to serve's wall clock: the clock set back
or forward, as NTP or the owner may set it, or a sleep's jump; the merger's hold and the lag run
on clocks that never step);
`$COMET_ROOT_UID` (0) is who doctor counts as root, `$COMET_LAUNCHCTL` (`/bin/launchctl`) the
launchctl it asks.

`tests/live-check.sh` (the repo's) runs serve on the real pipes during a real cargo test, for
phase 2's live check. `tests/agent-check.sh` checks the launch agent once it's installed:
launchd's view of it, doctor, and the time from a file written in the terminal's space to the
picture that shows it, through the agent's own serve.

## Linux

The Linux watcher is bpftrace (watch/linux/: its scripts, root's units and the install paste;
CONTRACT.md is the interface). The engine is the same; what differs is read at run time, or
picked by `$COMET_WATCHER` (`bt` or `eslogger`; the system's by default), so either system's
tests run on either:

- **Lines** (src/bt.rs): bpftrace's text lines, `N:BYTES` strings read by lengths (a path may
  hold a newline), become the same events eslogger's do. Lines before a `# comet` header are
  skipped (bpftrace's warnings), and bpftrace's ready marker (`__BPFTRACE_NOTIFY_PROBES_ATTACHED`,
  whichever run's) is when a run's events became whole. A header starts a run (each CPU's SEQ
  again). The boot clock (T, START) becomes the wall clock through one clock for every pipe:
  live, each header and beat takes comet-core's own reading of CLOCK_BOOTTIME and the wall
  clock (a replay, the `# h` beats' own); a reading 50 ms or more from the offset in effect at
  its time is the clock set, which holds from past every boot time turned already, so a
  process has one start everywhere (256 offsets at most). Cut paths (no leading `/`, 1,023
  bytes, a walked `?…`) and pseudo files (`pipe:[123]`, an open of a deleted file) are counted,
  never matched to a space; ` (deleted)` comes off other paths. A RENAME_EXCHANGE is both names
  written. A rename says what moved from the format's version 2 on (DIRS: a folder or not); a
  version 1 line doesn't, and live an lstat of where it went says, else the engine counts it a
  folder's when a space has a box in it or, none knowing it as a file, when it is or holds a
  sensitive place (so `mv ~/.config ~/.config.bak` alerts for gh's token, and a moved folder's
  touched files go with it). A lost line shows as a gap in each CPU's SEQ, counted in `missed`. The program of a
  process older than the watcher comes from `/proc/PID/exe`. Live, each event's time on the
  lag's clock (CLOCK_MONOTONIC, which a suspend doesn't move and `behind_ms` is measured on) is
  its T less boot − monotonic as the newest reading of the two clocks at or before T says: each
  read of a pipe reads them (CLOCK_BOOTTIME between two readings of CLOCK_MONOTONIC), and so
  does a header or beat that carries `mono_ns=` (the watcher prints none yet); one kept per
  suspend. A line that reading would put after its read takes the read's own (it came after a
  suspend that reading didn't see), and none is later than its read.
- **Pipes** (serve): a kind's pipe in `/run/comet` is opened only while it's wanted (opening one
  wakes its launcher: bpftrace compiles its script, ~4 s): `want-others` first (show.others),
  the read end, then `want-KIND` (`want-events` for the default kinds). Stopping removes the
  want file, then closes the read end, which ends bpftrace at its next write (SIGPIPE): no
  `comet.stop`, no renewal (one taken away is made again). A read end is opened again only once
  systemd's MainPID of the old run has changed (one that can't be read is no answer: 3 s at
  most), at most 5 times a minute; one that has beats but no header 3 s after its open went to
  a run past its header and is closed again (missed from that open on, to the next open or
  to when it's no longer wanted); a reader thread never waits to hand on a batch
  once told to stop. A run whose header's `wide` isn't show.others is switched after 10 s
  (`$COMET_WIDE_SWITCH_MS`), twice at most since show.others changed, then kept and said in
  the kind's complaint (which names `ls -l /run/comet/user` to look at, and goes when
  show.others changes or a later run matches, unless the watcher complained since); a batch
  the last read end left in the queue says nothing of the next open's run (each read end is
  numbered); the time from a close while wanted to the next open, or to when the kind is no
  longer wanted, is counted in `missed_ms`. Only the serve holding the pipe lock touches `want-others`. status's `kinds`
  say `wide` and what came (`lines`), on Linux only; its `dropped`, the events and bad lines of
  batches a read end left waiting out of order when the next open numbered its batches from 0
  again (never taken: `backlog` counts them done). A reader counts a batch read for `backlog` as
  it hands it on, never one it drops at a stop.
- **The system's tree**: `/proc/PID/stat` (sys.rs `proc_info`; libproc on the Mac): no program runs for it.
- **doctor** (src/doctor_linux.rs): bpftrace, the kernel (BTF, lockdown, changed since the last
  self-test), root's files against installed.sha256, the folders above them (`/` to
  `/usr/local/libexec`: root's, not writable by group or others), `/etc/fuse.conf`'s
  `user_allow_other` (a FUSE mount on `user/` can hang systemd; a fuse.conf it can't read is
  said so), `/run/comet` by lstat only (doctor never opens a pipe), the `.err` files, each
  kind's systemd units (what they run from, IgnoreSIGPIPE=no, and no drop-in in `/etc`, `/run`
  or `/usr/local`, or in a folder for comet's units, `comet-.service.d/` and the other dash
  prefixes included: a distribution's drop-in for every service or path unit, as Fedora's
  `/usr/lib/systemd/system/service.d/10-timeout-abort.conf`, is fine), the engine and its user
  service (its start-limit-hit asked of the owner's own manager), and a live self-test: doctor
  does each kind in `~/.cache/comet-selftest.PID` while serve probes every watcher
  (`{"op":"probe","kind":"all","pid":PID}`); serve answers 3 s after the last one's events
  became whole or the ask, whichever is later (20 s at most, `$COMET_SELFTEST_MS`), with each
  watcher's `opened` and `ready_ms` (0: already running), and doctor names what didn't come by
  watcher: one that didn't start, or one that started and missed some (a kernel update may have
  inlined a function its probe attaches to). Skipped while another serve holds the pipes or
  serve waits for `user/`. Each systemctl answer comes within 5 s; once one doesn't, or a call
  fails (said as `systemctl show failed`, not as a wait), doctor says so once and asks nothing
  more. Before the root paste it says so once and skips what
  depends on it.
- **The engine as a user service**: `watch/linux/install-engine.sh` (no sudo) copies the build
  to `~/.local/libexec/comet/comet-core`, links `~/.local/bin/comet-core`, writes
  `~/.config/systemd/user/comet.service` (comet.service.in: started again 10 s after it dies,
  5 times in 2 minutes at most, so its watchers' units never reach their start limit) and
  enables and restarts it; `--remove` undoes it. `comet-core status` prints serve's status.
- **Tests**: `tests/linux_trial.rs` replays the bpftrace trial's workload
  (tests/fixtures/linux-trial-*: 101 processes, scrubbed to /home/owner) through the reader
  (the 49 steps' events) and the engine (answers/linux-trial.json), and measures the reader
  (`cargo test --release --test linux_trial the_reader -- --nocapture`); `serve_linux.rs` and
  `doctor_linux.rs` run serve and doctor with COMET_WATCHER=bt on fakes (on Linux with the real
  boot clock, which serve reads itself); `install_linux.rs` runs install-engine.sh against a fake
  systemctl (Linux only). `$COMET_WATCHER` is a test's, as `$COMET_RUN` is: a shell that has it
  set runs serve and doctor with that watcher (the installed engine runs from its user service
  or launch agent, which never has it).

## Replay

```sh
comet-core replay EVENTS... --herdr HERDR.json [options]
```

Runs recorded watcher lines (eslogger's JSON, gzipped or not; one file a watcher) and a recorded
Herdr state through the engine, on the recording's own clock, and prints a picture (one JSON line)
at each time asked for.

| option | what it does |
|---|---|
| `--space ID\|NAME` | the space to picture (the active one) |
| `--at TIME` | a picture at TIME; as many as wanted |
| `--every SECONDS` | a picture every SECONDS of the recording (neither: one at its end) |
| `--files FILES.json` | the project's files when the recording began, made in a temp folder and listed |
| `--settings FILE` | settings.json (comet's defaults otherwise, never `~/.config/comet`) |
| `--always FILE` | always.json: the spaces watched all the time (none otherwise) |
| `--open TIME` | the monitor opens (when the recording begins) |
| `--seen TIME` | the owner looks: alerts count again from here |
| `--home DIR`, `--tmp DIR` | the recording's home and temp folders (`/Users/owner`, `/private/var/folders/00/owner/T`) |
| `--uid N` | the owner's uid (the uid of the terminals' shells) |
| `--unfold PATH` | a folded folder's own entries listed, as the monitor's `next --unfold` asks (any number) |
| `--track T` | a terminal Whole Mac (`--space mac`) tracks through the whole recording, as `comet-core track` (any number; none otherwise) |
| `--pretty` | pictures on several lines |
| `--stats` | how fast it went, on stderr |

TIME is `+SECONDS` after the recording's first event (`+7.5`), a time
(`2026-12-08T12:09:00.9Z`), or milliseconds since 1970. A replay's pictures say `"open": false`
(nothing runs `comet-core open` in a replay: its `--open` is a monitor that only calls `next`).

The mockup's scene, 80 ms after cat read the fake key:

```sh
F=../tests/fixtures
comet-core replay $F/mac-scene.jsonl.gz --herdr $F/mac-scene.herdr.json \
  --files $F/rift-acdc3be.files.json --settings $F/mac-scene.settings.json \
  --at 2026-12-08T12:09:01Z --pretty
```

Add `$F/mac-scene-close.jsonl.gz` and use `mac-scene.exact.settings.json` to replay it with exact
changes on.

`HERDR.json` holds what Herdr's commands print, under their names: `"herdr-app ls"`,
`"hc ls --json"` and `"hc events --json"` (its first line). `FILES.json` is
`{"files": {"src/main.rs": null, ".gitignore": "/target/\n", ".git/": null}}`: each path and its
text (`null` for an empty file; a path ending in `/` is a folder).

## The other commands

- `comet-core always ... --file ALWAYS.json`: `always` on another file than
  `~/.config/comet/always.json` (or `$COMET_CONFIG/always.json`).
- `comet-core version`.
- `comet-scrub RAW OUT --pid PID ...`: makes a raw eslogger recording safe to keep as a test
  fixture (see `src/scrub.rs`; `tests/scene.sh` says when).

## Where things are

- `src/event.rs` reads eslogger's lines; `src/merge.rs` puts several watchers' lines back in time
  order and counts the events a watcher dropped.
- `src/procs.rs` keeps the process tree and the families; `src/herdr.rs` reads Herdr's state.
- `src/listing.rs` lists the project (following .gitignore, within its caps; a folded folder's
  entries read when the monitor unfolds it); `src/space.rs` keeps a watched space's record and its
  rules; `src/picture.rs` builds the picture.
- `src/engine.rs` takes the events one by one; `src/replay.rs` is the replay command;
  `src/track.rs` keeps the terminals Whole Mac tracks (`track.json`); `src/ls.rs` lists one
  level of a folder (`ls`).
- `src/serve.rs` is serve: its loop, the want files, Herdr live, the socket's answers;
  `src/open.rs` keeps the monitors open (`open.json`);
  `src/pipes.rs` reads a watcher's pipe and parses on a pool of threads; `src/proto.rs` is the
  socket's requests; `src/paths.rs` says where everything is and finds programs by full path;
  `src/run.rs` runs Herdr's commands (Herdr's own copies under their links' names);
  `src/sys.rs` catches TERM, INT and HUP, opens want files and locks never through a link, and
  reads the system's process tree a process at a time (`proc_info`, `Tree`);
  `src/doctor.rs` is doctor.
- `tests/recordings.rs` runs everything on the Mac's recordings; `src/rules_tests.rs` checks the
  rules on small made-up streams (`src/whole_tests.rs` Whole Mac's); `tests/serve.rs` runs serve and
  the commands on a fake system (`tests/serve_track.rs` `track` and Whole Mac live;
  `tests/serve_lag.rs` serve under a busy stream, `behind_ms`, `backlog` and `lag_s`;
  `tests/whole_mac.rs` replays the scene as Whole Mac).
