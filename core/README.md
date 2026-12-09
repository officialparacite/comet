# comet-core

Comet's engine (DESIGN.md §7). It turns the watcher's file and process events into the pictures
comet's Herdr mod draws: which files of a space were read, written or made, by which processes,
inside the project and outside it. Phase 1 runs it on recorded events (`replay`); live input, the
socket and `next` come in phase 2.

## Build and test

```sh
cargo build --release            # target/release/comet-core and comet-scrub
cargo test                       # the rules, and replay over tests/fixtures (about 2 s)
```

`cargo test` checks the saved answers in `tests/fixtures/answers/`. When a change to the engine
changes a picture on purpose, write them again and read what changed before keeping it:

```sh
COMET_ANSWERS=write cargo test
git diff ../tests/fixtures/answers
```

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
| `--unfold PATH` | a folded folder listed file by file, as the monitor's `next --unfold` asks (any number) |
| `--pretty` | pictures on several lines |
| `--stats` | how fast it went, on stderr |

TIME is `+SECONDS` after the recording's first event (`+7.5`), a time
(`2026-12-08T12:09:00.9Z`), or milliseconds since 1970.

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

- `comet-core always [ID on|off] [--file ALWAYS.json]`: the spaces watched all the time, or one
  switched on or off (`~/.config/comet/always.json`, or `$COMET_CONFIG/always.json`). Changes made
  at the same moment by several programs all land: the folder is locked while one is made, and the
  file is written to a temp file of its own and renamed over the old one.
- `comet-core version`.
- `comet-scrub RAW OUT --pid PID ...`: makes a raw eslogger recording safe to keep as a test
  fixture (see `src/scrub.rs`; `tests/scene.sh` says when).

Errors are written for people in a terminal, and as JSON with a code otherwise
(`{"comet":1,"kind":"error","code":"bad_args",...}`).

## Where things are

- `src/event.rs` reads eslogger's lines; `src/merge.rs` puts several watchers' lines back in time
  order and counts the events a watcher dropped.
- `src/procs.rs` keeps the process tree and the families; `src/herdr.rs` reads Herdr's state.
- `src/listing.rs` lists the project (following .gitignore); `src/space.rs` keeps a watched
  space's record and its rules; `src/picture.rs` builds the picture.
- `src/engine.rs` takes the events one by one; `src/replay.rs` is the replay command.
- `tests/recordings.rs` runs everything on the Mac's recordings; `src/rules_tests.rs` checks the
  rules on small made-up streams.
