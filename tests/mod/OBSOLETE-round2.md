# Checks of rules round 2 and 2b replaced (part M5, Dec 11 2026)

The merge of round 2's parts (T2, L2, F2, H2, C2, E8) left these sections or parts of sections of the older suites
testing rules the owner replaced: round 1's roots and nesting, the ticks and Dead boxes go/gray, TP's patch, FT's row
geometry, the travel between folders (round 2); the free map, the grid and floating Inspector, Fit and snapping
(round 2b). Each is skipped by one runner flag and prints a line saying so; every other check of its suite still runs.

- **The flag:** `tests/mod/harness.mjs` `obsolete(what)` (round 2) and `obsolete2b(what)` (round 2b, part L2's) return
  false and print `SKIP (obsolete in round 2...)`; part F2's own maps in flow.mjs, fxj.mjs and merge-f3.mjs print
  `OBSOLETE in round 2 (F2): ...`. With `COMET_OBSOLETE=run` every one of them runs (to see what B2 deletes).
- **For part B2:** delete each, or move what still holds onto round 2's tree (several say what: tree.mjs 11, fp.mjs 1,
  merge-f3.mjs 5). Never skip a check of behaviour round 2 keeps: those were re-aimed in the merge instead (the merge's
  commits say which: E8's exact files, T2's rows and row life, L2's list).
- **Planted bugs whose text is gone with the rule** (each list's other entries are found once; 2,918 entries, 92 not):
  muts-tp.json 41 (all but TP1, TP33, TP36, TP37: TP's patch), muts-ft.json 30 (FT's old tree.js and treeLay),
  muts-fp.json 14 (FP1-FP13 and its comment-only entry: FP's group rows on the old tree), muts-merge-f1.json 7
  (MF22-MF28: the patch's shape). T2's notes list them; B2 deletes them (fk3-muts-fix.py's way), keeping each list's
  comment-only first entry where the list stays.
- **Still failing on the merge, kept behaviour** (not skipped; left for the finish part): pt.mjs section 5 (its holds
  point at Cargo.toml, which has no row by the scene's end since E8's exact files and T2's row life), lf.mjs section 1
  (a row's brightness a moment on: the row no longer drawn), fp2.mjs section 2 (from one row onto the next).

## The sections, by suite (file:line of the skip, what it tested and why it's obsolete)

### cur.mjs (2)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/cur.mjs:235 | 2b | cur.mjs: the comet count drawn on the tree (round 2's bottom-left holds the Row life control and the 🧹) |
| tests/mod/cur.mjs:248 | 2b | cur.mjs: the nesting control and the eye in tree mode (round 2: no nesting control, live paths unfold to their file, .git and target/ files rows like any other; the bottom controls are the Row life control, the 🧹 and the text size) |

### flow.mjs (9)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/flow.mjs:16 | 2 (F2) | section 1: cables to the deepest shown folder row of the last touch (every cable into the root: f2.mjs section 1) |
| tests/mod/flow.mjs:17 | 2 (F2) | section 2: exits centred on the prism (round 2's exits by width, spectrum order: f2.mjs sections 1 and 2) |
| tests/mod/flow.mjs:18 | 2 (F2) | section 3: joins at a folder's input 54 px before it (one join 40 px before the root's input: f2.mjs section 1) |
| tests/mod/flow.mjs:19 | 2 (F2) | section 4: ripples from a file's folder row, 0.3 s (from the root down the path, 0.4 s whatever the depth: f2.mjs sections 4, 7 and 11) |
| tests/mod/flow.mjs:20 | 2 (F2) | section 5: heads starting just right of their exits (cables grow from their exits, heads glide on W1's spring: f2.mjs sections 3 and 11) |
| tests/mod/flow.mjs:21 | 2 (F2) | section 6: beads on a folder join (beads on the joined stretch into the root: f2.mjs section 8) |
| tests/mod/flow.mjs:22 | 2 (F2) | section 7: the layers drawn on L's own places (drawn from the geometry source: f2.mjs sections 6, 8 and 9) |
| tests/mod/flow.mjs:23 | 2 (F2) | section 8: the monitor's flow over FT's folder cables (the monitor's round 2 flow: f2.mjs section 10) |
| tests/mod/flow.mjs:24 | 2 (F2) | section 9: the node probe with 20 folder joins (f2.mjs section 11, the Herdr probe tests/probes/comet-flow) |

### fp.mjs (3)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/fp.mjs:66 | 2 | fp.mjs: section 1, group rows that open under round 1's nesting (nest 1 closes the rift-many folders); B2 moves what still holds: a group row opens to its folders by a click (checklist 14) |
| tests/mod/fp.mjs:169 | 2 | fp.mjs: section 7, folders joining and leaving an open group under TP's patch (L's fields equal a fresh layout's: TP's patch, replaced by T2's index) |
| tests/mod/fp.mjs:524 | 2b | fp.mjs 8: the Inspector dragged, two moves within a frame drawn once (no drag in tree mode) |

### fp2.mjs (2)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/fp2.mjs:42 | 2 | fp2.mjs: section 1, a row's processes by its files' life under the ticks (Health.since and the ticks' end; row life replaces them: t2.mjs 3) |
| tests/mod/fp2.mjs:221 | 2b | fp2.mjs 4: Fit's refit glides as the tree's size changes while the view is Fit (no Fit in tree mode) |

### fw.mjs (3)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/fw.mjs:199 | 2 | fw.mjs section 6: Whole Mac's rows spelled from / (Users/…): round 2 places the home folder as ~/ (checklist 4) |
| tests/mod/fw.mjs:285 | 2b | fw.mjs 6: the Inspectors' first places pinned at the view's sides at the reference's widths (round 2b: monitor.geo's columns, 20% / 27%: l2.mjs 1) |
| tests/mod/fw.mjs:391 | 2b | fw.mjs 7: Fit with a pinned files Inspector (no Fit or pinning in tree mode) |

### fx.mjs (1)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/fx.mjs:354 | 2 | fx.mjs: the fixtures' answers through FX's Travel (the travel is gone in round 2: F2's comets hit the root, no flights between folders; travel.js stays as a file for settings.js until B2; E8's exact places changed the scene's counts) |

### fxj.mjs (17)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/fxj.mjs:21 | 2 (F2) | section 1: a comet flying to its places in turn (no flights: cables grow from their exits into the root, f2.mjs sections 1 and 3) |
| tests/mod/fxj.mjs:22 | 2 (F2) | section 2: the head flying row to row with its trail (the head stays at the root: f2.mjs section 1) |
| tests/mod/fxj.mjs:23 | 2 (F2) | section 3: a flying comet joining a folder's cable (one join before the root's input: f2.mjs section 1) |
| tests/mod/fxj.mjs:24 | 2 (F2) | section 4: jumps past 50 queued places (no queue: past the ripple caps rows light at once, f2.mjs section 5) |
| tests/mod/fxj.mjs:25 | 2 (F2) | section 5: "−N s" behind (no travel, nothing lags: ripples replay a picture's touches within REPLAY_MS) |
| tests/mod/fxj.mjs:26 | 2 (F2) | section 6: fan bursts' small comets (a burst is several ripples at once, up to the caps: f2.mjs section 5) |
| tests/mod/fxj.mjs:27 | 2 (F2) | section 7: split bursts' hops (as 6) |
| tests/mod/fxj.mjs:28 | 2 (F2) | section 8: the trail's, jump line's and small comets' levels (round 2's elements at their level once: f2.mjs section 9) |
| tests/mod/fxj.mjs:29 | 2 (F2) | section 9: the travel given to the flow (none: the picture and its layout given to the flow, f2.mjs section 10) |
| tests/mod/fxj.mjs:30 | 2 (F2) | section 10: a comet resting till its turn: a timer for that moment (nothing is due without frames: f2.mjs section 10) |
| tests/mod/fxj.mjs:31 | 2 (F2) | section 11: follow chasing a flying head (follow hands the newest ripple's row to L2's followTo: f2.mjs section 10) |
| tests/mod/fxj.mjs:32 | 2 (F2) | section 12: a row's light waiting for its comet (it waits for its ripple: f2.mjs section 4, merge-f1.mjs's rowWaits) |
| tests/mod/fxj.mjs:33 | 2 (F2) | section 13: Travel speed and Bursts read, "−N s" drawn (no travel: those settings rows go, C2/B2) |
| tests/mod/fxj.mjs:34 | 2 (F2) | section 14: Travel speed and Bursts changed mid-travel (as 13) |
| tests/mod/fxj.mjs:35 | 2 (F2) | section 16: Map: tree after boxes makes a travel (none made) |
| tests/mod/fxj.mjs:449 | 2b | fxj.mjs: follow, frame by frame, the free map's view going with the flying head (tree mode scrolls the list: monitor.followTo) |
| tests/mod/fxj.mjs:481 | 2b | fxj.mjs: a row's light waiting for its comet outside the free map's region, drawn when the view comes to it (no region in tree mode: the list builds the rows around the view) |

### h2.mjs (1)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/h2.mjs:468 | 2 | h2.mjs section 12: Dead boxes gray's rows with their files (comet.dead, replaced by Old rows fold to) |

### insp.mjs (4)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/insp.mjs:172 | 2b | insp.mjs 5: the files Inspector on the grid right of the tree, moving with the map, kept per space (round 2b: at monitor.geo's box, a column when wide, a strip below) |
| tests/mod/insp.mjs:214 | 2b | insp.mjs 6: the files Inspector's pin and its off-screen chip (no pin or grid node in tree mode) |
| tests/mod/insp.mjs:278 | 2b | insp.mjs 8: the process Inspector's place on the grid left of the tree, at every zoom and pan (round 2b: at monitor.geo's box; its slots: l2.mjs 7) |
| tests/mod/insp.mjs:362 | 2b | insp.mjs 10: Fit in tree mode holds both Inspectors on the grid (no Fit in tree mode) |

### merge-f1.mjs (3)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/merge-f1.mjs:71 | 2b | merge-f1.mjs 2: Fit's bounds hold both pillars and every row (no Fit in tree mode; the pillars at monitor.geo's places: l2.mjs 1, 7) |
| tests/mod/merge-f1.mjs:189 | 2b | merge-f1.mjs 8, its last part: a dragged process Inspector kept by its edge facing the tree at every zoom, Fit holding it (nothing is dragged and nothing zooms in tree mode) |
| tests/mod/merge-f1.mjs:211 | 2 | merge-f1.mjs: section 6, the tree's cost by TP's patch: kept rows' lights as a fresh layout's (TP's patch replaced by T2's index: t2.mjs 7c; MF22-MF28 went with it) |

### merge-f2.mjs (3)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/merge-f2.mjs:76 | 2b | merge-f2.mjs 3: snapping for the files Inspector, on the grid and pinned (nothing to arrange in tree mode) |
| tests/mod/merge-f2.mjs:172 | 2 | merge-f2.mjs section 6: Dead boxes gray's gray rows standing for touched files, not counted (comet.dead, replaced by Old rows fold to) |
| tests/mod/merge-f2.mjs:276 | 2b | merge-f2.mjs 9: the F3 hold with the grid Inspector held on screen and gliding back to its grid place (no grid Inspector in tree mode) |

### merge-f3.mjs (4)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/merge-f3.mjs:20 | 2 (F2) | section 1: FXJ's trail, jump line and small comets at their process's level once (gone with the travel: f2.mjs section 9 checks round 2's) |
| tests/mod/merge-f3.mjs:152 | 2 | merge-f3.mjs: section 5, LF's leftovers under the ticks held by the tree (T2: the held tree with ticks and the old group keys; B2 moves what holds with row life: a row whose life ran out while the tree was held flickers once let go, checklist 23) |
| tests/mod/merge-f3.mjs:216 | 2b | merge-f3.mjs 6: UX1's zoom-out with both Inspectors on the grid (no zoom or grid Inspector in tree mode) |
| tests/mod/merge-f3.mjs:250 | 2 | merge-f3.mjs: section 7, TP's patched rows under LF's life and PT's fades (TP's patch replaced by T2's index: rows kept by key, t2.mjs 6) |

### merge-final.mjs (1)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/merge-final.mjs:342 | 2b | merge-final.mjs 6: both Inspectors at their first places (pinned at the sides) with Fit between them as a group row opens and closes (no Fit or pinning in tree mode) |

### pt.mjs (2)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/pt.mjs:281 | 2b | pt.mjs: far out, the tree's bands take their rows' levels (the free map zoomed out to 0.02: no zoom in tree mode) |
| tests/mod/pt.mjs:393 | 2b | pt.mjs 8: UX1's zoom-out to a comet's lit rows (no zoom in tree mode; the list scrolls: monitor.followTo) |

### tp.mjs (4)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/tp.mjs:33 | 2 | tp.mjs: section 1, the "~" root's drawn name (TP's ~ root row; round 2's tree from / has no ~ root: ~/ is a chain row under /, t2.mjs 1, l2.mjs) |
| tests/mod/tp.mjs:102 | 2 | tp.mjs: section 3, TP's patched layouts equal fresh ones field by field on the scene (TP's patch, L.next, replaced by T2's index: its own fields, ix, nodes, the fold-back memory, differ by design; t2.mjs 7c checks the index's layout against the whole path, picture by picture) |
| tests/mod/tp.mjs:115 | 2 | tp.mjs: section 4, TP's patch on made-up changes (as section 3; its nesting case is gone with the nesting) |
| tests/mod/tp.mjs:161 | 2 | tp.mjs: section 5, what stays a fresh layout under TP's patch (as section 3) |

### tree.mjs (7)

| file:line | round | what and why (its successor) |
|---|---|---|
| tests/mod/tree.mjs:43 | 2 | tree.mjs: section 2, roots and nesting (round 1's roots: the space's folder first as its own root, then ~/, $TMPDIR/, /; replaced by one tree from / with the space standing alone: t2.mjs 1-2) |
| tests/mod/tree.mjs:100 | 2 | tree.mjs: section 3, the nesting and its chevrons (no nesting control in round 2: live paths unfold to the file, t2.mjs 1) |
| tests/mod/tree.mjs:115 | 2 | tree.mjs: section 4, a sensitive file's row at any nesting with its roots' chevrons closed (round 1's nesting and roots; round 2 never folds a busy folder holding a sensitive file: t2.mjs 5) |
| tests/mod/tree.mjs:167 | 2 | tree.mjs: section 7, ticks and meters by the visible set's Health, Dead boxes go and gray (row life replaces ticks, Old rows fold to replaces Dead boxes: t2.mjs 3-4) |
| tests/mod/tree.mjs:213 | 2 | tree.mjs section 8: a dim comet's own box kept in the touched view as a plain row (round 1's comet resting on its box; round 2's comets hit the root) |
| tests/mod/tree.mjs:222 | 2 | tree.mjs: section 9, FT's row geometry (ports, guides, the prism and pillar placed by tree.js's layout px; round 2b's L2 places rows: screen.js placeRows, rowBox with its guide: l2.mjs 1-7, merge-r2.mjs 3) |
| tests/mod/tree.mjs:258 | 2 | tree.mjs: section 11, the monitor on round 1's tree (nesting 1: src closed +10, the engine's fold +9, the Look menu's Map; B2 moves what still holds: the row's fill and frame in its toucher's colour, its top's spring, the slash, the red frame, bold roots, the meter's width, the click opening a folder, kept per space) |
| tests/mod/lf.mjs:201 | 2 | lf.mjs: Dead boxes gray, a dead row turning gray in its place (R2F-c: found once lf.mjs ran past its first section; round 2's fold back replaces Dead boxes go/gray, t2.mjs section 4) |
