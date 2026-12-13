# comet's complete History in the engine: the contract (part ENG-HIST, Dec 13 2026)

Round 3's foundation (round3-notes.md item 4, the owner: "You said it won't miss. everything is recorded"): comet-core
keeps every touch of a watched space for the History length and answers what the mod asks about the past with
complete lists. The mod's History halves keep their rows (names, times, counts), but no longer the files of each row:
those come from the engine when a row is hovered, and the live focus asks for exactly the focused programs' files.
No old shape is kept for anything (nothing of this has shipped); every new field and ask is new.

## 1. Words

- **Touch:** what the record counts as one (DESIGN §3, space.rs `Watched::touch`): a program's acts on one file within
  a second are one touch, the most done in it (a read written within its second is a write; with exact changes on, an
  opening to write is a read until its close says it changed, then a write). A rename onto a file and a link are
  touches of the new name, a delete is a touch of the deleted file (kind `gone`). A rename's touch is the new name's
  own even when the record folds it into the history the rename moved there (a file written as `.x.tmp` and renamed
  onto `x` keeps its write where it happened, and `x` gets the rename's); a file made and deleted within one second is
  one touch, `gone`, that made the file (`did` new, as its box says). A save through a backup (the editor renames `a`
  to `a~`, makes `a` again and deletes `a~` within the second) is a write of `a`: the backup gets no touch of its own
  while Backup files in saves is off, and its two (made, deleted: one touch) while it's on. What the record never takes is never
  stored either: other accounts' events (unless Settings › Show › Other accounts' programs is on), library reads while
  Library reads is off (`hidden_reads` counts those, as now), a save's backup while Backup files in saves is off (the
  save is the file's touch, `held.backups` counts it). So a History answer and the pictures always agree on what was a
  touch.
- **Kind:** `read`, `write`, `new` (made at a path with no box), `gone` (deleted), as a picture's `places` say them.
- **Run:** one process, from its exec to its exit: its key `PID@START_MS` (as a family root's circle id spells it),
  pid, name (the newest, an exec renames it), command line (cut as pictures cut it; `NAME=value` values always hidden,
  Show › values or not, since a run can go to disk), start, end.
- **Program:** a circle, as the Inspector shows it and pictures name it (`4702@1765112538100/kiro/bash/rg`; with Every
  run its own comet on, `…/rg@3907@1765112540100`). A circle stands for one or more runs. A run belongs to the circles
  it stood for in this record (usually one; an exec or a late fork line moves it, a run's circle joins its name's: a
  run's own circle is among its name's, so `…/rg` names `…/rg@3907@1765112540100` too, and `…/bash` with its kids
  names `…/bash@11@12/rg@13@14`; a run's own circle names that run alone).
- **Kids:** the programs a program started: the runs whose circle lies under the program's circle (its id followed by
  `/`), at any depth. Kiro's kids are its commands and theirs; cargo's are its rustc runs and build scripts.
- **The History length:** `history_s` in settings.json: 0 (History off) or 10 to 1800 seconds, 300 by default (the
  mod's stepper: off, 10 s, 30 s, 1 min, 2 min, 5 min, 10 min, 30 min).

## 2. The store

One a space's record (space.rs `Watched`, field `hist`), made with the record and gone with it (a `close` of a space
not watched all the time, a folder change, `unwatch`): History is part of the record, as the mod's was part of its
view.

- **Every touch** is kept as 16 bytes: its time (ns), the file (an index into the store's paths, each path kept once
  as the watcher writes it, absolute), the run (an index into the store's runs) and its kind (2 bits) and whether it was
  a library read (1 bit, Library reads on). Paths and runs are kept while a touch in memory names them (a run while it
  runs, too); each counted, so a path no touch names any more goes.
- **How long:** every touch within the History length, and nothing older: a touch past the length is never in an
  answer, leaves memory at the next upkeep (once a second), and a file on disk goes once its newest touch is past the
  length (each file spans at most 10 s, so nothing stays on disk more than 11 s past the length). With History off
  the store keeps only the last 10 s (the live focus needs them: §4) and History asks answer nothing.
- **Memory and disk:** in memory up to 1,048,576 touches a space, and 16 MiB with the paths and runs they name (each
  path once: its letters and about 72 bytes; each run about 200 bytes with its command line); past either, the oldest
  touches go to disk as a segment file of at most 65,536 touches or 10 s (1 MiB with its paths), written once, in `~/.local/state/comet/history/`
  (the state folder's, made mode 700; each file `h-HASH-N.seg`, mode 600, made new: never through a link). The bound:
  at the owner's measured rates (§7, filled in with the build) a normally busy space keeps all 30 minutes in memory;
  only a long build-farm-like burst spills, and comet-core's memory then grows by at most 16 MiB a space. A segment
  holds its own paths and runs, so it reads back alone: an answer reads the segments its time range needs.
- **A full disk** (or a history folder that can't be written: not a folder of the owner's, others may change it, a
  write fails): the chunk that couldn't be written is dropped from memory all the same (the bound holds), its touches
  counted in `dropped`, with the time range they covered; serve's log says so once a minute, without a path.
- **Restart of serve:** told to stop (TERM, INT, HUP), serve writes each store's touches in memory as segments too,
  and the next serve's record of that space (the same Herdr space id and the same folder) takes them back as it
  starts: History survives an update or a launchd restart. Segments no record takes go when they're past the length
  (30 min at most). A comet-core killed outright (or a crash) loses what was in memory; what was on disk comes back.
- **Clears:** the 🧹 (`history --space ID --clear`) drops every touch of that space up to now, in memory and on disk;
  History off (`settings history off`) does so for every space; "Close every comet" (`history --clear`) for every space
  too. What was cleared never comes back. A clear doesn't touch the record: pictures still show what they showed.
- **The length shrinking** (`settings history 60` after 300): what's past the new length goes at once (the next
  upkeep, within a second), in memory and on disk; growing it keeps what's there (nothing older comes back).

## 3. The asks

All answer one JSON line, `{"comet":1,"kind":"history","ask":ASK,...}`, from serve (without serve: `no_engine`; a
space Herdr doesn't have: `no_space`; a space with no record now, not open nor watched all the time: the answer with
empty lists and `"watched":false`, else `"watched":true`; a bad combination: `bad_args`, with what's wrong). Times are
ms since 1970 (`--to` takes its whole millisecond), a path is spelled as pictures spell it (in the space: relative; outside: `~/…`, `$TMPDIR/…` or whole;
Whole Mac: from `/` without the first `/`), and given back the same way. Every answer carries:
- `space` (its id), `at` (when it was answered), `keep_s` (the History length), `from` and `to` (the time range it
  covers: `--from`/`--to` given, else the whole length: `from` is `at - keep_s`, or the last clear if later);
- `dropped`: touches in that range the engine had to drop (a full disk: §2), 0 when none, and `dropped_from` and
  `dropped_to` (the range they covered, null when none). Nothing else is ever left out: every list is complete.
- `runs`: the runs the answer names, each `{"run":"3907@1765112540100","id":CIRCLE,"pid":3907,"name":"rg","argv":[…],
  "argc":5,"started":MS,"ended":MS|null,"touches":N}` (`id` its circle now, or when it was last seen; `touches` its
  touches in the range), oldest start first; lists below name a run by its index in `runs`.

### 3.1 A program's whole life: `history --space ID --proc CIRCLE [--kids] [--from MS] [--to MS]`
Socket: `{"op":"history","space":ID,"proc":CIRCLE,"kids":B,"from":MS,"to":MS}` (kids, from, to optional).
Every file the program touched in the range (its circle's runs, or a run's key alone; with `--kids` the runs under
it too), each once:
```json
{"comet":1,"kind":"history","ask":"proc","space":"sp1","proc":"4702@1765112538100/kiro/bash/rg","kids":false,
 "at":1765112593000,"keep_s":300,"from":1765112293000,"to":1765112593000,"dropped":0,"dropped_from":null,"dropped_to":null,
 "runs":[{"run":"3907@1765112540100","id":"4702@1765112538100/kiro/bash/rg","pid":3907,"name":"rg",
          "argv":["rg","-n","focus","src","tests"],"argc":5,"started":1765112540100,"ended":1765112551000,"touches":12}],
 "files":[{"path":"src/focus.rs","did":"read","n":{"read":1},"first":1765112550900,"last":1765112550900,
           "who":[[0,"read",1,1765112550900]]}],
 "outside":[],
 "touches":12}
```
- `files` (in the space) and `outside` (the rest), each in path order. An entry: `did` (the most done, `new` over
  `write` over `read`, as a picture's), `n` (its touches of each kind, only kinds done), `first` and `last` (its first
  and newest touch by these runs), `gone` (when they deleted it, while that delete is their newest touch of it),
  `sensitive` (a sensitive file), `library` (every touch a library read), `who` (each run that touched it: [run, did,
  touches, last], the newest first, every one).
- `touches`: every touch counted (the sum of `n`).

### 3.2 A file's touches: `history --space ID --file PATH [--from MS] [--to MS]`
Socket: `{"op":"history","space":ID,"file":PATH,"from":MS,"to":MS}`.
```json
{"comet":1,"kind":"history","ask":"file","space":"sp1","path":"Cargo.lock", ...the common fields...,
 "runs":[...],"touches":[[0,"read",1765112523000],[1,"read",1765112531200]],"sensitive":false}
```
`touches`: every touch of the file in the range, oldest first: [run, kind, ms]. A renamed file's touches under its
old name stay there (that's where they happened); its new name's start with the rename's.

### 3.3 A moment: `history --space ID --at MS [--life SECONDS]`
Socket: `{"op":"history","space":ID,"at":MS,"life":S}` (life 0.5 to 300, 10 by default: Row life's default; no
`from` or `to`).
What was live at that moment: the files touched in the `life` seconds up to it (each as in 3.1, over every run) and the
runs then: those running at it (`"live":true`) and those that touched one of the files.
```json
{"comet":1,"kind":"history","ask":"at","space":"sp1","t":1765112551000,"life_s":10, ...the common fields...,
 "runs":[{"run":…,"live":true, ...}],"files":[...],"outside":[...],"touches":N}
```
`from` and `to` are `t - life` (or the oldest kept, if later) and `t`; `t` and `life_s` echo the ask. A moment past
the length (or before the last clear, or after now) answers nothing but the common fields, `from`/`to` saying what's
kept.

### 3.4 Clear: `history [--space ID] --clear`
Socket: `{"op":"history","space":ID,"clear":true}` (no space: every space). Answers
`{"comet":1,"kind":"history","ask":"clear","spaces":[ID,...],"at":MS}` (the spaces cleared).

### 3.5 The live focus: `next --space ID --focus CIRCLE [--focus CIRCLE]... [--kids] [--after SEQ [--run RUN]] [--wait S] [--changes]`
Socket: `{"op":"focus","space":ID,"focus":[CIRCLE,...],"kids":B,"after":SEQ,"run":RUN,"wait":S,"changes":B}`.
Polled as `next` is (the same seq and run, answered when the record's seq is newer than `--after`, or at the wait's
end; with `--changes`, kind `changes` as changes-protocol.md says, its own series per focus), it answers a picture
(kind `picture` or `changes`) of only the focused programs' files:
- every field as `next`'s, plus `"focus":{"ids":[CIRCLE,...],"kids":B}`;
- `files` and `outside`: every file the focused runs touched within the History length (at least the last 10 s, also
  with History off), however many (`files_left` and `outside_left` 0: nothing is cut); each entry as a picture's but
  made of the focused runs' touches only: `did`, `last`, `who` (each focused circle: [circle, did, touches, last], the
  newest first), `gone` while their newest touch was a delete within the last 10 s (a deleted file goes from the
  focus 10 s after, as from a picture), `sensitive`, `library`; in the space, each folder above a file as a plain
  folder entry (`{"path":"src","folder":true}`) before its files, in path order;
- `procs`: the focused circles, their kids' (with `--kids`) and the circles above them (so every `parent` is listed),
  as the whole picture has them; `alerts`, `unseen` and the counts as the whole picture's; `lib_left` 0 while Library
  reads is on.
A circle that isn't in the record (yet, or any more) is no error: its files are those the store has of it. `--focus`
takes no `--unfold` (`bad_args`), `--kids` needs a `--focus`.

### 3.6 serve's status
`status` carries `"history":[{"space":ID,"keep_s":300,"touches":N,"on_disk":N,"files":N,"paths":N,"runs":N,
"bytes":N,"dropped":N,"why":null}]`, one a record: touches in memory and on disk, its segment files, paths and runs
kept, about how many bytes it takes, what a full disk dropped and why the last file couldn't be written (no path).

## 4. How the History length reaches the engine
settings.json `history_s` (0, or 10 to 1800; 300 when missing), changed with `comet-core settings history
SECONDS|off` (a value it can't be: `bad_args`, "History keeps 10 to 1800 seconds, or off"), carried by every settings
answer (`"history_s":300`). serve takes a change within a second (as every setting): a shorter length drops what's
past it at once, off clears every store. The mod's stepper runs it and shows the answer's value (one truth: the
engine's); `comet.history` (the mod's own key) goes in round 3.

## 5. What it costs (measured with the build: §7)
Per touch: one append (no allocation once its path and run are known) and, for a read, an entry in a small map so a
write within its second can make it a write. Per second: the upkeep (touches past the length leave; a segment written
when over the bound). Per ask: a walk of the touches in its range (in memory, then the segments it needs, read from
disk). A focus while it's asked: one picture build more per seq.

## 6. What the mod's round 3 parts need
- the stepper writes `settings history N|off`; the 🧹 runs `history --space ID --clear` for each space it clears;
  Close every comet runs `history --clear`;
- History rows keep only their words (id, name, times, counts); a hover asks 3.1 (a process row: `--proc ID`, with
  `--from`/`--to` of the row's run when the circle ran more than once) or 3.2 (a file row: `--file PATH --from (moved -
  row life) --to moved`), and draws the answer as the snapshot (V2, V3 (b));
- the live focus (V1, V3 (a)) polls 3.5 beside its normal loop (the chips keep counting the whole space from the
  normal pictures), from 0.3 s after the pointer rests until it leaves; a file row's live focus needs no new ask (its
  `who` names the programs touching it now; the store's whole list is 3.2);
- the moment column's files (3.3) when a row's moment is wanted rather than a whole life.

## 7. Numbers (measured with the build: Dec 13 2026, 08:17 IST, the Cloud Desktop, release, `nice -n 19 -j 2`, load average 4.2-5.3 on 8 cores, beside other parts' runs)

The tests that measure them are ignored ones in `src/history_tests.rs`:
`cargo test --release --lib -- --ignored show_what_history_costs show_what_a_million --nocapture --test-threads 1`.

- **What a touch costs:** 16 bytes in memory (its time, its path's number, its run's number with its kind and two
  flags); each path once, its letters and about 72 bytes; each run about 200 bytes with its command line. On the
  owner's recordings, with their paths and runs, about 220 bytes a touch while few touches name each path (a build's
  first minute), falling toward 16 as the same files are touched again.
- **The owner's rates** (History 30 min): the scene (Kiro's session building rift, 14.7 s): 5,421 touches, 369 a
  second on average and 684 in its busiest second, 1.18 MB kept; the cargo test (3.3 s): 2,178 touches, 653 a second
  (702 at most), 520 KB; the workload (2.3 s): 85 touches, 24 KB. 30 minutes at the scene's average are about 664,000
  touches: about 10.6 MB with its paths, under the bound, all in memory. A build going on at the cargo test's rate
  for over 25 minutes reaches the bound, and then the oldest go to disk (and come back for an ask that needs them).
- **The engine's time with the store and without it** (best of 5 each): the scene 34.5 against 30.9 ms for its
  22,124 events (+11.6%, 0.16 µs an event); the cargo test 12.8 against 11.8 ms for 14,227 (+8.8%, 0.07 µs); the
  workload 2.0 against 1.9 ms for 3,803 (+6.5%, 0.03 µs). (The engine is 1.0-2.3 µs an event; eslogger itself
  about 190. An earlier run at load 2.9-5.3 gave +10.4%, +7.2% and +6.2%.)
- **The asks at the scene's end:** Kiro's family's whole life (3,798 files, 5,416 touches) is 985 KB, in 21.4 ms;
  the busiest file's touches (`~/.gitconfig`) 53 KB in 0.4 ms; the busiest second's moment 648 KB in 11.9 ms; the
  focus on cargo with its kids 866 KB in 22.5 ms, where the whole picture is 820 KB in 8.4 ms (the focus is every one
  of cargo's files, the picture at most 50 a program; the focus builds the whole picture first, then its own files).
  At the cargo test's end: the family's whole life (1,423 files) 354 KB in 5.0 ms, the busiest second's moment 238
  KB in 4.5 ms, the focus on its busiest program 348 KB in 11.8 ms (the whole picture 338 KB in 3.2 ms).
- **A build-farm-like burst** (1,200,000 touches of 600,000 files by 2,000 runs in 60 s: 20,000 a second, every
  touch a new path for a while): 4.33 s against 3.23 s without the store (0.9 µs a touch: a new path's string and
  slots, and the disk; 3.72 against 2.72 s in the earlier run); memory held at the bound, 85,888 touches with their
  paths and 2,000 runs (16 MiB as the bound counts them, 18 MB counting every slot the paths' list and map keep from
  the burst's peak); disk 1,114,112 touches in 17 files, 44 MB; its family's whole life, 600,000 files and 1,200,000
  touches, read back from disk and memory whole (nothing dropped): 79 MB, in 4.2 s, on serve's thread. The mod never needs that one: a hover asks a row's own program
  (a run, or a range), and a family's whole life is that big only after such a burst.
