// Comet's monitor (DESIGN.md §8): the one block of the layout `comet`, for
// the space shown when it opened, or a mod pane beside a terminal (props
// {space, dock}: nav.js). It opens the space's monitor first (`comet-core
// open`: it stays open until Q or the ✕ closes it; a pane only checks that
// it's open, nav.js), then a task asks
// comet-core for the space's picture again and again (`next --space ID
// --after SEQ`, with `--unfold PATH` for the folders on the way to the one
// shown and those the nesting opens), keeps the newest,
// lays it out (layout.js) and redraws only the parts that changed: the top
// bar, the map, the strip "elsewhere", the nesting's control, the Inspector
// and the hint line are nested views of their own (cx.new), rebuilt by
// set_props. Showing another layout ends the layout's copy (Herdr drops a
// layout's mod copies), so it stops asking by itself (a pane's copy stays,
// and stops asking while it's off screen); its close() tells the engine the
// owner has looked (`seen`), closing nothing.
//
// (FK) No keys (the owner, Dec 10 2026: "remove all the keybinds for comet. We'll set proper keybinds, once I'm happy
// with the design"): every part works with the mouse (a click on a box, a circle, a folder (enters it), a part of
// the path, the nesting control, the dock button, the ✕, the mark, the gear, the alert count, ← RAM; a double-click
// on a file opens it; a click on the map's empty space clears the selection), and the hint line names the mouse
// ways. The keyboard only types in the search bar and Esc closes the open menu (onKey). The map is a canvas
// (canvas.js) that zooms and moves: the control in its bottom right corner zooms and fits; a pinch, or ⌘ (Ctrl on
// Linux) with the wheel, zooms around the pointer; the wheel and a drag of the canvas move it.
import { View, div, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, shared, setShared, run, layouts, nextCommand, checking, home, focused, spaces, panes, window as hostWindow, settings as hostSettings } from "herdr";
import { hintFor, inspectProc, inspectBox, inspectSpace, shown, procsById, layoutWord, binWords, folderWords, deviceDid } from "./words.js";
import { MAC, MAC_NAME, CLOSED_NAME, isMac, tabsOf, tabsShow, tabClick, trackArgs, trackList, trackWhy, noMac, kindCounts, LiveCounts, alertFiles, alertPaths, entryLives } from "./tabs.js";
// ((FW) Whole Mac finished: its running commands in the full layout, a terminal stopped, its processes then ended.)
import { terminals } from "herdr";
// ((SHOW-M5) `herdr-app status`: the overlays open (overlaysOpen).)
import { exec } from "herdr";
import { macRows, macEnded, topRows } from "./mac.js";
// ((FW) The Inspectors' first places in tree mode: pinned at the view's sides, the reference's widths.)
import { FIRST_PROCS, FIRST_FILES, firstW } from "./panel.js";
// ((FTop2) The "…" menu's rows carry their parts' icons.)
import { ICON } from "./look.js";
import { placeOf, keptOf, boundsOf, dragged, freeOf, sideFacing, under, edgeOut, offRoom, gripIds, onScreen, onGrid, chipOf, chipEl, slotEl, SLOT_DIM } from "./panel.js";
// (FI) The files Inspector.
import { filesRows, filesWarm, FilesCache, filesInspector, filesChipEl, filesWindow, filesBoxH, filesAnchor, filesTopOf, filesIds, filesOrder, FILES_W, FILES_W_PANE, FILES_H_LEAST, FILES_GAP } from "./files.js";
// ((R2F-c) The picture's budget: the touched files comet-core left out.)
import { leftOf, heldBackOf, heldWords, heldSection } from "./files.js";
// ((P3) Rows never overlap: when a list's rows may glide; the files Inspector's row height.)
import { glideOK, drawnTops, FILES_STEP, FILES_ROW, filesAll, FilesOwn } from "./files.js";
// ((FIX-2Ci, item 2) A files row's kinds and last touch from an entry, for a row held at a turn (filesAsDrawn).)
import { kindsOf as filesKindsOf, lastOf as filesLastOf, rowAs } from "./files.js";
// ((FIX-2Cy4, item 4) The files strip's count, the rows the live counts don't count (Dead boxes gray: filesNotLive) left out.)
import { stripN } from "./files.js";
import { RED } from "./look.js";
// (FS) A panel dragged or resized snaps to the dots the canvas shows.
import { snapped } from "./snap.js";
import { notice, topBar, hintLine, hintWhole, inspector, inspectorIds, menuEl, MENU_ROW, kindMenu, lookMenu, LOOK_ROW, FILTER_KINDS, listBoxH, listWindow, listSeen, LIST_STEP, LIST_TOP, listRowY, listDotX, headQ, pathPaint } from "./draw.js";
import { Canvas, KMIN, HOLD_MS, FRAME_MS, FIT_IN, CTRL_H } from "./canvas.js";
// ((FT) The tree map: its layout and drawing, Map's shared key.)
import { treeLayout, groupOf, ROWLIFE, FOLDTO, SAFETY, rowLifeOf, foldToOf, safetyOf, closeRecord, closeOf, groupKeyOf, REOPENED, comeUnder } from "./tree.js";
import { listRows, listMeters, pillName, rowsWarm, rowsAt, turnLook, partsOf } from "./treedraw.js";
// ((L2) Tree mode on any screen: the file list, the strips, the text size (list.js, screen.js).)
import { List, indexPic, BUILT_VIEWS, BUILT_MOST, picEntry, picProc, partAlive } from "./list.js";
import { endsOf, flickerMs, nextLife, lives, LATER_MS, LIFE_PAST, LEFTOVER_MS } from "./life.js";
import { Hues } from "./hues.js";
import { tries, familyOf, tryOn, widthOf, REST_MS } from "./comets.js";
import { core, coreEnd, trouble, hostWords } from "./engine.js";
// ((RENDERCUT-2C) The collection pump (pump.js): before each stage, an answer's apply and a relayout made at once, and from
// its timer while a copy is on screen.)
import { pump, pumpArm, pumpLeave, nearNow, roomOf, stageFrom, stageTo, stageTable, PUMP_GC_MS } from "./pump.js";
import { SettingsWindow, openSettings, TRY_KEYS, VIEW_ROWS, setTrailWidth, settingsOpen } from "./settings.js";
import { DEFAULTS, DEAD, deadOf, pattern, matches } from "./view.js";
import { SETTINGS_AT, TRY } from "./filter.js";
import { Filters, chipsSaid } from "./filter.js";
import { lensLevel, unlistedOf, alarmEnd, keptLit, alertsThrough, procEntry, bareEntry, kindsDone, litEntry, lensEntry, kindTimesOf } from "./lens.js";
import { Nav, isFolder, isFile, byEngine, markOf, trackOf, record, sitsIn, paneShows, paneClosing, closingAsked, TRACK, MARK, OPEN, OPEN_TIMEOUT, prunePanes, PANES_PRUNE_MS, PANE_NOTE, CAP_WATCH_MS, SHUT_WAIT_MS, switchKeeps, freshForget, calmPlace, macForget, macOff, macShare, macTermsShared, macAlways, macAlwaysNow, MAC_CHANGED, macPending, macKeep, macKeeps, macUnkeep, macRound, ROUND_STALE_MS, stopWait, macOthers, ALL, layoutHeld, layoutAsked, layoutDrop, layoutTerms, layoutNow, layoutDrew, layoutLeft, calmEnded, layoutVoid, layoutWent, leftVoid, leftBack, leftUntrack, leftClosed, panesOn, paneEnding, placeBare, macKept, MAC_KEPT_PANE, macOnAsked, macOnAnswered, macAskNote, macStale } from "./nav.js";
// ((FF) The flow in tree mode: flow.js keeps it, flowdraw.js draws it.)
import { Flow, CABLES_MOST, rowFor, partLit, ownAt, alsoAt, lastOf } from "./flow.js";
// ((P1) Tree mode's chrome at the videos' px: the top bar, its "…" menu, the hint line's and the body's sizes.)
import { BAR_H, BAR_H_PANE, MENU_ROW_H, HINT_TEXT, moreMenuEl, chromeOf, topChipsRow, topChips, topKey as barKeyOf, lagSecs } from "./topbar.js";
import { lookSizes, lookFit } from "./draw.js";
import { chipsColumn } from "./chips.js";
import { TREE_HEAD } from "./chrome.js";
import { INSP_HEAD, LIST_LABEL_H } from "./draw.js";
import { KIND_MENU_WORDS } from "./draw.js";
import { flowTails, flowCircles, flowBeams, prismIn, pillarOut, tailsKey, circlesKey } from "./flowdraw.js";
// ((PT) Pointing: what the pointer rests on lights what's linked to it; the lists and the tree hold still under it.)
import { Pointing, pointedOf, samePoint, linked, listHold, holdList, treeHold, heldTree, POINT_DWELL_MS, TREE_GRACE_MS } from "./point.js";
import { ago } from "./look.js";
// ((FIX-2Co2, item 7) A running time as the Inspector writes it (words.js), for the run times' own tick.)
import { clock as runClock } from "./look.js";
import { see as lookSee, HEADER_BG } from "./look.js";
import { BG, FG, DIM, AMBER, U, GAP, EDGE, INSP_W, INSP_LEAST, INSP_MOST, MAP_MIN, PANE_SIDE, FADE_MS, PANE_EDGE, PANE_TOP_H, PANE_HINT_H, TOP_H, HINT_H, STRIP_H, STRIP_MT, STRIP_BORDER, tilde, baseName, parentOf, num, SEE_NODES, SEE_PANELS, SEES, seeOf } from "./look.js";
// (FS) Tint: a light milky wash over the see-through fills (shared comet.see.tint, on at first).
import { SEE_TINT, tintOf, setTint } from "./look.js";
import { KEEP_MS } from "./look.js";
// ((CRASH) Thrown values that aren't Errors made Errors that say so.)
import { asError } from "./look.js";
// ((CRASH) The rows' and meters' last-drawn records kept for the layout's rows only.)
import { pruneWas, wasMoved } from "./treedraw.js";
// ((FIX-2Cy4, item 2) The fold numbers each row was last drawn with (listRows' record), for a held row gone from the layout.)
import { FOLDS_KEPT } from "./treedraw.js";
// ((FIX-2Cy2, item 2) A folded row's numbers as of now on a first frame back (foldNow): its kinds as treedraw.js reads them,
// its files' entries through the view's lens as tree.js sees them.)
import { busyKinds } from "./treedraw.js";
// (MERGE-SU: lensEntry comes with FIX-2Cs's lens.js import above; FIX-2Cy2's own import line of it is dropped.)
// (C2, round 2) The kind chips coloured, the Row life stepper, the round 2 settings; several spaces in one view.
import { alpha } from "./look.js";
// ((M5) The stepper reads comet.rowlife by its own steps (chips.js: a value off its steps shows as 10 s); the tree and the
// history by the tree's rule (tree.js rowLifeOf): one key, the same value for every value the settings write.)
import { chipCounts, FLASH_MS, ROWLIFE_KEY, ROWLIFE_STEPS, rowLifeOf as stepLifeOf, lifeWords, stepOf, rowLifeStepper } from "./chips.js";
// ((ROWLIFE-2C) Row life's floor: a change never brings dead rows back (rowlife.js).)
import { FLOOR_KEY, STEPS_KEY, floorAt, floorFor, ruleAt, stepsAt, stepsOf, lifeMs } from "./rowlife.js";
// (C2) The chip flash's second draw, a frame after its rise (the fade then runs natively).
const CHIP_FRAME_MS = 34;
// ((SHOW-M7, job 2) A chip's click's second turn at the latest this long after its first (chipClick), when no Inspector
// draw asked for it sooner.)
export const CLICK_REST_MS = 50;
// ((LAYOUT-2C3, the lead's call on LAYOUT-2C2's option 1) The click's second turn leaves the files Inspector's rows to a third,
// asked for by the frame that draws the tree's rows (drawWorld), at the latest this long after the second ended. TEST-ONLY
// switch, on in the app: a check turns it off to draw them in the second turn, as before, and compares what's drawn.)
export const FILES_REST_MS = 250, FILES_LATER = { on: true };
// ((SHOW-M8) The frames the picture loop waits at most for the bar to draw new badge seconds before it asks (loop).)
export const LAG_DRAW_WAITS = 3;
// ((MERGE-2M2c2, HARNESS-6C §2) A draw asked for (a picture taken: loop) and not done this long after, while Herdr
// calls the window visible, counts as hidden (frameless: the loop's hidden path, its 2-s sleep, until the next render).
// Hyprland stops drawing a window whose screen is off (dpms) and never marks it hidden; sway's scratchpad is the same; on
// macOS no frames and "hidden" come together. Far past a slow frame under load (the cloud's 16-40 ms, a busy Mac's stalls).)
export const FRAMELESS_MS = 3000;
// ((MOTION, item 4) The kind chips' hover ids (the top bar's, the files strip's) and how long their words stay with no
// pointer move over comet: main.js chipWatch.)
const CHIP_HOVER = /^(top|strip)-kind:/, CHIP_REST_MS = 5000;
// ((FIXF-2, item 55 and N5) Any hover's words, as the chips' since MOTION: with no pointer move over comet for HINT_REST_MS
// (Herdr tells no part the pointer left the window) the hint bar goes back to its idle words: main.js hintWatch.)
export const HINT_REST_MS = 5000;
import { joinPics, joinMark, pollIds } from "./join.js";
import { presetsFor, sameIn } from "./settings.js";
// ((H2, round 2) History per view, the Inspectors' halves, the moment column, the 🧹.)
// ((M5) Row life read once, by the tree's own rule: tree.js's rowLifeOf and ROWLIFE (the same key, comet.rowlife).)
import { History, HISTORY, historyOf, filesAt, agoOf, ageTickMs, procWords, fileWords, histFileThrough } from "./history.js";
// ((CRASH2) One background poll per space for every view (polls.js).)
import { pollJoin, pollLeave, pollAsk, pollsNow, forgetPolls, pollsTakeOver, pollsCut, pollJoined, pollJoinMs } from "./polls.js";
// ((SHARE-2C) One Book and one picture per space for every view of it (feed.js).)
import { FEED_ON, feedJoin, feedLeave, feedJoinable, feedAsk, feedAskEnd, feedAskDrop, feedPublish, feedsTakeOver, feedsNow, forgetFeeds, JOIN_SLACK_MS, FEED_POLL_MS } from "./feed.js";
import { takeOver as cachesTakeOver, keep, atEnd, endBefore } from "./build.js";
// ((SPEED-2b) The visible set's change log of a picture: history.js, tabs.js's counts and files.js's rows follow it.)
import { logOf, logLeave, coldOf, coldParts } from "./treevis.js";
import { whoFiles, halfSizes, halfWindow, halfAnchor, halfTopOf, halfLine, halfList, histProcRow, momentEl, momentPlace, momentRows, clearEl, HALF_STEP, HALF_GAP, MOMENT_ROWS, MOMENT_LEAST, momentFitW } from "./halves.js";
import { wrapperOf, foldOf } from "./words.js";
import { LIST_GAP } from "./draw.js";
// ((R2F-a, round 2's hovering and history) The guides from / traced in a pointed process's colour (trace.js), a process's
// colour, the slide of an ended row across the line, the spaces' groups.)
import { traceOf, traceEls, traceLayer, TRACE_MS } from "./trace.js";
import { slideEl, slideLine, SLIDE_GO_MS, SLIDE_MS, LINE_H, MOMENT_LEAST_PX, MOMENT_GAP, MOMENT_GAP_STRIP } from "./halves.js";
// ((SHOW-M) History's caps' count row.)
import { withLost, lostRow } from "./halves.js";
import { groupRow } from "./draw.js";
import { procColor } from "./hues.js";
import { ownKind } from "./lens.js";
import { MUTED } from "./look.js";
// ((FIX-2Cz4, item 2) When each alert's look ends, for a layout read as of now (redEnds).)
import { redEndsOf } from "./life.js";
// ((S2A) A picture's work in stages on separate turns, the loop's pace, the safety limit's clock, the list's scroll as a gesture.)
import { STAGES, COLD_SPLIT, COLD_TREE_PARTS, COLD_PARTS, WARM_MAX, WARM_TURNS, STAGE_GAP_MS, STAGE_WORK_MS, STAGE_READ_MS, PACE_WORK_MS, PACE_MS, PACE_SAFE_MS, PACE_MIN_MS, PACE_SHARE, SCROLL_SETTLE_MS, SAFE_STAGE_MS, SAFE_SHARE, SAFE_WINDOW_MS, stageOf, stageIn, stageOut, stageSet, beforeOf, keptCopy, cacheCopy, shareOf, RELAY_WHAT, whatOf } from "./stage.js";
// ((P4) The safety words' width on the hint line.)
import { textW } from "./look.js";
// ((MD) Pictures of what changed: the held picture each loop applies them to.)
import { Book, unfoldKey, refusesChanges, UNFOLD_MISFIT, lateStore, lateRest, lateQuiet, lateFree, LATE_MS, SEEN_SLACK_MS, sharesTakeOver } from "./changes.js";
// ((SHOW-M) Settings › Show: the monitor's own switches.)
import { SHOW_BUSY, SHOW_WRAPPERS, showOn } from "./look.js";

// Each monitor copy's state, by a key its parts get as their props (module
// scope is shared by every copy of the mod). A part keeps only the key, so a
// set_props never makes Herdr walk the whole model (q-mod.rs update_nested_view).
const PARTS = new Map();
let copies = 0;
// ((CRASH2, the review's M2 and L8) What the build before kept, let go by this build's first Monitor ((CRASH3, L3) at its
// first render), not as its modules load. Herdr's hot reload swaps each view's object without calling the old one's close(), and keeps the old modules in
// the window's one VM, so the build before's PARTS kept every Monitor of it (its pictures, layouts, caches and indexes)
// for the VM's life; and a reload that fails after its modules load keeps the last good build's views going, which keep
// their History, caches and polls. On globalThis (one VM, one global object for every mod: names comet's alone): this
// build's PARTS and HISTORIES, its caches (build.js) and its background polls (polls.js).)
const PARTS_KEY = "comet.parts", HISTORIES_KEY = "comet.histories", LATES_KEY = "comet.lates";
function takeOver() {
  if (globalThis[PARTS_KEY] === PARTS) return;
  const parts = globalThis[PARTS_KEY], hist = globalThis[HISTORIES_KEY], lates = globalThis[LATES_KEY];
  if (parts instanceof Map && parts !== PARTS) parts.clear();
  if (hist instanceof Map && hist !== HISTORIES) hist.clear();
  // ((MOD-2C3) And the build before's late stores (LATES).)
  if (lates instanceof Map && lates !== LATES) lates.clear();
  globalThis[PARTS_KEY] = PARTS;
  globalThis[HISTORIES_KEY] = HISTORIES;
  globalThis[LATES_KEY] = LATES;
  cachesTakeOver();
  pollsTakeOver();
  // ((CRASH4) And the build before's series tables (changes.js SHARES).)
  sharesTakeOver();
  // ((SHARE-2C) And the build before's Feeds (feed.js).)
  feedsTakeOver();
  // ((RELOAD-2Cb) And every build loaded before this one, one that never took over among them (build.js endBefore).)
  endBefore();
}
// $EDITOR (or $VISUAL) on the file, its words as git reads them, the file one
// argument (RAM's Files' EDIT); a ~ or $TMPDIR path as comet writes it is
// expanded first. Its tab ends when the editor does (exec).
export const EDIT = 'p=$1; case $p in "~"/*) p=$HOME/${p#"~/"};; "\\$TMPDIR"/*) t=${TMPDIR:-/tmp}; p=${t%/}/${p#"\\$TMPDIR/"};; esac; '
  + 'eval "exec ${VISUAL:-${EDITOR:-vi}} \\"\\$p\\""';
// (FK) What the hint line lists while the pointer is on nothing: the mouse ways ([what, what it does]), in FORM: ((CUR)
// the tree's: a file row or a comet picked, a folder row opened or closed. ((B2-X) The boxes' went with boxes mode.)
export const mouseWays = (_form, tier = null) => [
  // ((L2) Round 2b: the tree is a list scrolled up and down, nothing dragged or zoomed; below wide TIER's strips slide
  // their Inspectors out (the ways that fit the line come first: spec-checklist 59).)
  // ((R2F-b) As the video's hint reads (real_view3.py): "scroll ↕ the list · hover a strip to slide its Inspector out" below
  // wide, "scroll ↕ the list" where there are no strips; the wheel and the trackpad only, no drag (the lead's answer).)
  // ((FIXF-2, item 59) The videos' two ways and no more, at every width and in a pane (real-wide, real_view4.py: "scroll ↕
  // the list · hover a row: its full name here"; 35 and 36, real_view3.py: "scroll ↕ the list · hover a strip to slide
  // its Inspector out"): no lead bullet names the clicks, the double-click or a pane's click on its terminal for this
  // line, so they went (P4 had put them after the videos' words). FORM is kept for the callers.)
  ...(tier && tier !== "wide"
    ? [["scroll \u2195", "the list"], ["hover", "a strip to slide its Inspector out"]]
    : [["scroll \u2195", "the list"], ["hover", "a row: its full name here"]])];
export const NOTE_MS = 6000;
// ((FIX-2Cv7, item 5) How often a note that says how something stands is looked at (say's STILL), and how much of its time a
// note held by a Safety step must have left at the hold's end to come back (else it ends with the hold).)
export const NOTE_CHECK_MS = 100, NOTE_BACK_MS = 1000;
// (FW1) The hint line's words while follow rests: no running comet shows on the map.
export const FOLLOW_WAITS = "Follow waits";
// ((FIX-2Cv8, item 3) … › Follow's hovered words on a list that fits: what stands, no click (39 characters, whole
// from 540 px).)
export const FOLLOW_FITS = "Follow is on: the whole list is in view";
// `next` waits up to WAIT s for a newer picture (said on every call, so the timeout can't drift from it) and
// answers within WAIT + 5 s (contract.md): Herdr stops the call after NEXT_TIMEOUT ms, the wait + 15 s.
export const WAIT = 20, NEXT_TIMEOUT = (WAIT + 15) * 1000;
// next calls in flight a copy lets be at once (askNow); for QUICK_MS after a change of what to ask for (a folder
// entered, the nesting), next waits QUICK_WAIT s instead, so a call left aside lets go of its connection soon.
export const MAX_ASKS = 3, QUICK_WAIT = 2, QUICK_MS = 10000;
// ((MD) The loop's wait for a queued picture to be drawn before it asks (ms, times running), and the fall backs' log kept.)
export const CHANGES_WAIT_MS = 20, CHANGES_WAITS = 50, CHANGES_LOG = 20, CHANGES_MISFITS = 3;
// ((SHOW-M4) The spaces whose late copies a copy keeps (lateOf): the newest shown.)
export const LATE_SPACES = 8;
// ((CRASH4) How long --changes rests after CHANGES_MISFITS misfits running, before it's tried again.)
export const CHANGES_PAUSE_MS = 60000;
// ((MOD-2C1) The run of an engine that refused --changes when it has none (it refused --run: before E6): no picture's run
// is taken for it, so the first picture with a run (comet-core installed again) ends the stop.)
const RUNLESS = "runless";
// ((MD) The digest's warm-up: entries a turn (~3 ms in Herdr's engine).
export const CHANGES_WARM = 400;
// ((FXJ) An answer that is the picture shown again lets the map be unless its time is this far past the copy's clock.)
export const SAME_SLACK_MS = 1000;
// ((M8b, FRAMES-A's cut 6) TEST-ONLY switch, on in the app: the files Inspector drawn once a picture (Monitor.filesFolded).
export const FILES_ONCE = { on: true };
// ((FIX-2Cw3, INV-2D's F2) TEST-ONLY switch, on in the app: a staged picture far from the drawn layout of its space laid out
// over the cold turns (splitsCold); SPLIT: how many were, PASSES: how many times splitsCold went over a picture's entries.)
export const JUMPS = { on: true, split: 0, passes: 0 };
// ((T2) The safety limit: the work budget a picture (ms), how many pictures in a row decide, the step 1 rate, step 2's
// newest rows a folder, how long a step holds before stepping back, the share of the budget that fits; its hint words.)
// ((FIX-2Cv4, item 6; REV-FIX-2Cv2's Nit) The work budget (SAFE_BUDGET_MS, 30) and the step 1 rate (SAFE_EVERY_MS, 200)
// went: nothing read them. The budget is stage.js SAFE_STAGE_MS, step 1's pace stage.js PACE_SAFE_MS (0.5 s).)
// ((M5) Shared comet.joined: each copy's spaces added to its views ({view: [ids]}), so none of them stops being recorded
// while it's added (the lead's answer to C2: moving the layout's mark doesn't close it).)
export const JOINED = "comet.joined";
export const SAFE_RUNS = 3, SAFE_NEWEST = 5, SAFE_HOLD_MS = 2000, SAFE_BACK = 0.6;
// ((S2A) Step 1 paces the loop's asks at 0.5 s (stage.js PACE_SAFE_MS) instead of holding the tree for 0.2 s.)
export const SAFE_WORDS = ["Safety limit off: the tree updates with every picture again", "Safety limit on: updating every 0.5 s", "Safety limit: each folder's newest rows (+N more opens the rest)"];
// ((FIX-2Cv3, item 1; FIX-2Cv2's what's left 2, the lead's call) How long the words of a step that comes on or changes hold
// the hint line (main.js safeStep, drawHint): words that would take the whole line beside them wait meanwhile.)
export const SAFE_LINE_MS = 3000;
// (A clock for timing comet's own work: Herdr's engine has performance.now, else Date.now.)
const clockMs = () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now());
// ((MEM-2C3e) A staged run's key for its allocation (pump.js stageTo, roomOf): a relayout's stages apart from a picture's
// (a relayout's tree is laid out again from the drawn rows); NAME a stage.js STAGES name or "commit". A picture's entries:
// the estimate's size for a stage that hasn't run yet.)
// ((MEM-2C3f) And the size a run's allocation is scaled by: this picture's entries over its last run's (pump.js roomOf).)
const stageKey = (St, name) => St?.relay ? `relay:${name}` : name;
const entriesOf = pic => (Array.isArray(pic?.files) ? pic.files.length : 0) + (Array.isArray(pic?.outside) ? pic.outside.length : 0);
// Shared comet.kb ({at: ms}): a popup over the monitor closed (comet's settings window, the prefix
// mod's ^b bar), so Herdr gave the keyboard to the window: the monitor takes it back on a newer `at`.
export const KB_BACK = "comet.kb";
// Shared: ms of the last change to which spaces are watched all the time (contract.md, from R1's report, Dec 10
// ~05:30), written by whoever changes them (the monitor's W and the mark; RAM's settings window): RAM asks
// `comet-core always` again only when it changes.
export const ALWAYS_AT = "comet.always.at";
// ((FIX-2Ce, item 9; REV-TRACK-2Ci's issue 3) comet.open's word of which spaces are watched all the time, from the pin's
// answer (IDS: comet-core's `always` list): each entry's `always` as the answer has it, the rest of the record as it was
// (its `ask` too). Nav openWithout keeps a closing space comet.open calls watched all the time, and RAM's icon and Close
// every comet count by it, so a word left from before the pin (turned off, then Q, then ← RAM before comet-core answered
// the close) kept Init listed as watched all the time till a comet copy next started.)
function openAlways(ids) {
  const v = shared(OPEN), list = Array.isArray(v?.spaces) ? v.spaces : null;
  if (!list || !Array.isArray(ids)) return;
  let moved = false;
  const spaces = list.map(s => {
    if (!s || typeof s.id !== "string" || ids.includes(s.id) === (s.always === true)) return s;
    moved = true;
    const { always: _was, ...rest } = s;
    return ids.includes(s.id) ? { ...rest, always: true } : rest;
  });
  if (moved) setShared(OPEN, { ...v, at: Date.now(), spaces });
}
const kbAt = v => Number.isFinite(Number(v?.at)) ? Number(v.at) : 0;
// ((SHOW-M5) The overlays that never hold the keyboard (RAM's bar's TOASTS, part L-RAM8: Herdr's and RAM's cards, Herdr's
// What's new, Welcome and Feedback windows); how often a pointer move may ask; how long `herdr-app status` may take.)
export const NO_KEYS = Object.freeze(new Set(["toast", "ram-toast", "frame-whatsnew", "frame-welcome", "frame-feedback"]));
export const OVERLAY_ASK_MS = 400, STATUS_WAIT_MS = 150;
// ((CAP-2Cm, REV-CAP-2Ck's Low 1) The name `herdr-app status` gives Herdr's "Close space?" dialog: v0.1.21 window.rs confirm()
// opens an overlay of the shipped mod "confirm", and the answer lists each open overlay by its copy's mod name (:4213-4216,
// :4503-4506). How long the closing pane's ask of it may take (Nav keptOpen's wait, main.js unshut): no pointer is waiting
// on it, so longer than a claim's STATUS_WAIT_MS, and a busy Mac still answers.)
export const CONFIRM = "confirm", SHUT_ASK_MS = 1000;
// ((MOD-2C1, REV-MOD-2C finding 10) A status ask's stamp older than this is free (its exec's 150 ms long past: the job that
// would have cleared it was cut off).)
export const OVERLAY_STALE_MS = 2000;
// ((SHOW-M6) How fresh the pointer's last move over comet must be when a status answer comes, for a claim (claimMoved).)
export const MOVE_FRESH_MS = 50;
// ((SHOW-M6) The least time between two layouts for rows' deaths: about a frame (lifeNext).)
export const DEATH_EVERY_MS = 33;
/** ((SHOW-M5) The overlays open now that may hold the keyboard (`herdr-app status`'s overlays, by mod name, less NO_KEYS),
 * or null when it can't say (no answer in STATUS_WAIT_MS, not JSON, no list). ((CAP-2Cm) WAIT: another limit, unshut's.) */
export async function overlaysOpen(wait = STATUS_WAIT_MS) {
  try {
    const r = await exec("herdr-app", ["status"], { timeout: wait });
    const list = JSON.parse(r?.stdout ?? "")?.overlays;
    return Array.isArray(list) ? list.filter(m => typeof m === "string" && !NO_KEYS.has(m)) : null;
  } catch (_e) { return null; }
}
// (LM1) The Look menu's items (the owner's "I'm good with the suggestions", Dec 10 ~19:05), the menu's order being
// TREE_LOOK's. TRY: a Try switch's key (shared comet.try); ENGINE: a comet-core setting (its command's name); (TR1) SEE:
// a see-through (shared comet.see.<see>, the monitor's own). (A menu taller than its room shows the rows that fit and
// scrolls.) ((B2-X) The boxes' Trail width (tapered), Trail style, Trail fade, Launch arcs, Lines from the Inspector,
// Sizes by generation and Dead boxes went with boxes mode.)
export const LOOK = [
  { id: "glow", kind: "switch", try: "glow", label: "Glow" },
  { id: "grid-motion", kind: "switch", engine: "grid-motion", label: "Moving dots" },
  // ((TR1) The fills' see-through, shared comet.see.<see>: steps.)
  { id: "see-nodes", kind: "steps", see: "nodes", label: "Nodes see-through" },
  { id: "see-panels", kind: "steps", see: "panels", label: "Panels see-through" },
  // ((FS) Tint beside them: a switch, shared comet.see.tint, on at first.)
  { id: "see-tint", kind: "switch", tint: true, label: "Tint" },
  { id: "rings", kind: "switch", try: "rings", label: "Rings" },
  { id: "family", kind: "switch", try: "family", label: "Family dimming" },
  { id: "rest", kind: "switch", try: "rest", label: "Idle agents rest" },
  { id: "wrappers", kind: "switch", try: "wrappers", label: "Wrappers in the chain" },
  { id: "presets", kind: "presets", label: "Presets" },
];
// ((FT, the owner's bar, contract.md Dec 11 2026 later) The Look menu, in his order: Group numbered folders (the tree's
// switch, comet.try.group, on when absent), the width, Glow, Moving dots, the see-throughs, Presets. ((B2-X) Map, Dead
// boxes and Bursts went with boxes mode and the travel.)
export const GROUP_ITEM = { id: "group", kind: "switch", try: "group", label: "Group numbered folders" };
// ((M2) FS's Tint right after the see-throughs, as the contract's list has it. (CUR, the owner's bar) The width is Cable
// width there (thin | thick; comet.try.width as before), the nodes' see-through the rows', and Presets offers Default
// and Space.)
export const TREE_LOOK = ["group", "width", "glow", "grid-motion", "see-nodes", "see-panels", "see-tint", "presets"];
const TREE_ITEMS = { group: GROUP_ITEM, width: { id: "width", kind: "choice", width: true, cable: true, label: "Cable width" },
  "see-nodes": { id: "see-nodes", kind: "steps", see: "nodes", label: "Rows see-through" } };
export const lookList = () => TREE_LOOK.map(id => TREE_ITEMS[id] ?? LOOK.find(x => x.id === id)).filter(Boolean);
const objOf = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};
// (U2) A HEAP row dragged from RAM (RAM's mods/ram/comet.js TRACK_DRAG): its side column writes shared ram.track.drag
// {at, space, terminal, label} once the press has moved, while the button is held, and clears it 60 ms after the
// release (at once when a key stops the drag); one older than HEAP_DRAG_MS is one whose release nobody heard.
export const HEAP_DRAG = "ram.track.drag", HEAP_DRAG_MS = 120000;
export const heapDragOf = (v = shared(HEAP_DRAG)) => { const d = trackOf(v); return d && Date.now() - d.at < HEAP_DRAG_MS ? d : null; };
// Whether a window event E (positions against the element it's on) is inside that element.
const inside = e => { const l = e?.local_position, b = e?.bounds; return Boolean(l && b && [l.x, l.y, b.width, b.height].every(Number.isFinite) && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height); };

// ((RENDERCUT-2C, RENDER-PROBE's plan item 5) The cut guard. Herdr cuts a render at 50 ms with an interrupt no catch or
// finally sees (sandbox.rs) and draws its banner over the view's last snapshot until a render of that view succeeds, and
// nothing asks that view again unless what it draws changes. Renders never nest and every copy shares this module, so the
// render going on is marked here (RENDERING: its view and its copy) at its entry and let go at its end or its throw; the
// next render (any part, any copy) or the pump's timer (cutLook) that finds the mark set knows that one never returned:
// Herdr cut it. Then the pump (a collection was most likely due: one inside it is what runs a render that long), that
// part asked again from a 0 ms timer (the next one normally fits; (RENDERCUT-2Cd) one its copy's root render starts, in that
// copy's scope: Monitor.renderCut), the cut counted on its copy (renderCuts, cutBy: comet's
// own readout, nothing on screen), and the safety limit a step up when the same part of that copy was cut twice within
// CUT_TWICE_MS (once is a collection's doing; stepping up for it would fold busy folders for nothing). A cut render still
// counts as a frame: seenAgain runs before the draw.)
let RENDERING = null;
// ((RENDERCUT-2Cc, REV-RENDERCUT-2C's issue 9) The mark let go when the next build takes over (build.js takeOver, as pump.js's
// timer): a cut render's {view, m} stayed here till the next comet render, and after a reload the build before's is read
// by none. A closing copy lets go of a mark that names it (close).)
keep({ get size() { return RENDERING ? 1 : 0; }, clear() { RENDERING = null; } });
export const CUT_TWICE_MS = 10000;
function renderIn(view, m, cx) {
  const was = RENDERING;
  RENDERING = { view, m };
  if (was) renderCut(was, view, cx);
}
function renderCut(was, now, cx) {
  // (The pump from a 0 ms timer: in the render that saw the cut, a collection it took would run that render long too.)
  cx?.timer?.after?.(0, () => pump("cut"));
  if (was.m && !was.m.closed) was.m.renderCut(was.view, now, cx);
}
// (TEST-ONLY: the mark as it stands.)
export const renderingNow = () => RENDERING;
// ((FIX-2Cy4, the lead's costs of item 1) TEST-ONLY count: the folded rows' members main.js foldOf and foldPlan read, inside a
// render (RENDER) and outside (OUT). (FOLD_VER: each plan's numbers' version, Monitor.foldPlan.)
export const FOLD_WORK = { render: 0, out: 0 };
// ((FIX-2Cy5, item 6) The files head's hint words at most this many characters: whole on the hint line from about 520 px (his
// docked panes are about 565 px on his Mac and 754 on his PC; at 565 the line holds about 64).)
export const FILES_HEAD_WORDS = 58;
let FOLD_VER = 0;
// ((FIX-2Cy5, item 5) The layouts drawn on a real return's first frame (drawnAgain: the view drawn again after a spell it wasn't
// drawn in), of BACK_LAYOUTS (those read as of now): a folded row leaving goes at once there (listWorld's UI.back:
// treedraw.js listRows) and foldWaitsKeep leaves them to their first frame's own take. A layout read as of now that the person
// saw laid out (another view's mark of BACK_LAYOUTS: fixo's deadLaid marks a committed staged layout whose rows ran out while
// its stages went on) keeps the settled ways of both. Held weakly, as BACK_LAYOUTS.)
const RETURN_LAYOUTS = new WeakSet();
// ((FIX-2Cy5, item 5) TEST-ONLY: BACK_LAYOUTS itself, so a check can mark a layout read as of now without a return (inv2c 23).)
export const backLayouts = () => BACK_LAYOUTS;
// ((FIX-2Cy2, item 2) Folded row R's numbers from the N members counted (K: their kinds, a busy row's; G: a group's folders
// holding one, null for a member outside its folder: its own ×N kept): {count, kinds, folded} for a busy row (KIND_RANK's
// order: busyKinds' two icons take the first of a tie), {group, folded} for a group, {folded} for a closed one; null when
// they're its own.)
function foldOut(r, n, K, g) {
  if (r.busy) {
    const kinds = {}, b = busyKinds(r.busy);
    for (const k of ["read", "write", "new", "create", "gone", ...Object.keys(K).sort()]) if (K[k] > 0 && !(k in kinds)) kinds[k] = K[k];
    const ka = Object.keys(kinds), kb = Object.keys(b).filter(k => Number(b[k]) > 0);
    return n !== r.busy.count || ka.length !== kb.length || ka.some(k => Number(b[k]) !== kinds[k]) ? { count: n, kinds, folded: n } : null;
  }
  if (r.group > 0 && !r.open2) { const gg = g ?? r.group; return n !== r.folded || gg !== r.group ? { group: gg, folded: n } : null; }
  return n !== r.folded ? { folded: n } : null;
}

class Part extends View {
  // ((RENDERCUT-2Cc, REV-RENDERCUT-2C's issue 2) No cx kept: Herdr's init cx is ambient (mod.rs __async_cx), so its bare
  // notify() redrew whichever view was running, not this part. A cut render of a part is asked again by its entity
  // (Monitor.renderCut: cx.notify(entity)).)
  init(p, _cx) { this.key = p?.key; }
  // ((CRASH4) Each part's render looks first for a job of its copy Herdr cut off (cutSeen): the drawn values back before
  // anything is drawn.) ((RENDERCUT-2C) And arms the pump's timer while its copy is on screen (pump.js pumpArm).)
  // ((RENDERCUT-2C) Marked as the render going on from its entry to its end (renderIn: one found marked was cut); a throw
  // lets the mark go, Herdr's cut doesn't.)
  render(cx) {
    const m = PARTS.get(this.key);
    renderIn(this, m, cx);
    try {
      m?.cutSeen?.(cx); m?.seenAgain?.(cx); pumpArm(m, cx);
      const out = m?.[this.constructor.draw]?.(cx, this) ?? div();
      RENDERING = null;
      return out;
    } catch (err) { RENDERING = null; throw err; }
  }
}
class TopPart extends Part { static draw = "drawTop"; }
// ((FRAMES-B1, cut 5) The kind chips in the bar: a part of their own, so a count or a flash draws them alone.)
class ChipsPart extends Part { static draw = "drawChips"; }
class InspPart extends Part { static draw = "drawInsp"; }
// (FI) The files Inspector (files.js), drawn on its own as the Inspector is.
class FilesPart extends Part { static draw = "drawFiles"; }
class HintPart extends Part { static draw = "hintNow"; }
class NestPart extends Part { static draw = "drawNest"; }
// (B1) The mark's space list and "Dock where?": a menu under its button, over the map.
class MenuPart extends Part { static draw = "drawMenu"; }
// ((FP1) The Inspector floating over the map, in every form: a part of its own, so a drag of its title or an edge redraws
// it at its new place and size without the whole window drawn again.)
class OverPart extends Part { static draw = "drawOver"; }
// (Part B2) The kind chips' menu (e), above everything, under the chips.
class KindsPart extends Part { static draw = "drawKinds"; }
// (LM1) The Look menu (the palette button, T), above everything, under its button.
class LookPart extends Part { static draw = "drawLook"; }
// The strip's half of the trails' ties (canvas.js tieEls): it moves with the canvas's view.
// (A2b) The lines from the Inspector's comet list to the comets' heads: a layer of its own above the canvas.
class LinesPart extends Part { static draw = "linesNow"; }
// The map's canvas (canvas.js: the dot grid, the zoom control, a layer moved to the view) and, in that
// layer, the map's parts at the view's zoom (the world), the hover light and the circles above them: moving
// the view draws the canvas alone, a hover the light alone.
class WorldPart extends Part { static draw = "drawWorld"; }
class LightPart extends Part { static draw = "drawLight"; }
class CirclesPart extends Part { static draw = "drawCircles"; }
// The comets' tails and launch arcs (between the map's parts and the light): a hover or pick of a comet draws them again.
class TailsPart extends Part { static draw = "drawTails"; }
// (N1) The boxes' meters (over the map's parts, under the tails): Herdr eases their widths natively, and each frame of
// that redraws the view holding them, so they're a view of their own (a few elements), not the world's thousands.
class MetersPart extends Part { static draw = "drawMeters"; }
// ((H2) The moment column: a part of its own, so a hover's change draws it alone.)
class MomentPart extends Part { static draw = "drawMoment"; }
// ((H2) Each comet view's history (history.js), by view (main.js histKey), kept while its copies come and go; how long the
// moment column stays drawn as it slides back; its top in the files Inspector's box; a history process's paths unfolded
// on the tree at most (the rest stay in the moment column).
// ((CRASH, Dec 12 2026) Herdr 0.1.21 keeps a reloaded module's scope until the window's one VM goes (QuickJS frees modules
// only with their context), so each hot deploy left the build before's histories in the VM every mod shares: the map is
// kept on globalThis (one VM, one global object for every mod: a name comet's alone) and a new build empties the one
// before. ((CRASH2) At its first Monitor (takeOver), no longer as its module loads.)
// ((CRASH) How long a staging chain may go without a beat (a turn of its own) before it's taken for one Herdr cut off.)
export const STAGE_STUCK_MS = 10000;
// ((CRASH2) How often the loops are checked, and how long each may be silent before it's taken for one Herdr cut off.)
// ((CRASH4) Checked every second: a cut-off is seen from the marks the loop and the staging chain leave (cutMark), within a
// check or a render; the silence stays as the last way, for what no mark shows.)
export const LOOP_CHECK_MS = 1000, LOOP_STUCK_MS = NEXT_TIMEOUT + STAGE_STUCK_MS, BG_STUCK_MS = NEXT_TIMEOUT + 10000;
// ((CRASH4) How long after a wait of the loop's (or the chain's, a poll's) ended it may go without going on: its going on is
// the next job after the reaction that notes the end, so a second means it was cut off.)
export const LOOP_BACK_MS = 1000;
// ((SHARE-2C) An answer that came while another view applied one to the space's Book waits at most this long for that one's
// picture (woken at once, in this copy, when it's published).)
export const FEED_BUSY_MS = 500;
// ((CRASH4) The loop's longest sleep (a "missing" answer's 10 s) and STAGE_STUCK_MS: silent longer in a sleep, it's cut off.)
export const SLEEP_STUCK_MS = 10000 + STAGE_STUCK_MS;
const HISTORIES = new Map();
// ((MOD-2C3, the late rule in changes.js) Each space's late store (changes.js lateStore: its late arrivals and what its
// views were handed), the build's: every view of the space shares it, and a new copy (a reopened comet, comet's layout
// shown again) finds it, so rows a view drew and saw die aren't taken for late ones (REV-MOD-2C2 finding 5). The newest
// LATE_SPACES spaces' (lateOf); on globalThis as PARTS is, the build before's let go by this build's first Monitor.)
const LATES = new Map();
// ((RELOAD-2Cb) This build's PARTS, histories and late stores let go when a newer build takes over, as takeOver lets go of
// the build before's, if this one never took over (build.js endBefore: a build none of whose copies drew).)
atEnd(() => { PARTS.clear(); HISTORIES.clear(); LATES.clear(); });
// ((MOD-2C3d, REV-MOD-2C3c finding 5) How long a folder with a key in comet.tree.open may have no row before its key goes
// (at the next chevron click in its space: toggleRow).)
export const OPEN_GONE_MS = 3_600_000;
// (TEST-ONLY: a check's world starts with no space's late store, as a new Herdr does.)
export const forgetLates = () => LATES.clear();
// ((MOD-2C3b, REV-MOD-2C3 finding 5) Book B's space moved to LATES's newest end at each of its hands (changesTake), so the
// store let go first is the one used longest ago, not the one whose Book was made longest ago.)
const lateUsed = B => { const id = B?.space, L = id == null ? undefined : LATES.get(id); if (L !== undefined && L === B.late) { LATES.delete(id); LATES.set(id, L); } };
// ((MOD-2C3b, finding 5) The stores the live views' Books hold (PARTS: this build's views; a closed one has left it).)
// ((MOD-2C3c) BUT's left out, when given: the stores the other live views hold.)
const lateHeld = (but = null) => { const S = new Set(); for (const m of PARTS.values()) if (m !== but && m?.book?.late) S.add(m.book.late); return S; };
// ((MOD-2C3, REV-ROWLIFE2 finding 3) Row life's changes as a reader at NOW takes them (rowlife.js stepsOf), parsed once a
// list (O.stepsMemo: a view's, or a Feed's Book's): the shared value as read is a new copy every time, so it's known again
// by its length and its first and last change (changes are only added at the end and let go from the front: the same
// ends, the same list); a list that had one from the future, or whose newest is from the future now (a clock set back), is
// parsed again.)
function stepsIn(O, now) {
  const v = shared(STEPS_KEY), C = O.stepsMemo, a = Array.isArray(v) ? v : null, k = a ? `${a.length}:${JSON.stringify(a[0] ?? null)}:${JSON.stringify(a[a.length - 1] ?? null)}` : "";
  if (C && C.k === k && C.whole && !(C.list.at(-1)?.[0] > Math.max(now, Date.now()))) return C.list;
  const list = stepsOf(v, now);
  O.stepsMemo = { k, list, whole: list.length === (a?.length ?? 0) };
  return list;
}
// ((SHARE-2C) A Feed's Book's Row life in ms and its rule ({rowlife, floor, steps}), as a view's Book reads them
// (Monitor.newBook), from the shared values alone; the rule's steps memo its own.)
const feedLife = () => rowLifeOf(stepLifeOf(shared(ROWLIFE))) * 1000;
const feedRule = () => { const memo = {}; return () => { const n = Date.now(); let st; return { rowlife: rowLifeOf(stepLifeOf(shared(ROWLIFE))), floor: floorFor(shared(FLOOR_KEY), n), get steps() { return st ??= stepsIn(memo, n); } }; }; };
// ((MOD-2C3e, REV-MOD-2C3d finding 3) Answer A's reading of comet-core's lag, at every answer of every view
// (comet-core's lag is its own, one for every space): each store no live view holds that keeps more than LEFT_MOST
// pairs (a store left in the middle of a flood) lets go what no late window can reach once comet-core is past it
// (changes.js lateFree), A's cut its applied point (`at` less behind_ms) less LATE_MS and SEEN_SLACK_MS. ((MOD-2C3f,
// REV-MOD-2C3e finding 1) Only an answer with a positive behind_ms: comet-core counts that from a real event's time
// (the newest event it applied, the oldest its merger holds, Linux's newest late beat), and a later lag counts from no
// earlier time but for the merger's reordering (up to 4 s, inside SEEN_SLACK_MS). It sends 0 whenever nothing it can
// count is waiting, however old the newest event it applied: a picture built in a quiet spell (one a second for 30 s
// after a process's last touch) reads 0 with an `at` 12 s or more past a rested store's newest touch, and the next
// burst's first answer can read the quiet's whole length as its lag. Trimmed at that 0, a view of the space shown then
// handed the window's dead rows on late (the review's probe e1: 4,000 rows lit again and 20 stopped processes' ends
// moved). A replay's pictures and some fakes carry no behind_ms, which hand() reads as 0.) One number compared a store;
// the held ones looked up only when one is due.)
export const lateCaught = A => {
  const lag = A?.behind_ms, at = A?.at;
  if (typeof lag !== "number" || !(lag > 0 && lag < Infinity) || typeof at !== "number" || !(at - at === 0)) return;
  const cut = at - lag - LATE_MS - SEEN_SLACK_MS;
  let held = null;
  for (const L of LATES.values()) if (typeof L.free === "number" && cut > L.free) { held ??= lateHeld(); if (!held.has(L)) lateFree(L, cut); }
};
// ((FRAMES-B1) TEST-ONLY switches, on in the app: keys, the flow's frames draw only the parts whose key changed (cut 4);
// chips, the kind chips a part of their own, a count change or a flash step drawing them alone (cut 5). A check turns
// one off to draw as before and compares what's drawn.)
export const FRAMES = { keys: true, chips: true };
// (TEST-ONLY: a check's world starts with no view's history, as a new Herdr does.)
export const forgetHistories = () => HISTORIES.clear();
// ((RELOAD-2Cc) For the checks: the build's histories by view and its late stores by space.)
export const historiesNow = () => HISTORIES;
export const latesNow = () => LATES;
// ((CRASH2) For the checks: the background polls by space; TEST-ONLY, a check's world starts with none.)
export { pollsNow, forgetPolls };
// ((SHARE-2C) For the checks: the Feeds by space; TEST-ONLY, a world starts with none; the switch (off: a Book a view).)
export { feedsNow, forgetFeeds, FEED_ON, PANES_PRUNE_MS };
// ((CAP-2Cb) For the checks: the cap's first sightings; TEST-ONLY, a world starts with none.)
export { forgetSeen, raiseCap, keepSwitch, CLOSINGS, CLOSING_MS, SHUT_WAIT_MS } from "./nav.js";
// ((R2F-a) Whether a view's History H keeps any added space (its joins: shown space -> [ids]).)
const joinsIn = H => [...(H?.joins?.values() ?? [])].some(l => Array.isArray(l) && l.length > 0);
export const MOMENT_GONE_MS = 400, MOMENT_TOP = 12 * U, UNFOLD_MOST = 200;
class MapPart extends Part {
  static draw = "drawMap";
  init(p, cx) {
    super.init(p, cx);
    this.world = cx.new(WorldPart, { key: this.key });
    this.light = cx.new(LightPart, { key: this.key });
    this.circles = cx.new(CirclesPart, { key: this.key });
    this.tails = cx.new(TailsPart, { key: this.key });
    this.meters = cx.new(MetersPart, { key: this.key });
    const m = PARTS.get(this.key);
    if (m) m.mapPart = this;
  }
}
// ((RENDERCUT-2Cc, REV-RENDERCUT-2C's issue 2) Where a copy keeps each part's entity (one of each a copy, never released): its
// Monitor's field, the map's own five on its MapPart. A cut part is asked again through it (Monitor.renderCut).)
const PART_AT = new Map([[TopPart, "top"], [ChipsPart, "chipsPart"], [MapPart, "map"], [InspPart, "insp"], [FilesPart, "filesPart"], [HintPart, "hint"],
  [NestPart, "nest"], [MenuPart, "menuPart"], [OverPart, "over"], [LinesPart, "lines"], [KindsPart, "kinds"], [LookPart, "lookPart"], [MomentPart, "momentPart"]]);
const MAP_AT = new Map([[WorldPart, "world"], [LightPart, "light"], [CirclesPart, "circles"], [TailsPart, "tails"], [MetersPart, "meters"]]);
// ((POLISH-2Cd) The layers whose drawing lives on native motion from what they drew last (lifeUi's: the rows' life, the
// meters' run-downs and life, the files rows' life), drawn again after a spell Herdr drew none of the pane in.)
const LIFE_LAYERS = Object.freeze(["rows", "meters", "files"]);
// ((POLISH-2Ce, REV-POLISH-2Cc's issue 1) The layouts drawn on a first frame back (drawnAgain): laid out before the pane came
// back, their rows' levels are as old as they are. Held weakly: a layout gone is let go with it.) ((FIX-2Cz, item 1) And any
// layout a hold (his wheel, a staged take: lifeTimer) kept drawn past a row's end: read as of now the same way.)
const BACK_LAYOUTS = new WeakSet();
// ((FIX-2Co2, item 5) A layout -> when lifeTimer's hold last drew its dead rows (deadDraw): [the monitor's clock, Date.now()].)
const BACK_DEAD = new WeakMap();
// ((FIX-2Cy2, item 2) Whether layout row R folds files of its own count (a busy row, a folder closed by hand, a closed group).)
const foldsFiles = r => Boolean(r && (r.busy || r.closed || (r.group > 0 && !r.open2)) && Array.isArray(r.members) && r.members.length);
// ((FIX-2Cy3, item 3) backTook's mark kept this long at most: a handler's budget (Herdr cuts an event past 500 ms).)
const BACK_TAKING_MS = 500;

export class Monitor {
  constructor(cx) {
    this.pk = `comet-${++copies}`;
    PARTS.set(this.pk, this);
    this.home = home();
    // (M2, B1, PS) Which space and which form (nav.js want()): the layout the marked space (shared comet.mark), a pane
    // (by its props' dock token) the one picked in its @ list, else none ((DOCK-2C) it opens empty); then the place kept for it (the
    // folder shown, the selection, the nesting). A change of it moves the copy (follow()); each move a generation of
    // its own, so the loop of the space before lets its answers go.
    this.nav = new Nav(this);
    this.gen = 0;
    this.looping = false;
    // ((CRASH2, the review's M1) The loop's token: a loop silent for LOOP_STUCK_MS (Herdr cut a continuation of its chain
    // off: it never settles) is started again under the next one (loopCheck).)
    this.loopRun = 0;
    // (B1) The menu open over the map ({kind: "mark" | "dock", items, i}), and the Inspector shown or hidden, per
    // form (shared comet.insp.<form>: the layout's shown, a pane's hidden, until the owner changes them).
    this.menu = null;
    this.sel = null;
    const s = this.nav.which();
    this.form = this.nav.form;
    this.markSeen = markOf();
    this.space = s ? { id: s.id, name: s.name, machine: s.machine ?? null, folder: s.folder, missing: Boolean(s.missing) } : null;
    this.state = !s ? "none" : s.missing ? "gone" : s.machine ? "remote" : "starting";
    // ((DOCK-2C3, the review of DOCK-2C2's issue 8) A pane's picked space gone: its name kept from now (comet-core's last,
    // comet.open's), as comet.open drops it at its next write.)
    this.goneAs = this.state === "gone" ? { id: s.id, name: this.nav.goneName(s.id) } : null;
    // ((DOCK-2C4, the review of DOCK-2C3's issue 1) The gone space named by that kept name, else "a closed space", wherever
    // the copy names it (the bar and its hover words, the tab, the "…" row, the mark), not by spaceOf's stand-in (its id).)
    if (this.goneAs) this.space.name = this.goneAs.name ?? CLOSED_NAME;
    this.problem = null;
    // What the hint line says, where the keys go, while comet-core is slow or not ready (the map keeps its picture).
    this.lag = null;
    this.pic = null;
    // A color per process, kept while this monitor is open (hues.js): not shared, each copy its own.
    this.hues = new Hues();
    this.base = 0;
    this.got = 0;
    this.seq = null;
    // ((M3, E6) The run of the picture the copy has: comet-core serve's start, or its record's (runOf).)
    this.run = null;
    this.L = null;
    this.D = null;
    this.hovers = [];
    this.H = null;
    this.note = null;
    // A change of the folders to unfold asks for the current picture at once (`asap`), leaving aside the call
    // that waits (`wake`).
    this.asap = false;
    this.wake = null;
    this.asks = 0;
    this.quickUntil = 0;
    // ((FXJ) The folders each answer was asked for (--unfold), by its picture: an answer that is the picture shown again
    // is let be.)
    this.askedFor = new WeakMap();
    // ((MD, changes-protocol.md) The loop's held picture (changes.js Book): once it holds one (seq, run), the loop asks with
    // --changes and applies what changed to it; noChanges: this comet-core refuses --changes (asked as before until a picture
    // of another run); changesLog: why the last whole pictures were asked instead (nothing on screen), changesN the counts.)
    // ((CRASH4) Its space's: unchanged entries one copy for every view of it (changes.js SHARE).)
    this.book = this.newBook(this.space?.id ?? null);
    this.noChanges = false;
    this.noChangesRun = null;
    // ((SHARE-2C) A Feed's (its Book's state, every view's) as it stands.)
    if (!this.feed) this.changesWhole = false;
    this.changesLog = [];
    this.changesN = { changes: 0, whole: 0, refused: 0, misfit: 0 };
    // ((FIX-2Cc, the lead's call) Its staged runs' allocations, this copy's own (pump.js stageTable): its gaps' rooms read
    // its own runs, never another copy's over another space (stageGap, stageRun, stageCommit, relayCommit).)
    this.al = stageTable();
    this.kbAt = kbAt(shared(KB_BACK));
    const win = hostWindow();
    this.platform = win?.platform ?? "macos";
    this.buttons = Boolean(win?.buttons);
    this.marked = null;
    this.mapW = 1200;
    this.winW = 1600;
    this.zoom = 1;
    this.always = null;
    this.closed = false;
    // ((FIX-2Cx4, item 1; REV-FIX-2Cx3's Low 1) This copy's end as a small token, closed with it (close): what a module-scope
    // table keeps of a copy's ask (nav.js macOnAsked's run of ons), never the copy itself, so an ended copy is let go.)
    this.alive = { closed: false };
    this.fading = null;
    // (Part B2) The filters (filter.js): the search bar, the kind chips, the comet count, the touched view.
    this.filters = new Filters(this);
    // ((FIX-2Cx, item 5 (b)) The layout's kept narrowing of this space dropped first when a Clear or a close calmed its place
    // (nav.js layoutVoid): a pane's end there no longer puts it back.)
    if (this.space && this.state !== "gone") layoutVoid(this.space.id);
    // ((FIX-2Cx, item 5 (c)) And the one the layout kept as it followed the mark away (comet.left: leftVoid), which the layout's
    // copy then takes, its narrowing into the place unless a pane holds it (leftBack).)
    if (this.space && this.state !== "gone") { leftVoid(this.space.id); if (this.form !== "pane") leftBack(this.space.id, { token: null }); }
    if (this.space && this.state !== "gone") { this.filters.restore(); this.nav.restore(); }
    this.kb = cx.focus_handle();
    this.act = {
      hover: (it, depth, on, cx, el) => this.hover(it, depth, on, cx, el), press: cx => this.press(cx), pressKeep: cx => this.press(cx, true), pick: (it, cx, e) => this.pick(it, cx, e),
      alerts: cx => this.alerts(cx), mark: cx => this.mark(cx), settings: cx => this.settings(cx), back: cx => this.back(cx),
      // ((SHOW-M) The held-back mark's click: Settings on its Show page. ((MERGE-2M2d1) Or on Watch's, when Watch's switch
      // holds the largest count held back: files.js heldSection.)
      showHeld: cx => this.settings(cx, heldSection(heldBackOf(this.pic))),
      win: (command, cx) => { cx.stop_propagation(); try { run(command); } catch (err) { this.say(hostWords(err), cx); } },
      // (M2) the ✕, the dock button, ⤢, the pane's Inspector's ✕. ((B2-Xb) The path's parts and the nesting's ‹ › went
      // with entering and the nesting: the path is the space's folder alone.)
      close: cx => { cx.stop_propagation(); this.nav.close(cx); }, dock: cx => { cx.stop_propagation(); this.nav.dock(cx); },
      expand: cx => { cx.stop_propagation(); this.nav.toLayout(cx); },
      // (U1) the Inspector's edge (drag, double-click). ((FP1) its frame: the title moves it, an edge or a corner resizes it:
      // panel.js frameGrips.) ((IG1) Its pin, Stay on top, and the chip that points to it while it's off screen.)
      pinInsp: cx => { cx.stop_propagation(); this.claim(cx); this.pinInsp(cx); },
      inspChip: cx => { cx.stop_propagation(); this.claim(cx); this.toInsp(cx); },
      frameDown: (e, cx, kind) => this.frameDown(e, cx, kind), frameMove: (e, cx) => this.frameMove(e, cx), frameUp: cx => this.frameUp(cx),
      listWheel: (e, cx) => this.listWheel(e, cx),
      // (FI) The files Inspector: a row's click, its list's scroll, its pin, its chip.
      filesPick: (path, cx, e) => this.filesPick(path, cx, e), filesWheel: (e, cx) => this.filesWheel(e, cx),
      pinFiles: cx => { cx.stop_propagation(); this.claim(cx); this.pinFiles(cx); }, filesChip: cx => { cx.stop_propagation(); this.claim(cx); this.toFiles(cx); },
      clear: cx => this.clear(cx),
      // (B1) the mark chip, the dock button's menu, a menu's item.
      markList: cx => { cx.stop_propagation(); this.claim(cx); this.openMenu("mark", cx); },
      dockMenu: cx => { cx.stop_propagation(); this.claim(cx); this.openMenu("dock", cx); },
      // ((FTop2) The "…" button: what doesn't fit in the bar, as a menu.)
      overflow: cx => { cx.stop_propagation(); this.claim(cx); this.openMenu("overflow", cx); },
      menuPick: (i, cx) => { cx.stop_propagation(); this.claim(cx); this.menuPick(i, cx); },
      // (A2b) The tracking chip's ✕: comet.track cleared, the mark kept.
      untrack: cx => { cx.stop_propagation(); this.claim(cx); this.untrack(cx); },
      // (FTop) A tab: that space shown here; its ✕: comet stops recording it and its panes close.
      tab: (id, cx) => { cx.stop_propagation(); this.claim(cx); this.tabPick(id, cx); },
      tabClose: (id, cx) => { cx.stop_propagation(); this.claim(cx); this.tabClose(id, cx); },
      // ((C2, round 2) A tab's + adds its space to this view, its ✕ takes it out; the Row life stepper's ‹ ›.)
      join: (id, cx) => { cx.stop_propagation(); this.claim(cx); this.joinSpace(id, cx); },
      unjoin: (id, cx) => { cx.stop_propagation(); this.claim(cx); this.unjoinSpace(id, cx); },
      rowLife: (d, cx) => { cx.stop_propagation(); this.claim(cx); this.rowLifeStep(d, cx); },
      // ((FW) Whole Mac: a running command's row under the drop outline records it (a lit one: stops it); a recorded
      // terminal's top row's ✕ stops recording it.)
      macPick: (r, cx) => { cx.stop_propagation(); this.claim(cx); this.macPick(r, cx); },
      macStop: (terminal, cx) => { cx.stop_propagation(); this.claim(cx); this.macStop(terminal, null, cx); },
      // ((FP) The cue of a comet-core without Whole Mac: asked again.)
      macRetry: cx => { cx.stop_propagation(); this.claim(cx); this.macRetry(cx); },
      // (A2c) follow's crosshair.
      follow: cx => { cx.stop_propagation(); this.claim(cx); this.toggleFollow(cx); },
      // (Part B2) the search bar, the kind chips (and their menu's rows: a click shows that kind alone and closes it,
      // \u2318 adds or removes it), the whole-space button, the comet count's \u2039 \u203a.
      find: cx => { cx.stop_propagation(); this.claim(cx); this.filters.focus(cx); },
      // ((CUR) the search field's ✕: the search cleared.)
      findClear: cx => { cx.stop_propagation(); this.claim(cx); this.filters.clear(cx); },
      // ((SHOW-M5) A chip or a kinds menu row: its kind on or off (⚠ too); the menu stays open for the next.)
      chip: (k, cx) => { cx.stop_propagation(); this.claim(cx); this.filters.chip(k, cx); },
      whole: cx => { cx.stop_propagation(); this.claim(cx); this.filters.toggleWhole(cx); },
      fewerComets: cx => { cx.stop_propagation(); this.claim(cx); this.filters.fewer(cx); },
      moreComets: cx => { cx.stop_propagation(); this.claim(cx); this.filters.more(cx); },
      // (H1) a notch of the tick slider: that step.
      lifeStep: (v, cx) => { cx.stop_propagation(); this.claim(cx); this.filters.setTick(v, cx); },
      // (LM1) the Look button, a press on its menu (kept open), an item's part (HOW: "click", "less", "more", an option's
      // value or a preset's name), the wheel over it.
      look: cx => { cx.stop_propagation(); this.claim(cx); this.toggleLook(cx); },
      lookPress: cx => { cx.stop_propagation(); this.claim(cx); },
      lookDo: (id, how, cx) => { cx.stop_propagation(); this.claim(cx); this.lookDo(id, how, cx); },
      lookWheel: (e, cx) => this.lookWheel(e, cx),
    };
    // The map's view: its zoom and where it's moved to, and the input that changes them (canvas.js).
    this.canvas = new Canvas(this);
    // ((L2) Tree mode's screen: the list, its scroll, the strips (list.js).)
    this.list = new List(this);
    // ((S2A) Every wheel over the list (its rows, a busy row's hover list) is a gesture until it settles: gestureLeft.)
    { const Li = this.list, wheel = Li.wheel.bind(Li); Li.wheel = (e, cx) => { this.wheelAt = Date.now(); return wheel(e, cx); }; }
    // ((R2F-e) Its follow on the crosshair, the ⚠ chip's alert row held: r2feInit.)
    this.r2feInit();
    this.top = cx.new(TopPart, { key: this.pk });
    // ((FRAMES-B1, cut 5) The bar's chips (drawChips), drawn again with every draw of the bar (its entity's set_props calls
    // theirs too: Herdr's entity is a plain object), and alone when only their counts or flashes change. Where that can't
    // be set, the bar draws them itself as before (chipsOwn false).)
    this.chipsPart = cx.new(ChipsPart, { key: this.pk });
    { const T = this.top, set = T.set_props, both = p => { set.call(T, p); if (this.chipsOwn) this.chipsPart.set_props(p); };
      try { T.set_props = both; } catch { /* (kept as it was) */ }
      this.chipsOwn = T.set_props === both; }
    this.map = cx.new(MapPart, { key: this.pk });
    this.insp = cx.new(InspPart, { key: this.pk });
    this.filesPart = cx.new(FilesPart, { key: this.pk });
    // ((H2) History, the halves, the moment column.)
    this.histInit(cx);
    // ((FI) Its frame's grips drag it, not the Inspector.)
    this.filesGrips = { ...this.act, frameDown: (e, cx, kind) => this.filesDown(e, cx, kind), frameMove: (e, cx) => this.filesMove(e, cx), frameUp: cx => this.filesUp(cx) };
    this.hint = cx.new(HintPart, { key: this.pk });
    this.nest = cx.new(NestPart, { key: this.pk });
    this.menuPart = cx.new(MenuPart, { key: this.pk });
    // (A pane's Inspector comes over the map: a part of its own that holds it while it shows; (U2) any form's while it's
    // shorter than full height.)
    this.over = cx.new(OverPart, { key: this.pk });
    this.lines = cx.new(LinesPart, { key: this.pk });
    this.kinds = cx.new(KindsPart, { key: this.pk });
    // (LM1) The Look menu ({at: the keyboard's row, pat: the preset the keyboard is on, from: the first row shown}, or null).
    this.look = null;
    this.lookPart = cx.new(LookPart, { key: this.pk });
    // The keyboard: Herdr gives it to the window after a layout switch, so
    // the monitor takes it once things settle (and on a press, a pointer move
    // while it hasn't got it, and when Herdr hands it over: "focus"). A pane
    // takes it only when clicked (Herdr keeps a clicked mod pane's keyboard) or handed over.
    if (this.form !== "pane") {
      cx.timer.after(0, cx => this.claim(cx));
      cx.timer.after(150, cx => this.claim(cx));
    }
    // ((LM1) It carries comet-core's answer when a change wrote it: every copy takes the new values from it at once.)
    this.settingsKey = JSON.stringify(shared(SETTINGS_AT) ?? null);
    // The Try switches (shared comet.try): a change lays the map out again (render watches it).
    this.tryKey = JSON.stringify(shared("comet.try") ?? null);
    // (H1) The ticks (shared comet.ticks): a change lays the map out again, as the Try switches do.
    this.ticksKey = JSON.stringify(shared("comet.ticks") ?? null);
    // ((TR1) Nodes and Panels see-through (shared comet.see.nodes, comet.see.panels, Settings › Map): read here and in
    // render only (Herdr draws only the roots on a shared write), the parts drawn again with them, nothing laid out.)
    this.seeTake();
    // ((GR1) Dead boxes, go or gray (shared comet.dead: the whole-space button, Settings › Map, the Look menu): a change lays the map out again.)
    this.deadKey = JSON.stringify(shared(DEAD) ?? null);
    if (checking()) return;
    // ((SHARE-2C) comet.panes's records of panes Herdr no longer has let go as a copy starts (nav.js prunePanes).)
    prunePanes(); this.prunedAt = Date.now();
    // ((CAP-2Cb, rule 4) The cap's watch: its first sighting (nav.js capWatch).)
    this.nav.capWatch(cx, false); this.cappedAt = Date.now();
    cx.spawn(async cx => this.commands(cx));
    // (Only a copy that watches a space here asks comet-core anything: asksCore is set as its loop first starts.)
    this.asksCore = false;
    this.startLoop(cx);
    // ((CRASH2) The loops' watch (loopCheck).)
    cx.timer.every(LOOP_CHECK_MS, cx => this.loopCheck(cx));
  }
  // comet-core's settings (contract.md, the comets pass: trail_style, box_life_s, places, rank, grid_motion; what an
  // older engine doesn't carry: view.js DEFAULTS), the one reader for the drawing and the filters: read as the copy
  // first asks comet-core for a picture and again when shared comet.settings.at changes (render watches it). The
  // tails drawn again when the trail's look changed, the map laid out again when what the filters use changed.
  async readSettings(cx) {
    if (!this.asksCore || this.closed) return;
    const a = await core(["settings"], 10000);
    if (this.closed || !a?.ok || a.answer?.kind !== "settings") return;
    this.applySettings(a.answer, cx);
  }
  // (LM1) comet-core's settings ANSWER (read, or the answer to a change: from this copy's Look menu, or another copy's or
  // the settings window's through shared comet.settings.at) drawn at once: the map laid out again when what the layout
  // or the filters use changed, the tails drawn again for the trail's look, the grid for the moving dots; nothing when
  // nothing changed.
  applySettings(answer, cx) {
    if (this.closed || answer?.kind !== "settings") return;
    const before = JSON.stringify(this.filters.settings);
    this.filters.took(answer);
    this.lookPart?.set_props({ key: this.pk });
    // ((MERGE-2M2i, REV-RLLIFE-2C's Low) The open "…" menu's Look row too: comet-core's view settings are part of the preset.)
    if (this.menu) this.menuPart?.set_props({ key: this.pk });
    if (JSON.stringify(this.filters.settings) === before) return;
    const relay = this.pic && ["box_life_s", "places", "rank"].some(k => JSON.parse(before)[k] !== this.filters.settings[k]);
    // ((FW1) The rank, the box life and the places decide which comets show: follow takes the first of them at once.)
    if (relay) { this.canvas.reaim(JSON.parse(before).rank !== this.filters.settings.rank); this.relaySoon(cx); }
    if (JSON.parse(before).grid_motion !== this.filters.settings.grid_motion) this.canvas.redraw({ canvas: true }, cx);
  }
  // The loop for the space shown, when there's one to ask for and none runs for this generation.
  startLoop(cx) {
    if (checking() || this.state !== "starting" || this.looping) return;
    this.looping = true;
    this.asksCore = true;
    const gen = this.gen, run = this.loopRun;
    cx.spawn(async cx => { try { await this.loop(cx, gen, run); } finally { if (this.loopWork === run + 1) { this.loopWork = 0; this.loopOn = null; } if (this.gen === gen && this.loopRun === run) this.looping = false; } });
  }
  // ((CRASH2, the review's M1) Herdr cuts off a promise continuation that runs too long, and a cut-off chain never settles,
  // so whatever awaited it waits for ever: the loop waiting on a staged picture (looping stayed true: no picture was asked
  // again until another space), a background poll's loop (its tab's History and picture stopped). Every LOOP_CHECK_MS: the
  // loop silent for LOOP_STUCK_MS (its longest wait, an ask's NEXT_TIMEOUT, and a staging chain's STAGE_STUCK_MS; a live
  // staging chain counts as its beat) is started again under a new token, asking at once; a background poll's loop silent
  // for BG_STUCK_MS is replaced by a new one that goes on from its picture.)
  loopCheck(cx) {
    if (this.closed) return;
    // ((CAP-2Ch, REV-CAP-2Cg's Nit 3) Its own close not carried out SHUT_WAIT_MS on: closing no more (unshut).)
    this.unshut(cx);
    // ((FIX-2Cb, REV-CAP-2Cm's Nit 1) Its "lone" words only while they're true (loneNow).)
    this.loneNow(cx);
    // ((FIX-2Cg, REV-FIX-2Cf's probe N) And its come-back note's (backNow).)
    this.backNow(cx);
    // ((FIX-2Cc, REV-MERGE-2M2j's Nit 4) comet.open marked to be asked by a copy that ended: comet-core's list, once (Nav
    // askOpenLive).)
    this.nav.askOpenLive(cx);
    // ((FIX-2Ch, REV-FIX-2Cc's issues 1 and 2) comet.mac marked by a view of Init that ended: Init's round, about OPEN_ASK_MS
    // on, by one copy that lives on (Nav macLive).)
    this.nav.macLive(cx);
    // ((CRASH4) A job cut off, seen from the marks it left: undone and gone on from at once (cutOff).)
    this.cutOff(cx);
    // ((POLISH-2Cd, REV-POLISH-2Cb's issue 1) A docked pane off screen marks its spell here too: the loop marks it only at its
    // own turns (as it goes to sleep), and it can sit the whole spell in comet-core's wait (--wait 20: answered when
    // something new comes), so a pane taken away while its agent was quiet came back unmarked. Read only while none is
    // marked (nav.onScreen: the layout, the window, the pane's tab and its zoom).)
    // ((POLISH-2Ce, REV-POLISH-2Cc's issue 1) And comet's own layout's copy in a hidden window, as the loop marks it at its
    // turns: sitting in comet-core's wait on a quiet space, it came back unmarked, its first frame back the parts' last trees
    // (the rows as bright as before the spell, the meters at their dots) until the root's size was told again.)
    if (!this.hidSpell && (this.form === "pane" ? !this.nav.onScreen() : Boolean(this.pic) && hostWindow()?.visible === false)) this.hidSpell = true;
    // ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) And, while a spell is marked, a docked pane behind a zoomed neighbour alone seen
    // here (zoomSeen): Herdr renders nothing of a pane it doesn't draw, so this 1 s check is what sees the zoomed tab shown.)
    if (this.hidSpell && this.form === "pane" && !this.closed) this.zoomSeen(cx);
    // ((FIX-2Co, REV-POLISH-2Cf's Medium; cap2c §11) The space this copy shows changed while Herdr draws none of it (a dock
    // elsewhere dropped a lone old pane's point, the mark moved while the window was hidden): followed from here, as its
    // render's test follows a drawn copy (render: (B1, PS)). Herdr renders nothing of a copy it doesn't draw, so a lone pane
    // in a space not shown kept its old space, its Book, its Feed and its loop (comet-core recording that space for nobody)
    // until he next looked, and then drew the old space for a frame, opened it again and closed it.)
    if (!this.following && (this.nav.want() ?? null) !== (this.space?.id ?? null)) { this.following = true; cx.timer.after(0, cx => { this.following = false; this.follow(cx); }); }
    // ((INV-2C) And, while a spell is marked, the live counts' expiry kept up to now (countsKeep).)
    if (this.hidSpell) this.countsKeep();
    // ((FIX-2Cy, item 1) And, under Busy folders open's mark, the flow's frame work (flowKeep).)
    if (this.hidSpell) this.flowKeep(cx);
    // ((FIX-2Cy2, item 2) And the folded rows' numbers as the counts hold them (foldKeep).)
    if (this.hidSpell) this.foldKeep();
    const now = Date.now();
    // ((SHARE-2C) comet.panes's records of panes Herdr no longer has let go, at most once a PANES_PRUNE_MS (nav.js).)
    if (!(now - (this.prunedAt ?? -Infinity) < PANES_PRUNE_MS)) { this.prunedAt = now; prunePanes(); }
    // ((CAP-2Cb, rule 4) The cap's watch, at most once a CAP_WATCH_MS (nav.js capWatch).)
    if (!(now - (this.cappedAt ?? -Infinity) < CAP_WATCH_MS)) { this.cappedAt = now; this.nav.capWatch(cx); }
    // ((MERGE-2M2h, REV-CAP-2Cb's issue 1) And at its first check, about 1 s after it started, one more adoption of the pending
    // docks (nav.js adoptPending): the one at its start left those under ADOPT_WAIT_MS old to their docking copies, so a dock
    // whose copy was cut before its record is recorded here, not at the next watch.)
    else if (!this.adoptedAgain) this.nav.adoptPending(cx);
    this.adoptedAgain = true;
    // ((CRASH4, the CRASH3 review's issue 6) A loop waiting on a chain let go (stagingNow): started again at once. The
    // silence's 45 s is for a loop waiting on an ask (an exec may take NEXT_TIMEOUT) or of no known wait; one in a sleep
    // gets its longest sleep and STAGE_STUCK_MS.)
    if (this.looping && this.loopOn === "chain" && !this.staging && this.chainLost != null && now - this.chainLost >= LOOP_BACK_MS) { this.chainLost = null; this.loopAgain(cx); return; }
    const quiet = this.loopOn === "sleep" ? SLEEP_STUCK_MS : LOOP_STUCK_MS;
    if (this.looping && now - Math.max(this.loopAt ?? now, this.staging ? this.stagingAt ?? 0 : 0) > quiet) this.loopAgain(cx);
    for (const [id, b] of this.bg ?? []) {
      // ((CRASH5, REV-CRASH4 finding 2) An ask of this poll whose exec settled LOOP_BACK_MS ago and that never ended (its
      // answer's reading cut off): ended with nothing, so every view waiting on it asks again at once (its loop wasn't cut).)
      // ((SHARE-2C) Its own record's asks only: their promise settled here, in this copy.)
      if (!b.stop && b.poll) { const n = pollsCut(b.poll, LOOP_BACK_MS, now, b); if (n) { this.cuts = (this.cuts ?? 0) + n; this.stuckPolls = (this.stuckPolls ?? 0) + n; } }
      // ((CRASH4) A background poll's loop at work with nothing running, or its wait ended LOOP_BACK_MS ago with no beat
      // since (bgLoop's marks): replaced at once, as one silent for BG_STUCK_MS.)
      const cut = !b.stop && (b.work || (b.on && b.back != null && now - b.back >= LOOP_BACK_MS));
      if (b.stop || (!cut && now - (b.at ?? now) <= BG_STUCK_MS)) continue;
      const nb = pollJoin(id, this);
      Object.assign(nb, { pic: b.pic, got: b.got, seq: b.seq, run: b.run });
      this.bg.set(id, nb);
      pollLeave(b, true);
      this.stuckPolls = (this.stuckPolls ?? 0) + 1;
      if (cut) this.cuts = (this.cuts ?? 0) + 1;
      cx.spawn(async cx => this.bgLoop(nb, cx));
    }
  }
  // ((CRASH2, CRASH4) The loop started again under a new token, asking at once: the old one, should it ever go on, stands
  // down at its next beat (stale), so two never ask at once.)
  loopAgain(cx) {
    this.loopRun++; this.looping = false; this.stuckLoops = (this.stuckLoops ?? 0) + 1; this.asap = true;
    this.loopWork = 0; this.loopOn = null; this.loopBack = null;
    // ((MERGE-2M) A changes answer the old loop was applying in slices let go before the new one asks: its first answer
    // would else meet that job (a misfit: "another changes answer was being applied"); the Book's next picture is whole.)
    // ((SHARE-2C) This view's own apply only: another view's of the space's Book goes on.)
    if (this.book?.job && this.book.job.by === this) { this.book.clear("its loop was started again mid-apply"); this.changesWhole = true; }
    if (checking() || this.closed) return;
    this.looping = true;
    const gen = this.gen, run = this.loopRun;
    cx.spawn(async cx => { try { await this.loop(cx, gen, run); } finally { if (this.loopWork === run + 1) { this.loopWork = 0; this.loopOn = null; } if (this.gen === gen && this.loopRun === run) this.looping = false; } });
  }
  // ((CRASH5, REV-CRASH4 finding 1) A chain let go (cutOff, or stagingNow's silence) held a picture the loop isn't waiting
  // on (one a relayout chain took from the queue, or one queued behind the dead chain): the Book holds it, nothing draws
  // it, and the loop waits on the engine's next answer, named after the Book's picture (up to its 20 s on a quiet space;
  // gate B: seq 1536 answered, never drawn). The loop asks again at once, with no wait: the engine's newest is drawn.)
  bookUndrawn() {
    if (!this.book?.holds || this.book.seq === null || this.book.seq === this.seq) return false;
    this.asap = true;
    this.wake?.();
    return true;
  }
  // ((CRASH4) Herdr cuts off a job (an async function's tail after an await, a .then) that runs past its budget: "error in
  // a promise continuation: interrupted" in app.log, seen ~9 times in 45 minutes of the owner's real load on a loaded
  // machine. No finally runs and whatever awaited it never goes on. JS runs one job at a time, so a mark seen from a
  // render or a timer was left by a job cut off: a stage's swap (stage.js m.swap), the staging chain or the loop at work
  // (chainWork, loopWork: their token), or a wait of theirs ended LOOP_BACK_MS ago with no going on (chainBack, loopBack).
  // Before, such a cut froze the view until the 10 s let-go (rows kept past their Row life meanwhile) and its loop until
  // the 45 s check, and left the staged picture in the drawn fields.)
  cutMark() {
    const now = Date.now();
    // (A work mark counts once it's LOOP_BACK_MS old: a wait no mark names (a test's, or one added later without idle or
    // chainIdle) that ends sooner isn't taken for a cut.)
    const chain = Boolean(this.staging) && ((this.chainWork > 0 && this.chainWork === this.chainRun && now - (this.chainWorkAt ?? now) >= LOOP_BACK_MS) || (this.chainBack != null && now - this.chainBack >= LOOP_BACK_MS));
    const loop = Boolean(this.looping) && ((this.loopWork > 0 && this.loopWork === this.loopRun + 1 && now - (this.loopAt ?? now) >= LOOP_BACK_MS) || (this.loopOn != null && this.loopBack != null && now - this.loopBack >= LOOP_BACK_MS));
    // ((LAYOUT-2C, finding 8) A relayout or a click's second turn (layWork, turnWork: one job, no wait inside) seen marked
    // from another job: cut off (or thrown). Once LOOP_BACK_MS old, as the others: a relayout that throws each time is laid
    // out again at most once a check, not at every render.)
    const lay = (this.layWork > 0 && now - this.layWork >= LOOP_BACK_MS) || (this.turnWork > 0 && now - this.turnWork >= LOOP_BACK_MS);
    // ((LAYOUT-2C7, the review of LAYOUT-2C6's issue 1) And a picture taken at once (take(): taking, one job, no wait inside),
    // counted as those: whatever job took it, a take() cut outside its stages' swaps leaves no other mark.)
    const took = this.taking > 0 && now - this.taking >= LOOP_BACK_MS;
    return { chain, loop, lay: lay || took };
  }
  // ((CRASH4) In every render of the copy and its parts (render must not start tasks or notify): a stage's swap left behind
  // put back at once (stageOut: only fields), so nothing half applied is drawn; the rest of the undoing a turn on (cutOff).)
  // ((MERGE-2M, the lead's call on SHOW-M8's question) In every render of the copy and its parts, as cutSeen: the first one
  // after a hidden spell the loop slept through (hidSpell; Herdr draws nothing while the window is hidden, and on showing
  // it renders what was told to, the top bar with its seconds among them) asks comet-core at once (askNow, a turn on:
  // render must not start work), so the badge says comet-core's seconds within an answer. No host read otherwise.)
  // ((BUSY-2Cd) The loop's mark of a spell without frames (hidSpell: set as it goes to sleep, at every turn of the spell;
  // let go by the first render back, seenAgain) marks the rows' spell too, each time it's set (unseenMark: under Settings ›
  // Show › Busy folders open only).)
  get hidSpell() { return this.hidOn; }
  set hidSpell(v) { this.hidOn = v; if (v) { this.unseenMark(); this.awayDraw(); } }
  // ((POLISH-2Cd, REV-POLISH-2Cb's issue 1) The meters' part asked to draw again once a spell, as it's marked: Herdr renders
  // nothing of a pane it doesn't draw, so the part renders in the pane's first frame back, after that frame's first render
  // has marked their records (seenAgain's drawnAgain), and each meter is drawn at the life it has left from that first frame.
  // A spell with nothing new (an agent gone quiet) dirtied nothing: its first frame back drew the part's last tree, every
  // running meter its run-down's end, a dot, for the rest of its row's life.) ((POLISH-2Cd, REV-POLISH-2Cb's issue 4) The
  // rows' and the files rows' parts too, whose life divs dim natively (a dying row's bulb): drawn from the marks too; and the
  // rows' render plans the life timer again, which a spell let go (lifeTimer does nothing off screen).)
  awayDraw() {
    if (this.awayDrawn || this.closed) return;
    this.awayDrawn = true;
    this.lifeDraw(new Set(LIFE_LAYERS));
    // ((POLISH-2Cf, the lead's item 6) And the parts that draw what the pane counts (the bar and its chips, the strips, the kinds
    // menu): drawnAgain's step works their counts out again for the first frame back, which a part nothing dirtied would
    // paint from its last tree.)
    if (this.L?.mode === "tree") { const key = { key: this.pk }; this.top?.set_props(key); this.chipsPart?.set_props(key); this.over?.set_props(key); this.kinds?.set_props(key); }
    // ((POLISH-2Cg, REV-POLISH-2Ce's Nit 5) And the flow's tails and heads: drawnAgain's step works the flow out to now (a cable
    // whose rest's fade ran meanwhile gone, one mid-fade at its level), which their parts' last trees would paint as it was.)
    if (this.L?.mode === "tree") { const key = { key: this.pk }; this.mapPart?.tails?.set_props(key); this.mapPart?.circles?.set_props(key); }
    // ((FIX-2Co2, item 7) And the Inspector while it shows a run time: drawnAgain writes its times as of the first frame back,
    // which its last tree would paint as before the spell.)
    if (this.runRows(true).length) this.insp?.set_props({ key: this.pk });
    // ((FIX-2Cy3, item 2) And the Inspector while its card counts a picked folder's files (pickFiles): drawnAgain describes it
    // again for the first frame back, which its part's last tree would paint as before the spell.)
    if (this.L?.mode === "tree" && this.pickFiles()) this.insp?.set_props({ key: this.pk });
    // ((FIX-2Cy3, item 5) And the pill and the hint line while the pointer is on a folded row (its numbers as drawn:
    // rowDrawn).)
    if (this.L?.mode === "tree" && foldsFiles(this.list?.hot)) { this.mapPart?.light?.set_props({ key: this.pk }); this.hint?.set_props({ key: this.pk }); }
  }
  // ((POLISH-2Cd) The parts of the layers in DUE (LIFE_LAYERS' names) asked to draw.)
  lifeDraw(due) {
    const part = this.mapPart, key = { key: this.pk };
    if (due.has("rows")) part?.world?.set_props(key);
    if (due.has("meters")) part?.meters?.set_props(key);
    if (due.has("files") && this.L?.mode === "tree") this.filesPart?.set_props(key);
  }
  seenAgain(cx) {
    // ((MERGE-2M2c2) A render of the copy or a part: the draw asked for has come (frameless()).)
    this.drawAsked = null;
    // ((MOD-2C2, the lead's item 8) A docked pane's spell ends only once it's on screen again (its tab shown, not comet's
    // own layout, the window shown): a render while its reads still say it's off screen neither asks nor wakes its loop. Its
    // reads (nav.onScreen) only while a spell is marked. ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Herdr renders no copy it isn't
    // drawing (v0.1.21 src/window.rs:5146, :5122; a refresh off screen only marks the view stale: crates/herdr-shell/src/
    // view.rs:159-162), so what a spell needs done off screen is done by the copy's timers: loopCheck's zoomSeen.)
    if (this.hidSpell && this.form === "pane" && !this.closed && !this.nav.onScreen()) return;
    if (!this.hidSpell || this.closed || hostWindow()?.visible === false) return;
    // ((FIX-2Cz, item 2; REV-FIX-2Co's issue 3) The space it shows dropped meanwhile and not followed yet (dropped: the second
    // before loopCheck's check): the spell ends with nothing of that space drawn or asked (the render draws nothing, then
    // follows): drawnAgain and its ask asked comet-core for it twice before follow() closed it.)
    if (this.dropped()) { this.hidSpell = false; return; }
    this.hidSpell = false;
    this.drawnAgain(cx);
    // ((BUSY-2Cd) A spell marked under Settings › Show › Busy folders open (unseenMark): its takes stay at once through this
    // first frame back only (to the next turn: a timer), as a late picture's rows light at once; from the next frame every
    // move goes as before. The switch turned off since: unmarked now.)
    const mv = this.list?.rowMove;
    if (mv && mv.unseenTo === Infinity) { if (!showOn(shared(SHOW_BUSY))) mv.unseenTo = -Infinity; else cx?.timer?.after?.(0, () => { if (mv.unseenTo === Infinity) mv.unseenTo = -Infinity; }); }
    // ((MOD-2C1, REV-MOD-2C finding 6) And no pace wait before it (the loop woken from its sleep would else wait out the
    // pace after the last picture: up to 250 ms, 500 at the safety limit's step 1).)
    cx?.timer?.after?.(0, () => { if (!this.closed) { this.paceOn = false; this.askNow(); } });
  }
  // ((FIX-2Cz, item 2; REV-FIX-2Co's issue 3) Whether the space this copy shows was dropped and isn't followed yet: want() null (a
  // dock elsewhere took a lone pane's point, the mark cleared) while a space is shown, unless follow() keeps it (a pane its
  // own ✕ or Q is closing: follow's NAV.done).)
  dropped() { return !this.closed && Boolean(this.space) && (this.nav.want() ?? null) === null && !(this.form === "pane" && this.nav.done && !this.shutting()); }
  // ((POLISH-2Cf, REV-POLISH-2Cd's issue 7; POLISH-2Cg, REV-POLISH-2Ce's issue 2) Off screen behind a zoomed neighbour alone
  // (nav.js zoomAlone), as loopCheck's 1 s timer sees it while a spell is marked (Herdr renders no copy it isn't drawing, so no
  // render sees it): the 25 s rule's clock let go now, and a space not open (an earlier tab spell stopped it, or never opened)
  // opened now, the loop woken from its 2 s sleep. Both waited for the loop's next off-screen turn, every 2 s: a look at the
  // zoomed tab shorter than a turn left the clock running (a later tab spell then stopped recording up to all its 25 s early),
  // and recording began again up to 2 s after the tab came back with its terminal zoomed. Now within a second of either; a
  // look under a second that falls between two checks is still missed.)
  zoomSeen(_cx) {
    if (!this.nav.zoomAlone()) return;
    this.nav.offSince = null;
    if (this.closed || !this.nav.mayOpen()) return;
    this.wake?.();
  }
  // ((POLISH-2Cc, REV-POLISH-2C's issue 2) Every meter's run-down drawn again from its true age: Herdr keeps an element's
  // motion only while each frame draws it (gpui-base motion.rs: keyed state lives only while its element renders), so on
  // the first frame back every meter is a new element and takes its first value at once. One drawn in its run-down (its
  // `run:` record: the dot over the time its row had left) showed its dot at once for the rest of its row's life, where
  // its bar should read that time as a share of Row life (up to 34% at the 10 s default; 13 meters on his reel, ~/.ssh's
  // among them, 10 of them begun before the pane went). Each record marked BACK (its run-down not begun): treedraw.js
  // listMeters draws the meter at the life it has left now (a running one its row's level, one held its own run's end),
  // then runs it down a render later (LATER_MS), as a meter new now: within a dot's width of an unbroken run-down.
  // COUNTS-2C's cut rule (renderCut) lets go only those with no run-down yet. (`/` has none: listMeters skips the pinned
  // row.))
  // ((POLISH-2Cd, REV-POLISH-2Cb's issue 1) From the first render back after a spell (seenAgain), or from the root's size
  // told again (sized: Herdr's sign that it drew none of the pane for a frame or more, a spell too short for any mark). The
  // meters' part asked to draw (a 0 ms timer: once this frame is drawn) unless it draws in this frame (lifeUi): a part
  // nothing dirtied would paint its last tree as new elements. BACKFRESH: done for this frame (sized's check).)
  // ((POLISH-2Cd, REV-POLISH-2Cb's issue 4) And each layer's life records (lifeWas: the rows', the meters' and the files
  // rows' targets drawn last) marked BACK: a dying row's div, new now, starts from its share of the way down (life.js
  // lifeOf), not at its end's level; the rows and the files rows asked to draw too.)
  // ((POLISH-2Ce, REV-POLISH-2Cc's issue 1) And the rows' brightness on from there. A row's level is its layout's (life.js
  // rowLevel: its ticks a second on), and the layouts that move it each second while anything lives (keepFading) stop off
  // screen: nothing started them again on the way back (an answer with nothing new lays out nothing), so a quiet space's
  // rows stayed as bright as before the spell until the next death (0.30 over their life 3 s on, after 3 s away). Started
  // again from the 0 ms timer: the first layout a second on. And the layout drawn now marked (BACK_LAYOUTS): until the next
  // one, each life layer reads its rows' levels as of now (lifeUi's aged), the level a layout made now would give, so the
  // first frame back (every div new: its target at once) is right; the next layout's fall glides on from there, where it
  // glided from the level before the spell (0.165 over its life at the first layout, a second back).)
  // ((POLISH-2Cf, REV-POLISH-2Cd's issue 1) And the flow at now first (flowCatch): its frames stop off screen, so its clock
  // stayed where the pane went, and the waits that fell due meanwhile (the pulses on their way then) were still waits: the
  // rows they renew, and their folders, drawn as before the spell (+0.09 over their life on the first frame back, +0.145 a
  // second on, +0.249 on his reel) until the first layout stepped it. Its frames go on from the 0 ms timer, which draws what
  // the step lit that this frame's parts didn't take in (flowRowsDue: the files Inspector's held rows, the chips' counts).)
  drawnAgain(cx) {
    if (this.metersWas) for (const [k, r] of this.metersWas) if (typeof k === "string" && k.startsWith("run:") && r) { r.dur = null; r.back = true; }
    for (const map of Object.values(this.lifeWas ?? {})) if (map instanceof Map) for (const rec of map.values()) if (rec && typeof rec === "object") rec.back = true;
    if (this.L) BACK_LAYOUTS.add(this.L);
    // ((FIX-2Cy5, item 5) And as a real return's: RETURN_LAYOUTS.)
    if (this.L) RETURN_LAYOUTS.add(this.L);
    // ((FIX-2Cy3, item 3) The counts taken to now here, once for the first frame back (its renders take none: counts), the
    // frame marked first (BACKFRESH, set again below) so no take in it draws the parts again (backTook): it draws them all.)
    if (this.L?.mode === "tree") { this.backFresh = true; this.liveNow(true); }
    // ((POLISH-2Cg, REV-POLISH-2Ce's issue 1; its trial fix) ASKED: whether awayDraw asked the parts that draw the counts to draw
    // this spell (a spell marked); CAUGHT: whether flowCatch stepped the flow and so worked the counts out again.)
    const asked = this.awayDrawn === true, caught = this.flowCatch();
    // ((POLISH-2Cg, item 4) A row whose life ran out while away, on this layout: the files Inspector's rows described again
    // without its files before the first frame back draws them (filesDescribe), as the counts leave them out (counts).)
    // ((FIX-2Cu, item 2; rnd-m2l-s17's cut render 3) One describe for both (flowCatch's for the rows held for their light, now
    // marked backFiles, and this one): each left out the rows dead by now (BACK_LAYOUTS), so the second gave the first's rows
    // again, at twice the cost in the first render back. Its one other effect is kept: it compared the rows' tops with the
    // first's own, so its rows were drawn with their springs at rest (glide) where the first's, compared with the tops from
    // before the spell, may not have been (rows passing), and the next describe's move glides from there (filesDescribe
    // AGAIN).)
    // ((FIX-2Cy, item 2; REV-FIX-2Cu's Medium (b)) And when the rows listed hold a file the live counts let go (filesGone):
    // folded in a folder or busy row, which lives by its newest file, its own life ran out while away with no row dying, and
    // the list from before the spell was drawn as it was (one busy folder of 60, 50 of them out of life: the strip 60 for the
    // write chip's 10 until the next layout, a second on).)
    // ((FIX-2Cy, item 4; the lead's call on REV-FIX-2Cu's item 4) Its rows on their springs at rest whether one describe was
    // due or both (AGAIN), and the rows from before the spell too when none is: every element of the first frame back is new
    // and takes its first value at once, and Herdr glides a top only when the frame before drew it with its spring on (P3's
    // glideOK). Compared with the tops from before the spell, rows that passed each other were placed at once, or F kept the
    // last describe's placing at once, until the next describe: the next move after the return jumped (8 rows closing up).)
    const held = this.backFiles === true, files = this.filesPart && this.treeOn(), dead = files && (this.deadOnBack() || this.filesGone());
    // ((FIX-2Cy2, item 2) Whether that was a listed file gone with no row dead: the map laid out from the 0 ms timer below.)
    const gone = dead && !this.deadOnBack();
    this.backFiles = false;
    if (files && (held || dead)) this.F = this.filesDescribe(true);
    else if (this.F) { this.F.glide = true; this.F.hglide = true; }
    // ((FIX-2Co2, item 7) The Inspector's run times as of the first frame back (runRetime; awayDraw asked it to draw): they were
    // written before the spell, and its timer let them be while Herdr drew none of the copy.)
    this.runRetime();
    this.awayDrawn = false;
    this.backDue = new Set(LIFE_LAYERS);
    this.backFresh = true;
    // ((FIX-2Cy3, item 2; REV-FIX-2Cy2's Medium 2) A picked folder's card described again with its files as the rows draw them
    // now (rowFiles): the first frame back drew the description from before the spell ("files 60" beside the row's 10).)
    if (this.pickFiles()) { this.D = this.describe(); if (!asked && RENDERING === null) this.insp?.set_props({ key: this.pk }); }
    // ((FIX-2Cy3, item 5) The hint line's words over a folded row worked out again (rowHint's ×N as its row draws it now).)
    if (foldsFiles(this.list?.hot)) { this.showHint(true, RENDERING !== null); if (!asked && RENDERING === null) this.mapPart?.light?.set_props({ key: this.pk }); }
    cx?.timer?.after?.(0, tcx => {
      this.backFresh = false;
      const due = this.backDue;
      this.backDue = null;
      if (!this.closed && this.pic && tcx?.timer) { this.keepFading(tcx); this.flowNext(tcx); if (this.flow && this.L?.mode === "tree" && this.flowRowsDue(this.flow)) this.flowRowsShow(tcx); }
      // ((POLISH-2Cg; REV-POLISH-2Ce's trial fix) A spell no mark saw (one under a frame, or with nothing moving) whose step
      // moved the counts on: the bar, its chips, the strips and the kinds menu drawn now, as awayDraw asks them in a marked one
      // (flowRowsShow finds nothing due: the step took the changes in already).)
      if (caught && !asked && !this.closed && this.L?.mode === "tree") { const key = { key: this.pk }; this.top?.set_props(key); this.chipsPart?.set_props(key); this.over?.set_props(key); this.kinds?.set_props(key); }
      // ((FIX-2Co2, item 7) The run times' tick started again (a spell no mark saw: the Inspector drawn again with them now).)
      if (!this.closed && this.pic && tcx?.timer) { if (this.runRetime()) this.insp?.set_props({ key: this.pk }); this.runTickSoon(tcx); }
      // ((FIX-2Cy2, item 2; REV-FIX-2Cy's Medium 2, its trial fold2) A file listed the live counts let go (GONE), no row dead
      // (a death's layout comes for one): the map laid out now, as a death's layout, so a busy fold opens (or a group goes) a
      // frame on, not at the next layout a second on. (The files rows list every live file, a folded row's too.))
      if (gone && !this.closed && this.pic && tcx?.timer && this.L?.mode === "tree" && BACK_LAYOUTS.has(this.L)) this.lifeTimer(tcx, 0, true);
      if (this.closed || !due?.size) return;
      this.lifeDraw(due);
    });
  }
  // ((POLISH-2Cf) The flow stepped to now without a frame (as a frame steps it, nothing drawn: what it changed is drawn by its
  // next frame, or by the render going on): what's still on its way at now waits, nothing else. Not in a spell marked under
  // Settings › Show › Busy folders open (rowmove.js unseenTo): BUSY-2Cd steps its flow in the spell's turns and keeps the work
  // of rows shown by a step out of the first renders back (flowRowsShow's warmRows, from a timer); a step here, in the first
  // render, made the rows' render work out their kinds and places (busy2c on his reel, frameless: 6 rows' kinds).)
  flowCatch() {
    const F = this.flow;
    if (!F || this.closed || this.L?.mode !== "tree" || this.list?.rowMove?.unseenTo === Infinity) return false;
    const now = this.flowNow();
    if (!(now > F.now)) return false;
    F.geo(this.flowG(), now);
    F.step(now);
    // ((POLISH-2Cf, the lead's item 6) And what the pane counts by the flow's clock worked out again from that step, before the
    // first frame back draws it: the chips' counts and the ⚠ chip's (counts, alertCount: a change held for a light that came
    // meanwhile let go) and the files Inspector's rows (held back for their light: filesFollow), so the bar, the strips and the
    // Inspector draw them with the rows from that frame (awayDraw asked their parts to draw). They were worked out at the
    // flow's frames alone, outside renders: the first frame back drew the counts held (2ff40135: the write chip 3 for 6, ⚠ 0
    // for 1, the files strip 3 for 7), and before the flow was stepped back until the next take (the gates' docked pane: one
    // or two files short for 1.1-1.2 s after a comet/RAM switch). Cheap (the held changes and the rows held: LiveCounts.shown,
    // filesFollow); the files rows only when some were held.)
    // ((FIX-2Cu, item 2) Those described by drawnAgain, once with its own (backFiles).)
    if (F.took === this.L) {
      this.counts(true); this.alertCount(true);
      if (this.filesHeldBack && this.filesPart && this.treeOn()) this.backFiles = true;
    }
    return true;
  }
  cutSeen(cx) {
    if (this.swap) this.swapCut = stageOut(this) ?? true;
    if (this.cutDue || this.closed) return;
    const c = this.swapCut ? null : this.cutMark();
    if (!this.swapCut && !c.chain && !c.loop && !c.lay) return;
    this.cutDue = true;
    cx?.timer?.after?.(0, cx => { this.cutDue = false; this.cutOff(cx); });
  }
  // ((CRASH4) A cut-off undone (from loopCheck, or a turn after a render saw it): the drawn values back (stageOut); what
  // the job may have left half done made afresh (treeLay's flags; the chips' live counts, counted again whole; the files
  // rows' caches, started afresh, so their rows are made again whole; the tree's
  // carried state marks itself, tree.js busy); the staging chain let go (the relayout it was to take in kept); the loop
  // started again when it was cut off or waits on that chain, asking a whole picture at once (the newest: none of the ones
  // between is worked through); the drawn picture laid out again now, so rows past their Row life go at once. True when
  // there was one.)
  cutOff(cx) {
    if (this.closed) return false;
    const was = stageOut(this) ?? this.swapCut, c = this.cutMark();
    this.swapCut = null;
    if (!was && !c.chain && !c.loop && !c.lay) return false;
    this.cuts = (this.cuts ?? 0) + 1;
    // ((LAYOUT-2C4, the review of LAYOUT-2C3's issue 2) The files rows' caches started afresh after a job that may have changed
    // one in place: a relayout's or a click's turn (their refresh; a chip-off click's third turn takes the no-lens cache
    // back), or a picture taken at once (take(): its stages on the cache itself, in the loop's job; its mark). Cut there, a
    // cache's map holds rows its order doesn't list (files.js quickRows writes them as it goes, the order at its end), which
    // every later way skips (78 of 90 files listed until their entries changed); letting go of its log's marks (lid, lix)
    // isn't enough, as filesRows' full way merges from that map. Its rows are made again whole in the next describe. (A
    // staged picture works on a copy, let go with it; ((CRASH5, REV-CRASH4 finding 5)) a cut in the Book's apply or the
    // answer's reading leaves the caches whole.)
    // ((LAYOUT-2C5, the review of LAYOUT-2C4's issue 1) Now a cache a cut left half-written says so itself (files.js busy:
    // from its quick or delta way's first write to its end, whatever job ran it, one cutMark sees or not), and only a busy
    // one is started afresh here; a whole one is kept. (Started afresh after any of those jobs' cuts, a cache a describe
    // had already made again from scratch (a timer's relayout within LOOP_BACK_MS) had every row made a second time.)
    if (this.filesCache?.busy) this.filesCache = new FilesCache();
    if (this.filesKept?.busy) this.filesKept = null;
    // ((LAYOUT-2C6, the review of LAYOUT-2C5's issue 1) And a whole cache aside holds no layout or picture, as filesLens
    // leaves it (LAYOUT-2C4: nothing reads them before its first use sets them again): a picture taken at once between a
    // chip-off click's first and second turns (its layout without the lens: its files stage took the bare cache aside back
    // and its way wrote that picture's layout and picture into it), cut past its files stage, is put back aside by stageOut
    // as that very object; with the chip clicked on again before the cache was taken back, it held them until the lens went
    // off (about 3 MB on the real scene, as measured). (Its own statement, so a planted bug on the busy line above still
    // parses.)
    if (this.filesKept && (this.filesKept.L || this.filesKept.pic)) Object.assign(this.filesKept, { L: null, pic: null, wL: null });
    this.layWork = 0; this.turnWork = 0; this.taking = 0;
    this.layCopy = false; this.layHalf = null;
    // ((LAYOUT-2C, finding 8) Only a relayout or a click's turn cut (no stage, chain or loop job) ((LAYOUT-2C7) or a take()
    // cut between two stages or in its commit): the drawn picture laid out again and drawn; the loop and a staged job going
    // on are theirs.)
    // ((BUSY-2Cb) The chips' live counts made again whole: the memo that read them let go with them (counts() makes them only
    // for a new picture, visible set or layout, and the next flow step read the old memo's: "cannot read property 'shown'
    // of null" in counts, bz2cb-r3 at 279 s, after a cut task). Both ways below let the live counts go.)
    this.countsFor = null;
    if (!was && !c.chain && !c.loop) { this.liveCounts = null; if (this.pic) { this.refresh({ top: true, map: true, insp: true, hint: true }, cx); this.relaySoon(cx); } return true; }
    this.liveCounts = null;
    const waits = this.looping && this.loopOn === "chain";
    if (this.staging) { this.staging = false; this.stage = null; if (this.relayWant) this.relayWant.by = null; this.chainRun = (this.chainRun ?? 0) + 1; this.stuckStages = (this.stuckStages ?? 0) + 1; }
    this.chainWork = 0; this.chainBack = null;
    this.queued = null;
    if (c.loop || waits || (this.looping && this.loopWork > 0)) {
      // ((SHARE-2C) Not while another view's apply of the space's Book goes on (its job): that one is published as it ends,
      // and the loop started again takes it from the Feed.)
      if (!(this.book.job && this.book.job.by !== this)) { this.book.clear("a job Herdr cut off"); this.changesWhole = true; }
      this.loopAgain(cx);
    } else this.bookUndrawn();
    // (What's drawn worked out again from the drawn fields now (a commit cut after its swap left the files Inspector's
    // rows of the picture before), then the drawn picture laid out again.)
    if (this.pic) { this.refresh({ top: true, map: true, insp: true, hint: true }, cx); this.relaySoon(cx); }
    return true;
  }
  // (B1, PS) The space this copy shows changed (nav.js want(): the layout's the mark, from this copy or another, or
  // RAM; a pane's @'s point): the copy moves to it at once, its place and view for that space coming back and its
  // picture asked afresh; none: the plain grid. The space before's place and view are written as they were left; a
  // pane's closed in the engine when no other view shows it (nav.js letGo). (A pane its ✕ left standing stays as it
  // said. (DOCK-2C) A pane left showing nothing by a close elsewhere: whoever closed that space closed it.)
  // ((DOCK-2C3, the review of DOCK-2C2's issue 2) SAME: the same space again, Herdr's list of spaces changed under it
  // (paneLost: Herdr closed it while this pane showed it: the gone state at once, as a copy that starts with its pick gone,
  // nothing more asked of comet-core, which forgets such a space by itself (serve's close_vanished), its name kept as Herdr
  // last gave it (else as its last picture did); paneBack: listed again after this pane took it for gone: shown afresh):
  // nothing of it is written or let go first.) ((DOCK-2C4, the review of DOCK-2C3's issue 2) The name kept: its last
  // picture's first (comet-core names it as Herdr does now, a rename while shown included), else Herdr's when it came.)
  follow(cx, same = false) {
    if (this.closed) return;
    // ((FIX-2Cz, item 2) The root drew a dropped space's frame blank (render: dropped): drawn again now, as this leaves it.)
    if (this.dropBlank) { this.dropBlank = false; cx?.notify?.(); }
    const id = this.nav.want(), again = same && id !== null && id === (this.space?.id ?? null);
    if (id === (this.space?.id ?? null) && !again) return;
    // ((CAP-2Ch, REV-CAP-2Cg's Low 2) Unless its own close is asked (shutting: its ✕ or Q set done, then asked it): it follows
    // to no space, its picture, layout and place among the space's Feed holders let go at once, as on every other closer's
    // path; kept, they stayed while the pane drew nothing, until Herdr ended the copy (for its life when Herdr never did).)
    if (!id && this.nav.done && this.form === "pane" && !this.shutting()) return;
    const was = this.space, wasName = was && !was.missing ? this.pic?.space?.name || was.name || null : null;
    if (!again) {
      // ((TRACK-2Cb) Not when it goes to no space: its space was closed under it (the layout's ✕, a tab's ✕, RAM's Clear or
      // Close every comet, emptying the panes showing it), and what narrowed it went with that close (nav.js calmPlace):
      // a pick or a search this copy hadn't written yet isn't written back.)
      // ((FIX-2Cx, item 5 (c)) The layout's copy following the mark to another space: what narrowed its view of the space it
      // leaves kept for that space, with the track it drew there (nav.js layoutWent: comet.left, beside the shared place, so a
      // pane closing there meanwhile doesn't lose it); to no space (its Q or ✕, RAM's Clear or Close every comet: a close), every
      // kept track goes (leftClosed).)
      // ((FIX-2Cx5, item 1; the lead's rules: the mark's move is a switch and the layout comes back as he left it; RAM's Clear leaves
      // the space plain) The layout's place written as it was drawn (its saved stamp dropped), as its end at a switch writes it (close),
      // when no comet pane shows that space: a pane's end under the living layout calmed the place (no kept narrowing names a space the
      // layout lives on), the save here was skipped while `saved` matched what the copy last wrote, and the layout back drew plain
      // (FIX-2Cx4's probe a). While a pane shows it the views share one narrowing, the place's last writer's (left as it is: track2c
      // 38f). Nothing written when RAM's Clear calmed the place since this copy took it (nav.js clearedUnder: a Clear the living layout
      // never drew, RAM's next mark landing in the same turn): the Clear wins and its stamp stays. Before, a pick changed since the
      // last write was written over it too.)
      // ((FIX-2Cx5, item 2; the lead's rule: RAM's Clear leaves the space plain, its track included) Nor anything kept for that space in
      // comet.left then: the late follow kept the track it drew there, and with nothing narrowed its record matched the plain place,
      // so no void dropped it and the layout following RAM's next mark back tracked "&3 sleep 10" from before the Clear (FIX-2Cx4's
      // probe b; RAM stamps a place comet never wrote at its Clear since, so the Clear can be told).)
      // ((FIX-2Cx6, item 1; REV-FIX-2Cx4's Lows 1 and 2) Forced only on a bare place (nav.js placeBare: nothing narrows it and no Clear's
      // stamp), the state a pane's end leaves. With his layout in two Herdr windows, each window's copy keeps its own narrowing and the
      // place is written by whichever wrote last: forced at every follow, the copy that followed last wrote its older narrowing over his
      // newer one (the review's probe w2a: window A came back plain), and a plain one written over a Clear's stamp dropped the only trace
      // a window hidden through the Clear could read, so its late follow wrote back what the Clear ended (w2c: "rg" and its track).)
      // ((FIX-2Cx6, item 3; the lead's call: while a comet pane is open on the space every view of it shows the one shared narrowing, the
      // pane's, and nothing a view does as it leaves changes what an open pane shows) Nothing written by the layout while a comet pane
      // shows the space, as at its end at a switch (close): the save above wrote the layout's own narrowing over the pane's when his pick
      // had changed since the copy's last write (the pick alone isn't written at once), and the layout back drew it (track2c 38fmp).
      // (Its own stays kept for that space in comet.left, layoutWent.) (This part's reading of the rule for the follow; the lead's call
      // named ← RAM.) ((FIX-2Cx7, item 4; REV-FIX-2Cx6's Low 5, its trial vpf) A pane's follow too (its @ list, its tab) while another
      // comet pane than its own shows the space it leaves: P1 picking Init wrote its own older narrowing of rift (a pick let go since its
      // last write) over the "sleep" P2 had written, and the layout back drew rg while P2 drew "sleep" (the review's probe pf).
      const cleared = this.form !== "pane" && Boolean(this.space && !this.space.missing && id) && this.nav.clearedUnder();
      if (this.form !== "pane" && this.space && !this.space.missing && id && id !== this.space.id && !cleared) layoutWent(this.space.id, this.nav.place(), this.trackRaw ?? null);
      if (this.form !== "pane" && !id) leftClosed();
      if (this.space && !this.space.missing && id && !cleared && !panesOn(this.space.id, this.form === "pane" ? this.nav.token : null)) { if (this.form !== "pane" && placeBare(this.space.id)) this.nav.saved = null; this.nav.save(); }
      this.canvas.save();
      // ((PS) To no space: its point dropped by whoever closed that space.) ((CAP-2Cb, the lead's call 2) Or by a cap, which
      // closes no space (an old pane alone in its space's only tab, emptied by comet's or RAM's): this copy lets it go,
      // unless comet.open says it's closed already (Q, a tab's ✕, RAM's Clear and Close every comet write comet.open first).
      // ((TRACK-2Ce, REV-TRACK-2Cb's Medium 1) Init so let go (no other view on it, not watched all the time: nav.js
      // mayLetGo) stops the terminals it records too (nav.js macForget, those this copy knows sent at once), as the mark
      // moved off Init does (markSpace): its pick of another space (its @ list, its tab) left them recorded, and Init opened
      // again recording the last one.)
      const open = shared(OPEN)?.spaces, listed = !Array.isArray(open) || open.some(s => s?.id === this.space?.id);
      // ((FIX-2Cn) A pane leaving Init that way ends its view of Init: the terminals no other view of it records stop
      // (macForget with macOthers: those of the layout's view, live or kept through a switch, spared; every one while another
      // pane shows Init), whether or not Init is let go: the layout's kept mark on Init kept every terminal the pane alone
      // recorded. Not for an Init watched all the time, nor once it was let go here already.)
      const offMac = this.form === "pane" && this.space && (id || listed) && isMac(this.space.id) && this.nav.letGone !== this.space.id && !this.nav.noOpen && !macAlways(this);
      if (this.form === "pane" && this.space && (id || listed)) this.nav.letGo(this.space, Boolean(this.always ?? this.pic?.space?.always), cx);
      if (offMac) { const others = macOthers(this.nav.token); if (others !== ALL) { const known = this.macTerms ?? null; cx.spawn(async () => { await macForget(known, OPEN_TIMEOUT, 2, others); }); } }
      // ((CAP-2Cc, REV-CAP-2C's issue 4) Its cap's entry (nav.js LETGO) done with: this copy decided. ((CAP-2Cd, REV-CAP-2Cb's
      // Low 3) Decided above only when it was this space's; one of another space is decided there by the watch's rule first:
      // nav.js letGoOwn.)
      if (this.form === "pane") this.nav.letGoOwn(this.space, cx);
    }
    this.gen++;
    this.looping = false;
    this.wake?.();
    // ((FP) Whole Mac shown again asks again whether this comet-core has it.)
    this.macNo = null;
    const s = this.nav.spaceOf(id);
    this.space = s ? { id: s.id, name: s.name, machine: s.machine ?? null, folder: s.folder, missing: Boolean(s.missing) } : null;
    this.state = !s ? "none" : s.missing ? "gone" : s.machine ? "remote" : "starting";
    this.goneAs = this.state === "gone" ? { id: s.id, name: again && wasName ? shown(String(wasName)) : this.nav.goneName(s.id) } : null;
    if (this.goneAs) this.space.name = this.goneAs.name ?? CLOSED_NAME;
    this.problem = null;
    this.lag = null;
    // ((SHARE-2Ce, REV-SHARE-BUSY issue 2) Its change logs of the space before's shared pictures let go, as close() does: the
    // Health starts again below, and a pane going to another space and back while the layout held a quiet one kept 7 old
    // indexes on its picture (16.3 MiB at 4,000 files), the layout's own log evicted from the 7th round trip.)
    this.logsLeave();
    this.pic = null;
    this.L = null;
    this.seq = null;
    this.run = null;
    // ((COUNTS-2C, REV-MERGE-2M2e's finding 3) The space before's layout let go with its picture: the tree a held layout
    // stood for (treeReal) and the flow's layout, picture and lights (flow.js letGo). Kept, they held the old space's
    // layout until the new space's first take (for good when it sends none: a space gone, missing or none), and that
    // first layout read the old space's lights for the paths nested spaces share.)
    this.treeReal = null;
    this.flow?.letGo();
    // ((MOD-2C2, REV-MOD-2C1 finding 4) The memos with them (alertsMoved), as fail() does.)
    this.alertsMoved();
    // ((CAP-2Cd, REV-MERGE-2M2h's Low 2) And the rest of what the view kept of the space before's pictures (spaceLeft).)
    this.spaceLeft();
    // ((MD) Another space: its own held picture.) ((CRASH4) The space before's series table left.) ((SHARE-2C) Its Feed's
    // holder no more; the new space's Feed joined (its Book's state as it stands).)
    this.bookLeave();
    this.book = this.newBook(this.space?.id ?? null);
    if (!this.feed) this.changesWhole = false;
    this.changesMisfits = 0;
    this.sel = null;
    this.always = null;
    this.marked = null;
    this.hues = new Hues();
    this.nav.reset();
    this.filters.reset();
    this.canvas.reset();
    // ((FIX-2Cx, item 5 (b)) As at its start (nav.js layoutVoid).)
    if (this.space && this.state !== "gone") layoutVoid(this.space.id);
    // ((FIX-2Cx, item 5 (c)) And comet.left's record of it (leftVoid, leftBack), the living layout following the mark back taking
    // its track too when nothing is tracked.)
    if (this.space && this.state !== "gone") { leftVoid(this.space.id); if (this.form !== "pane") leftBack(this.space.id, { tracked: true }); }
    // (Fix 2) The filters first: nav.restore() records the place as kept, the filters' part with it.
    if (this.space && this.state !== "gone") { this.filters.restore(); this.nav.restore(); }
    this.refresh({ top: true, map: true, insp: true, hint: true }, cx);
    this.startLoop(cx);
  }

  // ---------------------------------------------------------------- the engine

  // Now on the pictures' clock: the newest picture's time (`at`) and the time since it came,
  // never going back (the same picture sent again after the engine's 20 s wait may carry
  // its old `at`). The engine's clock, not this one's, so a replayed day reads as it was.
  now() { return this.pic ? this.base + (Date.now() - this.got) : Date.now(); }
  // ((MOD-2C3, REV-MOD-2C2 finding 5) The space's pictures' clock as its views ran it, kept in its late store (main.js LATES:
  // the build's, every view of the space): a view whose first picture is an old one (comet-core stuck: the picture it
  // keeps carries its old `at`) starts from it, not from that `at` (the space switched back to, comet reopened or its layout
  // shown again ran their clock seconds behind, and rows drawn on time and dead were young again in it). None known: none.)
  // ((MOD-2C3b, REV-MOD-2C3 finding 6) At most the computer's clock: a view whose clock ran ahead of it (a picture's `at`
  // ahead of the computer's clock, after a clock set back) handed that to every later view of the space, where a reopened
  // comet drew no new row.)
  spaceNow() { const L = this.book?.late; return Number.isFinite(L?.clockGot) ? Math.min(L.clockBase + (Date.now() - L.clockGot), Date.now()) : -Infinity; }
  spaceClock() { const L = this.book?.late; if (L) { L.clockBase = this.base; L.clockGot = this.got; } }

  async loop(cx, gen = this.gen, run = this.loopRun) {
    // ((CRASH2) Each check its beat (loopCheck): the loop checks after every wait.)
    // ((CRASH4) And its marks (cutMark): at work from each beat to its next wait (loopWork: its run + 1), then what it waits on
    // (loopOn, from idle) and when that wait ended (loopBack, a reaction queued before the loop's own): Herdr's cut-off of
    // one of its jobs leaves loopWork set, or loopBack set with no beat after it, seen within a second.)
    const stale = () => { this.loopAt = Date.now(); const old = this.closed || this.gen !== gen || this.loopRun !== run; if (!old) { this.loopWork = run + 1; this.loopOn = null; this.loopBack = null; } return old; };
    // (Each wait its own token (loopTok): a reaction of a wait the loop has left (an exec under a race a wake ended) says
    // nothing of the wait it's in now.)
    const back = tok => () => { if (this.loopRun === run && this.loopOn !== null && this.loopTok === tok) this.loopBack = Date.now(); };
    const idle = (p, on, tok = (this.loopTokN = (this.loopTokN ?? 0) + 1)) => { if (this.loopRun === run) { this.loopWork = 0; this.loopOn = on; this.loopBack = null; this.loopTok = tok; } const b = back(tok); p.then(b, b); return p; };
    for (;;) {
      if (stale() || this.nav.done) return;
      // ((FP) Whole Mac shown with a comet-core that has none (macLost): asked nothing more.)
      if (isMac(this.space?.id) && this.macNo) return;
      // A pane off screen (another tab shown, the monitor's own layout, the window hidden) asks nothing until
      // it's back, then the current picture at once: not even open (with the engine down, it would be asked every
      // 3 s for nobody).
      // ((F3) Off screen about 25 s: comet-core stops recording the space, unless something else shows it: nav.offScreen.)
      // ((MOD-2C1, REV-MOD-2C finding 6) Its sleep a wake ends, and a hidden window's spell marked (hidSpell), as the
      // layout's below: shown again, a docked pane asks at once (seenAgain), not up to 2 s on.)
      // ((MOD-2C2, the lead's item 8) Its spell marked whatever put it off screen (another tab shown, comet's own layout,
      // the window hidden): shown again by a tab or a layout switch it asks at once too (seenAgain, once it's on screen:
      // Herdr renders the copy then), not up to 2 s on.) ((MOD-2C3, REV-MOD-2C2 finding 1) With a picture or without one (the
      // engine stopped while it was shown, a new copy after a reload): without, it waited out its sleep, up to 2 s.)
      if (this.form === "pane" && !this.nav.onScreen()) {
        this.nav.away = true;
        this.nav.offScreen(this.always ?? this.pic?.space?.always, cx);
        this.hidSpell = true;
        // ((POLISH-2Ce, the lead's call on REV-POLISH-2Cc's issue 3) Behind a zoomed neighbour alone its space is recorded
        // (nav.js zoomAlone): one an earlier spell stopped (another tab shown 25 s), or not opened yet, is opened now, not at
        // the unzoom, and the hint says since when once the pane is seen (its trouble too, as then). Nothing is asked or drawn
        // meanwhile: what comet-core records comes with the first ask back (--after: every place since).)
        // ((MERGE-2M2l, joining POLISH-2Ce's zoom with FIX-2Ch/2Cl's round) Not Init while its round is to run or its close
        // is owed (macPending, Nav macOwe): the round turns off first what comet-core recorded past a view's end, so Init's
        // next view opens nothing before it (the round once the pane is on screen, below, or by a copy that lives on: Nav
        // macLive; then the zoom's opening, at the loop's next turn).)
        if (this.nav.zoomAlone() && this.nav.mayOpen() && !(isMac(this.space?.id) && (macPending() || this.nav.macOwe))) {
          const { a, wait } = await idle(this.nav.open(cx), "ask");
          if (stale() || this.nav.done) return;
          if (this.macGone(a, cx)) return;
          if (wait) { await idle(cx.sleep(wait), "sleep"); if (stale()) return; continue; }
        }
        await idle(Promise.race([cx.sleep(2000), new Promise(r => { this.wake = r; })]), "sleep");
        if (stale()) return;
        this.wake = null;
        continue;
      }
      // ((FIX-2Ch, REV-FIX-2Cc's issue 1; the lead's call) Init while comet.mac's mark for its round is there (a view of it
      // ended, and no copy that lived on has run it yet: Init's next view, or one before the round's time): the round
      // first (macGated: what comet-core lists turned off), so nothing it recorded before that end is opened, asked or
      // drawn here.)
      if (isMac(this.space?.id) && macPending()) {
        const g = this.macGated();
        if (g) {
          const r = await idle(g, "ask");
          if (stale() || this.nav.done) return;
          // ((FIX-2Cl, REV-FIX-2Cj's issue 2) A round of this view's that couldn't finish (no list: serve down, a time-out, a
          // garbled answer; or its close failed), Init not opened here yet: this view owes Init's close (Nav macOwe) and
          // opens nothing now. It says why, waits as a failed open would, and comes back here: the round again while the mark
          // is there, else the close it owes, below. Before, it went on to open Init in the same pass, and with serve
          // answering that open (back by then) it drew the record serve kept since its return, npm's reads after his close.)
          if (r?.how === "failed" && !this.nav.opened) {
            this.nav.macOwe = true;
            const a = r.a?.ok === false ? r.a : { ok: false, code: "garbled", message: `comet-core answered ${r.a?.answer?.kind ?? "nothing"} for ${MAC_NAME}'s list` };
            this.fail(a, cx);
            await idle(cx.sleep(stopWait(a)), "sleep");
            continue;
          }
          if (r?.how === "done" || r?.how === "kept") this.nav.macOwe = false;
        }
      }
      // ((FIX-2Cl, REV-FIX-2Cj's issue 2) The close owed (above) once the mark is gone: another copy's round ended it while this
      // view waited, its offs done but Init left open (it counted this view, a pane on Init, as one showing Init's record:
      // its probe R1). Closed here before this view opens it, when no other view shows Init's record (Nav macUnshown, the
      // layout's kept mark counting for its own copy) and it isn't watched all the time; a close that fails is said and
      // tried again as above.)
      if (isMac(this.space?.id) && this.nav.macOwe && !this.nav.opened && !this.nav.noOpen) {
        if (this.nav.macUnshown() && !(await idle(macAlwaysNow(this), "ask"))) {
          if (stale() || this.nav.done) return;
          const c = await idle(core(["close", "--space", MAC], OPEN_TIMEOUT), "ask");
          if (stale() || this.nav.done) return;
          // (A comet-core with no Init (no_space): nothing to close, the open below says so: macGone.)
          if (!c.ok && !noMac(c, "space")) { this.fail(c, cx); await idle(cx.sleep(stopWait(c)), "sleep"); continue; }
          if (c.ok && c.answer?.kind === "open") this.nav.share(c.answer);
        }
        if (stale() || this.nav.done) return;
        this.nav.macOwe = false;
      }
      // ((FIX-2Cq, REV-FIX-2Cl's Nit 4) The layout's copy come to Init with no round to run (no view of Init ended since: the
      // record it draws is the live views'): its view's record written now, before its first comet-core call on Init, from
      // comet.mac's list (every view's last word, what the picture it draws shows), so a pane on Init that Herdr closes before
      // its first list comes neither closes Init under it (nav.js macHeld counted the layout only once that list came, and
      // Init's map emptied, the review's probe Q5) nor stops what it shows (macOthers). Its first list then writes the record
      // as comet-core gives it (macHold).)
      if (isMac(this.space?.id) && this.form !== "pane" && !macPending() && layoutTerms() === null) { layoutHeld(macTermsShared()); this.macSeeded = true; }
      // (M2) The space's monitor opened first (comet-core open), and again if it was closed while shown here.
      if (this.nav.mayOpen()) {
        const { a, wait } = await idle(this.nav.open(cx), "ask");
        if (stale() || this.nav.done) return;
        if (this.macGone(a, cx)) return;
        if (wait) { this.fail(a, cx); await idle(cx.sleep(wait), "sleep"); continue; }
      }
      if (this.nav.away) {
        this.nav.away = false;
        this.asap = true;
        // ((F3) Stopped while off screen: recorded again from now, the hint line says since when.) ((POLISH-2Ce) From when it was
        // opened again after that: behind a zoomed neighbour that was before this first turn back (openAt).)
        const closed = this.nav.backOnScreen();
        // ((POLISH-2Cf) Opened again at the very time of the close or after it: a zoomed tab shown right as the close went
        // out opens at once now (zoomSeen).)
        if (closed) { const at = Number(this.nav.openAt) >= closed ? this.nav.openAt : Date.now(); this.since = { text: `Recording ${shown(this.space?.name ?? "the space")} again since ${hhmm(at)}: comet stopped while this pane was off screen`, until: Date.now() + SINCE_MS, at: Date.now() }; this.showHint(true); }
      }
      // While the window isn't on screen the space stays open, asked slowly.
      // ((CRASH3, the crash-fix2 review's L2) Checked again after it: a loop restarted meanwhile (loopCheck, after a Mac sleep)
      // would else make one more ask of its own, taking this.wake and this.asap from the new loop.)
      // ((MERGE-2M, the lead's call on SHOW-M8's question) Its sleep a wake ends: the first render after a hidden spell
      // (hidSpell) asks at once (askNow: --wait 0, the call waiting left aside), so a view shown again draws comet-core's
      // seconds within an answer, not the hidden spell's for the sleep and a tick (up to 2.5 s; or, when the lag came back
      // to the seconds drawn before it hid, until the waiting call ran out).)
      // ((MERGE-2M2c2, HARNESS-6C §2) Or frameless: a draw asked for FRAMELESS_MS ago and none since, while Herdr calls the
      // window visible (a screen that's off on Linux: comet kept staging ~66 pictures a minute nobody saw); the first render
      // ends it as a hidden window's first frame does (seenAgain).)
      if (this.pic && (hostWindow()?.visible === false || this.frameless())) { this.hidSpell = true; await idle(Promise.race([cx.sleep(2000), new Promise(r => { this.wake = r; })]), "sleep"); if (stale()) return; this.wake = null; }
      // ((S2A) The pace: after a picture the next ask waits until PACE_MS after its answer (PACE_SAFE_MS at the safety
      // limit's step 1), so while pictures keep coming they're taken at most once a pace; after a quiet spell the ask is out
      // already, so a lone touch shows with no wait. Nothing is lost: --after brings the places since, the flow replays
      // them in their own rhythm. A wake (another space, the folders to unfold) asks at once.)
      const pace = this.paceLeft();
      if (pace > 0) {
        // ((MD) The pace's wait used for the held digest's warm-up first, a chunk a turn.)
        if (!this.book.warm(CHANGES_WARM)) { await idle(cx.sleep(STAGE_GAP_MS), "sleep"); if (stale()) return; continue; }
        let woke = false;
        await idle(Promise.race([cx.sleep(pace), new Promise(r => { this.wake = () => { woke = true; r(); }; })]), "sleep");
        if (stale()) return;
        this.wake = null;
        if (woke) this.paceOn = false;
        continue;
      }
      // ((MD) A picture taken in while a staged job went on waits for it (queued): asked after once it's drawn, so the Book's
      // picture is the one the copy names (else a whole picture would be asked).)
      if (this.changesWait(cx)) { await idle(cx.sleep(CHANGES_WAIT_MS), "sleep"); continue; }
      // ((SHOW-M8) New badge seconds on their way to the screen (an answer just taken): asked once the bar has drawn them, a
      // frame or two (LAG_DRAW_WAITS), so --lag-drawn says them and comet-core doesn't answer again for them; while the
      // window is hidden nothing draws: asked with what was drawn.) ((MERGE-2M) Each frame's wait is a wait to the cut watch
      // (idle), as the loop's other sleeps.)
      for (let i = 0; i < LAG_DRAW_WAITS && this.lagDue() && hostWindow()?.visible !== false; i++) { await idle(cx.sleep(FRAME_MS), "sleep"); if (stale()) return; }
      // ((SHARE-2C) The space's Feed holds a picture this view hasn't taken (another view's answer, or one handed before this
      // view joined: a pane docked beside the layout has the layout's picture at once, no whole picture of its own): taken
      // now, nothing asked. Its --unfold folders the asker's (this view's too once it has taken the same pictures).)
      const F = this.feed;
      let a, way, unfolds, args = null, mine = null, pub = false, answered = 0;
      if (F?.pic && F.n !== this.feedN) {
        this.feedN = F.n; way = this.changesWay(); unfolds = F.meta?.unfolds ?? this.nav.unfolds();
        this.feedTakes = (this.feedTakes ?? 0) + 1;
        a = { ok: true, answer: F.pic, fed: true };
        // ((SHARE-2C) comet-core's settings read as when the copy first asks (below).)
        if (!this.settingsRead) { this.settingsRead = true; cx.spawn(async cx => this.readSettings(cx)); }
      } else {
      way = this.changesWay(); args = ["next", "--space", this.space.id];
      // ((MD) The held picture's digest worked out a little a turn before changes are asked against it (a whole picture's
      // is ~27 ms at once in Herdr's engine; the first changes answer would pay it in one turn): a chunk, then the loop's
      // checks again.)
      if (way === "changes" && !this.book.warm(CHANGES_WARM)) { await idle(cx.sleep(STAGE_GAP_MS), "sleep"); if (stale()) return; continue; }
      // ((FXJ) Every call names the picture the copy has (--after), the one asking for the current picture at once too,
      // with no wait: the places since that picture come with it (comet-core picture.rs since: without --after, only
      // the newest picture's), so travelling comets lose none of what happened between.)
      // ((MD) But a whole picture asked for the Book (way "whole": none held, or it let go): no --after, as the contract says.)
      // ((SPEED-3, VR-PC2) The picture named is the Book's while it's being taken in stages (afterOf).)
      const named = this.afterOf();
      // ((CRASH5, REV-CRASH4 finding 3) Whether the picture named is the Book's: a misfit of changes asked after another
      // (our naming) doesn't count toward the stop; one against the Book's own picture (the engine's) does.)
      this.namedBook = named.seq !== null && Boolean(this.book?.holds) && named.seq === this.book.seq;
      if (named.seq !== null && way !== "whole") args.push("--after", String(named.seq));
      // ((M3, E6's run id) And its run, when its engine gives one (E6 on; an engine before it refuses --run): an engine
      // started again (or a record begun again) answers another run's --after at once, as if none was given.)
      if (named.seq !== null && named.run !== null && way !== "whole") args.push("--run", String(named.run));
      // ((CRASH5) A copy that draws nothing (its picture let go: the engine stopped, or not drawn yet) whose Book holds one
      // asks after the Book's picture with no wait, as it asked the current picture before bb7a077 named the Book's (with
      // the drawn seq gone, no --after: answered at once); else the engine waits for something newer (r2fe.mjs: the
      // engine back, nothing drawn for its 20 s).)
      const blank = this.seq === null && named.seq !== null && way !== "whole";
      const waits = (this.asap && this.seq !== null) || blank ? 0 : Date.now() < this.quickUntil ? QUICK_WAIT : WAIT;
      args.push("--wait", String(waits));
      this.asap = false;
      unfolds = this.nav.unfolds();
      for (const p of unfolds) args.push("--unfold", p);
      // ((MD) What changed since the picture held, or a whole picture whose entries carry v (the Book's start).) ((SHOW-M8,
      // changes-protocol.md's last section) With the badge's seconds the bar drew last (0: none): comet-core answers a
      // waiting call as soon as its lag_s differs from them.)
      if (way) args.push("--changes", "--lag-drawn", String(this.lagDrawn ?? 0));
      // ((MOD-2C1, REV-MOD-2C finding 7) Not to an engine that refused it (one from before ENG-LAG4): --changes asked all
      // the same (ENG-LAG4 §6), the badge then moving with pictures only.)
      if (way && this.noLagDrawn) args.splice(args.indexOf("--lag-drawn"), 2);
      // ((SHARE-2C) Another view of the space waits on an ask with these words (all but --wait: the same picture named, the
      // same folders, the same badge seconds) that answers no later than this one would: waited on as data, on this view's
      // own sleep and wake (feedRun wakes it, in this copy, once that answer's picture is the Feed's or the ask is given
      // up), then from the top, where the Feed's picture is taken. Else this view's own ask, which others may wait on.)
      const key = F ? JSON.stringify(args.filter((x, i) => x !== "--wait" && args[i - 1] !== "--wait")) : null;
      const J = F ? feedJoinable(F, key, this, waits) : null;
      if (J) {
        if (!this.settingsRead) { this.settingsRead = true; cx.spawn(async cx => this.readSettings(cx)); }
        J.waiters.add(this);
        this.feedWaits = true; this.feedJoins = (this.feedJoins ?? 0) + 1;
        await idle(Promise.race([cx.sleep(Math.max(STAGE_GAP_MS, Math.min(FEED_POLL_MS, J.at + J.wait * 1000 + JOIN_SLACK_MS - Date.now()))), new Promise(r => { this.wake = r; })]), "ask");
        this.feedWaits = false; J.waiters.delete(this);
        if (stale()) return;
        this.wake = null;
        continue;
      }
      // The call waits up to 20 s for something new; a change of the folders to unfold doesn't wait
      // for it (its answer, made for the folders before, is left aside: undefined here).
      // ((CRASH4) Its exec's end marked at once (core's BACK, the token of the wait below): a cut-off of the answer's
      // reading is seen too.)
      // ((MEM-2C3c) Not read once this copy closed: its ask is given up then (feedLeave), and Herdr cuts a closing copy's
      // script 250 ms after its close began (engine.js core's LIVE).)
      const tok = this.loopTokN = (this.loopTokN ?? 0) + 1;
      const call = core(args, NEXT_TIMEOUT, back(tok), () => !this.closed);
      mine = F ? feedAsk(F, key, this, waits) : null;
      this.askAt = Date.now();
      this.asks++;
      // (comet-core's settings, read once the copy first asks comet-core for a picture, and again as they change:
      // render watches comet.settings.at; never for a space comet doesn't watch from here.) ((SHARE-2C) Or first takes its
      // space's picture from its Feed, or waits on another view's ask: above.)
      if (!this.settingsRead) { this.settingsRead = true; cx.spawn(async cx => this.readSettings(cx)); }
      call.then(() => { this.asks--; }, () => { this.asks--; });
      // ((SHARE-2C) Woken too, in this copy, by another view's answer published meanwhile (the Book moved on: this one's
      // would no longer fit it), and the Feed's picture taken then.)
      this.feedWaits = Boolean(F);
      a = await idle(Promise.race([call, new Promise(r => { this.wake = r; })]), "ask", tok);
      this.feedWaits = false;
      }
      // ((SHARE-2C) This view's ask, unless its answer's picture is published below: given up, the views waiting on it woken
      // (in their copies) to ask themselves. (A finally: a continue or a return on the way gives it up too.))
      try {
      if (stale()) return;
      this.wake = null;
      if (a === undefined) continue;
      // ((RENDERCUT-2C) The answer's pump took a collection (engine.js core: gc): its apply in the next turn, not in the one
      // the collection and the parse had (a whole picture's Book is up to ~200 ms more).)
      if (a.gc) { await idle(cx.sleep(STAGE_GAP_MS), "sleep"); if (stale()) return; }
      // ((MD) An engine from before E10 refuses --changes (bad_args, its words naming it): asked as before from now on (until a
      // picture of another run: an engine started again may know it), again at once.)
      // ((MOD-2C1) An engine with no runs (noRun: it refused --run) RUNLESS: with null, changesWay took the next picture's run
      // for the refusing engine's, and after a rollback to one before E6 and a reinstall every answer stayed whole.)
      // ((MOD-2C1, REV-MOD-2C finding 7) A refusal naming --lag-drawn is of that option alone: it goes, --changes stays, and
      // the call goes again at once (refusesChanges took it for one of --changes: whole pictures for the run).)
      if (!a.ok && a.code === "bad_args" && args.includes("--lag-drawn") && /--lag-drawn/.test(String(a.message ?? ""))) { this.noLagDrawn = true; this.noLagDrawnRun = this.run; this.asap = true; continue; }
      if (!a.ok && a.code === "bad_args" && way && refusesChanges(a.message)) { this.noChanges = true; this.noChangesRun = this.run ?? (this.noRun ? RUNLESS : null); this.noChangesUntil = null; this.changesNote("refused", a.message); this.asap = true; continue; }
      // ((FP, the lead) An engine from before E6 refuses --run (a rollback to the older comet-core while comet is open): the
      // run let go and asked again at once without it, the picture kept (it answers as engines before E6 did).)
      // ((CRASH5) Marked (noRun): afterOf names no run then, while the copy has none from that engine's pictures.)
      if (!a.ok && a.code === "bad_args" && args.includes("--run")) { this.run = null; this.noRun = true; this.asap = true; continue; }
      if (!a.ok && a.code === "bad_args" && unfolds.length) {
        // A comet-core built before `next --unfold`: the folders it folds stay folded.
        this.nav.noUnfold = true;
        this.nav.deep.clear();
        this.say("This comet-core can't open the folders it folds (it doesn't know next --unfold): they stay folded", cx);
        continue;
      }
      // ((S2A) The pace runs from a picture's answer: the next ask waits until PACE_MS after it (when it cost PACE_WORK_MS
      // or more: set once it's taken), so pictures are taken at most once a pace while they keep coming, and the ask is out
      // again when a quiet spell ends; any other answer asks at once.)
      answered = Date.now();
      this.paceOn = false;
      // ((MD) A changes answer applied to the Book's picture (the whole picture handed on, with its delta); one that doesn't
      // check out lets the Book go and a whole picture is asked at once, why logged (nothing on screen). A whole picture
      // asked with --changes is the Book's from now on.)
      // (Every picture goes through the Book: a whole one is placed in its order (the E10 review's finding 5: the same order
      // whether a picture comes whole or as changes).) ((SHARE-2C) A picture taken from the Feed is the Book's already.)
      if (a.ok && !a.fed) {
        // ((SHARE-2C) An answer that no longer fits the space's Book: another view's answer moved it on (changes after an
        // older picture than the Book's, a whole picture older than its own), or another view's apply goes on: dropped,
        // not applied (that would be a misfit, a whole picture asked for every view); the Feed's picture is taken from the
        // top (after that apply is published: a wait to it, woken in this copy).)
        const fit = F ? this.feedFits(a.answer, unfoldKey(unfolds)) : "ok";
        if (fit !== "ok") this.feedDrops = (this.feedDrops ?? 0) + 1;
        if (fit === "moved") { this.asap = true; continue; }
        if (fit === "busy") { this.feedBusies = (this.feedBusies ?? 0) + 1; const until = Date.now() + FEED_BUSY_MS; this.feedWaits = true; while (this.book?.job && this.book.job.by !== this && Date.now() < until && this.feed?.n === this.feedN) { await idle(Promise.race([cx.sleep(FEED_POLL_MS), new Promise(r => { this.wake = r; })]), "sleep"); if (stale()) { this.feedWaits = false; return; } this.wake = null; } this.feedWaits = false; this.asap = true; continue; }
        // ((CRASH2's place for SHOW-M2's apply in slices; MERGE-2M) A big answer's apply goes on a slice a turn (changesTake):
        // the next slice after `await idle(cx.sleep(STAGE_GAP_MS), "sleep"); if (stale()) ...` until changesTake hands the
        // whole picture. stale() beats (loopCheck), so a loop that's slicing is never taken for one cut off; a cut mid-slice
        // leaves loopWork set (cutMark), and cutOff lets the Book go (a whole picture asked), which covers a half-applied
        // Book. Stale between two slices: the job let go, the loop ends.)
        let pic = await this.changesTake(a.answer, unfoldKey(unfolds), way, async () => { await idle(cx.sleep(STAGE_GAP_MS), "sleep"); return !stale(); });
        if (pic === undefined) return;
        if (pic === null) { this.asap = true; continue; }
        a.answer = pic;
        // ((SHARE-2C) The space's picture from now: its Feed's (numbered), every other view waiting woken in its own copy.)
        // ((CAP-2Cd, MERGE-2M2h's what's left 3) The same picture again: the Feed keeps the object its views drew (feedKeep).)
        if (F && pic?.kind === "picture") {
          const kept = this.feedKeep(F, pic, unfolds);
          if (kept) a.answer = kept.pic;
          this.feedN = feedPublish(F, kept?.pic ?? pic, { unfolds, read: Number.isFinite(a.ms) ? a.ms : 0, wall: Number.isFinite(a.wall) ? a.wall : 0 }, this, kept?.lag ?? null); pub = true; feedAskEnd(F, mine);
        }
        // ((MEM-2C3b, MEM-2C3's node leftover) Let go once handed on (a.answer has it): a block's const stays in the loop's
        // frame (in QuickJS as in V8) until that block runs again, and a view that from here waits on the other view's asks,
        // or takes the Feed's pictures as they're published, never runs it again. Its frame kept the last picture it
        // applied, with that picture's change logs (treevis.js LOGS: an index's records): ~7.5 MB on the old path in node
        // (gl.mjs, his reel), a picture no view draws.)
        pic = null;
      }
      } finally { if (mine && !pub) feedAskDrop(F, mine, this); }
      if (a.ok && a.answer.kind === "picture") {
        try {
          this.askedFor.set(a.answer, JSON.stringify(unfolds));
          // ((R2F-d) Reading the answer counts on the safety limit's clock with the picture's own work: take() adds it.)
          this.parseMs = Number.isFinite(a.ms) ? a.ms : 0;
          this.parseWall = Number.isFinite(a.wall) ? a.wall : 0;
          // ((S2A) Its work in stages, each on its own turn (takeStaged): the loop asks again once it's drawn.)
          // ((MOD-2C6) A new picture's draw asked for at its commit (stageCommit), no longer here once the chain returns.)
          // ((SHARE-2C) Marked taken from the Feed for takeStaged's rule, for that call alone.)
          this.fedTake = Boolean(a.fed);
          this.takeSeq = null;
          const took = this.takeStaged(a.answer, cx);
          this.fedTake = false;
          await idle(took, "chain");
          if (stale()) return;
          this.paceFrom = answered;
          this.paceOn = (this.workWas ?? 0) >= PACE_WORK_MS;
          continue;
        } catch (err) {
          // A picture comet can't draw: the one it has stays, and the loop asks after the bad one. ((CRASH2, the review's L7)
          // A thrown null says out of memory here too (asError).)
          const why = shown(asError(err).message);
          // ((FIX-2Cw7, item 5; REV-FIX-2Cw6's Nit) The picture whose work threw by its seq (takeSeq: a newer one the chain took
          // from the queue, or a relayout's of the one drawn), else the answer's; asked after, never before the seq asked after
          // already in that run. Before, the answer's seq always: a relayout's throw after the chain drew a newer queued picture
          // sent the seq back to the answer's.)
          const bad = Number.isFinite(this.takeSeq) ? this.takeSeq : Number(a.answer.seq);
          this.takeSeq = null;
          if (Number.isFinite(bad) && (this.run !== runOf(a.answer) || !(this.seq >= bad))) { this.seq = bad; this.run = runOf(a.answer); }
          // ((FIX-2Cw6, item 3; REV-FIX-2Cw5's Low) Not when the picture drawn is that one or newer (a throw after its commit, a
          // later job's): no "the one before it" over it, no wait; the throw to Herdr's log. ((FIX-2Cw7, item 5) By seq, not the
          // object: the drawn picture a newer one queued meanwhile, it said the one before it over that; a queued picture's own
          // throw, the answer drawn, it said nothing.)
          if (this.pic && runOf(this.pic) === runOf(a.answer) && Number(this.pic.seq) >= bad) { if (typeof cx?.timer?.after === "function") cx.timer.after(0, () => { throw err; }); this.paceFrom = answered; continue; }
          this.fail({ code: "undrawable", message: why }, cx);
          if (this.pic) { const P = this.pic; this.say(`comet couldn't draw comet-core's newest picture (${why}): this is the one before it`, cx, () => this.pic === P); }
          await idle(cx.sleep(3000), "sleep");
          continue;
        }
      }
      // The engine says the space is on another machine (its watcher can't see it): asked no more.
      if (!a.ok && a.code === "other_machine") { this.fail({ ...a, code: "remote" }, cx); return; }
      // ((FP) Whole Mac's next answered no_space: this comet-core has none (an engine from before it): said, asked no more.)
      if (this.macGone(a, cx)) return;
      // ((DOCK-2C3, the review of DOCK-2C2's issue 2) A pane's no_space for a space Herdr no longer lists (Herdr closed it):
      // the gone state, asked no more (not "a space made just now", asked again every 3 s).)
      if (!a.ok && a.code === "no_space" && this.paneLost()) { this.follow(cx, true); return; }
      this.fail(a.ok ? { code: "garbled", message: `comet-core answered ${a.answer.kind}` } : a, cx);
      // (Not ready yet, the space's folder still being listed: comet-core answers that after its wait, so soon again.)
      await idle(cx.sleep(a.code === "missing" ? 10000 : a.code === "io" ? 1000 : 3000), "sleep");
    }
  }
  // ((MD, changes-protocol.md) How the loop asks: "changes" (--changes with the call as before: comet-core answers what
  // changed since the picture the copy names when it built that one, else the whole picture, its entries with v: the Book's
  // start), "whole" (once, after changes that didn't check out: a whole picture, no --after, as the contract says), null
  // (as before: this comet-core refuses --changes; tried again once a picture of another run comes).)
  changesWay() {
    // ((CRASH4) A stop for misfits ends after its pause (an engine that refuses or ignores --changes stays as it was).)
    if (this.noChanges && this.noChangesUntil != null && Date.now() >= this.noChangesUntil) { this.noChanges = false; this.noChangesUntil = null; }
    if (this.noChanges && this.noChangesRun === null) this.noChangesRun = this.run;
    if (this.noChanges && this.run !== null && this.run !== this.noChangesRun) this.noChanges = false;
    if (this.noChanges) return null;
    return this.changesWhole ? "whole" : "changes";
  }
  // ((SPEED-3, VR-PC2's re-asks) The picture a call names ({seq, run}): the copy's (this.seq, moved at a commit), but the
  // Book's while the Book's picture is the one being taken in stages (this.stage: a relayout's staged job had it wait in
  // `queued`, then took it): named by the drawn seq, the changes answer would be against a picture the Book has moved past
  // (a misfit: a whole picture asked again, 550-730 KB). Its places come with it when it commits (the answer's places are
  // those since the picture named). A picture taken outside the loop (takeSoon) isn't the Book's: the copy's seq then.)
  // ((CRASH4, GATE-C3's run 1) The Book's whenever it holds one: changes are applied to the Book's picture, whichever is
  // drawn. Named by the drawn seq once the Book had moved past the staged picture (a newer one queued during a long stage),
  // every answer misfit ("changes after 1911, the picture held is 1917"), and three of them stopped --changes for good: 848
  // whole pictures to the run's end. The places since the drawn picture come with the queued one's answer.)
  // ((CRASH5) No run named after an engine from before E6 refused --run (noRun), while the copy has none from its pictures:
  // bb7a077 named the Book's run all the same, so every ask was refused and asked again at once with --run (fp.mjs,
  // merge-final.mjs). A copy whose picture was let go (fail: this.run null too) still names the Book's run: an engine
  // started again answers another run's --after at once, where an --after with no run would wait for that old seq.)
  afterOf() {
    const B = this.book;
    if (!this.noChanges && B?.holds && B.seq !== null) return { seq: B.seq, run: this.noRun && this.run === null ? null : runOf({ run: B.run }) };
    return { seq: this.seq, run: this.run };
  }
  // ((MD) Whether the loop waits a moment before it asks: the Book holds a newer picture than the copy names (this.seq), one
  // taken in while a staged job went on (queued), drawn in a few turns; at most CHANGES_WAITS times running.)
  changesWait() {
    const B = this.book;
    if (this.noChanges || !B.holds || this.seq === B.seq || !this.staging || Number(this.queued?.pic?.seq) !== B.seq) { this.changesWaits = 0; return false; }
    this.changesWaits = (this.changesWaits ?? 0) + 1;
    return this.changesWaits <= CHANGES_WAITS;
  }
  // ((MD) Answer A of a call asked with the --unfold folders KEY (changes.js unfoldKey) and WAY (changesWay): the picture to
  // take (a changes answer applied to the Book's picture: the whole one with its delta; a whole picture placed in the
  // Book's order, its from now on), or null: the changes didn't check out (the Book let go, why logged): a whole picture
  // is asked at once; CHANGES_MISFITS running (a digest worked out wrong would double every call and show nothing): asked
  // as before, on whole pictures (until a picture of another run).) ((MERGE-2M: SHOW-M2's apply in slices, at CRASH2's
  // place in the loop) A changes answer applied a slice at a time (changes.js Book.applyJob: about APPLY_SLICE_MS of work
  // a slice), SLICE() awaited between two (the loop's wait, which the cut watch counts, then its beat): false once the
  // loop is stale, and then undefined is answered and the job let go (the Book's next picture asked whole when it's still
  // the copy's Book). Without SLICE, all at once.)
  async changesTake(a, key, way, slice = null) {
    const B = this.book;
    this.changesWhole = false;
    lateCaught(a);
    if (a?.kind === "changes") {
      let pic = null;
      if (way) {
        const job = B.applyJob(a, key);
        // ((SHARE-2C) Its view: a Book shared by the space's views is let go only by the view whose apply it is.)
        job.by = this;
        // ((RENDERCUT-2C) The pump before each slice's turn (pump.js).)
        while ((pump("apply"), pic = job.run(slice ? undefined : Infinity)) === undefined) {
          if (await slice()) continue;
          if (B.job === job) { B.clear("its loop stood down mid-apply"); if (B === this.book) this.changesWhole = true; }
          return undefined;
        }
      }
      if (pic === null) {
        if (!way) B.clear("changes it didn't ask for");
        this.changesWhole = true;
        // ((SPEED-3, the lead) Changes against the picture of other --unfold folders (a folder opened or closed in a quiet
        // stretch: the engine built that list's picture at the same seq) ask a whole picture as any misfit, but don't count
        // toward CHANGES_MISFITS: three folder toggles would stop --changes for the whole run. A digest, run or seq that
        // doesn't check out counts as before (a digest worked out wrong would double every call).)
        // ((CRASH4) Nor do changes asked after another picture than the Book's (our naming, not the engine's digest).)
        // ((CRASH5, REV-CRASH4 finding 3) Only when the picture named at the ask wasn't the Book's: since afterOf names the
        // Book's whenever it holds one, a seq or run misfit then is the engine answering against another picture, which
        // would double every call with no pause.)
        if (B.why !== UNFOLD_MISFIT && !(/^changes (after|of run) /.test(String(B.why ?? "")) && this.namedBook === false)) this.changesMisfits = (this.changesMisfits ?? 0) + 1;
        this.changesNote("misfit", B.why);
        // ((CRASH4) Stopped for CHANGES_PAUSE_MS, not for good: tried again then (a digest worked out wrong stops it again
        // after CHANGES_MISFITS more).)
        if (this.changesMisfits >= CHANGES_MISFITS) { this.noChanges = true; this.noChangesRun = this.run; this.noChangesUntil = Date.now() + CHANGES_PAUSE_MS; this.changesMisfits = 0; this.changesNote("stopped", `${CHANGES_MISFITS} changes running didn't check out: asked as before for ${CHANGES_PAUSE_MS / 1000} s`); }
        return null;
      }
      this.changesMisfits = 0;
      this.changesN.changes++;
      lateUsed(B);
      return pic;
    }
    if (a?.kind === "picture") {
      // ((RENDERCUT-2C) Its pump, and when that took a collection the Book's take in the next turn (the slices' gap).)
      if (pump("whole") >= PUMP_GC_MS && slice && !(await slice())) return undefined;
      const pic = B.whole(a, key);
      this.changesN.whole++;
      lateUsed(B);
      // (A comet-core whose next takes --changes but answers no v (it ignores it): asked as before.)
      if (way && B.F !== null && !B.holds) { this.noChanges = true; this.noChangesRun = this.run; this.noChangesUntil = null; this.changesNote("ignored", "a whole picture without v"); }
      return pic;
    }
    return a;
  }
  // ((MD) Why a whole picture was asked instead (KIND: refused, ignored, misfit), kept in memory for the probes and checks,
  // never on screen (the contract: the fall back is quiet).)
  changesNote(kind, why) {
    this.changesN[kind] = (this.changesN[kind] ?? 0) + 1;
    this.changesLog.push({ at: Date.now(), kind, why: String(why ?? "") });
    if (this.changesLog.length > CHANGES_LOG) this.changesLog.shift();
  }
  // ((SHOW-M4, the review of SHOW-M2's finding 6) Space ID's late copies (changes.js lateStore), kept across its Books: a
  // switch away and back while comet-core is behind keeps each late row's arrival (the copies of the space left are let
  // go: lateRest keeps each path's arrival and the copies are made again); LATE_SPACES spaces' kept at most.)
  // ((SHOW-M4) Space ID's held picture (changes.js Book): its late copies kept from its Book before (lateOf), the late
  // threshold from Row life (changes.js lateMsOf).)
  // ((CRASH4) Its space ID too: the series tables' key (changes.js SHARE).)
  // ((ROWLIFE-2C2, the review's finding D) And Row life's rule (its floor and changes): a touch at or below the floor new in
  // a picture is late by the threshold of the Row life it was made under.)
  // ((MOD-2C3, REV-ROWLIFE2 finding 3) Its changes read only when the Book asks for them (its steps: the floor's way, right
  // after a change), at most once a hand, and parsed once a list (stepsNow): every hand read and copied the whole list.)
  // ((SHARE-2C) Space ID's one Book, in its Feed (feed.js), shared by every view of the space: this view among its holders
  // (the Feed made, with a Book whose Row life and rule are read from the shared values alone, when the space has none:
  // no view is kept by it, so a closed first holder isn't held). Whole Mac and no space: a Book of the view's own, as
  // before (Whole Mac's picture gets this view's stopped terminals' processes ended: macSeen).)
  newBook(id) {
    const L = this.lateOf(id);
    if (id != null && FEED_ON.on && !isMac(id)) {
      const F = feedJoin(id, this, () => new Book(L, feedLife, id, feedRule()));
      this.feed = F; this.feedN = null;
      return F.book;
    }
    this.feed = null; this.feedN = null;
    return new Book(L, () => this.histLife() * 1000, id ?? null, () => { const n = Date.now(), me = this; let st; return { rowlife: this.histLife(), floor: floorFor(shared(FLOOR_KEY), n), get steps() { return st ??= me.stepsNow(n); } }; });
  }
  // ((SHARE-2C) This view's Book let go: its Feed's holder no more (the Feed, its Book's series table with it, goes with its
  // last holder: feed.js feedLeave); a Book of its own leaves its series table, as before.)
  bookLeave() { if (this.feed) { feedLeave(this.feed, this); this.feed = null; } else this.book?.leave(); }
  // ((SHARE-2Cd) Its change logs of the space's shared pictures let go (close(), and since SHARE-2Ce, REV-SHARE-BUSY issue 2,
  // follow(), whose filters.reset() starts the Health again): each holds this view's visible-set index's records, which
  // those pictures (the other views' too) would keep until the space's next one, and past LOGS_MOST a view's live log goes
  // (treevis.js). The pictures its index took that the space's views still hold: each view's of the Feed (this one's among
  // them; a pane off screen keeps an older one for its whole spell) and the one its index took last (a staged picture no
  // view has drawn yet; the Feed's newest is that one, or one the index never took). Without a Feed its pictures are its
  // own and go with it.)
  logsLeave() {
    const H = this.filters?.health, pics = new Set([H?.pic]);
    for (const h of this.feed?.holders ?? []) pics.add(h.pic);
    for (const p of pics) logLeave(p, H);
  }
  // ((SHARE-2C) Whether a whole picture is asked next: the space's Book's state (its Feed's), else this view's.)
  get changesWhole() { return this.feed ? this.feed.whole === true : this.ownWhole === true; }
  set changesWhole(v) { if (this.feed) this.feed.whole = Boolean(v); else this.ownWhole = Boolean(v); }
  // ((MOD-2C3, REV-ROWLIFE2 finding 3) Row life's changes as a reader at NOW takes them (rowlife.js stepsOf), parsed once a
  // list: the shared value as read is a new copy every time, so it's known again by its length and its first and last
  // change (changes are only added at the end and let go from the front: the same ends, the same list); a list that had
  // one from the future, or whose newest is from the future now (a clock set back), is parsed again.)
  stepsNow(now) { return stepsIn(this, now); }
  lateOf(id) {
    // ((MOD-2C3) The build's stores (LATES), not this copy's.)
    const M = LATES;
    if (this.book) lateRest(this.book.late);
    if (id == null) return lateStore();
    let L = M.get(id);
    if (L) M.delete(id); else L = lateStore();
    M.set(id, L);
    // ((MOD-2C3b, REV-MOD-2C3 finding 5) Past LATE_SPACES the oldest let go, but never a store a live view's Book holds: a
    // new view of its space got an empty one beside it (no seen, no clock: dead rows back).)
    if (M.size > LATE_SPACES) { const held = lateHeld(); for (const [k, S] of M) { if (M.size <= LATE_SPACES) break; if (S !== L && !held.has(S)) M.delete(k); } }
    // ((MOD-2C3c, REV-MOD-2C3b finding 4) Every store no other live view holds (the one this view leaves among them) keeps
    // LEFT_MOST pairs of seen (changes.js lateQuiet) ((MOD-2C3d, REV-MOD-2C3c finding 1) or its window's, the touches
    // within 2 s of its newest, when more: a store left in the middle of a flood, SEEN_MOST at most). So the build's
    // stores hold at most H x (SEEN_MOST + a hand's adds) + (LATE_SPACES - H) x LEFT_MOST pairs, H the stores live views
    // hold (a held store's last hand's adds wait to be put in at its next: a picture's touches and its processes'
    // places) (one view: 45,056); up to LATE_SPACES x SEEN_MOST (8 x 16,384 = 131,072) when every rested store was left
    // in the middle of a flood, each keeping its window ((MOD-2C3e, REV-MOD-2C3d finding 3) until an answer shows
    // comet-core caught up past it: lateCaught then lets the flood's pairs go); past LATE_SPACES only while more spaces
    // are held (a view holds its store from its Book's making to its close()). Measured (node 22, MOD-2C3e's probe r5c:
    // eight rested stores, each left right after a flood): after 10,000 files in 2 s 24.6 MB of node heap (the review's
    // r5 with MOD-2C3c's trim, LEFT_MOST each: 8.3), after 20,000 (SEEN_MOST each) 37.6 MB (287 bytes a pair; about 25 MB
    // in QuickJS terms, the review's estimate of ~190-220 bytes a pair); caught up past them, 0.4 and 0.0 MB.)
    const others = lateHeld(this);
    for (const S of M.values()) if (S !== L && !others.has(S)) lateQuiet(S);
    return L;
  }
  // The engine's picture: always the newest it has (an engine started again
  // counts from 1: its pictures are taken all the same, and asked after).
  // Laid out before anything changes, so one that can't be drawn changes nothing.
  // ((S2A) Its work is in stages (stage.js STAGES: the visible set, the tree, the history, the files Inspector's rows, the
  // chips' counts), then the commit (the flow's cables and ripples, the swap the next render draws). take() runs them in
  // one go; the loop's takeStaged runs each on its own turn of Herdr's event loop. Either way each stage works on the
  // staged picture's own fields (stageIn) and nothing renders read changes before the commit.)
  take(pic, cx) {
    const St = this.stageBegin(pic, cx);
    if (!St) return;
    // ((CRASH5, REV-CRASH4 finding 5) At work on the drawn fields' own files cache till its commit.)
    // ((LAYOUT-2C7, the review of LAYOUT-2C6's issue 1) Marked (taking: its start) from its first stage to its commit's end,
    // as a relayout and a click's turns are (layWork, turnWork), and counted by cutMark as theirs: a take() Herdr cut off
    // outside its stages' swaps (between two stages, or in its commit) in a job no other mark names (takeSoon's task: a
    // held picture let go, the spaces joined again) left nothing to see, so cutOff never ran: a cache aside its files stage
    // had taken back and written held that picture's layout and picture until the lens went off (3.25 MB on the real
    // scene). Put back in a finally, as theirs: a take() that throws isn't a cut. An earlier job's mark kept through it.)
    const t0 = this.taking;
    this.taking = t0 || Date.now();
    try {
      // ((RENDERCUT-2C) The pump before each stage and the commit, outside their time (pump.js): a collection due lands here,
      // not in a stage's work or the render after it. ((RENDERCUT-2Cc, REV-RENDERCUT-2C's nit) Here, in the one turn of them
      // all: a staged picture's or relayout's gap pumps in the stage's own turn (stageGap), so stageRun's own came right after
      // it, with nothing made between, and could take no collection that one hadn't.)
      for (const name of STAGES) { pump(name); this.stageRun(St, name, cx); }
      pump("commit");
      this.stageCommit(St, cx);
    } catch (err) {
      // ((LAYOUT-2C7) What its files stage wrote stays all the same: a cache aside it took back and wrote, put back aside by
      // its stage's own put-back, held that picture's layout and picture until the lens went off (3.36 MB on the real
      // scene, a throw in the review's order): let go of here, as cutOff does for a cut.)
      const K = this.filesKept;
      if (K && (K.L || K.pic)) Object.assign(K, { L: null, pic: null, wL: null });
      throw err;
    } finally { this.taking = t0; }
  }
  // ((S2A) PIC taken in stages, each on its own turn (STAGE_GAP_MS apart, so Herdr can draw a frame between them); a
  // render between two draws the picture before, whole. A newer picture (rejoin, a held one let go) waits for the commit
  // (queued: the newest). While a gesture goes on (the map's, the list's scroll) the stages wait for its end; a relayout
  // between two (a setting, a timer, a pass) is applied to the drawn picture as before and this one's stages begin again
  // (their layout was made from what it changed); another space or the copy closed: let go.)
  // ((CRASH, Dec 12 2026) Whether staged work is going on. Herdr cuts off a promise continuation that runs too long
  // ("error in a promise continuation: interrupted", seen in the cloud's soaks once the shared VM was large: its
  // collections run long), and a cut-off continuation's finally never runs, so `staging` stayed true and every later
  // picture, relayout, fade and row death waited behind it: the view froze (renders 3,400 -> 154 a minute) until a new
  // copy. A staging chain beats at each turn (stagingAt); one silent for STAGE_STUCK_MS is taken for dead and let go.)
  // ((CRASH2, the review's L5 and L6) The let-go keeps a relayout wanted behind the dead chain (relayWant, taken by the
  // next chain) and moves the chain token on (chainRun): a chain let go while still alive stands down at its next stage
  // gap and leaves `staging` to the chain after it.)
  stagingNow() {
    if (!this.staging) return false;
    if (Date.now() - (this.stagingAt ?? 0) < STAGE_STUCK_MS) return true;
    this.staging = false; this.stage = null; if (this.relayWant) this.relayWant.by = null; this.chainRun = (this.chainRun ?? 0) + 1; this.stuckStages = (this.stuckStages ?? 0) + 1;
    // ((CRASH4, the CRASH3 review's issue 6) A loop waiting on the chain let go waits on a promise that never settles:
    // loopCheck starts it again within a second (chainLost), not 45 s after its last beat.)
    this.chainLost = Date.now(); this.chainWork = 0; this.chainBack = null;
    // ((CRASH5) A picture queued behind the chain let go: the loop isn't waiting on it (soak 8 since bb7a077's afterOf).)
    this.bookUndrawn();
    return false;
  }
  async takeStaged(pic, cx) {
    if (this.stagingNow()) { this.queued = { pic, read: this.parseMs ?? 0, wall: this.parseWall ?? 0 }; this.parseMs = 0; this.parseWall = 0; return; }
    // ((CRASH2, the review's L4) A picture left queued (behind a chain let go, or one that threw): the newer of it and
    // this one taken, the other dropped (the older one taken after would send this.seq back).)
    const q = this.queuedNewer(pic);
    if (q) { pic = q.pic; this.parseMs = q.read; this.parseWall = q.wall; }
    // ((FIX-2Cw7, item 5) The picture taken now, by its seq: the loop's catch tells a throw of its from one of the picture before.)
    this.takeSeq = Number(pic?.seq);
    // (Light work fits one turn (the picture before took under STAGE_WORK_MS, this answer's reading under STAGE_READ_MS,
    // wall time): taken at once, as before.)
    // ((SHARE-2C) But a space's first big picture taken from its Feed (fedTake: another view's answer, no reading here) in
    // stages, as its asker's: its cold tree in one turn runs past Herdr's limits.)
    if ((this.workWas ?? 0) < STAGE_WORK_MS && (this.parseWall ?? 0) < STAGE_READ_MS && !(this.fedTake && this.splitsCold({ pic }))) { this.take(pic, cx); return; }
    await this.stagedJobs({ pic, read: null }, cx);
  }
  // ((CRASH2, the review's L4) The queued picture, let go of: it if it's newer than PIC (the same run), else null.)
  queuedNewer(pic) {
    const q = this.queued;
    if (!q) return null;
    this.queued = null;
    return runOf(q.pic) === runOf(pic) && Number(q.pic?.seq) > Number(pic?.seq) ? q : null;
  }
  // ((S2C) The staged jobs, one at a time (staging): pictures (JOB {pic, read, wall}: picStaged) and relayouts of the drawn
  // picture (JOB {relay: true}: relayStaged, wanted by relaySoon). After each, a relayout still wanted, then the newest
  // picture queued: a picture coming meanwhile waits for the commit.)
  async stagedJobs(job, cx) {
    // ((CRASH2, the review's L6) This chain's token: let go (stagingNow), it takes no more jobs and leaves the flags be.)
    const run = this.chainRun = (this.chainRun ?? 0) + 1;
    this.staging = true; this.stagingAt = Date.now();
    // ((CRASH4) At work (chainWork: its token) from its start and from each stage gap's end to the next gap (stageGap).)
    this.chainWork = run; this.chainBack = null; this.chainWorkAt = Date.now();
    try {
      while (job && !this.closed && run === this.chainRun) {
        // ((FIX-2Cw7, item 5) Each job's picture by its seq (a relayout's: the one drawn), for the loop's catch.)
        this.takeSeq = Number(job.relay ? this.pic?.seq : job.pic?.seq);
        if (job.relay) await this.relayStaged(cx); else await this.picStaged(job, cx);
        if (this.relayWant && !this.pic) this.relayWant = null;
        if (this.relayWant) job = { relay: true };
        else { job = this.queued; this.queued = null; }
      }
    } finally {
      if (run === this.chainRun) {
        this.staging = false; this.stage = null; this.chainWork = 0; this.chainBack = null;
        // (A relayout a picture took in that couldn't be drawn (it threw, or the copy moved meanwhile): asked again a turn on.)
        if (this.relayWant && !this.closed) cx?.timer?.after?.(0, cx => { const R = this.relayWant; if (R && !this.staging && !this.closed) { this.relayWant = null; this.relaySoon(cx, R.what); } });
      }
    }
  }
  // (Picture JOB's stages, each on its own turn. A relayout wanted meanwhile (relaySoon) is taken in: the picture's stages
  // begin again (its layout shows the change: it's laid out with the settings as they are now) and its commit draws again
  // what the relayout would; until then the relayout stays wanted (relayWant.by), so it's made after all when the picture
  // goes (another space, the copy closed, a picture that can't be drawn).)
  async picStaged(job, cx) {
    if (job.read !== null) { this.parseMs = job.read; this.parseWall = job.wall ?? 0; }
    const St = this.stageBegin(job.pic, cx);
    if (!St) return;
    St.run = this.chainRun;
    // (Its tree laid out from a copy of the drawn layout's rows: stageRun.)
    St.copy = true;
    this.stage = St;
    for (let i = 0; i <= STAGES.length; i++) {
      await this.stageGap(St, cx, STAGES[i] ?? "commit");
      if (St.dead) { if (this.relayWant?.by === St) this.relayWant.by = null; return; }
      const R = this.relayWant;
      if (R && R.by !== St) { R.by = St; St.again = true; }
      if (St.again) { this.stageAgain(St); i = -1; continue; }
      if (i === STAGES.length) {
        if (this.relayWant?.by === St) { St.what = whatOf(St.what, this.relayWant.what); this.relayWant = null; }
        this.stageCommit(St, cx);
      } else this.stageRun(St, STAGES[i], cx);
      // (A stage that goes on in the next turn: the cold tree's second half, stageRun.)
      if (St.repeat) { St.repeat = false; i--; }
    }
  }
  // (Between two stages: a later turn; while a gesture goes on, until it settles; let go when the copy closed or moved to
  // another space, or its picture was dropped ((S2C) a relayout's: no longer the one drawn). ((MEM-2C3e) NAME: the stage
  // it's before ("commit": the commit), whose own room its gap's collection takes (roomOf).)
  async stageGap(St, cx, name = null) {
    let regap = false;
    for (;;) {
      await this.chainIdle(St, cx.sleep(STAGE_GAP_MS));
      if (this.stage === St || !this.stage) this.stagingAt = Date.now();
      if (this.closed || this.gen !== St.gen || (St.relay && this.pic !== St.pic) || (St.run !== undefined && St.run !== this.chainRun)) { St.dead = true; return; }
      const left = this.gestureLeft();
      // ((RENDERCUT-2C) The pump in a turn of its own before the stage's: a collection it took (110-330 ms on the Cloud
      // Desktop) gets this turn to itself, and the stage runs in the next, so the two never share Herdr's 500 ms a task.)
      // ((RENDERCUT-2Cc, REV-RENDERCUT-2C's nit) Once a stage: the gap after a collection pumps again and the stage runs, so a
      // collection misread (a pump that always says it took one) can't hold the stage off for ever, unseen by any stuck check.)
      // ((MEM-2C3b) Or, the heap within pump.js GAP_ROOM of its next threshold, a collection now (nearNow).)
      // ((MEM-2C3e) Within the next stage's own room: what its last run added (or, not run yet, its picture's estimate),
      // GAP_ROOM at least (pump.js roomOf).)
      // ((MEM-2C3f) The largest of GAP_ROOM, its last run's scaled by this picture's entries over that run's, and the
      // estimate, run or not.)
      // ((FIX-2Cc, REV-MEM-2C3's Medium) nearNow on the first pass only: the second pass returns whatever it finds and the
      // stage runs in its task, so a collection nearNow took there shared the stage's task (a 500 ms cut on the Cloud
      // Desktop). Its pump stays (RENDERCUT-2Cc's), as right after a collection the pump's 4 MiB takes none.)
      if (left <= 0) { const gc = pump("gap") >= PUMP_GC_MS || (!regap && nearNow("gap", roomOf(this.al, stageKey(St, name), entriesOf(St.pic))) >= PUMP_GC_MS); if (!gc || regap) return; regap = true; continue; }
      await this.chainIdle(St, cx.sleep(left));
    }
  }
  // ((CRASH4) Stage St's chain waits on P (a gap's sleep): not at work meanwhile, and when P ends (a reaction queued before
  // the chain's own) chainBack says so; the chain at work again once it goes on (chainOn). A chain Herdr cut off leaves
  // chainWork set, or chainBack with no going on after it (cutMark).)
  chainIdle(St, p) {
    const run = St.run;
    if (run === undefined || run === this.chainRun) { this.chainWork = 0; this.chainBack = null; }
    const back = () => { if (run === undefined || run === this.chainRun) this.chainBack = Date.now(); };
    p.then(back, back);
    return p.then(() => this.chainOn(St));
  }
  chainOn(St) { if (St.run === undefined || St.run === this.chainRun) { this.chainWork = St.run ?? this.chainRun; this.chainBack = null; this.chainWorkAt = Date.now(); } }
  // (A relayout came between two stages: this picture's stages begin again from the visible set, from what's drawn now.)
  stageAgain(St) {
    St.again = false; St.v = { pic: St.pic }; St.f = {}; St.vis = null; St.hues = null; St.bar = null; St.half = null; St.coldT = 0; St.restarts = (St.restarts ?? 0) + 1;
    // ((FIX-2Cy6, item 1; REV-FIX-2Cy5's Low 1) Its counts stage not run in this run of its stages (countsStage marks it
    // again): kept, a chip's click until the restarted counts stage took its one turn, the whole layout before its chip and
    // dims, where 07b961eb took its two.)
    St.countsRan = false;
    // ((M7) The cold parts and the warm begun again too (the parts fed already leave the Health's index made: the whole
    // picture's pass then makes the rest at once).)
    St.coldI = 0; St.cold = null; St.warm = 0;
  }
  // ((M7) Whether picture PIC's visible set is a cold one worth SPEED-2b's parts: no index on the filters' Health for its
  // space yet (treevis.js coldOf) and COLD_SPLIT entries or more.)
  coldVisible(pic) {
    const H = this.filters?.health;
    return Boolean(H) && coldOf(H, pic) && (pic?.files?.length ?? 0) + (pic?.outside?.length ?? 0) >= COLD_SPLIT;
  }
  // ((M7) Whether the files rows for the staged layout start from nothing: the cache doesn't follow its index's log (a space's
  // first rows), and the layout has COLD_SPLIT members or more.)
  coldFiles(pic) {
    const L = this.L, C = this.filesCache, log = logOf(pic, this.filters?.health);
    if (L?.mode !== "tree" || !L.ix || !log || !(C instanceof FilesCache) || C.lix === log.ix) return false;
    let n = 0;
    for (const r of L.rows ?? []) if ((n += r?.members?.length ?? 0) >= COLD_SPLIT) return true;
    return false;
  }
  // ((S2C) A relayout from a timer or a setting (the fade's, the life's, a hold's end, a setting changed), with WHAT the
  // parts it draws again (refresh): in stages on separate turns as a picture's (relayStaged) when the latest layout's work
  // was heavy (layWas, wall time: STAGE_WORK_MS or more), gated as pictures are; light work (a stub's, a small space's), no
  // picture or no task to run them in: at once as before (relayout() and WHAT's refresh, in this turn). While a staged job
  // goes on it's wanted (relayWant): a picture being taken takes it in (picStaged), a relayout being made begins again
  // with it (relayStaged); else it's a job of its own.)
  // ((FIX, item 6) VIS: the visible set to lay it out with (the search pass's end hands its finished set: a visible stage
  // made afresh would run the whole pass again), kept through a staged relayout's new beginnings.)
  relaySoon(cx, what = RELAY_WHAT, vis = undefined) {
    // ((LAYOUT-2C, finding 8) A relayout at once and what it draws, marked (turnWork) as the click's second turn is.)
    // ((LAYOUT-2C2, the review's issue 7) Put back in a finally: a cut leaves it, a throw doesn't; an earlier job's kept.)
    if (!this.pic || !cx?.spawn || (this.layWas ?? 0) < STAGE_WORK_MS) { const w0 = this.turnWork; this.turnWork = w0 || Date.now(); try { pump("relayout"); this.relayout(vis); this.refresh(what, cx); } finally { this.turnWork = w0; } return; }
    // ((CRASH2, the review's L5) A dead chain let go first, so what's wanted now is kept for the chain started here.)
    const busy = this.stagingNow();
    this.relayWant = { what: whatOf(this.relayWant?.what, what), by: null, vis: vis !== undefined ? vis : this.relayWant?.vis };
    if (busy) return;
    this.staging = true; this.stagingAt = Date.now();
    // (A task that can't be started leaves nothing staging: the relayout made at once instead.)
    try { cx.spawn(async cx => this.stagedJobs({ relay: true }, cx)); }
    catch (err) { this.staging = false; this.relayWant = null; this.relayout(vis); this.refresh(what, cx); }
  }
  // ((S2C) The drawn picture laid out again in stages, each on its own turn (the job relaySoon wants): the visible set, the
  // tree from a copy of the drawn rows, the history, the files Inspector's rows, the chips' counts (stageRun, as a
  // picture's), all as of the time it was begun, then its commit (relayCommit: the swap the next render draws, the flow,
  // the refresh it's wanted with). Another wanted meanwhile: begun again as of then, its refresh added; one made at once
  // meanwhile (relayout(): a click, a key) drew what this one would: its refresh alone; the picture no longer the one
  // drawn, or the copy closed or moved: let go.)
  async relayStaged(cx) {
    const R = this.relayWant;
    this.relayWant = null;
    if (!R || !this.pic) return;
    const St = this.relayBegin(R.what);
    St.run = this.chainRun;
    if (R.vis !== undefined) St.given = R.vis;
    this.stage = St;
    for (let i = 0; i <= STAGES.length; i++) {
      await this.stageGap(St, cx, STAGES[i] ?? "commit");
      if (St.dead) return;
      if (this.relayWant) { St.what = whatOf(St.what, this.relayWant.what); if (this.relayWant.vis !== undefined) St.given = this.relayWant.vis; this.relayWant = null; this.stageAgain(St); St.base = this.now(); i = -1; continue; }
      if (St.again) { this.refresh(St.what, cx); return; }
      if (i === STAGES.length) this.relayCommit(St, cx); else this.stageRun(St, STAGES[i], cx);
      if (St.repeat) { St.repeat = false; i--; }
    }
  }
  // ((S2C) A staged relayout's record: the drawn picture as of now (every stage lays it out at that time, as relayout()
  // does in one turn), the refresh it's wanted with; its tree from a copy of the drawn rows (beforeOf).)
  relayBegin(what = RELAY_WHAT) {
    const St = stageOf(this.pic, { relay: true, what: { ...what }, gen: this.gen, base: this.now(), before: this.pic, vis: null, hues: null, bar: null, copy: true });
    St.v.pic = this.pic;
    return St;
  }
  // ((S2C) A staged relayout's commit: its fields put in the monitor's for good (stageSet), the flow's cables and heads as
  // relayout() makes them (flowTake), the refresh it was wanted with (the files Inspector's rows and the chips' counts made
  // already); its work to the gate (layWas), its turn to the share.)
  relayCommit(St, cx) {
    // ((RENDERCUT-2Cc) No pump of its own: the gap's ran in its turn (stageGap).)
    // ((MEM-2C3e) Its allocation read around it, as a stage's (stageRun).)
    // ((MEM-2C3f) With its picture's entries, as a stage's.)
    const S = stageFrom(entriesOf(St.pic));
    const t0 = clockMs(), w0 = Date.now();
    // ((FIX-2Cy5, item 1) The counts its counts stage left to the commit, first, as stageCommit's.)
    this.countsLaterTake(St);
    stageSet(this, St);
    // ((FIX-2Cw6, item 3) As stageCommit's: each step whatever another throws, the first throw to Herdr's log after them.)
    let err = null;
    const run = f => { try { f(); } catch (e) { err ??= e; } };
    run(() => this.alertsMoved());
    // ((PC-2Ce) At the commit's own time, as stageCommit's: St.base is the clock when the relayout's stages began.)
    run(() => this.flowTake(this.now(), St.vis));
    run(() => this.refresh(err !== null ? { top: true, map: true, insp: true, hint: true } : St.what, cx));
    St.times.push(["commit", clockMs() - t0, Date.now() - w0]);
    run(() => this.safeTurn(Date.now() - w0));
    this.layWas = St.times.reduce((a, t) => a + (t[2] || 0), 0);
    // ((RENDERCUT-2C) The chips' counts here, off the commit's time (stageCommit's words).)
    run(() => this.countsReady());
    // ((BUSY-2Cb) And the rows' own work for the layout: warmRows.)
    run(() => this.warmRows());
    // ((FIX-2Cz, item 1) Its rows whose life ran out while the stages went on: deadLaid.)
    run(() => this.deadLaid(cx));
    if (S) run(() => stageTo(this.al, stageKey(St, "commit"), S));
    if (err !== null) { const e = err; if (typeof cx?.timer?.after === "function") cx.timer.after(0, () => { throw e; }); else throw e; }
  }
  // The checks before any stage (one turn, with the answer's reading): the same picture answered again (nothing to do), a
  // gesture going on (the picture held, taken at its end: gestureOver). Null: nothing to take now. Else the stage record.
  stageBegin(pic, cx) {
    // ((POLISH-2Cb, REV-FINALBUSY-2C's Nit 1) A spell marked under Settings › Show › Busy folders open (unseenMark: rowmove.js
    // unseenTo Infinity) whose switch went off while the copy drew no frames (its root's render, which reads the switch, never
    // ran): let go here, at the take's start, at once (take) or in stages (picStaged), so neither this take nor its commit's
    // warmRows works for frames nobody draws. It outlived the switch by one turn of the loop before (1.5-2 s: its next mark).
    // One shared read a picture, only while marked.)
    const mv0 = this.list?.rowMove;
    if (mv0?.unseenTo === Infinity && !showOn(shared(SHOW_BUSY))) mv0.unseenTo = -Infinity;
    // ((RENDERCUT-2C) The pump before the turn's work, outside its time (pump.js).)
    pump("begin");
    const t0 = clockMs(), w0 = Date.now(), read = this.parseMs ?? 0, rwall = this.parseWall ?? 0;
    this.parseMs = 0;
    this.parseWall = 0;
    // ((C2, round 2) Several spaces in one view: the added spaces' newest pictures merged in (joinPic).)
    pic = this.joinPic(pic);
    // ((CAP-2Cd) The Feed's newest answer of the shown space's own picture (rawPic: as merged with added spaces PIC is another
    // object), when the Feed kept that picture for it (feedKeep): its lag, and ((FINAL-2C, REV-CAPD-2C's Low 2) its later
    // time (lag.at: a whole picture built for an ask, no --changes), which every view taking the picture follows as its own
    // answer's: the asker's, one that joined its ask, one that takes it fresh.)
    const lagF = this.feed?.lag && this.feed.lag.pic === this.rawPic ? this.feed.lag : null, atP = Number(pic?.at);
    const at0 = Number.isFinite(lagF?.at) && !(atP >= lagF.at) ? lagF.at : atP;
    // ((FXJ, from the lead's CPU run) The picture shown, answered again (a 20 s wait ran out with nothing new: the same seq,
    // asked for the same folders, its space and alerts the same): nothing laid out or drawn again; the clock follows its
    // time, a slow engine's words go. Unless its time is over SAME_SLACK_MS past this copy's clock (asleep meanwhile): then
    // laid out as of then, as any picture.)
    if (this.samePic(pic) && !(Number.isFinite(at0) && at0 > this.now() + SAME_SLACK_MS)) {
      if (Number.isFinite(at0) && at0 > this.now()) { this.base = at0; this.got = Date.now(); }
      // ((SHOW-M4, the review of SHOW-M2's finding 4) How far behind comet-core is comes with every answer and counts no seq of
      // its own: caught up in a quiet stretch, the same seq comes again with behind_ms 0, and the badge must go.)
      // ((SHOW-M5, the review of SHOW-M3/M4's finding 12) Kept on the monitor for the picture it came with (behindMs), not
      // written onto this.pic: under CRASH4's stage swap this.pic can be the staged picture, and the write was lost with it.)
      // ((SHOW-M8, changes-protocol.md's last section) The badge's seconds (lag_s, comet-core's own count) with the raw lag:
      // the bar and the hint line drawn again when they're not the seconds the bar drew last (lagDue).)
      // ((CAP-2Cd) PIC the Feed's picture answered again (feedKeep): that answer's lag, the Feed's (feed.js feedPublish): lagF.)
      const lag = lagF ?? pic;
      this.lagNow = { seq: this.pic.seq, s: lag.lag_s, ms: lag.behind_ms };
      if (this.lagDue()) this.refresh({ top: true, hint: true }, cx);
      if (this.lag) { this.lag = null; this.showHint(true); }
      return null;
    }
    // (LAG) While a drag, a wheel or a pinch of the map goes on ((S2A) or a scroll of the list: gesture()), a new picture
    // waits (the newest kept, asked after all the same) and is taken when it ends (gestureOver): laying a picture out and
    // its first draw (~50 ms on a 2,000-file map in Herdr's engine) never land between two steps of the view. Except one
    // that brings a new alert, taken at once (the owner, Dec 10 2026: alerts always show; he prefers real time).
    if (this.pic && this.gesture() && !newAlert(this.pic, pic)) {
      this.held = { pic, gen: this.gen, read, wall: rwall };
      if (Number.isFinite(Number(pic.seq))) { this.seq = Number(pic.seq); this.run = runOf(pic); }
      this.holdOn(cx);
      return null;
    }
    this.held = null;
    // ((CAP-2Cd) The Feed's picture as it was answered again (feedKeep), taken here as a new picture (a view that hadn't drawn it:
    // its first take from the Feed, or one with no picture): that newest answer's lag, as samePic's path reads it.)
    if (lagF) this.lagNow = { seq: pic.seq, s: lagF.lag_s, ms: lagF.behind_ms };
    for (const k of ["files", "outside", "procs", "alerts"]) if (!Array.isArray(pic[k])) pic[k] = [];
    // ((FW) Whole Mac: a terminal it no longer records, its processes ended (macSeen; a picture held meanwhile when it's taken).)
    this.macSeen(pic);
    // ((FINAL-2C, REV-CAPD-2C's Low 2) From the Feed's later time of it too (at0).)
    const at = at0, got = Date.now();
    // ((MOD-2C3, REV-MOD-2C2 finding 5) A copy with no picture yet starts no earlier than its space's clock (spaceNow).)
    const base = Math.max(Number.isFinite(at) ? at : got, this.pic ? this.now() : this.spaceNow());
    const St = stageOf(pic, { gen: this.gen, read, base, got, before: this.pic, vis: null, hues: null, bar: null });
    St.v.pic = pic;
    // ((R2F-d) The answer's reading counts as the first stage on the safety limit's clock (its own turn, the loop's).)
    // (Each [name, ms (performance.now: the probes'), wall ms (Date.now: the clock's)].)
    St.times.push(["parse", read, rwall], ["begin", clockMs() - t0, Date.now() - w0]);
    this.safeTurn(rwall + Date.now() - w0);
    return St;
  }
  // Stage NAME of St's picture (stage.js STAGES), with its fields in the monitor's (stageIn), timed.
  stageRun(St, name, cx) {
    // ((RENDERCUT-2Cc) Its pump comes before it: the gap's in its own turn (stageGap), take()'s at once.)
    // ((MEM-2C3e) A staged run's allocation read around it (pump.js stageFrom, stageTo: its next gap's room), outside its
    // times. take()'s stages, in one turn, have no gaps.)
    // ((MEM-2C3f) With its picture's entries: the next run's room scales it by its picture's entries over these.)
    const S = St.run !== undefined ? stageFrom(entriesOf(St.pic)) : null;
    const t0 = clockMs(), w0 = Date.now();
    stageIn(this, St, () => {
      const pic = St.pic, base = St.base;
      if (name === "visible") {
        // (The Try switches, comet.try: one reader, comets.js tries, for the drawing and the visible set alike.)
        const T = tries(shared("comet.try"));
        this.T = T;
        // ((Merge 6) What the top bar draws of the filters, before: a picture can change it (the match count; since RX3 a
        // pass going on or done, or a pattern refused), and the bar is drawn again then. (M7) Before the first cold part.)
        St.bar ??= JSON.stringify(this.filters.bar());
        // ((M7) SPEED-2b's cold parts in SPEED-2a's stages: a space's first big picture (no index on the filters' Health for
        // its space: treevis.js coldOf; COLD_SPLIT entries or more) has its visible set made over COLD_PARTS turns, the
        // first 1/4, 2/4, 3/4 of its entries a turn each (coldParts), then the picture itself, whose pass finds their records
        // unchanged and makes the rest: the same Health and answers as at once (s2b.mjs 5), each turn about a quarter.)
        if (St.copy && ((St.coldI ?? 0) > 0 || this.coldVisible(pic)) && (St.coldI ?? 0) < COLD_PARTS - 1) {
          St.cold ??= coldParts(pic, COLD_PARTS);
          this.filters.visible(St.cold[St.coldI ?? 0], base, T);
          St.coldI = (St.coldI ?? 0) + 1; St.repeat = true;
          return;
        }
        // (The circles' hues taken on a copy: a picture that can't be laid out changes nothing.)
        const hues = this.hues.copy();
        hues.take(pic, base, T);
        St.vis = St.given !== undefined ? St.given : this.filters.visible(pic, base, T);
        St.hues = hues;
      } else if (name === "tree") {
        const T = this.T;
        // ((S2A) The first layout of a big picture (no layout of its space before it: cold, ~30 ms in Herdr's engine) over
        // two turns: half its entries first (a layout no one draws: treeHalf), then the whole from it (T2's index takes the
        // rest as changes).)
        // ((RENDERCUT-2C) Over COLD_TREE_PARTS turns (stage.js): the first quarter, the half and three quarters, each from the
        // one before, then the whole: the whole from the half alone took 300-405 ms on the Cloud Desktop, 514 with a
        // collection inside (Herdr cut it: plant-rc1 at 55.6 s).)
        if (St.copy && (St.coldT ?? 0) < COLD_TREE_PARTS - 1 && ((St.coldT ?? 0) > 0 || this.splitsCold(St))) { St.coldT = (St.coldT ?? 0) + 1; St.half = this.treeHalf(St, T, St.coldT / COLD_TREE_PARTS); St.repeat = true; return; }
        // ((S2A) A staged picture's tree from a copy of the drawn layout's rows (treeLay: stage.js beforeOf), or from its
        // first half.) ((FIX-2Cw3) A jump's (St.jump: splitsCold) from its three quarters with the drawn layout's fold-back
        // memory, busy folders and alerts' kept lights, as the whole laid out from the drawn layout in one turn takes them.)
        this.layCopy = Boolean(St.copy);
        // ((FIX-2Cw4, item 2) Its own copy of that memory (stage.js keptCopy): tree.js writes it in place, and a jump's chain cut
        // after this stage left the jump's rows in the drawn layout's (inv2d 4b: a folder only the jump had drawn gray after).)
        this.layHalf = St.half ? (St.jump ? { ...St.half, kept: keptCopy(St.jump.kept), busyKeys: St.jump.busyKeys, alarmK: St.jump.alarmK } : St.half) : null;
        try { this.L = this.treeLay(pic, base, T, St.vis, cx); } finally { this.layCopy = false; this.layHalf = null; }
        // (Laid out from its first half, it's still the space's first layout.) ((FIX-2Cw3) A jump's is patched from the drawn
        // layout, as laid out from it in one turn (its rows changed, the root's and the space's kept), not kept from its parts.)
        if (St.half && this.L?.mode === "tree") this.L.how = St.jump ? "patched" : "fresh";
        this.hues = St.hues;
        // ((S2C) A relayout keeps the picture's clock: it's laid out as of its begin, the picture's time unchanged.)
        if (!St.relay) { this.base = base; this.got = St.got; this.spaceClock(); }
      } else if (name === "history") {
        // ((H2) What ended or ran out moves below the Inspectors' lines.)
        this.histTake(pic, base);
      } else if (name === "files") {
        // ((FI, R2F-d) The files Inspector's rows for the staged layout, kept in a copy of the cache the drawn ones are in:
        // the commit's refresh finds them made. (M7) Copied once, on the stage's first turn. ((SPEED-3) A picture taken at
        // once (take(): every stage and the commit in this turn, nothing drawn between) works on the cache itself: no copy
        // of its 2,500 rows' Map each picture.))
        // ((LAYOUT-2C3, option 4) The lens's cache or the no-lens one first (filesLens), then copied.)
        if (!St.warm) { this.filesLens(this.L); this.filesCache = St.copy ? cacheCopy(this.filesCache ??= new FilesCache()) : (this.filesCache ??= new FilesCache()); }
        // ((M7) SPEED-2b's warm in SPEED-2a's stages: when the cache doesn't follow the layout's index (a space's first rows:
        // every row to make, 37-61 ms in Herdr's engine with 3,500 files), WARM_MAX members' rows a turn (files.js filesWarm)
        // until every member has its row, then filesRows keeps them (its quick way) and makes what's left.)
        if (St.copy && this.filesPart && this.treeOn() && (St.warm || this.coldFiles(pic)) && (St.warm ?? 0) < WARM_TURNS) {
          St.warm = (St.warm ?? 0) + 1;
          if (!filesWarm(this.L, pic, this.filesCache, { log: logOf(pic, this.filters?.health), group: this.T?.group, max: WARM_MAX })) { St.repeat = true; return; }
        }
        if (this.filesPart && this.treeOn()) this.filesDescribe();
      } else if (name === "counts") this.countsStage(St);
    });
    St.times.push([name, clockMs() - t0, Date.now() - w0]);
    this.safeTurn(Date.now() - w0);
    if (S) stageTo(this.al, stageKey(St, name), S);
  }
  // The commit: St's fields put in the monitor's for good (stageSet), the flow's cables and ripples, the rest of take()
  // as before; the refresh the next render draws (the files Inspector's rows and the chips' counts already made).
  stageCommit(St, cx) {
    // ((RENDERCUT-2Cc) Its pump before it: the gap's in its own turn (stageGap), take()'s at once.)
    // ((MEM-2C3e) A staged picture's allocation read around it, as a stage's (stageRun); take()'s not.)
    // ((MEM-2C3f) With its picture's entries, as a stage's.)
    const S = St.run !== undefined ? stageFrom(entriesOf(St.pic)) : null;
    const t0 = clockMs(), w0 = Date.now(), pic = St.pic;
    // ((FIX-2Cy5, item 1) The counts its counts stage left to the commit, first (countsLaterTake).)
    this.countsLaterTake(St);
    stageSet(this, St);
    // ((FIX-2Cw6, item 3; REV-FIX-2Cw5's Low) Once the picture is in (stageSet), each step of the commit runs whatever another
    // throws (RUN: the first throw kept, FLOWERR), and that throw goes on to Herdr's log after it (below). Only the flow's take
    // was guarded so (FIX-2Cw5, item 3): a throw anywhere else went to the loop, whose words said for 6 s that comet couldn't
    // draw the picture it had drawn ("this is the one before it"), no picture taken for 3 s, and the chips as last shown until a
    // relayout (inv2d 3d plants one at each step).)
    let flowErr = null;
    const run = f => { try { f(); } catch (err) { flowErr ??= err; } };
    run(() => this.alertsMoved());
    // ((FF) In tree mode the flow's cables and heads, and the new picture's ripples and sparks: flowTake ((M1) after the tree's
    // layout: a new picture in tree mode is laid out as a tree here too, treeLay, not as boxes until the next relayout).)
    // ((PC-2Ce) At the commit's own time (the view's clock, its new picture's now), not the picture's base: a staged
    // picture's base is the clock when its stages began, so a take there stepped the flow back by the whole staging (on
    // the PC at half the takes, 0.3-0.46 s at the median, up to 0.78 s): a cable fading meanwhile was drawn at full again
    // until the next frame, and one the take cut or ended had that much of its GONE_MS gone before its first frame (60
    // cables full, then gone in a frame or two).)
    // ((FIX-2Cw5, item 3; REV-FIX-2Cw4's Nit) A throw in it no longer leaves the commit half done: the rest runs (the parts drawn
    // again, the chips counted for the picture taken, the rows warmed) and the throw goes on to Herdr's log after it (below). A
    // review's own wrapper of the flow's take threw on his reel: the picture was in, the chips as counted for the picture before
    // for 8 frames, till the next relayout. The mod's own take threw nothing there; a fault in it would.)
    try { this.flowTake(this.now(), St.vis); } catch (err) { flowErr ??= err; }
    run(() => this.histTickSoon(cx));
    // ((MERGE-2M2c2) A new picture taken (not the same one sent again after the engine's wait): a draw asked for. ((MOD-2C6,
    // REV-MERGE-2C-B's Nit) Here, as the refresh below asks it: the loop marked it once the staging chain returned, and the
    // chain runs on past the commit (a relayout's or a queued picture's stages), so the commit's render could come first
    // and the mark then wait for a render nothing asked: the next picture 3 s on read frameless and took the hidden path.)
    if (!St.before || Number(pic.seq) !== Number(St.before.seq)) run(() => this.drawWanted());
    this.seq = Number(pic.seq) || 0;
    this.run = runOf(pic);
    // ((M4) Whole Mac: a picture of another run, its track list asked again: macRunOf.)
    run(() => this.macRunOf(pic));
    // ((MOD-2C1, REV-CRASH5 Low 5) A picture with a run drawn: its engine knows --run (one before E6 sends none), so a
    // refusal's mark ends. Kept, a blank after a rollback and a reinstall named no run for the copy's life (afterOf), and
    // the engine answered a whole picture where changes would do (~449 KB on his engine).)
    if (this.run !== null) this.noRun = false;
    // ((MOD-2C1, REV-MOD-2C finding 7) A picture of another run than the one that refused --lag-drawn: asked with it again.)
    if (this.noLagDrawn && this.run !== this.noLagDrawnRun) this.noLagDrawn = false;
    this.state = "ok";
    this.problem = null;
    this.lag = null;
    // (The mark just changed: a picture made before the engine read it doesn't turn it back.)
    if (pic.space && typeof pic.space.always === "boolean" && !(this.marked && Date.now() - this.marked < 2000)) this.always = pic.space.always;
    // (M2) The space's monitor closed elsewhere (space.open false); the folder shown gone; the folders to unfold.
    run(() => this.nav.checkOpen(pic, cx));
    run(() => this.nav.took(this.L, cx));
    const before = St.before;
    // ((S2C) And what a relayout it took in draws again (picStaged: the top bar for one).)
    // ((SHOW-M8) The badge's seconds against what the bar drew last (lagDue): an answer at the same seq may have moved them.)
    // ((FIX-2Cw6, item 3) Every part when a step before threw: what it would have moved isn't known.)
    run(() => this.refresh(flowErr !== null ? { top: true, map: true, insp: true, hint: true } : { top: !before || topKey(before) !== topKey(pic) || this.lagDue() || JSON.stringify(this.filters.bar()) !== St.bar || Boolean(St.what?.top), map: true, insp: true, hint: true }, cx));
    St.times.push(["commit", clockMs() - t0, Date.now() - w0]);
    run(() => this.safeTurn(Date.now() - w0));
    // ((RENDERCUT-2C) The drawn picture's entries by path (list.js indexPic) and the chips' counts and the ⚠ chip's
    // (countsReady) made here, in the commit's turn, not by the first renders after it; after the commit's time is taken,
    // so the safety limit's clock and the pace read the commit as before, when this work was the renders' (counted, it
    // stepped the limit up on his reel: the hint line's "Safety limit" in rc2c-s1's b2-comet shot, none at 97ff15e3).)
    run(() => indexPic(this.pic));
    run(() => this.countsReady());
    // ((BUSY-2Cb) And the rows' own work for the new layout, off the commit's time too: warmRows.)
    run(() => this.warmRows());
    // ((FIX-2Cz, item 1) Its rows whose life ran out while the stages went on: deadLaid.)
    run(() => this.deadLaid(cx));
    // ((S2A) Its whole work in wall time: whether the next one is taken in stages and paced; (S2C) its layout's (the
    // answer's reading and the begin left out), whether the next relayout is.)
    this.workWas = St.times.reduce((a, t) => a + (t[2] || 0), 0);
    this.layWas = St.times.reduce((a, t) => a + (t[0] === "parse" || t[0] === "begin" ? 0 : t[2] || 0), 0);
    run(() => this.tookStages(St, cx));
    if (S) run(() => stageTo(this.al, stageKey(St, "commit"), S));
    // (The flow's throw told to Herdr's log in a turn of its own (a 0 ms timer throws it), the picture being drawn: thrown to the
    // loop, it said "comet couldn't draw comet-core's newest picture (…): this is the one before it" over the picture it drew
    // here, and waited 3 s to ask again.) ((FIX-2Cw6, item 3) Any step's.)
    if (flowErr !== null) { const e = flowErr; if (typeof cx?.timer?.after === "function") cx.timer.after(0, () => { throw e; }); else throw e; }
  }
  // ((S2A) A picture's stages to the safety limit's clock (tree mode): its longest stage (the answer's reading among them)
  // to safeTook, each stage's own turn to the share (safeTurn: stageRun, stageCommit). Times are wall time (Date.now): a
  // turn's span on Herdr's main thread.)
  tookStages(St, cx) {
    if (this.L?.mode !== "tree") return;
    let most = 0;
    for (const t of St.times) if (t[2] > most) most = t[2];
    this.safeTook(most, cx);
  }
  // (FXJ) Whether PIC is the picture shown again (see take): its seq, the folders it was asked for, its space, unseen count,
  // alerts, missed time and hidden reads the same.
  samePic(pic) {
    const a = this.pic;
    if (!a || this.state !== "ok" || !pic || !Number.isFinite(Number(pic.seq)) || Number(pic.seq) !== Number(a.seq)) return false;
    // ((M3, E6) Another run's picture with the same seq (an engine started again): a new picture.)
    if (runOf(pic) !== runOf(a)) return false;
    if ((this.askedFor.get(pic) ?? null) !== (this.askedFor.get(a) ?? null)) return false;
    return picEnv(pic) === picEnv(a);
  }
  // ((CAP-2Cd, MERGE-2M2h's what's left 3) This view's answer PIC (the Book's picture of it), asked with --unfold folders
  // UNFOLDS, the same picture again as Feed F's: its seq and run, its folders (the Feed's picture's ask), what it says of the
  // space and its alerts (picEnv). comet-core answers the seq the views drew at a quiet wait's end, for the lag alone, and at
  // every --wait 0 ask with nothing new (a changes answer with nothing set or gone; an empty picture's whole one), and the
  // Feed took each as a new picture (the asking view's raw picture with it: joinPic) while the views kept the one they drew
  // (samePic): two copies of one picture until the next. The Feed keeps its own object, this answer's lag beside it
  // (LAG_KEYS, the Feed's lag: every view taking it reads them there, and the picture drawn stays untouched, show5 9), and
  // the Book's picture handed last is that object again (Book.again), so nothing holds PIC. {pic: the object kept, which this
  // view takes; lag}; null: a new picture, published as it is. ((FINAL-2C, REV-CAPD-2C's Low 2) PIC's time later than the
  // Feed's picture's (a whole picture built for the ask: no --changes) goes beside the lag too (lag.at, the latest of the
  // Feed's picture's answers), and every view taking that picture follows it as its own answer's (stageBegin: its clock,
  // or the picture laid out as of then once that time is over SAME_SLACK_MS past its clock). 9297b4e8 kept it only when this
  // view drew the Feed's picture and moved this view's clock alone: a view joining its asks stayed behind for the whole
  // quiet stretch, and one asleep over SAME_SLACK_MS had its clock moved with its layout left as of before.)
  feedKeep(F, pic, unfolds) {
    const A = F?.pic;
    if (!A || A === pic || !Number.isFinite(Number(pic?.seq)) || Number(pic.seq) !== Number(A.seq) || runOf(pic) !== runOf(A)) return null;
    if (JSON.stringify(F.meta?.unfolds ?? []) !== JSON.stringify(unfolds ?? []) || picEnv(pic) !== picEnv(A)) return null;
    const lag = { pic: A }, t0 = Number(A.at), at = Number(pic.at), was = F.lag?.pic === A ? Number(F.lag.at) : NaN;
    for (const k of LAG_KEYS) if (Object.prototype.hasOwnProperty.call(pic, k)) lag[k] = pic[k];
    const later = Math.max(at > t0 ? at : -Infinity, was > t0 ? was : -Infinity);
    if (later > t0) lag.at = later;
    this.book?.again?.(A, pic);
    // (And PIC lets go of its lists: the loop's frame, suspended at its next ask, can keep the object itself until that ask's
    // answer (Node's V8 kept it in the async function's saved registers, a heap snapshot showed; Herdr's QuickJS keeps the
    // loop's own locals while it waits).)
    for (const k of Object.keys(pic)) delete pic[k];
    delete pic.delta;
    this.feedKept = (this.feedKept ?? 0) + 1;
    return { pic: A, lag };
  }
  // (LAG) The picture kept during a gesture taken once it's over: at the drag's end (canvas.js dragEnd), or HOLD_MS after
  // a wheel's or a pinch's last step (one timer at a time). One made for a space the copy no longer shows is let go.
  holdOn(cx) {
    if (this.holding || !cx?.timer) return;
    this.holding = true;
    // ((S2A) A scroll of the list: when it settles (SCROLL_SETTLE_MS after its last wheel step); the map's: HOLD_MS.)
    cx.timer.after(Math.max(FRAME_MS, Math.min(HOLD_MS, this.gestureLeft() || HOLD_MS)), cx => { this.holding = false; this.gestureOver(cx); });
  }
  // (LAG) The Inspector's lines (LinesPart): hidden while a drag of the view goes on (the owner, Dec 10 2026: none built
  // in a drag's frames), drawn again at its end (canvas.js redraw, dragEnd); else as drawLines draws them.
  linesNow(cx) {
    if (this.canvas.dragging()) return div().id("insp-lines-none").absolute().left(0).top(0).size(0);
    // ((FF) In tree mode the flow's beams.)
    if (this.L?.mode === "tree") return this.flowLinesNow(cx);
    return div().id("insp-lines-none").absolute().left(0).top(0).size(0);
  }
  gestureOver(cx) {
    const h = this.held;
    if (!h || this.closed) return;
    if (h.gen !== this.gen) { this.held = null; return; }
    // ((F3, review 7) A drag of the map or of the Inspector's edge whose copy went off screen before its release (a key
    // hid its tab while the button was held): no release will come, so it ends here; its end takes the picture.)
    if (this.gesture() && this.offScreen() && (this.canvas.dragging() || this.edge)) {
      if (this.edge) this.frameUp(cx);
      if (this.canvas.drag) this.canvas.dragEnd(cx);
      if (this.held !== h) return;
    }
    if (this.gesture()) { this.holdOn(cx); return; }
    this.held = null;
    // ((S2A) Taken in stages too (takeSoon).)
    this.takeSoon(h.pic, cx, h.read ?? 0, h.wall ?? 0, err => {
      const why = shown(`${err?.message ?? err}`);
      this.fail({ code: "undrawable", message: why }, cx);
      if (this.pic) { const P = this.pic; this.say(`comet couldn't draw comet-core's newest picture (${why}): this is the one before it`, cx, () => this.pic === P); }
    });
  }
  // ((S2A) Picture PIC taken outside the loop (a held one let go, the spaces joined again): in stages when it's heavy, as
  // the loop's (takeStaged), queued while another is being taken (the newest waits for the commit); OOPS(err) when it
  // can't be drawn.)
  takeSoon(pic, cx, read = 0, wall = 0, oops = null) {
    if (this.stagingNow()) { this.queued = { pic, read, wall }; return; }
    // ((CRASH2, the review's L4) As takeStaged: the newer of it and a picture left queued.)
    const q = this.queuedNewer(pic);
    if (q) ({ pic, read, wall } = q);
    this.parseMs = read;
    this.parseWall = wall;
    // ((CRASH) A thrown value that isn't an Error (QuickJS's null when it can't even make its out-of-memory error) goes on
    // as one that says so (asError), not as a null.)
    const run = async cx => { try { await this.takeStaged(pic, cx); } catch (err) { if (oops) oops(asError(err)); else throw asError(err); } };
    if (cx?.spawn) cx.spawn(run);
    else { try { this.take(pic, cx); } catch (err) { if (oops) oops(asError(err)); else throw asError(err); } }
  }
  fail(a, cx) {
    // (What the map and the hint line say: the code, and the engine's words, which can change under one code.)
    const said = p => JSON.stringify([p?.message ?? null, p?.help ?? null]), had = this.state, hadWords = said(this.problem);
    this.state = a.code;
    this.problem = a;
    // A slow, garbled or not-ready answer, or a picture that can't be drawn: the picture it has stays. A slow
    // engine or one not ready yet (still listing the space's folder) says so on the hint line meanwhile.
    if (this.pic && ["timeout", "garbled", "undrawable", "io"].includes(a.code)) {
      this.state = "ok";
      const lag = a.code === "timeout" || a.code === "io" ? trouble(a.code, a, this.platform).hint : null;
      // ((FIX-2Cv6, item 2) LAG_AT: when the lag began (drawHint: begun after a Safety step, its words take the line at once).)
      // ((FIX-2Cv7, item 2; REV-FIX-2Cv6's issue 3) And each change of its words: a lag begun before a step whose words change
      // inside its hold ("… took longer than 8 s …", "comet-core isn't ready yet") waited 2.1 s more.)
      if (lag !== this.lag) { this.lagAt = Date.now(); this.lag = lag; this.showHint(true); }
      return;
    }
    // ((COUNTS-2C, REV-MERGE-2M2e's finding 3) And the layout with it, as follow() lets go of it: treeReal and the flow's.)
    if (this.pic) { this.pic = null; this.L = null; this.seq = null; this.run = null; this.treeReal = null; this.flow?.letGo(); }
    // ((MOD-2C2, REV-MOD-2C1 finding 4) The ⚠ and chips' memos let go of the picture and layout gone, as at a commit: kept,
    // they held them until the bar drew again (the whole spell while hidden), and ⚠'s memo was another picture's.)
    this.alertsMoved();
    if (had !== this.state || hadWords !== said(a)) this.refresh({ top: true, map: true, insp: true, hint: true }, cx);
  }
  // ((Merge 6) V: a visible set made already (filter.js tick()), else visible() makes it.)
  relayout(V) {
    // ((S2A) A picture taken in stages meanwhile: this relayout is the drawn picture's, as before, and the staged one's
    // stages begin again from what it changed (takeStaged).)
    if (this.stage) this.stage.again = true;
    // ((FIX, item 6) A set handed to a staged relayout not begun yet (relaySoon's VIS) is older than this layout's: let
    // go, so that relayout makes its own.)
    if (this.relayWant) this.relayWant.vis = undefined;
    if (!this.pic) { this.L = null; return; }
    // ((LAYOUT-2C, the review of mod-2c's finding 8) Marked while it runs (layWork): a relayout Herdr cut off is seen by
    // cutMark and laid out again (cutOff), not left with the old chips' tree until the next layout.)
    // ((LAYOUT-2C2, the review of LAYOUT-2C's issue 7) Put back in a finally: Herdr's cut runs none, so the mark stays for a
    // cut alone; a relayout that throws leaves none (580c15a laid it out again, refresh and all, once a check). An earlier
    // job's mark (cut off, not seen yet) is kept through it: a job done meanwhile let it go, and with it cutOff's undoing
    // of what the cut left half done (the chips' counts one off for good).)
    const lay0 = this.layWork;
    this.layWork = lay0 || Date.now();
    try {
    // ((R2F-d) The layout's whole work on the safety limit's clock too (a timer's, a setting's, a pass's): (S2A) its turn
    // in the share of the last 2 s (safeTurn).)
    const w0 = Date.now();
    const now = this.now();
    // (A circle that has left the map since the picture came frees its hue.)
    const T = tries(shared("comet.try"));
    this.T = T;
    this.hues.take(this.pic, now, T);
    const vis = V !== undefined ? V : this.filters.visible(this.pic, now, T);
    // ((FT) The tree: tree.js lays it out with layout()'s options, the folders' chevrons and the group switch (treeLay); then
    // the flow (FF) adds its cables and heads. ((B2-X) The tree is the only map.)
    this.L = this.treeLay(this.pic, now, T, vis);
    this.alertsMoved();
    // ((FF) In tree mode the flow's cables and heads: flowTake.)
    this.flowTake(now, vis);
    // ((H2) Rows whose life ran out since: their files below the files Inspector's line.)
    this.histTake(this.pic, now);
    this.safeTurn(Date.now() - w0);
    // ((S2C) Its work, whether the next relayout from a timer or a setting is made in stages: relaySoon.)
    this.layWas = Date.now() - w0;
    // ((RENDERCUT-2C) The chips' counts for the new layout here, not in the bar's render, off the layout's time
    // (stageCommit's words).)
    this.countsReady();
    // ((BUSY-2Cb) And the rows' own work for it: warmRows.)
    this.warmRows();
    } finally { this.layWork = lay0; }
  }
  // ((M1) The tree's layout (FT's tree.js) for take() and relayout() alike: layout()'s options, the folders' chevrons
  // (treeOpen) and the group switch. A new picture in tree mode is laid out as a tree at once, not as boxes until the
  // next relayout.)
  treeLay(pic, now, T, vis, cx = null) {
    // ((FIX, item 7) Whole Mac's space keeps its own name (a group head says "Whole Mac"): its folder is /, the tree's
    // pinned root, which reads "/" by itself (FW handed the tree the space renamed "/").)
    // ((S2A) The safety limit's step 1 paces the loop's asks now (paceMs); no picture waits for a mark here. A staged
    // picture's layout before is given as a copy (layCopy, stage.js beforeOf): tree.js patches its rows in place, and the
    // drawn one stays whole until the commit; laid out and drawn in one turn, its own rows are patched as before.)
    // ((LAYOUT-2C) Copy on write unless the pointer holds the tree (stage.js beforeOf).)
    const B0 = this.L?.held ? this.treeReal ?? null : this.L, before = this.layHalf ?? (this.layCopy ? beforeOf(B0, !this.holds?.tree) : B0);
    // ((PT) The layout before is the tree's own, not the one a hold showed; while the pointer is on the tree, it holds
    // still: treeHeldOf.)
    // ((SPEED-2b) log: the visible set's change log of this picture, the index's entries follow it. (M7) Not in treeOpts:
    // treeHalf's half picture has no log of its own, so its index takes every entry, and the whole after it too.)
    const o = this.treeOpts(now, T, vis), lg = logOf(pic, this.filters?.health), real = treeLayout(pic, { before, ...o, log: lg });
    // ((FIX-2Cw3) The change log it was laid out from, for the next picture's (jumpOf: whether that one follows it).)
    real.logIx = lg?.ix ?? null; real.logN = lg?.n ?? null;
    this.treeReal = real;
    this.openMark(real, o.open, now);
    if (real.reopened?.length || real.letGo?.length) this.treeReopen(real.reopened ?? [], pic, real.letGo ?? []);
    return this.treeHeldOf(real);
  }
  // ((MOD-2C3d, REV-MOD-2C3c finding 5) When each folder with a key in the space's comet.tree.open last had a row in this
  // view's layouts of the space (OPEN, the value the layout read; a key starts its clock at the first layout that reads
  // it), for toggleRow: per space, only the keys the value holds.)
  openMark(L, open, now) {
    const sid = this.space?.id ?? null, ks = open && typeof open === "object" ? Object.keys(open) : [];
    if (sid == null || !(L?.row instanceof Map) || (!ks.length && !this.openSeenBy?.has(sid))) return;
    const M = (this.openSeenBy ??= new Map()), S = M.get(sid) ?? new Map();
    M.set(sid, S);
    for (const k of ks) if (L.row.has(k) || !S.has(k)) S.set(k, now);
    for (const k of S.keys()) if (!Object.prototype.hasOwnProperty.call(open, k)) S.delete(k);
    if (!S.size) M.delete(sid);
  }
  // ((S2A) treeLayout's options as treeLay gives them (and treeHalf).)
  treeOpts(now, T, vis) {
    const sid = this.space?.id ?? null;
    // ((FINAL-2C) The paths lit since the layout before, as this layout's tree takes them again (tree.js relit), kept for the
    // chips' counts too (counts: LiveCounts.take reads them again), so the chips follow the rows the tree draws lit.)
    const relit = this.flow?.takeRelit?.() ?? null;
    if (relit !== null) { const R = (this.countsRelit ??= new Set()); for (const p of relit) R.add(p); }
    return { width: this.layWidth(), now, ...this.nav.opts(), tries: T, visible: vis, open: this.treeOpen(),
      group: groupOf(shared("comet.try")), rowlife: rowLifeOf(stepLifeOf(shared(ROWLIFE))), floor: shared(FLOOR_KEY), foldto: shared(FOLDTO), listed: this.treeLs?.get(sid) ?? null,
      // ((MOD-2C6) Row life from the light: flow.js litOf, and the paths lit since the layout before.)
      lit: this.litFn(), relit, litRow: this.litRowFn(),
      cap: this.safe?.step >= 2 ? SAFE_NEWEST : undefined, busyOpen: showOn(shared(SHOW_BUSY)) };
  }
  // ((S2A) Whether staged picture St's tree is a cold one worth two turns: no layout of its space to work from,
  // COLD_SPLIT entries or more.)
  // ((MOD-2C6, the lead's call, Dec 14 18:55) The time a touch lives its Row life from: its row's light (flow.js litOf).)
  litFn() { return this.litBound ??= (p, t) => (this.flow ? this.flow.litOf(p, t) : t); }
  // ((FIX-2Cs, item 4) The time path P's row (entry E, its newest touch T0) lives its Row life from: its longest part's light
  // (flow.js litRowOf), each part living its own from its own.)
  litRowFn() { return this.litRowBound ??= (p, e, t0, floor) => (this.flow ? this.flow.litRowOf(p, e, t0, floor) : t0); }
  // ((ALERT-2Ce, REV-ALERT-2Cc's finding 3) When a held alert's entry as it was (alertCount's OLD, tabs.js alarmShown) stops
  // being drawn as one: lens.js alarmEnd from its alert touch's light, the one layout L kept for it (L.alarmK, by keptLit,
  // as tabs.js brightUnder's), since flow.js keeps a path's newest touch's light alone: a stat lit since gives cat's read its
  // own time, and ⚠ would drop up to a cable's wait before the red row.)
  heldAlarmEnd(L, lit) {
    const K = L?.alarmK instanceof Map ? L.alarmK : null, life = L.rowlife * 1000;
    return e => { const k = K !== null && e ? K.get(e.path) : undefined; return alarmEnd(e, undefined, life, L.floor, k !== undefined && k[0] > -Infinity && k[1] > -Infinity ? keptLit(lit, k[0], k[1]) : lit); };
  }
  // ((TRACK-2C) ALERT-2Ce's alarmRule went with the search's alert rule (treevis.js): a search lets no other process in.)
  // ((FIX-2Cw3, INV-2D's F2) Or a big jump from the drawn layout, a tree of the same space: COLD_SPLIT more paths live in the
  // picture than it has (jumpOf), as a pane back from comet's layout met (603 -> 3,902 paths in one tree turn, past Herdr's
  // 500 ms on the Cloud Desktop: rnd-gp16-s17). Its parts are laid out as from none (treeHalf), its whole from them with the
  // drawn layout's fold-back memory, busy folders and alerts' kept lights (St.jump: stageRun), so it ends as laid out at once.)
  splitsCold(St) {
    const pic = St.pic, B = this.L?.held ? this.treeReal : this.L, sid = pic?.space?.id ?? null, n = (pic?.files?.length ?? 0) + (pic?.outside?.length ?? 0);
    St.jump = null;
    if (n < COLD_SPLIT) return false;
    if (!(B?.mode === "tree" && B.spaceId === sid)) return true;
    if (!JUMPS.on || this.jumpOf(St, B, n) < COLD_SPLIT) return false;
    JUMPS.split++;
    St.jump = { spaceId: sid, kept: B.kept, busyKeys: B.busyKeys, alarmK: B.alarmK ?? null };
    return true;
  }
  // ((FIX-2Cw3) How many more paths are live in picture St.pic (N entries) than drawn layout B has: each by its newest touch
  // (above Row life's floor, within Row life of the picture's clock), B's by its rows' paths (rowOf). Known to be under
  // COLD_SPLIT with no pass when the entries alone are fewer than COLD_SPLIT more, or when the picture's change log (treevis.js
  // logOf) follows the one B was laid out from (treeLay: logIx, logN) and names fewer than COLD_SPLIT entries with the paths lit
  // since (flow.js relit): no other path can have come alive. Else one pass over the entries (JUMPS.passes): his reel's pictures
  // hold ~4,140 against ~600 laid out, so before the log's word nearly every tree turn made one.)
  jumpOf(St, B, n) {
    const pic = St.pic, had = B.rowOf instanceof Map ? B.rowOf.size : 0;
    if (n - had < COLD_SPLIT) return n - had;
    const log = logOf(pic, this.filters?.health), more = this.flow?.relit?.size ?? 0;
    if (log !== null && !log.dup && log.ix === B.logIx && log.n === B.logN + 1 && log.changed.length + more < COLD_SPLIT) return log.changed.length + more;
    JUMPS.passes++;
    const at = Number(St.base ?? pic?.at), from = at - feedLife(), floor = floorFor(shared(FLOOR_KEY), at);
    let live = 0;
    for (const l of [pic?.files, pic?.outside]) if (Array.isArray(l)) for (const e of l) {
      const t = Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null;
      if (t !== null && t > from && t > floor) live++;
    }
    return live - had;
  }
  // ((S2A) St's picture's first half laid out (its files and outside entries' first halves; nobody draws it), as the
  // layout before its whole: its fold-back memory and busy folders let go, so the whole is laid out as from none.)
  // ((RENDERCUT-2C) SHARE of its entries (a half before, now a quarter, a half, three quarters), each from the part before.)
  // ((FIX-2Cw3) A jump's parts (St.jump) read the drawn layout's alerts' kept lights as the whole laid out at once from it would
  // (its alarmK), and nothing else of it.)
  treeHalf(St, T, share = 0.5) {
    const pic = St.pic, J = St.jump ?? null, B = St.half ?? null;
    const half = l => Array.isArray(l) ? l.slice(0, Math.ceil(l.length * share)) : l;
    const before = J === null ? B : B === null ? { mode: "tree", spaceId: J.spaceId, alarmK: J.alarmK } : { ...B, alarmK: J.alarmK };
    const L1 = treeLayout({ ...pic, files: half(pic.files), outside: half(pic.outside) }, { before, ...this.treeOpts(St.base, T, St.vis) });
    L1.clearKept?.();
    L1.busyKeys = new Set();
    return L1;
  }
  // ((T2, S2A) The safety limit (shared comet.safety, on unless false). Its clock: each picture's longest stage (safeTook,
  // from tookStages: the answer's reading is one) and the share of the last SAFE_WINDOW_MS spent in pictures' and layouts'
  // turns (safeTurn: wall time). Over SAFE_STAGE_MS three pictures running (SAFE_RUNS), or over SAFE_SHARE of the time, it
  // steps in: 1, the loop asks at most every PACE_SAFE_MS (paceMs); 2 (still over at step 1; the share judged once a whole
  // window has passed at that step): each folder shows its newest SAFE_NEWEST rows and "+N more". It steps back one once
  // both are under SAFE_BACK of their limits for SAFE_HOLD_MS (a step's start counts as fitting; while a step is on one
  // timer looks again, so a quiet spell steps back too); the hint line says which step is on.)
  safeOf() { return this.safe ??= { step: 0, runs: [], since: 0, turns: [], fits: null, due: false }; }
  safeTurn(ms) {
    if (!(ms > 0)) return;
    const S = this.safeOf(), now = Date.now(), T = S.turns ??= [];
    T.push({ at: now, ms });
    while (T.length && T[0].at <= now - SAFE_WINDOW_MS) T.shift();
  }
  safeShare(now = Date.now()) { return shareOf(this.safeOf().turns ?? [], now, SAFE_WINDOW_MS); }
  safeTook(ms, cx) {
    const S = this.safeOf();
    if (!safetyOf(shared(SAFETY))) { if (S.step) this.safeStep(0, cx); S.runs = []; S.fits = null; return; }
    S.runs.push(ms);
    if (S.runs.length > SAFE_RUNS) S.runs.shift();
    S.took = Date.now();
    this.safeLook(cx);
  }
  safeLook(cx) {
    const S = this.safeOf(), now = Date.now(), share = this.safeShare(now);
    const slow = S.runs.length >= SAFE_RUNS && S.runs.every(x => x > SAFE_STAGE_MS);
    const busy = share > SAFE_SHARE && (S.step === 0 || now - S.since >= SAFE_WINDOW_MS);
    // (No picture for SAFE_HOLD_MS: the last ones' stages no longer say how the work goes, the share does.)
    const quiet = now - (S.took ?? -Infinity) >= SAFE_HOLD_MS;
    const fits = (quiet || S.runs.every(x => x < SAFE_STAGE_MS * SAFE_BACK)) && share < SAFE_SHARE * SAFE_BACK;
    if (!fits) S.fits = null; else S.fits ??= now;
    if ((slow || busy) && S.step < 2) this.safeStep(S.step + 1, cx);
    else if (fits && S.step > 0 && now - S.fits >= SAFE_HOLD_MS && now - S.since >= SAFE_HOLD_MS) this.safeStep(S.step - 1, cx);
    if (S.step > 0) this.safeSoon(cx);
  }
  // (While a step is on: one timer looks again SAFE_HOLD_MS on; none once it's off.)
  safeSoon(cx) {
    const S = this.safeOf();
    if (S.due || !cx?.timer || this.closed) return;
    S.due = true;
    cx.timer.after(SAFE_HOLD_MS, cx => {
      S.due = false;
      if (this.closed || !S.step) return;
      if (!safetyOf(shared(SAFETY))) { this.safeStep(0, cx); return; }
      this.safeLook(cx);
    });
  }
  safeStep(step, cx) {
    const S = this.safeOf();
    const was = S.step;
    S.step = step; S.since = Date.now(); S.runs = []; S.fits = Date.now();
    // ((P4) Said on the hint line's left as a soft note: the words of a part under the pointer (a row's full name) win.)
    // ((PC-2Ce) Only the step back to off: while a step is on, hintNow draws its words at the line's right end, so the
    // note said them twice on one line (dim left, amber right); the line drawn again at once for them.)
    // ((FIX-2Cv, REV-FIX-2Ck's Medium) A new step ends the last step's note: the step back to off's, said under NOTE_MS
    // before a step came on, stayed on the line's left beside that step's amber words ("Safety limit off: …" and "Safety
    // limit on: …" on one line, up to 6 s). A note about anything else stays.)
    if (this.note?.text === SAFE_WORDS[0]) this.note = null;
    // ((FIX-2Cv2, item 1; REV-FIX-2Cv's issue 3, the lead's call) A step that comes on or changes takes the line from a note
    // that takes the whole line beside its words (too long for the room left of them, as every note is in RAM's 565 px pane),
    // so the step's amber words show from its frame: a step 1 s into such a note drew none for 4.9 s, the note's 6 s run out
    // first. One that fits beside them stays.) ((FIX-2Cv6, item 3; REV-FIX-2Cv4's issue 3, the lead's call) It isn't ended
    // any more: it waits out the step's hold (drawHint: said before the step) and comes back for the rest of its NOTE_MS, as
    // the back-on-screen words do. Ended here, a double-click's answer in a 565 px pane showed 0.5-0.9 s of its 6 s.)
    // ((FIX-2Cv3, item 1; FIX-2Cv2's what's left 2, the lead's call) And its words hold the line for SAFE_LINE_MS (safeHeld,
    // drawHint): in RAM's 565 px pane the lag words, the back-on-screen words (up to SINCE_MS) and the search's typing words
    // took the whole line while they showed, so a step that came on meanwhile wasn't drawn. After it, words still true take
    // the line again (the lag while it lasts, the typing while he types).)
    // ((FIX-2Cv4, item 3; REV-FIX-2Cv2's Low) The hold's SAFE_LINE_MS count from the first frame its words are drawn (hintNow
    // sets lineTill then); till then it holds too (safeHeld). Counted from the step, a hold his pointing outlasted held
    // nothing: with the lag standing, the step's amber words were never drawn once he let go (16 s and counting).)
    // ((FIX-2Cv4, item 4; REV-FIX-2Cv2's Low, the lead's call) Back-on-screen words standing at the step wait out its hold
    // with the lag (drawHint) and come back while their minute lasts, as after the step back to off: ended here, a build
    // running as the pane came back drew them about 0.4 s, its catch-up stepping the limit in, and never again.)
    if (step > 0 && step !== was) { S.lineAt = Date.now(); S.lineTill = null; }
    if (step === 0 && was > 0) { this.say(SAFE_WORDS[0], cx); this.note.soft = true; }
    else if (step > 0) this.showHint(true);
  }
  // ((S2A) The loop's pace (ms): PACE_MS, PACE_SAFE_MS at the safety limit's step 1; the wait left before the next ask,
  // PACE after the last picture's answer (paceFrom; paceOn: it cost PACE_WORK_MS or more), else none.)
  paceMs() {
    if (this.safe?.step >= 1 && safetyOf(shared(SAFETY))) return PACE_SAFE_MS;
    // ((MD) By what the last picture cost (wall time): about PACE_SHARE of the main thread, 100 ms to 250 ms.)
    return Math.max(PACE_MIN_MS, Math.min(PACE_MS, Math.round((this.workWas ?? 0) / PACE_SHARE)));
  }
  paceLeft() { return this.paceOn && Number.isFinite(this.paceFrom) ? Math.max(0, this.paceFrom + this.paceMs() - Date.now()) : 0; }
  // ((S2A, B2-Y's finding) A gesture going on: the free map's (a drag, the Inspector's edge, a wheel or pinch step within
  // HOLD_MS: canvas.js busy) or a scroll of the list (a wheel over it within SCROLL_SETTLE_MS: the list's own scroll, a
  // busy row's hover list; (S2C) or over the files Inspector: its list, its history half; (FIX) or over the process
  // Inspector: its comet list, its history half; wheelAt). The heavy passes wait
  // for its end (a picture's stages, the search's pass, a timer's relayout):
  // gestureLeft, the ms until it may have ended (0: none).)
  gestureLeft() {
    const by = this.list?.scroll?.byHand, w = this.wheelAt, last = Math.max(Number.isFinite(by) ? by : -Infinity, Number.isFinite(w) ? w : -Infinity);
    const list = last > -Infinity ? SCROLL_SETTLE_MS - (Date.now() - last) : 0;
    return Math.max(list, this.canvas?.busy?.() ? HOLD_MS : 0, 0);
  }
  gesture() { return this.gestureLeft() > 0; }
  // ((T2) The safety limit's words while a step is on (null: off), for the hint bar's right side (its drawer's to show).)
  safeWords() { return this.safe?.step > 0 && safetyOf(shared(SAFETY)) ? SAFE_WORDS[this.safe.step] : null; }
  // ((T2b) The hint bar: drawHint's line, and while a step of the safety limit is on its words at the right side in
  // amber, over whatever the line has there (the header's own ground under them), so they always show. (P1b) In tree
  // mode at the line's own size: its 13 px words, 16 px in (draw.js hintLine's TREE), not the old 1.25x.)
  hintNow(cx) {
    const el = this.drawHint(cx), words = this.safeAside ? null : this.safeWords();
    if (!words) return el;
    // ((FIX-2Cv4, item 3) The first frame a step's words are drawn starts their hold of the line (safeStep, safeHeld), and one
    // timer draws the line again at its end.)
    const S = this.safe;
    if (S?.lineAt != null && S.lineTill == null) { S.lineTill = Date.now() + SAFE_LINE_MS; cx?.timer?.after(SAFE_LINE_MS + 50, () => { if (!this.closed) this.showHint(true); }); }
    const SB = this.safeBox();
    return el.child(div().id("hint-safety").absolute().right(0).top(0).h_full().flex().items_center().pl(SB.pl).pr(SB.pr)
      .bg(lookSee(HEADER_BG, this.see.panels)).text_size(SB.size).whitespace_nowrap().text_color(AMBER).child(words));
  }
  // ((M7) The safety words' box on the hint line: its padding and text size (P1b: the hint bar's 13 px and 16 px a side in
  // tree mode), for hintNow's drawing and drawHint's room for the line's own words (P4), so the two agree.)
  safeBox() {
    const pane = this.form === "pane", tree = this.treeOn();
    return { pl: tree ? 16 : 16 * U, pr: tree ? 16 : (pane ? 10 : 24) * U, size: tree ? HINT_TEXT : 13 * U };
  }
  // ((FIX-2Cv2, item 1) The hint line's room left of the Safety limit's words SW as hintNow draws them (safeBox), the whole
  // line with none: drawHint's ROOM, so the two agree.)
  hintRoom(sw) {
    if (!sw) return this.winW;
    const SB = this.safeBox();
    return this.winW - (textW(sw, SB.size) + SB.pl + SB.pr);
  }
  // ((FIX-2Cv3, item 1) Whether a step's words hold the line now (SAFE_LINE_MS from a step that came on or changed;
  // (FIX-2Cv4, item 3) from the first frame its words were drawn, and from the step till then).)
  safeHeld() { const S = this.safe; return this.safeWords() !== null && S?.lineAt != null && !(Date.now() >= (S.lineTill ?? Infinity)); }
  // ((T2b) The tree's own settings (shared comet.rowlife, comet.foldto, comet.safety; C2's settings window writes them): a
  // change lays the map out again at once (render watches them), not at the next picture or tick.)
  treeKeysSeen(cx) {
    // ((MOD-2C4, item 7) And the space's folders opened and closed by hand (comet.tree.open.<space>): another copy's click,
    // or a close given way to, laid out in this one at once, so the layout and every pane agree.)
    const k = JSON.stringify([shared(ROWLIFE) ?? null, shared(FOLDTO) ?? null, shared(SAFETY) ?? null, this.space ? shared(`comet.tree.open.${this.space.id}`) ?? null : null]);
    if (k === this.treeKeys) return;
    const was = this.treeKeys;
    this.treeKeys = k;
    // ((FIX-2Cv7, item 1; REV-FIX-2Cv6's issue 1) The Safety limit turned off: with no cap the +N counts nothing (flow.js
    // wire), so its pill and words go in the next frame (capOff), not with the relayout's take (a heavy one's stages later).)
    const off = was !== undefined && !safetyOf(shared(SAFETY));
    if (was !== undefined && this.pic) cx.timer.after(0, cx => { if (off) this.capOff(cx); if (this.pic) this.relaySoon(cx); });
  }
  // ((FIX-2Cv7, item 1) The cable cap gone (the Safety limit turned off): the flow's +N let go now, the Circles part (its pill)
  // drawn again and the pill's words let go with it (capSeen).)
  capOff(cx) {
    const F = this.flow;
    if (!F) return;
    // ((FIX-2Cv8, item 2; REV-FIX-2Cv7's Nit 2) And the cap out of the flow's context now, the +N or none: it kept the take's
    // 64 till the relayout's take (a heavy one's stages later), so a step's recount in between (a cut cable's drop: flow.js
    // step) held back and counted again, and the pill came back after the limit was off.)
    if (F.ctx) F.ctx.cap = Infinity;
    if (!(F.capped > 0)) return;
    F.capped = 0; F.capTill = Infinity;
    this.mapPart?.circles?.set_props({ key: this.pk });
    this.capSeen(cx);
  }
  // ((FIX-2Cv7, item 1) The pill's words on the hint line follow its count as the flow has it now (a frame's step counting
  // again: flow.js step; the cap gone, capOff), and go with the pill: they were taken at a refresh alone, so the count a step
  // let go stayed in the hovered words ("40 cables not drawn: … Safety limit is on" beside "+9", or with no pill).)
  capSeen(cx) {
    const n = this.L?.mode === "tree" && this.flow?.capped > 0 ? this.flow.capped : 0;
    if (n === this.capSaid) return;
    this.capSaid = n;
    if (!this.hovers.some(h => h.el === "flow-capped")) return;
    if (!n) this.hovers = this.hovers.filter(h => h.el !== "flow-capped");
    this.showHint(false);
  }
  // ((T2) A folder opened by hand lists its entries on disk: comet-core ls with its real place, once until it's closed;
  // the answer (entries, why) kept per space and key for the layout (O.listed); its why on the hint line.)
  treeList(r, cx) {
    const sid = this.space?.id ?? null, m = this.treeLs ??= new Map(), got = m.get(sid) ?? new Map();
    m.set(sid, got);
    if (!r || r.kind !== "dir" || typeof r.real !== "string") return;
    if (r.open) { got.delete(r.key); return; }
    if (got.has(r.key)) return;
    got.set(r.key, { entries: null, why: null });
    cx?.spawn?.(async cx => {
      const sp = this.lsSpace(r), a = await core(sp ? ["ls", r.real, "--space", sp] : ["ls", r.real], OPEN_TIMEOUT);
      if (this.closed || m.get(sid) !== got || !got.has(r.key)) return;
      const ans = a.ok && a.answer.kind === "ls" ? a.answer : null;
      got.set(r.key, { entries: Array.isArray(ans?.entries) ? ans.entries : [], why: ans ? ans.why ?? null : a.message ?? null, more: Number(ans?.more) || 0 });
      if (ans?.why) this.say(`${shown(r.name)} ${ans.why}`, cx);
      // ((FIX, item 6) Its arrival laid out in stages when the latest layout was heavy (relaySoon, as a timer's); the click
      // that opened it was laid out at once (toggleRow).)
      if (this.pic && (this.space?.id ?? null) === sid) this.relaySoon(cx, { map: true, insp: true, hint: true });
    });
  }
  // ((T2b, E8) The space an ls of row R goes with (--space): the space whose folder holds R's place (the deepest: an
  // added space's for its rows), else the shown one's (Whole Mac's "mac"). comet-core lists a folder in one of macOS's
  // protected ones (Desktop, Documents, Downloads, ...) only for a space whose folder is inside it.)
  lsSpace(r) {
    let id = this.space?.id ?? null, best = -1;
    for (const s of this.L?.spaces ?? []) {
      const f = s?.folder;
      if (typeof f !== "string" || typeof s.id !== "string" || f.length <= best) continue;
      if (f === "/" || r.real === f || r.real.startsWith(`${f}/`)) { id = s.id; best = f.length; }
    }
    return id;
  }
  // Before the map is drawn again (a new layout, a new pick): a pick that went away is dropped, and so is
  // a part under the pointer that isn't drawn any more (GPUI sends no exit for an element that's gone): a
  // box, a circle, a name tag (drawn only for some circles, and for the picked one: draw.js circleEl), the
  // top bar's counts (they change only with a picture, which redraws the map too), the strip's boxes and
  // circles, the path's parts (they change with the folder shown).
  prune() {
    const L = this.L, S = L?.strip;
    // ((FIX-2Cx, item 5 (c)) Only against a layout: the living layout's follow restores the space's pick (Nav restore) and draws
    // again before its first layout comes, and dropped then (no layout finds nothing) it came back without the pick he left.)
    if (this.sel && this.L && !this.find(this.sel)) this.sel = null;
    // ((B2-X) A head's core and its name tag alike: the boxes' name rule (canvas.js tagged) went with them.)
    const here = new Set(L ? [...L.order.map(x => x.id), ...L.circles.flatMap(c => [`core:${c.id}`, `tag:${c.id}`]),
      ...L.more.map(x => x.id), "band"] : []);
    if (S) { for (const x of S.items) here.add(x.id); for (const c of S.circles) here.add(`score:${c.id}`); if (S.more) here.add(S.more.id); here.add("strip"); }
    for (const p of this.nav.parts()) here.add(`top-path:${p.path}`);
    // (The corner controls' parts drawn now: canvas.js corners().)
    const plan = this.canvas.corners();
    if (L && plan.nest) for (const x of plan.nest === "full" ? ["nest-fewer", "nest-value", "nest-more"] : ["nest-fewer", "nest-more"]) here.add(x);
    if (L && plan.zoom) for (const x of plan.zoom === "wide" ? ["zoom-out", "zoom-level", "zoom-in", "zoom-fit"] : plan.zoom === "small" ? ["zoom-out", "zoom-in", "zoom-fit"] : ["zoom-fit"]) here.add(x);
    // (Part B2) The comet count's parts, the filters in the top bar, the kind chips' menu.
    if (L && plan.nest && this.canvas.countShows()) for (const x of ["count-fewer", "count-value", "count-more"]) here.add(x);
    if (this.space && this.state !== "remote") for (const x of ["top-find", "top-whole", ...FILTER_KINDS.map(k => `top-kind:${k}`)]) here.add(x);
    // ((CUR) The search field's ✕, while it holds a search.)
    if (this.space && this.state !== "remote" && this.filters.find) here.add("top-find-clear");
    if (this.filters.menu) for (const k of FILTER_KINDS) here.add(`kind-menu:${k}`);
    if (this.pic?.missed > 0) here.add("top-missed");
    if (this.tracked()) { here.add("top-track"); here.add("top-track-x"); }
    if (this.pic?.unseen > 0) here.add("top-alerts");
    // ((C2) The ⚠ kind chip (tree mode's top bar).)
    if (this.space && this.state !== "remote" && this.treeOn()) here.add("top-kind:alert");
    // ((FTop) The tabs drawn now, their ✕s and the "+N".)
    for (const x of this.tabsDrawn ?? []) here.add(x);
    // ((FTop2) The "…" button gone (the bar wide enough again): its words let go.)
    if (!this.overGone?.length) this.hovers = this.hovers.filter(h => h.el !== "top-overflow");
    // ((POLISH-2Cc, REV-POLISH-2C's issue 3) The cable cap's pill while it's drawn (flowdraw.js capBox: something capped, in
    // tree mode): the flow is taken again before this refresh, so a storm's end lets the pill's words go with it ("0 more
    // processes are touching files now…" stood on the hint line, its listener gone with the pill).)
    if (this.L?.mode === "tree" && this.flow?.capped > 0) here.add("flow-capped");
    // ((FIX-2Cv7, item 1) The count the pill's words were told here (capSeen tells them a step's count after it).)
    this.capSaid = this.L?.mode === "tree" && this.flow?.capped > 0 ? this.flow.capped : 0;
    this.hovers = this.hovers.filter(h => !/^((file|dir|out|core|tag|more|else|score|row|top-path|top-kind|kind-menu|top-tab|top-tab-x):|band$|top-tab-more$|strip$|smore$|nest-(fewer|value|more)$|count-(fewer|value|more)$|zoom-(out|level|in|fit)$|top-(missed|alerts|find|find-clear|whole|track|track-x)$|flow-capped$)/.test(h.el) || here.has(h.el));
    // ((R2F-e) A tree row's hover goes with its row (`row:` above; L.order is the tree's rows): the engine stopped, the
    // map gone, its words with it. The list's row under the pointer let go too, so the row back under it later says
    // its words again.)
    this.rowLetGo();
  }
  rowLetGo() {
    // ((M6, R2F-e with R2F-b) An entry of a busy row's hover list (list.js entryHot: its slot, its busy row's key as
    // parent) goes with its busy row: its own path is no tree row, the busy row stays folded.)
    const hot = this.list?.hot, key = hot ? (hot.slot != null ? hot.parent : hot.key) : null;
    if (hot && !(this.L?.row instanceof Map && this.L.row.has(key))) this.list.hot = null;
  }
  // Rebuilds the parts named (each a nested view) and keeps the fades going.
  // The Inspector's words are worked out here, not in its render.
  refresh(what, cx) {
    const n = this.hovers.length;
    // (A new layout: the canvas keeps its view on the map, the space's own the first time, Fit for a new folder
    // shown, and finds what's under the pointer again.)
    if (what.map || what.top) this.prune();
    // ((PT) What's pointed at, linked on the new layout.)
    if (what.map) this.pointTake(cx);
    // ((M7) An open menu with the bar: the "…" menu's rows say the bar's states (overNow).)
    if (what.top) { this.top.set_props({ key: this.pk }); this.kinds?.set_props({ key: this.pk }); if (this.menu) this.menuPart.set_props({ key: this.pk }); }
    // ((FTop) The kind chips' counts changed with the map (a picture, a box's ticks running out): the bar again. ((M7) The
    // kinds menu with it, as with the bar's own redraw: it hangs under the chips, whose widths follow their counts; since
    // SPEED-2b the chips count live files, so most busy pictures change them.)
    // ((ALERT-2Cc) Or ⚠'s alone (an alert's look ending while its row lives on, a details read since: 👁 the same).)
    else if (what.map && this.top && (JSON.stringify(this.counts(true)) !== this.countsKey || this.alertCount() !== this.alertsKey)) { this.chipsCounted(); this.kinds?.set_props({ key: this.pk }); }
    if (what.map) { this.canvas.redraw({ canvas: true, world: true }, cx); this.fixedParts(); }
    if (what.insp) {
      this.D = this.describe();
      this.runTickSoon(cx);
      const ids = new Set(inspectorIds(this.D));
      // (U1, FP1) Its frame's grips; (IG1) its pin and, while it's off screen, the chip that points to it.
      for (const x of [...gripIds("insp"), "insp-pin", "insp-chip"]) ids.add(x);
      // ((FW) Whole Mac's running commands and a top row's ✕.)
      for (const x of this.macIds()) ids.add(x);
      this.hovers = this.hovers.filter(h => !h.el.startsWith("insp-") || ids.has(h.el));
      // ((F3) The row naming a place gone from the Inspector: its hover ends there, GPUI tells no exit for it.)
      if (this.place && !ids.has(this.place.el)) this.placeHover(undefined, this.place.el, cx);
      // ((UX1) And a comet row's spread: back to the view before.)
      if (this.spread && !ids.has(this.spread.el)) this.spreadHover(undefined, this.spread.el, cx);
      this.insp.set_props({ key: this.pk });
      // (A pane's Inspector comes over the map and goes; (FP1) any form's.)
      const over = this.inspShown();
      if (this.over && over !== this.inspOver) {
        this.inspOver = over;
        this.over.set_props({ key: this.pk });
        // (The corner controls share what the Inspector leaves of the map: canvas.js corners().)
        this.canvas.redraw({ canvas: true }, cx);
        this.fixedParts();
        // ((F3) And what centers the view: a fitted view fits that part again, the comet followed back to its middle.)
        // ((FP1) The map laid out again first when its room is another width: freeLaid.)
        this.freeLaid(cx);
        this.canvas.cutMoved(cx);
      }
    }
    // (A2b) The lines from the comet list: with the map and with the Inspector's rows; a row under the pointer gone, its
    // family no longer lit.
    if (what.map || what.insp) { this.lines.set_props({ key: this.pk }); this.relight(cx); }
    // ((FI) The files Inspector's rows: what the map shows now.) ((M8b, FRAMES-A's cut 6) Not at the history's age tick
    // while pictures come: filesFolded.)
    // ((LAYOUT-2C3, option 1) A chip click's second turn (WHAT.filesLater): left to its third (made meanwhile by a refresh
    // inside this one: none waits, clickRestNow).)
    if (what.map || (what.insp && !this.filesFolded(what))) { if (what.filesLater) what.filesLater.due = true; else this.filesShown(cx); }
    // ((M4: FP2's leave with the Inspectors' rows) A part pointed at gone from under the pointer with this redraw (a row of
    // either Inspector whose hover was dropped above, after pointTake looked): let go now, as a leave (pointLeft).)
    if ((what.map || what.insp) && this.hovers.length !== n) this.pointLeft(cx);
    // (A part under the pointer gone: the words of what's under it now.)
    if (what.hint) this.showHint(true);
    else if (this.hovers.length !== n) this.showHint(false);
    if (what.map || what.insp) this.keepFading(cx);
    // (RX3) A search pass unfinished: it goes on a frame later.
    this.filters.goOn(cx);
  }
  // (M2) The map's fixed parts, redrawn only when what they show can have changed: the strip "elsewhere"
  // while a folder is shown (and once as it goes), the nesting's control when its numbers or its eye change.
  fixedParts() {
    const nk = this.fixedKey();
    // ((LIFE-2C) Told first, the key kept after: a set_props Herdr refuses leaves the key as drawn, so the next call tells it.)
    if (nk !== this.nestWas) { this.nest.set_props({ key: this.pk }); this.nestWas = nk; }
    // ((LIFE-2C) The shared values in it as drawn now, for render's watch (fixedSeen).)
    this.nestSeen = this.fixedShared();
  }
  // (Every value NestPart draws, as one key: fixedParts tells it when the key changed.)
  fixedKey() {
    // ((SHOW-M2, the owner's bug: the Row life stepper kept showing 10 s after he set 3 s) Tree mode's bottom controls
    // (drawNest: list.js ctlEl with the Row life stepper, the 🧹 and the text size): every value they draw, their place too.)
    // ((LIFE-2C, the owner Dec 16: "it only updates on the hint bar and not there on the widget") With a layout or none:
    // drawNest draws them in a view with no picture as well (a docked pane showing no space yet, the layout with no space
    // marked, a space's first picture not in, comet-core away), where SHOW-M2's key was "" before and after a step, so the
    // stepper kept its old value while the hint line said the new one.)
    const C = this.treeOn() ? this.list?.geo?.()?.ctl ?? null : null;
    // ((SHOW-M4, the review of SHOW-M2's nit) The list's glides too: ctlEl reads it (it flips once, when comet first knows its size).)
    if (C) return JSON.stringify(["tree", C.x, C.y, C.w, C.h, shared(ROWLIFE_KEY) ?? null, this.list.text(), this.histAny(), this.form, this.see?.panels ?? 0, Boolean(this.list.geo().glides)]);
    // (Part B2: the comet count beside them, while it fits, and its N.)
    const plan = this.canvas.corners().nest;
    return this.L && plan ? `${this.canvas.span().x0}/${plan}/${this.canvas.countShows()}/${this.filters.count}/${this.canvas.lifeShows()}/${this.filters.ticks().tick_s}` : "";
  }
  // ((LIFE-2C) The shared values the bottom controls draw: Row life, the text size (this form's), History (the 🧹's lit).)
  fixedShared() { return JSON.stringify([shared(ROWLIFE_KEY) ?? null, this.list?.text?.() ?? null, shared(HISTORY) ?? null]); }
  // ((LIFE-2C) From every render of the copy's root. Herdr draws each copy's root again for a shared change and never a
  // nested part (v0.1.21 watch.rs refresh: the application's view alone), so a value the bottom controls draw changed
  // elsewhere (the settings window's Row life, text size or History; another copy's step) reaches NestPart only through
  // here: a turn on (render can't set_props), the tree at the text size now (list.js changed: its geometry's key, as the
  // control's own click draws it), then fixedParts. ((MERGE-2M2i, REV-RLLIFE-2C's nit) The timer asked for first, the flag
  // set after: a render cut off between the two leaves no flag up for good, only, at worst, one timer more.)
  fixedSeen(cx) {
    if (this.closed || this.fixedDue || !cx?.timer || this.fixedShared() === this.nestSeen) return;
    cx.timer.after(0, cx => { this.fixedDue = false; if (this.closed) return; if (this.list?.on?.()) this.list.changed(cx); this.fixedParts(); });
    this.fixedDue = true;
  }
  // (F3) Whether a view shows space ID: this copy (what it should show), the mark, a pane comet.panes names.
  showsSpace(id) { return this.nav.want() === id || this.nav.othersShow(id); }
  // (A2b) The terminal tracked here (shared comet.track, for this copy's space), or null.
  // ((FIX-2Cr, item 5; the lead's call) Not while its space is one Herdr closed (the gone state): no tracking chip beside "The marked
  // space isn't one of Herdr's spaces any more" (the review's probe B4), the track itself forgotten after the render.)
  tracked() { const t = trackOf(); return t && this.space && !this.space.missing && t.space === this.space.id ? t : null; }
  // (U2) A HEAP row dragged from RAM, the pointer moving (this pane's window observer: RAM's drag is its own pointer
  // tracking, not a GPUI drag): over the pane (its map, its Inspector, its top bar) it shows it takes it, an amber
  // outline round its map and the hint line's words; the button no longer held, the drag is over here. The keyboard
  // stays where it is (RAM's side column holds it during the drag: Esc stops it there).
  heapMove(e, cx) {
    const over = e?.pressed_button === "left" && Boolean(heapDragOf()) && inside(e);
    // ((FTop) Whole Mac takes it on its process Inspector only: its drop outline turns amber while it's over it.)
    const ins = over && isMac(this.space?.id) && this.overInsp(e);
    if (ins !== Boolean(this.heapInsp)) { this.heapInsp = ins; this.insp?.set_props({ key: this.pk }); if (over === Boolean(this.heapOver)) { this.hint.set_props({ key: this.pk }); cx.notify(); } }
    if (over === Boolean(this.heapOver)) return;
    this.heapOver = over;
    cx.notify();
    this.hint.set_props({ key: this.pk });
  }
  // Its release (a window observer: before RAM's own timers, which clear the drag 60 ms on): over this pane, it tracks
  // that terminal (shared comet.track {space, terminal, label, at}: comet's own track rules then, its chip and filter),
  // this pane first pointed at the terminal's space when it shows another (as @ points it, nav.js point); anywhere
  // else, nothing.
  heapUp(e, cx) {
    const d = heapDragOf(), over = inside(e), was = this.heapOver;
    this.heapOver = false;
    if (was) { cx.notify(); this.hint.set_props({ key: this.pk }); }
    if (this.heapInsp) { this.heapInsp = false; this.insp?.set_props({ key: this.pk }); }
    if (!d || !over) return;
    // ((FTop) Whole Mac shown here: the terminal recorded by comet-core (track --space mac --terminal T on), dropped on
    // its process Inspector; anywhere else in the view, it says where.)
    if (isMac(this.space?.id)) { if (this.overInsp(e)) this.macTrack(d, cx); else this.say(`Let go on the process Inspector: ${MAC_NAME} records only the terminals dropped there`, cx); return; }
    const name = shown(String((spaces() ?? []).find(x => x.id === d.space)?.name ?? d.space));
    // ((A pane that can't point elsewhere, its record unknown, says so and tracks nothing: no view would show it.))
    // ((CAP-2Cj) A pane that came back is the one kept from the pick on: what the cap closed goes with the tracking's words.)
    // ((CAP-2Ck, REV-CAP-2Ch's Low 2) Before them: after them, a docked pane's hint line cut it ("· The com…" at 700 px).)
    let closed = null;
    // ((FIX-2Cr, item 4; the lead's call) The terminal tracked there already, let go again: its track kept, stamp and all (`at`),
    // so the layout's view of the space kept through a switch still shows that track and the pane's end doesn't forget it (the
    // review's probe B5: a new `at` made the pane's close drop the layout's tracking chip); AGAIN, this drop's time, for a pane's
    // end to tell that it was let go after its close was asked (nav.js forgetShown: MERGE-2M2j's rule).)
    const t0 = trackOf(), again = t0 && t0.space === d.space && t0.terminal === d.terminal ? shared(TRACK) : null;
    if (d.space !== (this.space?.id ?? null)) { closed = this.nav.point(d.space, name, cx); if (this.nav.want() !== d.space) return; }
    setShared(TRACK, again ? { ...again, label: d.label, again: Date.now() } : { space: d.space, terminal: d.terminal, label: d.label, at: Date.now() });
    // ((FIX-2Cv7, item 5) Its STILL reads comet.track and the space this view shows or is on its way to (a drop on a view of
    // another space points it there first: this.space follows a turn on, so tracked() is null as it's said).)
    this.say(`${closed ? `${closed} \u00b7 ` : ""}Tracking ${shown(d.label)} in comet: only its comets show (the chip's \u2715 stops it)`, cx, () => { const t = trackOf(); return Boolean(t) && t.space === d.space && t.terminal === d.terminal && (this.space?.id === d.space || this.nav.want() === d.space); });
  }
  untrack(cx) {
    const t = this.tracked();
    if (!t) return;
    // ((FIX-2Cx, item 5 (c)) His untrack ends it everywhere: the layout's kept track of this space too (nav.js leftUntrack).)
    leftUntrack(t);
    setShared(TRACK, null);
    // ((FIX-2Ca, item 2) Laid out again now, as a search cleared is (filter.js changed), so every process comes back in the
    // frame of the ✕ (flow.js take: the narrowing ended, nothing waits); the render's watch takes the key as it is now, so
    // it doesn't lay out again. Before, the render's watch laid it out a turn later, from a timer.)
    this.trackKey = JSON.stringify(this.tracked());
    if (this.pic) { this.canvas?.reaim?.(); this.relayout(); this.refresh({ top: true, map: true, insp: true, hint: true }, cx); }
    this.say(`Stopped tracking ${shown(t.label)}: every comet shows again (the mark stays)`, cx, () => !this.tracked());
  }
  // ---------------------------------------------------------------- (FTop) the tabs, Whole Mac, the kinds' counts
  // The tabs (tabs.js tabsOf): the spaces comet records (comet.open), the marked one, those the panes show, this copy's
  // own (watched all the time when its picture says so), then Whole Mac.
  tabsNow() {
    const all = new Set((panes() ?? []).map(p => p.pane));
    const shownBy = Object.values(record()).filter(r => r && typeof r === "object" && all.has(r.pane)).map(r => paneShows(r)).filter(Boolean);
    const here = this.space?.id ?? null, always = here && (this.always ?? this.pic?.space?.always) ? [here] : [];
    const hereName = this.space ? shown(this.pic?.space?.name ?? this.space.name) : null;
    return tabsOf({ open: shared(OPEN), spaces: spaces() ?? [], mark: markOf(), panes: shownBy, always, here, hereName });
  }
  // ((ALERT-2C, the owner: "it's ok if there is no sign") A tab's words say nothing of alerts not seen yet.)
  tabHint(t, x) {
    const name = shown(t.name);
    // ((DOCK-2C) A docked pane closes only by its own ✕: those showing it stay, showing nothing.)
    if (x) return t.mac ? { text: `Stop recording ${MAC_NAME}: comet-core forgets what its terminals did, and the panes showing it stay, showing nothing`, click: "stop it" }
      : { text: `Stop recording ${name}: comet-core stops watching it, and the comet panes showing it stay, showing nothing`, click: "stop it" };
    const what = t.mac ? `${MAC_NAME}: what the terminals dropped on its process Inspector do anywhere on this Mac` : name;
    // ((DOCK-2C4, the review of DOCK-2C3's issue 1) The shown space gone: nothing of it shows here.)
    if (t.here && this.space?.missing) return { text: `${what} isn't in Herdr any more: nothing of it is shown` };
    if (t.here) return { text: `${what} shows here${t.always ? " \u00b7 watched all the time" : ""}` };
    // ((CAP-2Cj) A pane that came back: its pick closes the other comet pane (nav.js pickWords).) ((CAP-2Ck, REV-CAP-2Ch's
    // Low 2) Said first, as for the @ list's row: Whole Mac's words before it are long.)
    const words = `${what}${t.always ? " \u00b7 watched all the time" : ""}`;
    return { text: this.form === "pane" ? this.nav.pickLead(words) : words, click: this.form === "pane" ? "show it in this pane" : "show it" };
  }
  // A tab's click: the layout marks its space, a pane shows it (nav.js markSpace, point).
  tabPick(id, cx) {
    const t = this.tabsNow().find(x => x.id === id), how = tabClick(this.form, t);
    if (!t) return;
    if (!how) { this.say(`${shown(t.name)} shows here already`, cx, () => !tabClick(this.form, this.tabsNow().find(x => x.id === id))); return; }
    if (how === "point") this.nav.point(id, shown(t.name), cx); else this.nav.markSpace(id, shown(t.name), cx);
  }
  // A tab's ✕: comet-core stops recording its space and the panes showing it show nothing (the layout's own space: as its
  // ✕, Q, does; a space watched all the time has no ✕). ((TRACK-2Ch, REV-TRACK-2Cc's Medium) Init's words name the pin
  // alone (nav.js MAC_KEPT): RAM's Settings › Monitor has no Init row.) ((FIX-2Ce, items 7 and 10; REV-TRACK-2Ci's issues 1
  // and 5) Only a ✕ drawn in the frame before its tab lost it comes here with none: for Init watched all the time, the
  // route from where this view is (nav.js macKept: it shows Init, or the step that works first); for an Init comet-core no
  // longer records (its tab has no ✕ then either, tabs.js tabsOf), that, and nothing of being watched all the time.)
  tabClose(id, cx) {
    const t = this.tabsNow().find(x => x.id === id);
    if (!t || !t.close) { if (t) this.say(t.mac ? (t.always ? macKept(t.here) : `comet no longer records ${MAC_NAME}`) : `${shown(t.name)} is watched all the time: RAM's settings or the pin stop that`, cx, () => { const u = this.tabsNow().find(x => x.id === id); return Boolean(u) && !u.close && Boolean(u.always) === Boolean(t.always); }); return; }
    if (this.form !== "pane" && t.here) { this.nav.close(cx); return; }
    this.nav.stopSpace(id, shown(t.name), cx);
  }
  // ---------------------------------------------------------------- (C2, round 2) several spaces in one view
  // The spaces added to this view (each shown space its own list, in memory: a view's ✕ or Close every comet drops it).
  // ((R2F-a, the lead's answer to M5's question 3) Kept per view as its history is: on the view's History (HISTORIES, by
  // view), so a copy ended by a layout switch finds them again and the view comes back with them; dropped with it.)
  get joinedBy() { return this.histView().joins ??= new Map(); }
  joinedNow() { return this.joinedBy?.get(this.space?.id ?? null) ?? []; }
  // The tabs with what their + / ✕ slot shows (join.js joinMark); an added one's stop-recording ✕ hidden meanwhile.
  tabsJoin() {
    const j = this.joinedNow(), mac = isMac(this.space?.id);
    return this.tabsNow().map(t => { const join = joinMark(t, j, mac); return join === "added" ? { ...t, join, close: false } : { ...t, join }; });
  }
  // The tab under the pointer (its + shows): the top bar drawn again when it changes.
  tabHotAt() {
    const h = this.hovers.find(x => /^top-tab(-name|-join)?:/.test(x.el)), id = h ? String(h.it?.tab ?? "") || null : null;
    if (id === (this.tabHot ?? null)) return;
    this.tabHot = id;
    this.top?.set_props({ key: this.pk });
  }
  // ((M5) Every space added to this copy's views (each shown space's set), shared so the other copies know (comet.joined
  // {view: [ids]}: the layout's, each pane's by its dock token); this copy's entry dropped as it ends.)
  joinShare(gone = false) {
    const k = this.histKey(), all = gone ? [] : [...new Set([...(this.joinedBy?.values() ?? [])].flat())], was = shared(JOINED), cur = was && typeof was === "object" && !Array.isArray(was) ? was : {};
    if (JSON.stringify(cur[k] ?? []) === JSON.stringify(all)) return;
    const next = { ...cur };
    if (all.length) next[k] = all; else delete next[k];
    setShared(JOINED, next);
  }
  // ((M5) Whether space ID is added to a view: one of this copy's sets, or another copy's (comet.joined).)
  addedAnywhere(id) {
    if (!id) return false;
    if ([...(this.joinedBy?.values() ?? [])].some(l => l.includes(id))) return true;
    const v = shared(JOINED), k = this.histKey();
    return Boolean(v && typeof v === "object" && Object.entries(v).some(([view, l]) => view !== k && Array.isArray(l) && l.includes(id)));
  }
  joinSpace(id, cx) {
    // ((M6, the lead from R2F-a's question 6) A copy with no space shown adds nothing: its tabs' + did read this.space.id.)
    if (!this.space) return;
    const t = this.tabsNow().find(x => x.id === id);
    if (!t || joinMark(t, this.joinedNow(), isMac(this.space?.id)) !== "add") return;
    (this.joinedBy ??= new Map()).set(this.space.id, [...this.joinedNow(), id]);
    this.joinShare();
    this.say(`${shown(t.name)} joins this view: its processes show here too, under its name, on the same tree from /`, cx, () => this.joinedNow().includes(id));
    this.bgSync(cx);
    this.rejoin(cx);
    this.refresh({ top: true }, cx);
  }
  unjoinSpace(id, cx) {
    const j = this.joinedNow();
    if (!j.includes(id)) return;
    this.joinedBy.set(this.space.id, j.filter(x => x !== id));
    this.joinShare();
    const t = this.tabsNow().find(x => x.id === id);
    this.say(`${shown(t?.name ?? id)} left this view: its processes, cables and rows are gone from here`, cx, () => !this.joinedNow().includes(id));
    this.rejoin(cx);
    this.refresh({ top: true }, cx);
  }
  joinHint(t) {
    const name = shown(t.name), here = shown(this.space?.name ?? "this view");
    return this.joinedNow().includes(t.id) ? { text: `${name}'s processes show in this view beside ${here}'s, grouped under each space's name`, click: `take ${name} out` }
      : { text: `Add ${name}'s processes to this view, on the same tree from /: both spaces' folder rows stay, the process Inspector groups them under each space's name`, click: `add ${name}` };
  }
  // In take(): the shown space's picture PIC (raw) kept as rawPic and given to onPicture (H2's history: once a picture),
  // then merged with the added spaces' newest pictures (join.js joinPics): what's laid out and drawn.
  joinPic(pic) {
    // (A merged picture taken again, as one held during a gesture is: merged afresh from the shown space's own picture.)
    pic = this.rawOf?.get(pic) ?? pic;
    // (Once a picture: the same one answered again, as after a wait that ran out, isn't given again.)
    const got = `${this.space?.id}/${pic?.seq}/${runOf(pic)}`;
    if (pic !== this.rawPic) { this.rawPic = pic; if (this.space && got !== this.rawGot) { this.rawGot = got; this.onPicture?.(this.space.id, pic); } }
    const ids = this.joinedNow();
    // ((M5) The spaces this view shows, for H2's history (histSpaces) and its 🧹: the shown one and those added.)
    this.spacesShown = ids.length && !isMac(this.space?.id) && this.space ? [this.space.id, ...ids] : null;
    if (!ids.length || isMac(this.space?.id)) return pic;
    const added = ids.map(id => { const s = this.nav.spaceOf(id); return { id, name: s?.name ?? id, folder: s?.folder ?? null, pic: this.bg?.get(id)?.pic ?? null }; });
    const m = joinPics(pic, added);
    if (m !== pic) { (this.rawOf ??= new WeakMap()).set(m, pic); if (this.askedFor.has(pic)) this.askedFor.set(m, this.askedFor.get(pic)); }
    return m;
  }
  // The view's merged picture made again (a space added or taken out, an added space's new picture): the shown space's
  // picture taken again with them (take: a picture the same as the one shown changes nothing).
  rejoin(cx) {
    const raw = this.rawPic;
    if (!raw || this.closed || this.state !== "ok" || raw.space?.id !== this.space?.id) return;
    // ((FIX-2Cv8, item 4) Ended by the next picture drawn (the spaces drawn together, or one taken out), as its twin "couldn't
    // draw comet-core's newest picture" is.)
    this.takeSoon(raw, cx, 0, 0, err => { const P = this.pic; this.say(`comet couldn't draw the spaces together (${shown(`${err?.message ?? err}`)})`, cx, () => this.pic === P); });
  }
  // What the background polls follow: the tabs, the space shown, the spaces added.
  pollKey() { return JSON.stringify([this.space?.id ?? null, this.joinedNow(), this.histListens(), tabsShow(this.form, this.winW) || this.joinedNow().length ? this.tabsNow().map(t => t.id) : []]); }
  // ((M5) H2's history takes the background tabs' pictures (onPicture) only while History is on: else nothing does, and
  // only the spaces added to the view are polled (a busy picture is about 870 KB since E8: none asked for nothing).)
  histListens() { return typeof this.onPicture === "function" && this.histOn(); }
  // Every tab's space but the one shown is asked for its pictures in the background, quietly (one waiting next call
  // each, as the view's own loop asks for the shown one): each picture to onPicture(space, pic) (H2's history), an added
  // space's into the view (rejoin). A tab gone: its poll ends, and it leaves the view if it was added.
  bgSync(cx) {
    if (this.closed || checking()) return;
    const tabs = tabsShow(this.form, this.winW) || this.joinedNow().length ? this.tabsNow() : [], here = this.space?.id ?? null;
    // (Only while something takes them: H2's history (onPicture, History on) every tab's, else the spaces added to this view.)
    const listen = this.histListens(), j0 = this.joinedNow();
    const want = new Set(pollIds(tabs.map(t => ({ ...t, remote: Boolean(this.nav.spaceOf(t.id)?.machine) })), here, j0).filter(id => listen || j0.includes(id)));
    this.bg ??= new Map();
    // ((CRASH2) Each one this view's record of the space's one poll (polls.js), shared with every view polling it.)
    // ((MOD-2C1, REV-MOD-2C finding 2) A space this view stops polling: its History lets go of the index those pictures
    // came through.)
    for (const id of this.bg.keys()) if (!want.has(id)) HISTORIES.get(this.histKey())?.unshare?.(id);
    for (const [id, b] of this.bg) if (!want.has(id)) { pollLeave(b); this.bg.delete(id); }
    for (const id of want) if (!this.bg.has(id)) { const b = pollJoin(id, this); this.bg.set(id, b); cx.spawn(async cx => this.bgLoop(b, cx)); }
    // ((CRASH) A space added to the view since its last picture, whose picture wasn't kept (bgLoop): asked for it now.)
    for (const id of j0) { const b = this.bg.get(id); if (b && b.got && b.pic === null && b.seq !== null) { b.seq = null; b.wake?.(); } }
    const j = this.joinedNow(), keep = j.filter(id => tabs.some(t => t.id === id));
    if (keep.length !== j.length) { this.joinedBy.set(here, keep); this.joinShare(); this.rejoin(cx); }
  }
  async bgLoop(b, cx) {
    // ((CRASH4) Its marks, as the view's loop's (loopCheck): at work from each beat to its next wait (b.work), what it waits
    // on (b.on) and when that ended (b.back).)
    const back = () => { if (b.on) b.back = Date.now(); };
    const idle = (p, on) => { b.work = false; b.on = on; b.back = null; p.then(back, back); return p; };
    try {
    for (;;) {
      // ((CRASH2) Its beat (loopCheck).)
      b.at = Date.now();
      b.work = true; b.on = null; b.back = null;
      if (b.stop || this.closed) return;
      // (A pane off screen asks nothing, as its own loop; the window hidden: slowly.)
      if (this.form === "pane" && !this.nav.onScreen()) { await idle(cx.sleep(2000), "sleep"); continue; }
      // ((CRASH3, L2) Checked again after it: a record replaced or let go meanwhile asks nothing (pollAsk refuses it too).)
      if (b.got && hostWindow()?.visible === false) { await idle(cx.sleep(2000), "sleep"); if (b.stop || this.closed) return; }
      const args = ["next", "--space", b.id];
      if (b.seq !== null) args.push("--after", String(b.seq));
      if (b.seq !== null && b.run !== null) args.push("--run", String(b.run));
      const waits = b.seq === null ? 0 : WAIT;
      args.push("--wait", String(waits));
      // ((CRASH2) Another view's ask of the same picture of the space, if one is waiting: one answer for both (pollAsk).)
      // ((SHARE-2C, REV-RENDERCUT-2Cc question 3) Waited on as data: this record's own sleep and wake (woken in this copy
      // when that ask ends: feedRun), then the answer kept on it; never the other view's promise, whose settle would go
      // on with this loop in that view's copy.)
      const q = pollAsk(b, args, NEXT_TIMEOUT, waits);
      let a;
      if (q.join) { await idle(Promise.race([cx.sleep(pollJoinMs(q.join)), new Promise(r => { b.wake = r; })]), "ask"); a = pollJoined(b, q.join); }
      else a = await idle(Promise.race([q.p, new Promise(r => { b.wake = r; })]), "ask");
      b.work = true; b.on = null; b.back = null;
      b.wake = null;
      if (b.stop || this.closed) return;
      if (a === undefined) continue; // (woken by bgSync: asked again; or the view that asked closed first)
      if (!a.ok && a.code === "bad_args" && args.includes("--run")) { b.run = null; continue; }
      if (a.ok && a.answer?.kind === "picture") {
        // ((CRASH) The whole picture kept only for a space added to the view (joinPics draws it); History's take keeps what
        // it needs of it. f135b06 kept every tab's newest whole picture here, up to ~870 KB of JSON each.)
        const pic = a.answer, joined = this.joinedNow().includes(b.id), same = b.got && Number(pic.seq) === b.seq && runOf(pic) === b.run && (b.pic !== null || !joined);
        b.seq = Number(pic.seq) || 0;
        b.run = runOf(pic);
        b.got = true;
        if (same) continue;
        b.pic = joined ? pic : null;
        // ((CRASH2) History's index of the space made once for this answer, for every view taking it.)
        this.onPicture?.(b.id, pic, b.poll?.ix ?? null, a.n);
        if (joined) this.rejoin(cx);
        continue;
      }
      // (Not recorded any more, the engine away or slow: asked again later, quietly; the view's own loop says why.)
      await idle(cx.sleep(a?.code === "missing" ? 10000 : 3000), "sleep");
    }
    } finally { b.work = false; b.on = null; }
  }
  // ---------------------------------------------------------------- (C2, round 2) the Row life stepper
  // Its ‹ or › (D -1, +1): shared comet.rowlife a step shorter or longer (chips.js ROWLIFE_STEPS, held at the ends),
  // written only on a change; tree.js reads it at the next layout.
  rowLifeStep(d, cx) {
    const now = stepLifeOf(shared(ROWLIFE_KEY)), next = stepOf(ROWLIFE_STEPS, now, d < 0 ? -1 : 1);
    if (next === now) { this.say(`Row life: ${lifeWords(now)}, the ${d < 0 ? "shortest" : "longest"}`, cx, () => stepLifeOf(shared(ROWLIFE_KEY)) === now); return; }
    // ((ROWLIFE-2C2, the review's findings C and E) Row life's changes first (an ended process's files and History's dates
    // read the rule at a moment from them), then the floor, then the value: a job cut off between two writes changes nothing
    // on screen.)
    const at = this.now();
    setShared(STEPS_KEY, stepsAt(shared(STEPS_KEY), at, shared(FLOOR_KEY), now));
    setShared(FLOOR_KEY, floorAt(shared(FLOOR_KEY), at, now));
    setShared(ROWLIFE_KEY, next);
    // ((LIFE-2C, the owner Dec 16: "as I change row life on the bottom it only updates on the hint bar and not there on the
    // widget") The stepper and its words drawn again in this turn, whatever the relayout below does (at once when the
    // latest layout was light, at its staged commit when heavy, nothing to lay out with no picture): the bottom controls'
    // part (fixedParts) and the hint line, so both change in the click's frame.)
    this.fixedParts();
    this.showHint(false);
    // ((S2C) A setting's relayout: in stages when heavy, relaySoon.)
    this.relaySoon(cx);
  }
  // ((LIFE-2C, the owner: "We can't lie to users") Since MOD-2C6 a row's life counts from its light (its cable reaches /,
  // the ripple runs down to it, then it lights), not from the touch: the words say so.)
  rowLifeHint(part) {
    const now = stepLifeOf(shared(ROWLIFE_KEY)), i = ROWLIFE_STEPS.indexOf(now);
    const what = `Row life: a row stays ${lifeWords(now)} after it lights, its meter the life left`;
    if (part === "less") return i > 0 ? { text: `${what} · shorter: ${lifeWords(ROWLIFE_STEPS[i - 1])}`, click: "shorter" } : { text: `${what}, the shortest` };
    if (part === "more") return i < ROWLIFE_STEPS.length - 1 ? { text: `${what} · longer: ${lifeWords(ROWLIFE_STEPS[i + 1])}`, click: "longer" } : { text: `${what}, the longest` };
    return { text: `${what} · ‹ shorter, › longer (Settings has it too)` };
  }
  // (For L2: the stepper, placed in the tree viewport's bottom-left group beside H2's 🧹.)
  rowLifeEl(o = {}) { return rowLifeStepper(shared(ROWLIFE_KEY), { act: this.act, see: this.see?.panels ?? 0, pane: this.form === "pane", ...o }); }
  // ((FTop2) The "…" menu's rows: each part that gave way (draw.js topBar told which, this.overGone), with its icon, one
  // short word (its words on the hint line, as the part's own), and what its click does.)
  overItems() {
    if (this.treeOn()) return this.moreItems();
    const F = this.filters, a = this.act, missed = this.pic?.missed ?? 0, on = this.always ?? this.pic?.space?.always ?? false;
    const all = {
      "top-missed": { label: `missed ${num(missed)}`, icon: null, hint: { kind: "missed" } },
      "top-expand": { label: "Own layout", icon: ICON.expand, hint: { kind: "expand" }, run: cx => a.expand(cx) },
      "top-gear": { label: "Settings", icon: ICON.gear, hint: { kind: "gear" }, run: cx => a.settings(cx) },
      "top-look": { label: "Look", icon: ICON.palette, hint: { kind: "look" }, run: cx => a.look(cx) },
      "top-mark": { label: "Watch always", icon: ICON.pin, lit: Boolean(on), hint: { kind: "mark" }, run: cx => a.mark(cx) },
      "top-follow": { label: "Follow", icon: ICON.crosshair, lit: this.followOn(), hint: { kind: "follow" }, run: cx => a.follow(cx) },
      "top-dock": { label: "Dock where?", icon: ICON.dock, hint: { kind: "dock" }, run: cx => a.dockMenu(cx) },
      kinds: { label: "Kinds", icon: ICON.eye, lit: Boolean(F.kinds), hint: { kind: "kinds-all" }, run: cx => F.openMenu(cx) },
      whole: { label: "Whole space", icon: ICON.expand, lit: Boolean(F.bar().whole), hint: { kind: "whole" }, run: cx => a.whole(cx) },
      find: { label: "Search", icon: ICON.search, lit: Boolean(F.bar().find), hint: { kind: "find" }, run: cx => a.find(cx) },
    };
    return (this.overGone ?? []).filter(id => all[id]).map(id => ({ kind: "overflow", id, ...all[id] }));
  }
  // ((P1) Tree mode's "…" menu (topbar.js treeTopBar names its ids, this.overGone): every control with no place of its own
  // in the videos' bar, each with its name, its state (on / off, the choice now: STATE) and the part's own words on the
  // hint line (HINT); its click does what the part's click did (RUN; SUB: it opens a menu of its own).)
  moreItems() {
    const F = this.filters, a = this.act, pane = this.form === "pane", missed = this.pic?.missed ?? 0;
    const always = Boolean(this.always ?? this.pic?.space?.always ?? false), follow = Boolean(this.followOn()), whole = Boolean(F.bar().whole), onOff = v => v ? "on" : "off";
    const all = {
      spaces: { label: pane ? "Space shown" : "Marked space", icon: ICON.comet, state: this.space ? shown(this.pic?.space?.name ?? this.space.name) : "none", hint: { kind: "chip" }, run: cx => a.markList(cx), sub: true },
      whole: { label: "Whole space", icon: ICON.expand, state: onOff(whole), lit: whole, hint: { kind: "whole" }, run: cx => a.whole(cx) },
      "top-mark": { label: "Watched all the time", icon: ICON.pin, state: onOff(always), lit: always, hint: { kind: "mark" }, run: cx => a.mark(cx) },
      "top-look": { label: "Look", icon: ICON.palette, state: this.lookPresetNow()?.name ?? "custom", hint: { kind: "look" }, run: cx => a.look(cx), sub: true },
      "top-gear": { label: "Settings", icon: ICON.gear, state: null, hint: { kind: "gear" }, run: cx => a.settings(cx) },
      "top-follow": { label: "Follow", icon: ICON.crosshair, state: onOff(follow), lit: follow, hint: { kind: "follow" }, run: cx => a.follow(cx) },
      "top-dock": { label: "Dock where?", icon: ICON.dock, state: pane ? "a pane" : "own layout", hint: { kind: "dock" }, run: cx => a.dockMenu(cx), sub: true },
      "top-expand": { label: "Own layout", icon: ICON.panel, state: null, hint: { kind: "expand" }, run: cx => a.expand(cx) },
      "top-missed": { label: "Missed events", icon: ICON.alert, state: num(missed), hint: { kind: "missed" } },
      kinds: { label: "Kinds", icon: ICON.eye, state: F.kinds ? F.kinds.map(k => KIND_MENU_WORDS[k]).join(", ") : "all", lit: Boolean(F.kinds), hint: { kind: "kinds-all" }, run: cx => F.openMenu(cx), sub: true },
    };
    // ((FIX-2Ce, item 8; the lead's call on REV-TRACK-2Ci's issue 2) No pin's row while the view shows no space (after the
    // layout's Q, a lone pane's ✕): the pin is the shown space's, so the row read the view's leftover word and its click did
    // nothing it said; the words after such a close name the step that works first (nav.js macKept: show Init).)
    if (!this.space) delete all["top-mark"];
    return (this.overGone ?? []).filter(id => all[id]).map(id => ({ kind: "overflow", id, ...all[id] }));
  }
  // ((P1) The bar's and the hint line's heights: tree mode's are the videos' (topbar.js), boxes mode's as before.)
  chrome() { const pane = this.form === "pane";
    return chromeOf(pane, this.treeOn(), pane ? { top: PANE_TOP_H, hint: PANE_HINT_H, x: PANE_EDGE, y: PANE_EDGE } : { top: TOP_H, hint: HINT_H, x: EDGE, y: GAP }); }
  barH() { return this.chrome().top; }
  hintH() { return this.chrome().hint; }
  // The kind chips' counts (tabs.js kindCounts) for the picture shown and its visible set, kept while they're the same.
  counts(due = false, force = false) {
    // ((SPEED-2b, checklist 108) On the tree map the live files by kind (tabs.js LiveCounts: as of the layout's clock and
    // Row life, kept from picture to picture by the visible set's log); boxes as FTop built it.)
    // ((MOD-2C4e, the review of MOD-2C4d's issue 4) As the rows show them: a file whose row's light waits (its cable growing
    // to `/`, its ripple on its way: flow.js lightWaits) is counted when it lights (LiveCounts holds its change back until
    // then; due: the next such time, when the counts are worked out again and the chips drawn: flowFrame).)
    const p = this.pic ?? null, V = this.filters?.last ?? null, L = this.L?.mode === "tree" ? this.L : null, c = this.countsFor;
    // ((FINAL-2C) With the paths lit since the counts looked last (treeOpts' countsRelit), read again: LiveCounts.take.)
    // ((TRACK-2C) A narrowed view's (L.lens with its target, lens.js narrowLens): its target's touches alone, every chip.)
    // ((FIX-2Ce, item 1) At a turn of the flow, the files a staying process's light still holds as the rows show them:
    // countsHold.)
    if (!c || c.p !== p || c.V !== V || c.L !== L) {
      // (Only when the processes the view shows changed, as LiveCounts then counts afresh (its view key, the lens's pkey): once
      // the flow has taken L (HOLD_DUE, below), with the set the view before showed (HOLD_SD).)
      // ((FIX-2Cy6, item 2; REV-FIX-2Cy5's Medium 3) Or whenever its take counted afresh (LiveCounts.take keeps what the counts
      // before held then: C.old, made anew): a staged Row life change's commit, or the first staged picture after a return
      // whose counts were taken as of now during its stages, let every held change go, counted ahead of its row's light.)
      const vk = L?.lens?.procs ? L.lens.pkey : null, R = L ? this.countsRelit ?? null : null, moved = Boolean(L) && vk !== (this.countsVk ?? null);
      if (L) this.countsRelit = null;
      // ((FIX-2Cz, item 1) T0: as of the layout's clock, but never one the counts have passed reading the layout drawn as of
      // now (a hold's dead draw, a layout drawn back: BACK_LAYOUTS, k.asOf): a staged picture is laid out as of its stages'
      // begin, and its take, as of a clock the counts had passed, counted afresh, every held change let go (a file whose row's
      // light still waited counted at once: write 6 for 5 drawn for 250 ms after the commit). Its rows dead since are drawn
      // dead (deadLaid), so the counts as of then are the ones drawn.)
      const t0 = L && c?.asOf > L.now ? c.asOf : L?.now;
      const C = L ? (this.liveCounts ??= Object.assign(new LiveCounts(), { lit: this.litFn() })) : null, o0 = C?.old;
      const n = C ? C.take(p, t0, L.rowlife * 1000, logOf(p, this.filters?.health), L.floor, R, L.lens?.procs ? L.lens : null) : kindCounts(p, V), afresh = C !== null && C.old !== o0 && C.old !== null;
      // (What an earlier fresh count kept and no layout's hold took (its layout replaced before the flow took it) let go.)
      if (C && !moved && !afresh) C.old = null;
      this.countsFor = { p, V, L, n, took: undefined, shown: null, next: Infinity, holdDue: moved || afresh, holdSd: this.countsSet };
      if (L) { this.countsSet = L.lens?.procs ?? null; this.countsVk = vk; }
    }
    const k = this.countsFor;
    if (!L) return k.n;
    // ((MOD-2C4e, the review of MOD-2C4d's issue 4) As the rows show them: a file whose row's light waits (its cable growing
    // to `/`, its ripple on its way: flow.js lightWaits) counted as it was until its row lights (LiveCounts.shown). Worked
    // out again when the flow has taken another layout, or once the first of them lights (next: flowRowsShow draws the
    // chips then); until the flow has taken this layout (a stage before the commit), the counts as last shown.)
    // ((MOD-2C4f, merge-r2d f at d2f2dba1: the window differed with FRAMES-B1's skips on and off) A held row's light coming
    // moves them on only when DUE says (refresh's rule, flowRowsShow: the chips drawn again by chipsCounted, which knows
    // whether the bar must be drawn with them); a draw in between (a chip's flash step, the bar's) draws them as last
    // counted, so the bar's draw and the chips' own part draw the same counts at the same frame.)
    // ((MOD-2C4g, REV-MOD-2C4f's finding 1) Judged by the flow's clock once it has taken L (F.now: its last step or take,
    // the clock the tree's rows and the files Inspector are drawn by), not the monitor's, which runs on through the turn:
    // a light between the two was counted a frame before its row was drawn lit (the replay's 1.60 s shot: 👁 1 over a
    // plain `/`).)
    const F = this.flow, took = F?.took ?? null, now = F && took === L ? F.now : this.now();
    if (took !== L && this.countsShown !== undefined) return this.countsShown;
    // ((POLISH-2Cg, item 4) On a layout drawn on a first frame back (BACK_LAYOUTS), the live files as of now (LiveCounts.take
    // of the same picture again: only what ran out is let go), so a file whose row's life ran out while away isn't counted
    // while its row is drawn dead (life.js lifeOf), until its death's layout or the next take.)
    // ((FIX-2Cu, item 1) Through the view's lens, as the layout's own take: without it a narrowed view's take counted the whole
    // space afresh (LiveCounts.take's view key), in the first frame back's render, and drew those counts until the next layout.)
    // ((FIX-2Cy3, item 3; the lead's call on REV-FIX-2Cy2's choice 3: every counting part follows one take) Taken so outside a
    // render only, or FORCE (drawnAgain: the first frame back's one take, before its renders): a render draws them as last
    // taken, and a take after that frame that moves them draws every part that counts again with it (backTook). A part that
    // took alone as it drew ran ahead of the rest: the files head said 47 for 670 ms beside the write chip's and the busy row's
    // 50, the pointer having left the files Inspector as files ended.)
    // ((FIX-2Cy6, item 4; REV-FIX-2Cy5's issue 6) And on such a layout read so without a return (fixo's deadLaid's mark: not
    // RETURN_LAYOUTS), every folded row's numbers worked out for that take here, outside renders (foldsBack), not by the rows'
    // render: with the mark planted the busy row's 3,030 files were walked inside renders (its plan made for the take before, a
    // row whose light had landed, the open hover list), 0 unmarked.)
    if (BACK_LAYOUTS.has(L) && this.liveCounts && Number.isFinite(L.now) && (force || RENDERING === null)) { const t = Math.max(L.now, this.now()); if (!(k.asOf >= t)) { const was = force || this.backFresh ? null : JSON.stringify(k.n); k.n = this.liveCounts.take(p, t, L.rowlife * 1000, logOf(p, this.filters?.health), L.floor, null, L.lens?.procs ? L.lens : null); k.asOf = t; k.took = undefined; if (was !== null && JSON.stringify(k.n) !== was) this.backTook(); if (!force && !RETURN_LAYOUTS.has(L)) this.foldsBack(); } }
    if (k.took === undefined || k.took !== took || (due && now >= k.next)) {
      const C = this.liveCounts;
      // ((FIX-2Ce, item 1) A fresh count for a view that moved, taken before the flow had taken its layout: its held files
      // now (countsHold, LiveCounts.holdOld).)
      if (k.holdDue && took === L) { k.holdDue = false; C.holdOld(this.countsHold(L, k.holdSd), now); }
      k.shown = C.shown(now, this.pathWaits(L), took === L, took === L ? this.litMerge(L) : null);
      k.took = took; k.next = C.next;
    }
    return this.countsShown = k.shown ?? k.n;
  }
  // ((FIX-2Cy5, item 1; REV-FIX-2Cy4's Medium 1) A staged picture's or relayout's counts stage (stage.js STAGES). The live
  // counts stay the drawn layout's until the commit: while frames are drawn between the stages, its rows (a busy row whose
  // light waits: its plan, foldOf; the hover list; a picked folder's card), the chips and ⚠, and the files Inspector's head
  // and strip read them, and lights land. This stage took them for the staged picture in place, so foldOf and pocketLive
  // found another picture's counts and dropped the waiting rule: until the commit (held while he scrolled: 391 ms) the busy
  // row said 90 beside the strip's 60 and the read chip's 0, and a light landing meanwhile moved the chips on from the staged
  // take (the staged picture's new write then counted at its commit, ahead of its light). So: counts the log goes on from
  // (LiveCounts.logs: what changed, cheap) are taken at the commit's start, before the flow takes the layout, as this stage
  // would have taken them (St.countsLater); counts made afresh (another Row life, the view's processes moved: the costly
  // ones, kept off the commit's turn) in a copy (LiveCounts.forkFresh) the commit puts in. A picture taken at once (no frame
  // between its stages) as before.)
  // ((FIX-2Cy5, item 1) The counts St's counts stage left to its commit (countsStage: St.countsLater), taken at the commit's
  // start with the stage's fields in the monitor's (stageIn), before they're put in for good, as that stage would have taken
  // them: in the commit's own turn, so no frame comes between them and the commit; a cut there leaves the stage's swap, put
  // back by the next render (cutSeen) and undone a turn on (cutOff: the live counts counted again whole), as one in the counts
  // stage was.)
  countsLaterTake(St) { if (St.countsLater) stageIn(this, St, () => this.counts()); }
  countsStage(St) {
    const L = this.L?.mode === "tree" ? this.L : null, C = this.liveCounts, p = this.pic, c = this.countsFor;
    // ((FIX-2Cy5, the continuation) Its counts stage has run: a chip's click from now until its commit takes its one turn
    // (chipClick).)
    St.countsRan = true;
    St.countsLater = false;
    if (St.copy && L && C && (!c || c.p !== p || c.V !== (this.filters?.last ?? null) || c.L !== L)) {
      // ((MERGE-SU: FIX-2Cz's item 1 with FIX-2Cy5's item 1; REV-FIX-2Cy5's merge note) By the clock counts takes it at (T0: never
      // one the counts have passed reading the layout drawn as of now), or a take FIX-2Cz would carry by the log is forked and
      // counted afresh.)
      const t0 = c?.asOf > L.now ? c.asOf : L.now;
      if (C.logs(p, t0, L.rowlife * 1000, logOf(p, this.filters?.health), L.floor, L.lens?.procs ? L.lens : null)) { St.countsLater = true; return; }
      this.liveCounts = C.forkFresh();
    }
    this.counts();
  }
  // ((INV-2C, rnd-m2l-s17's cut renders at 1282.9 and 1466.1 s) While a spell is marked (loopCheck, each second, off screen:
  // no render), the live counts let go of what ran out since they last looked (LiveCounts.take of the same picture: its
  // expiry alone), so the first render back's take on a BACK layout (counts, POLISH-2Cg item 4) lets go of a second's ends,
  // not the whole spell's. After 26 s away on his reel (3,903 files, ~3,760 of them out of life meanwhile) that expiry was
  // ~4.1 of the root's 5.5 ms first render back in node; on the Cloud Desktop that render ran 169 ms and Herdr cut it. The
  // counts drawn are the same: the take at the return lets go of the rest, as of the same clock.)
  // ((FIX-2Cu, item 1) Through the view's lens (a narrowed view's own key: else the take counted the whole space afresh and the
  // view drew those counts back); and not while a stage is on (staging): its picture's clock was taken at its start, so a
  // take here made after it would have its commit's take count afresh (LiveCounts.take: the clock gone back), every held
  // change let go; the next second's check does it.)
  // ((FIX-2Cy, item 6; REV-FIX-2Cu's Nit 9) Three guards nothing reached went: a stage's swap (stage.js m.swap: set only
  // inside a stage's turn, and loopCheck's cutOff, which runs first, puts a cut one back), the counts of another picture
  // (counts makes countsFor and the live counts' take together for the picture laid out in L, and cutOff and spaceLeft let
  // both go together, so k.L === L names the picture), and a clock not past the counts' own (t is max(L.now, now) from the
  // same clocks the last take used, so it never runs back, and a take at the counts' own clock lets nothing go).)
  countsKeep() {
    const L = this.L, C = this.liveCounts, k = this.countsFor, p = this.pic;
    if (this.closed || this.staging || L?.mode !== "tree" || !C || !k || k.L !== L || !Number.isFinite(L.now)) return;
    const t = Math.max(L.now, this.now());
    C.take(p, t, L.rowlife * 1000, logOf(p, this.filters?.health), L.floor, null, L.lens?.procs ? L.lens : null);
  }
  // ((FIX-2Cy, item 1; REV-FIX-2Cu's Medium (a)) While a spell is marked under Settings › Show › Busy folders open (rowmove.js
  // unseenTo Infinity: flowCatch steps nothing in the first render back, which kept BUSY-2Cd's work out of it), the flow's
  // frame work off screen, each second (loopCheck, a timer's task: never a render): the flow stepped to now, the rows that
  // lit shown (flowRowsShow: their places worked out there, the files Inspector's held rows described, the chips moved on)
  // and the layout's rows' kinds worked out (unseenKinds), so the first frame back draws the flow within a second of now, its
  // tree rows, chips and files count those of the frame after it. The loop's turns alone stepped it (unseenMark), and a
  // docked pane sitting in comet-core's wait takes none: its first frame back drew the pane as it left (2 tree rows and the
  // write chip 1, then 95 rows and 91 a frame later; inv2c 7's 438, then 586). Nothing is asked of comet-core. Nothing done
  // when nothing lit (flowRowsDue): a step alone is a few loops over the cables and the waits. No geometry given (F.geo,
  // as the frames do): it reads the rows' boxes (list.js rowBox), whose places take the rows' move (busy2c 4's switch
  // turned off while away then drew a move taken at once as unseen), and nothing moved off screen; the first frame's tails
  // give it. (loopCheck goes on only while open, and its cutOff has put a stage's swap back.))
  flowKeep(cx) {
    const F = this.flow;
    if (!F || this.L?.mode !== "tree" || this.list?.rowMove?.unseenTo !== Infinity) return;
    const now = this.flowNow();
    if (!(now > F.now)) return;
    F.step(now);
    if (!this.flowRowsDue(F)) return;
    this.flowRowsShow(cx);
    this.unseenKinds();
  }
  // ((FIX-2Ce, item 1) For a fresh count of layout L (LiveCounts.take counts afresh whenever the processes the view shows
  // change: a turn of the flow, a new process of the target), once the flow has taken L: each file whose row's light still
  // waits (the flow's waits: at a turn, a staying process's alone), [path, how]: "old", counted as the view before counted
  // it, when no process that left the view since (SD: the set the view before showed, countsSet then, null for the whole
  // view) nor one fresh at a turn (drawn as it stands) touched it, so the view before counted the touches that stay alone;
  // else as it is now once the tree draws its row lit (turnLooks: in a staying process's look), "none" before (that one's
  // light never came). Before, a fresh count let every held file go, counted at once ahead of its row. Null: none held.
  countsHold(L, Sd) {
    const F = this.flow;
    if (!F || F.took !== L || F.first) return null;
    const W = F.lightWaits(F.now);
    if (!W.size) return null;
    const S1 = L.lens?.procs ?? null, turn = F.turn ?? null, root = this.list?.pinned?.() ?? null, out = [];
    const recOf = k => (k === root && this.rootWas?.has(k) ? this.rootWas : this.rowsWas)?.get(k) ?? null, litNow = rec => Boolean(rec && (rec.by != null || rec.color));
    for (const k of W.keys()) {
      const r = L.row?.get(k);
      if (!r) continue;
      for (const p of r.members ?? []) {
        const e = picEntry(this.pic, p), who = Array.isArray(e?.who) ? e.who : [];
        const left = S1 !== null && Sd !== undefined && who.some(w => Array.isArray(w) && !S1.has(w[0]) && (Sd === null || Sd.has(w[0])));
        const fresh = turn !== null && who.some(w => Array.isArray(w) && turn.fresh.has(w[0]));
        // ((FIX-2Ci, item 2) Drawn lit: counted by the parts its row draws (drawnEntry), not as it is now: at the ✕, 👁 counted
        // rg's read of src/shared.rs 400 ms before the row drew it.)
        const rec = left || fresh ? recOf(k) : null, d = litNow(rec) ? this.drawnEntry(p, rec) : null;
        out.push([p, left || fresh ? (litNow(rec) ? (d === null ? null : d.e === null ? "none" : d) : "none") : "old"]);
      }
    }
    return out.length ? out : null;
  }
  // ((FIX-2Ci, item 2; REV-FIX-2Ce's issue 2: "count and list a row by the parts it's drawn with") Path P's entry as the
  // record REC of its row draws it at a turn (turnLooks): the view's entry (a narrowed view's, its target's touches alone, as
  // the counts and the files rows take it) with only the touches of the processes whose parts REC draws, and the kinds those
  // parts draw: {e, kinds, parts} (E null when none of those processes touched P: a folded row's other files); null when REC
  // draws no process's part (only its red), so it's taken as it is now.
  drawnEntry(p, rec) {
    const parts = partsOf(rec);
    if (!parts.length) return null;
    const NV = this.L?.lens?.procs ? this.L.lens : null, e0 = picEntry(this.pic, p), ev = NV !== null && e0 ? procEntry(e0, NV) : e0;
    const ids = new Set(parts.map(x => x.id)), kinds = new Set(parts.map(x => x.k));
    const e = ev ? procEntry(ev, { procs: ids, pkey: `\u0002drawn:${[...ids].sort().join("\u0001")}` }) : null;
    return { e, kinds, parts };
  }
  // ((FIX-2Ci, item 2) Files row R as the record REC of its tree row draws it at a turn: its kinds those REC's parts draw, in
  // their colours, its colour the row's, its last touch theirs; R itself when REC draws no process's part but is lit (its
  // red); null when nothing of it is lit.)
  filesAsDrawn(r, rec) {
    if (!rec || !(rec.by != null || rec.color)) return null;
    const d = this.drawnEntry(r.path, rec);
    if (d === null) return r;
    if (d.e === null) return null;
    const kinds = filesKindsOf(d.e).filter(x => d.kinds.has(x.k));
    if (!kinds.length) return null;
    const kc = d.parts.length > 1 ? Object.fromEntries(d.parts.map(x => [x.k, x.color])) : null;
    return { ...r, last: filesLastOf(d.e) ?? r.last, kinds, kc, color: r.sens ? RED : rec.color ?? r.color };
  }
  // ((RENDERCUT-2C) The chips' counts (counts) and the ⚠ chip's (alertCount) worked out in the turn that changed the layout
  // or the picture (a relayout, a commit), after the flow has taken it, so the bar's and the chips' renders find them made:
  // with the counts' log out of step (a relayout's own visible set, a Row life change) LiveCounts counts afresh, 40-50 ms in
  // Herdr's engine on the Cloud Desktop, and 11 of the 22 render cuts at 97ff15e3 (plant-rc0) were the bar's or the chips'
  // render inside counts or alertCount. The same values the render would work out: the same memo, the flow's clock.)
  // ((FIX-2Cy4, the lead's costs of item 1) And the folded rows whose light waits, with the open hover list: foldWaitsKeep.)
  countsReady() { this.counts(); this.alertCount(); this.foldWaitsKeep(); }
  // ((BUSY-2Cb) A new layout's own work for the rows done in the turn that made it (after its time is taken, as countsReady),
  // not by its first renders: the list's places (list.js places: placeRows and the rows hidden; the move itself is still
  // taken by the first render, at its clock, as the rows' motion is modelled: motion.mjs), the rows' index by places
  // (treedraw.js rowsWarm) and each row's end (lifeEnds). With Settings › Show › Busy folders open (2,800-3,450 rows) the
  // first renders after each new layout did them on top of their drawing, 4-40 ms each in Herdr's engine on the Cloud Desktop
  // (bz2cb-m1: the map part's places 27-45 ms, the rows' index 4-21, the ends 4-15), and 30 renders were cut. Not while a
  // stage's swap is in (its layout isn't the drawn one) nor while no frames come (frameless: drawn later, by its renders).)
  // ((BUSY-2Cd) Frameless too while a spell is marked under Settings › Show › Busy folders open (unseenMark: rowmove.js
  // unseenTo Infinity): its first renders back find the layout's rows' work made.)
  warmRows() {
    if (this.closed || this.swap || this.L?.mode !== "tree" || !this.list?.on() || (this.frameless() && this.list.rowMove?.unseenTo !== Infinity)) return false;
    const P = this.list.places(false);
    rowsWarm(P, this.list.geo());
    this.lifeEnds();
    // ((FIX-2Cw5, item 1) And the folders' lights after it (litTints), in this turn too: a take's lights came with it.)
    this.litTints(this.L);
    // ((FIX-2Cw, item 1b) And the rows whose part can end before them, for the first render's part-end timer (lifeNext).)
    if (this.pic && Array.isArray(this.L.rows)) this.partCands(this.L);
    // ((CUT-2C, Dec 17 2026) And the kinds of the rows around the view (list.js kindsOf, kept a picture and a lens) for the
    // picture just committed, here in its turn, not in the first render that draws it (unseenKinds: the rows of what's
    // built at the scroll now). A new picture's first WorldPart render worked out every one of them: in Herdr's engine
    // on the Mac (cut2c/probe, the reel's pictures 732-735 of gate f2c-2c-p1-fixc's cut) 1.7 ms of its 6.0 (4.3 with them
    // worked out before; 0.06 in the renders after); on the Cloud Desktop a first draw is the WorldPart's slowest render
    // (cut2c-t1, traced, quiet: p90 30.4 ms against 19.8 for the others, at most 50.5), and f2c-2c-p1-fixc's one cut render
    // was one, during the cloud's only stretch of outside load (every render ~2x).)
    this.unseenKinds();
    return true;
  }
  // ((BUSY-2Cd) A spell without frames marked for the rows, each time the loop marks hidSpell (a pane off screen, a hidden
  // window, frameless: at every turn of the spell, before its 2-s sleep). With Settings › Show › Busy folders open on, every take until the copy's first renders back
  // (and through its first frame back: seenAgain) is taken at once (rowmove.js unseenTo) and its layouts are warmed though no frames come
  // (warmRows); a pane off screen also steps its flow to now at each wake of its loop, so the rows that waited for ripples
  // nobody saw show then, their places made there (warmRows), not by its first renders back. Measured in the Cloud Desktop's
  // test Herdr (bz2cc-t1, traced, a pane back on screen after 3-12 s): the take 33 ms of the map part's first render (2,813
  // rows), the row waits of a flow seconds behind 10-17 ms of a rows' render (3,309 rows, all but 2 waiting), the rows'
  // index for the places the flow's first step made 11-15 ms of the next, the glide after the take hundreds of rows on
  // their way; two WorldPart renders cut. Off: unmarked (-Infinity), as before.
  // ((MEM-2C3b) With the switch off, the first rows' kinds all the same (unseenKinds; the marking, the flow's step and the
  // frameless warming stay the switch's: the first two change what the first frame back draws). Traced on the Cloud Desktop
  // (m2c3b-t1, his look, the 2c path): at each comet -> RAM switch the pane's first WorldPart render back took 42.5, 37 and
  // 42.4 ms (Herdr cuts at 50), no collection in it; its kinds 14-21 ms of that (1.4-1.8 ms in the renders after): it drew
  // a picture taken off screen, so every kind was worked out there, and dropping the List's kinds of the picture drawn
  // before the spell (its last hold) freed that picture there (refcount). f2c-old-p1's two cut renders were such renders.)
  unseenMark() {
    const mv = this.list?.rowMove;
    if (!mv) return;
    if (!showOn(shared(SHOW_BUSY))) { mv.unseenTo = -Infinity; if (!this.closed && !this.swap && this.L?.mode === "tree") this.unseenKinds(); return; }
    mv.unseenTo = Infinity;
    if (this.closed || this.swap || this.L?.mode !== "tree") return;
    const F = this.flow;
    if (F && this.form === "pane" && !this.nav.onScreen()) F.step(this.flowNow());
    // (The layout's rows' work for its places now, the flow's step's included: a layout committed frameless before the spell
    // was marked had none (warmRows skips a frameless copy's until then); nothing to do when it's made.)
    this.warmRows();
    this.unseenKinds();
  }
  // ((BUSY-2Cd) The kinds of the rows the first render back draws (list.js kindsOf, kept a picture and a lens) worked out in
  // the spell's turn, for the rows that render draws at rest in what it builds (treedraw.js rowsAt; list.js window()'s band,
  // worked out here without setting it): a picture taken while no frames came had them all to work out in that render (bz2cd-f1, traced: 7.7-12.9 ms
  // of a pane's first rows' render back for 80-106 rows).)
  unseenKinds() {
    const li = this.list, P = li?.P;
    if (!P || !Array.isArray(P.order) || li.pL !== this.L) return;
    const G = li.geo(), s = li.scroll.s, h = G.tree.h, m = Math.min(BUILT_VIEWS * h, BUILT_MOST);
    for (const r of rowsAt(P, G, { y0: Math.max(0, s - m), y1: s + h + m })) li.kindsOf(r);
  }
  // ((MOD-2C4e) When path P's row lights, for layout L's paths (null: nothing waits): its row's light in the flow's waits
  // (flow.js lightWaits: its ripple on its way, its cable growing, a row not shown yet), by its row's key (L.where, T2's
  // rule; else L.rowOf); null when it doesn't wait. Only once the flow has taken L (before, its waits are another layout's).)
  pathWaits(L) {
    const F = this.flow, W = F?.lightWaits && F.took === L && !F.first ? F.lightWaits(F.now) : null;
    if (!W?.size) return null;
    // ((FIX-2Cp, item 1; REV-FIX-2Cm's issue 1) A file folded in a folder row (a busy fold, a group, one closed by hand) by its
    // own touchers' parts of that row (partWait), not the row's last part.)
    return p => { const r = rowFor(L, p); const t = r ? W.get(r.key) : undefined; return t === undefined ? null : r.kind === "file" ? t : this.partWait(r, p, t); };
  }
  // ((FIX-2Cp, item 1; REV-FIX-2Cm's issue 1, the lead's rule: every count and list agrees with what's drawn) When file P,
  // folded in row R (not a file row) whose light waits till T (its last part's), is counted and listed as it is now: when the
  // last of its touchers' touches still to light lights (FIX-2Cs), null once all have; T when no toucher of it is known (an
  // older engine's entry, no who rows). Before, every file folded in such a row was counted and listed by the row's one drawn part,
  // its newest process's (partLooks, filesFollow): on his reel ✏ fell 23 to 12, ✚ 32 to 12 and the files Inspector's head 699
  // to 667 for a frame or two whenever two tools touched the comet-dev state folder within a second.)
  partWait(r, p, t) {
    // ((FIX-2Cs, items 1-3; REV-FIX-2Cp's Mediums) Held till the last of its touchers' touches still to light lights (each by its
    // own part: flow.js partsOf), not its last toucher's next part: an older toucher's touch was let go 200 ms early with the
    // newest's, and one already lit held for a later batch of others. (Changes counted by their parts as they light go by
    // litMerge; this is the rule for the rest: a turn's holds.))
    const NV = this.L?.lens?.procs ? this.L.lens : null, e0 = picEntry(this.pic, p), e = NV !== null && e0 ? procEntry(e0, NV) : e0;
    if (!Array.isArray(e?.who)) return t;
    const F = this.flow;
    let at = null;
    for (const w of e.who) {
      if (!Array.isArray(w)) continue;
      const P = F.partsOf(r.key, String(w[0]), F.now);
      if (P !== null) kindsDone(w, (_k, tk) => { const x = partLit(P, tk); if (x !== null && !(at >= x)) at = x; });
    }
    return at;
  }
  /** ((FIX-2Cs, items 1-3; the lead's rule, Dec 17: an effect is never drawn before its cause, no cause's effect waits longer
   * than it must, and every count and list agrees with what's drawn) For layout L's paths (null: nothing waits, or the flow
   * hasn't taken L, or it's the view's first picture): MERGE(p, b), path P's entry as the view sees it, each process's
   * touches as they have lit on P's row (lens.js litEntry by flow.js partsOf: a folded file by its own touchers' parts of
   * its folder, a file by each process's part of its row), the rest as B (the entry as counted before) had them: {e, at}, null
   * when every touch has lit, undefined when it has no who rows. The chips (LiveCounts.shown) and the files Inspector
   * (filesFollow) both count and list by it. Each (row, process)'s parts worked out once a call (filesFollow's cost: the
   * review's 3.47 ms at p99 came from FIX-2Cp's partAt, a walk over every ripple, for every held file). */
  litMerge(L) {
    const F = this.flow;
    if (!F?.partsOf || F.took !== L || F.first) return null;
    const W = F.lightWaits(F.now);
    if (!W.size) return null;
    const now = F.now, NV = L?.lens?.procs ? L.lens : null, memo = new Map(), pic = this.pic;
    const partsOf = (key, id) => { let m = memo.get(key); if (m === undefined) memo.set(key, m = new Map()); let x = m.get(id); if (x === undefined) m.set(id, x = F.partsOf(key, id, now)); return x; };
    // ((FIX-2Cs, item 5) Each waiting row's processes with a part still to come (its ripples' own and carried parts, the lights
    // and waits held there), once a call: a file none of whose touchers has one there is as it is, with no more asked.)
    let pend = null;
    const pendOf = key => {
      if (pend === null) { pend = new Map(); for (const r of F.ripples) { if (r.mid || typeof r.by !== "string") continue; let s = pend.get(r.key); if (!s) pend.set(r.key, s = new Set()); if (ownAt(r) > now) s.add(r.by); if (r.also) for (const a of r.also) if (alsoAt(r, a) > now) s.add(a.id); } }
      let s = pend.get(key);
      if (s === undefined || !s.lit) {
        if (s === undefined) pend.set(key, s = new Set());
        s.lit = true;
        if (F.lights.get(key) > now) for (const id of F.lightBy.get(key) ?? []) s.add(id);
        if (F.waiting.get(key) > now) for (const id of F.waitBy.get(key) ?? []) s.add(id);
      }
      return s;
    };
    // (B: the entry as counted before, or a function giving it (undefined from it: the rule before this one, a turn's).)
    // ((FIX-2Cs, item 5) Each path's answer kept while the flow has taken no picture since (its EPOCH), the layout and the
    // picture are the same and none of its touches has lit since (its AT), for the same entry before: the chips and the
    // files Inspector ask for the same held files at every describe until their parts light.)
    // ((FIX-2Cw, the lead's item; REV-FIX-2Cv's issue 1) Kept by layout in a WeakMap, as FIX-2Ck's f2703c72 keeps the meters'
    // memo: in a plain field, replaced only when asked again for another layout or picture, it held one layout and its picture
    // per view through a quiet spell (nothing asks then), after another space was shown and with no space shown.)
    const KM = this.mergeKeptBy ??= new WeakMap();
    let K = KM.get(L);
    if (!K || K.F !== F || K.epoch !== F.epoch || K.pic !== pic) KM.set(L, K = { F, epoch: F.epoch, pic, map: new Map() });
    const kept = K.map;
    // ((FIX-2Cw2, item 1) The rows whose parts light apart (flow.js apartKeys), once a call.)
    let apart;
    const apartOf = key => { if (apart === undefined) apart = F.apartKeys(now); return apart !== null && apart.has(key); };
    return (p, b, key = null) => {
      const k = key ?? rowFor(L, p)?.key;
      if (k == null || !W.has(k)) return null;
      const x = kept.get(p);
      if (x !== undefined && x.res === null) return null;
      let bf;
      if (x !== undefined && x.res.at > now && x.b === (bf = typeof b === "function" ? b() : b)) return x.res;
      const e0 = picEntry(pic, p), e = NV !== null && e0 ? procEntry(e0, NV) : e0, who = e?.who;
      if (!Array.isArray(who) || !who.length) return undefined;
      const s = pendOf(k);
      let any = false;
      for (const w of who) if (Array.isArray(w) && s.has(String(w[0]))) { any = true; break; }
      if (!any) { kept.set(p, { b: null, res: null }); return null; }
      if (bf === undefined) bf = typeof b === "function" ? b() : b;
      if (bf === undefined) return undefined;
      // ((FIX-2Cw2, item 1; the lead's rule: every count and list agrees with what's drawn) A file row whose parts don't light
      // apart is drawn whole, as last drawn, till its light (partLooks: "a row nothing of which has lit yet is drawn as last
      // drawn"), so a process with no part there (a touch whose place hasn't come, or never comes, on a row another process's
      // ripple is on its way to) has its new touches lit with the row (WHOLE: its light), not at once: rg's read of a file
      // ssh wrote, its place a picture late, was counted by 👁 460 ms before the row was drawn at all (his reel: 7 path-frames
      // in busy2c 5's scene, up to 1,031 ms before the row lit). A folded file keeps its own last toucher's part (partWait).)
      const whole = L.row?.get?.(k)?.kind === "file" && !apartOf(k) ? W.get(k) : null;
      const res = litEntry(e, bf, whole === null ? (id, t) => partLit(partsOf(k, String(id)), t) : (id, t) => { const P = partsOf(k, String(id)); return P === null ? whole : partLit(P, t); });
      if (res !== undefined) kept.set(p, { b: bf, res });
      return res;
    };
  }

  // ((SHOW-M7, the lead's call: a chip's count is what that chip alone would show) The ⚠ chip's count: the files ⚠ alone
  // shows, each once (tabs.js alertFiles: each file an alert names while its row lives, by the counts' records as of the
  // layout's clock; ((ALERT-2C)) seen or not), kept while the picture and the layout are the same.)
  // ((MOD-2C1, REV-MOD-2C finding 9) The drawn layout moved on (a commit, a relayout): the ⚠ count's memo lets go of the
  // layout it was worked out for, and the whole memo goes when the picture moved on too (its alerts' files are that
  // picture's); the chips' counts' memo lets go of its layout too (a relayout at once makes none). Kept until the chips
  // drew again (never while the window is hidden), they held the last layout, and after a cut in that spell a second node
  // tree, as list.js hidL did.)
  alertsMoved() {
    const p = this.pic ?? null, L = this.L?.mode === "tree" ? this.L : null, c = this.alertsFor, k = this.countsFor;
    if (c) { if (c.p !== p) this.alertsFor = null; else if (c.L !== undefined && c.L !== L) c.L = undefined; }
    if (k && k.L !== undefined && k.L !== L) k.L = undefined;
    // ((MEM-2C, MOD-2C2's finding) The flow parts' drawn memo (flowKept) lets go of the layouts drawn before as well: kept
    // until that part drew again (never while the window is hidden), a cut in that spell left a second node tree with the
    // flow. (A part whose memo is gone draws anew, as it would for any new layout: flowAnew.))
    const D = this.flowDrawn;
    if (D) for (const q of Object.keys(D)) if (D[q] && D[q].L !== this.L) D[q] = null;
    // ((MEM-2C2, the review of MEM-2C's finding 1) The rows' draw-time memos as well: the layout the rows' life was worked
    // out for (lifeUi's lifeFnL: worked out again for another) and the rows' records kept for a layout (treedraw.js
    // wasMoved). They move on only when the rows draw, and comet's layout view in a hidden window takes pictures and draws
    // nothing: after a cut in that spell they kept the layout drawn before it, a second node tree, until the window was
    // shown again.)
    if (this.lifeFnL && this.lifeFnL !== this.L) this.lifeFnL = null;
    wasMoved(this.rowsWas, this.L);
    this.foldsMoved();
  }
  // ((CAP-2Cd, REV-MERGE-2M2h's Low 2) What the view kept of the space it showed beside its picture and layout, let go as it
  // follows to another space or none (follow(), after alertsMoved): the raw picture (joinPic), the files Inspector's cache
  // and the one a lens set aside, the live counts and the counts' memos, the rows' life (its function, the Health it closed
  // over with that Health's index, its ui and records) and the list's places and memos. A pane that followed to no space (the
  // cap's emptied lone pane, its space closed under it, the mark cleared) kept that space's last picture, layout and Health
  // until its copy ended; one that follows to a space makes each again from its first picture.)
  spaceLeft() {
    this.rawPic = null; this.rawGot = null;
    this.filesCache = null; this.filesKept = null;
    this.liveCounts = null; this.countsFor = null; this.alertsFor = null; this.countsRelit = null;
    this.lifeFn = null; this.lifeH = null; this.lifeU = null; this.lifeWas = null; this.lifeFnL = null; this.lifeHeldDrawn = undefined;
    // ((FINAL-2C, REV-CAPD-2C's Low 1) And the moment's index of a live process (momentOf: the picture and its files by path,
    // made a frame after the pointer lands on a live comet's row) and a comet row's spread with its places' memo
    // (spreadItems: the layout and picture they were worked out for), which only the next moment or the pointer's leaving
    // that row let go: a row no longer drawn gets no exit.)
    this.histIdx = null; this.spreadMemo = null; this.spread = null;
    this.list?.leave?.();
  }
  alertCount(due = false) {
    this.counts();
    const p = this.pic ?? null, L = this.L?.mode === "tree" ? this.L : null, c = this.alertsFor;
    // ((MOD-2C4e, the review of MOD-2C4d's issue 4) As the rows show them (counts): worked out again when the flow has
    // taken another layout or a held alert's row lights.)
    // ((MOD-2C4g, REV-MOD-2C4f's finding 1) By the flow's clock once it has taken L, as counts'.)
    const took = L ? this.flow?.took ?? null : null, now = L && took === L ? this.flow.now : this.now();
    if (L && took !== L && this.alertsShown !== undefined) return this.alertsShown;
    // ((POLISH-2Cg, item 4) On a layout drawn on a first frame back, an alert's file counts while its row lives as of now
    // (BACK: counts' clock there), as its row is drawn.)
    // ((FIX-2Cy3, item 3) The counts' clock: their last take (counts takes none in a render).)
    const back = L && BACK_LAYOUTS.has(L) && this.liveCounts && Number.isFinite(L.now) ? (this.countsFor?.L === L && Number.isFinite(this.countsFor.asOf) ? this.countsFor.asOf : Math.max(L.now, this.now())) : null;
    // ((MOD-2C4f) A held alert's row lighting moves it on only when DUE says, as counts'.)
    if (c && c.p === p && c.L === L && c.took === took && !(due && now >= c.next) && (back === null || c.asOf === back)) return c.n;
    const C = L ? this.liveCounts : null, waits = L ? this.pathWaits(L) : null;
    // ((ALERT-2Cc, the lead's rule, Dec 15) An alert's file counts while it's drawn as one: its touch that's more than a
    // details read living (the layout's L.alarms; a change whose row's light waits as it was: LiveCounts.alarmShown, by
    // that entry's own touches alone, the picture's alerts being the change's), so a later ls -la or prompt stat of it
    // counts none.)
    const lit = L ? this.litFn() : null, old = L ? this.heldAlarmEnd(L, lit) : null;
    const lives = C ? q => C.alarmShown(q, L.now, waits, now, L.alarms ?? null, old) && (back === null || C.lives(q, back)) : entryLives(p, p?.at ?? Date.now(), rowLifeOf(stepLifeOf(shared(ROWLIFE))) * 1000, floorFor(shared(FLOOR_KEY), p?.at ?? Date.now()));
    // ((SHOW-M8, the review of SHOW-M7's finding 6) The alerts' files sorted out once a picture (tabs.js alertPaths: a
    // death's layout, up to 30 a second with Busy folders open, sorted every alert again), the lives pass a layout.)
    // ((TRACK-2C) A narrowed view's: only the alerts its target raised (lens.js narrowLens), kept with its target's key.)
    const NV = L?.lens?.procs ? L.lens : null, ak = NV?.pkey ?? null;
    const P = c && c.p === p && c.ak === ak ? c.P : alertPaths(NV !== null ? { alerts: NV.pAlerts } : p);
    // ((FIX-2Cz4, item 2) On a layout read as of now, an alert whose look has ended by then (redEnds) counts none, as its row
    // is drawn plain (redOffAt).)
    const RE = back !== null ? this.redEnds(L) : null;
    // ((MOD-2C4e) An alert's file whose row's light waits counts as its row shows it (LiveCounts.livesShown: as it was
    // until its row lights). ((ALERT-2C) Every alert's file so, seen or not (no unseen part counted from the take): the
    // count worked out again when the first of those held lights, next.)
    const n = alertFiles(p, RE !== null ? q => lives(q) && !(RE.get(q) <= back) : lives, P);
    let next = Infinity;
    if (C && waits !== null) for (const q of P.files) { const at = C.heldTo(q, waits); if (at !== null && at > now && at < next) next = at; }
    this.alertsFor = { p, L, P, n, took, next, ak, asOf: back };
    if (!L || took === L) this.alertsShown = n;
    return this.alertsFor.n;
  }
  // ---------------------------------------------------------------- (C2, round 2) the kind chips coloured
  // What the top bar's filters get of the chips: their counts (the kinds', and the ⚠ chip's: the alerts not seen yet),
  // the flashes (a count higher than at the bar's draw before lights its chip at once, the next frame fades it over
  // FLASH_MS: one timer, none when nothing rose), whether they're drawn there (wide, or no round 2 layout: L2's geo.tier;
  // below wide L2 stacks them in the files strip: stripChips) and whether it's tree mode's look (round2).
  chipsBar(cx) {
    const n = chipCounts(this.counts(), this.alertCount()), at = Date.now(), was = this.chipsWas ?? null;
    this.chipsWas = n;
    const lit = this.chipLit ??= {}, flash = {};
    let rose = false;
    if (was) for (const k of Object.keys(n)) if (n[k] > (was[k] ?? 0)) { lit[k] = at; rose = true; flash[k] = "lit"; }
    for (const k of Object.keys(lit)) {
      if (flash[k]) continue;
      if (at - lit[k] < FLASH_MS) flash[k] = "fading"; else delete lit[k];
    }
    // ((FRAMES-B1, cut 5) The flash's next step: the chips alone while they're the bar's own part.)
    if (rose) cx?.timer?.after(CHIP_FRAME_MS, () => { if (!this.closed) { (this.chipsHere() ? this.chipsPart : this.top)?.set_props({ key: this.pk }); this.chipsDrawn?.(); } });
    this.chipFlash = flash;
    const tier = this.geo?.tier;
    // ((M5) Below wide the chips are L2's strip's: drawn again a frame on with these counts and flashes.)
    if (tier && tier !== "wide" && (rose || !was || Object.keys(n).some(k => n[k] !== was[k]))) cx?.timer?.after(0, () => this.chipsDrawn?.());
    return { counts: n, flash, ...this.chipsWay() };
  }
  // ((FRAMES-B1, cut 5) The chips' way, for chipsBar's answer and chipsLaid's: tree mode's look, the bar's while wide.)
  chipsWay() { const tier = this.geo?.tier; return { round2: this.treeOn(), chips: !tier || tier === "wide" }; }
  // ((C2) For L2: the chips stacked in the files strip, as the bar has them (drawn there below wide).)
  // (Drawn with the bar's flashes, chipFlash; L2 may define chipsDrawn() to draw its strip again with the bar.)
  // ((P1) As the videos draw them (35 at 16 s, 36 at 5.5 s): stacked boxes, the icon over the count, O.w wide (the strip
  // less 4 px each side), the kind shown alone lit: chips.js chipsColumn.)
  stripChips(o = {}) { return chipsColumn(this.chipsWas ?? chipCounts(this.counts(), this.alertCount()), this.chipFlash ?? {}, { act: this.act, kinds: this.filters?.kinds ?? null, ...o }); }
  // Whether pointer event E (the root's window observer: E.local_position in the root's px) is over the process Inspector.
  // ((C2, the owner's bug: no hint over Whole Mac's process Inspector) E.local_position is in Herdr's px, which the window's
  // zoom scales (canvas.js local()): taken back to comet's own px first; the Inspector's box is where it's drawn (dropBox).)
  overInsp(e) {
    const l = e?.local_position, r = this.dropBox(), pane = this.form === "pane", z = this.zoom || 1;
    if (!l || !r || ![l.x, l.y, r.x, r.y, r.w, r.h].every(Number.isFinite)) return false;
    const ch = this.chrome(), x = l.x / z - ch.x, y = l.y / z - ch.top - ch.y;
    return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
  }
  // ((C2) The process Inspector's box in the map's px: L2's geo.procs (a column, or its strip and its slid-out box) when the
  // round 2 layout gives one, else where the Inspector is placed (panelRect).)
  dropBox() {
    const g = this.geo?.procs, b = g?.box ?? (g && Number.isFinite(g.x) ? g : null), o = g?.open && g.overlay ? g.overlay : null;
    const r = o ?? b ?? g?.strip ?? null;
    return r && [r.x, r.y, r.w, r.h].every(Number.isFinite) ? r : this.panelRect();
  }
  // ((C2) While a HEAP row from RAM is over Whole Mac's process Inspector: an amber outline round the Inspector's box,
  // whatever it shows (empty with its drop outline, its comets, a process or a file picked), over everything, taking no
  // pointer; the hint line says what letting go does. (Another space's view outlines its whole map: heapOver.))
  heapOutline() {
    if (!this.heapInsp || !isMac(this.space?.id) || this.macNo) return null;
    const r = this.dropBox();
    if (!r || ![r.x, r.y, r.w, r.h].every(Number.isFinite)) return null;
    return div().id("comet-drop-insp").absolute().left(r.x).top(r.y).w(r.w).h(r.h).rounded(10 * U).border(2 * U).border_color(AMBER).bg(alpha(AMBER, 0.05));
  }
  // (FTop2) The terminals comet-core records in Whole Mac (track --space mac, no change): this.macTerms, [] while it can't
  // say (an engine without Whole Mac).
  macAsk(cx) {
    cx.spawn(async cx => {
      // ((FIX-2Ch, REV-FIX-2Cc's issue 2) While comet.mac's mark for Init's round is there, the round first (macGated), so
      // the list comes after its offs: a view on Init asking at a closing view's stamp asked before that view's unread offs
      // landed, and went on showing the terminal recorded.)
      const g = this.macGated();
      let a = null, list = null, round = false;
      if (g) {
        const r = await g;
        if (this.closed || !isMac(this.space?.id)) return;
        // (Its list as the round left it, comet.mac stamped with it: this view's answer, that stamp seen.) ((FIX-2Cj,
        // REV-FIX-2Ch's issue 1) Only what comet-core said it records (the round's KNOWN): a terminal asked on during the
        // round is drawn recorded once its own on is answered, never on the round's word; comet.mac keeps the round's TERMS
        // (no macShare below), so a view ending before that answer still asks it off.)
        if (r?.how === "done" && r.a) { a = r.a; list = r.known; round = true; this.macSeenAt = Number(shared(MAC_CHANGED)?.at) || 0; }
        // ((FIX-2Cn) An Init watched all the time: the round's list taken as any answer (nothing was turned off).)
        else if (r?.how === "kept" && r.a && Array.isArray(r.known)) { a = r.a; list = r.known; }
      }
      // ((FIX-2Cx, item 2) Its ask noting Init's round as it's sent (nav.js macAskNote).)
      let note = null;
      if (!a) { note = macAskNote(); a = await core(trackArgs(), OPEN_TIMEOUT); list = trackList(a); }
      if (this.closed || !isMac(this.space?.id)) return;
      // ((FP) An engine without Whole Mac (track unknown to it), or one standing aside for Herdr's own space mac: said.)
      const no = list ? null : noMac(a, "track");
      if (no) { this.macLost(no, cx); return; }
      // ((FIX-2Cx, item 2; REV-FIX-2Cr's issue 4) An answer that may come from before a round's offs (the round to run at the ask
      // is done, or one was marked since: nav.js macStale) taken for nothing: Init's list asked again, what it draws kept.)
      if (list && macStale(note)) { this.macAsk(cx); return; }
      // ((FIX-2Cr, item 2; the review's "older" case of its issue 2) Its own list while Init's round is still to run (the round
      // failed: serve answering this list but not the round's) names what the round will turn off too: only what this view
      // draws already taken from it, as a click's answer then (macTrack).)
      if (list && !round && macPending()) list = list.filter(t => (this.macTerms ?? []).includes(t));
      this.macTerms = list ?? [];
      // ((FIX-2Cc) comet.mac's list as comet-core answered it, no change stamped (nav.js macShare).)
      if (list && !round) macShare(list);
      // ((FIX-2Cn) And the layout's view's record of Init (macHold).)
      if (list) this.macHold();
      this.macWhyOf(a);
      this.insp?.set_props({ key: this.pk });
      // ((FW) A terminal it no longer records: its processes ended in the picture shown.)
      this.macApply(cx);
    });
  }
  // A HEAP row dropped on Whole Mac's process Inspector: comet-core records that terminal's process trees anywhere on the
  // Mac (track --space mac --terminal T on); its answer lists the terminals it records.
  macTrack(d, cx) {
    // ((FP) No Whole Mac in this comet-core: nothing sent, its words again. A change names both the terminal and on: none
    // to name, nothing sent.)
    if (this.macNo) { this.say(trouble("nomac", this.macNo, this.platform).hint, cx); return; }
    const args = trackArgs(d?.terminal, true);
    if (!args) { this.say(`${MAC_NAME} couldn't record ${shown(d?.label ?? "it")}: comet doesn't know which terminal it is`, cx); return; }
    const T = String(d.terminal);
    cx.spawn(async cx => {
      // ((FIX-2Ch; the lead's "then records what it's asked to") This view's own round first, when it's running one.)
      const g = this.macGate?.live ? this.macGate.p : null;
      if (g) { await g; if (this.closed) return; }
      // ((FIX-2Cx, item 6; REV-FIX-2Cr's issue 3) What follows as the on is sent, after that wait: written at the click, a drop that
      // waited on the round and whose copy ended meanwhile (← RAM) left comet.mac listing a terminal comet-core was never asked to
      // record (the next round's end lists its KEEP there), and the layout back lit it (the review's probe 95).)
      // ((FIX-2Cr, item 1; REV-FIX-2Cq's issue 1) Whether comet.mac's list, the round's KEEP and the layout's record named it before
      // this ask: a failed answer takes it back out of each that didn't (below).) ((FIX-2Cx, item 1) Noted for the run of ons of
      // it this ask joins (nav.js macOnAsked): two at once take it back only as the last is answered, and not if one recorded it.)
      // ((FIX-2Cx4, item 1; REV-FIX-2Cx3's Low 1) With this copy's token (alive), not the copy: the run kept an ended copy's Monitor,
      // its last picture and layout, until the same terminal was asked on again (the review's probe 96).)
      const ask = macOnAsked(T, { had: macTermsShared().includes(T), kept: macKeeps(T), held: Boolean(layoutTerms()?.includes(T)), layout: this.form !== "pane" }, this.alive);
      // ((FIX-2Cc) Listed in comet.mac as it's asked: a view of Init ending before the answer still asks it off (main.js close).)
      macShare([...macTermsShared(), T]);
      // ((FIX-2Ch) And spared by Init's round while its mark is there (nav.js macKeep): asked on since the view's end.)
      macKeep(T);
      // ((FIX-2Cn) The layout's: in its view's record as it's asked (nav.js layoutAsked).)
      if (this.form !== "pane") layoutAsked(T);
      // ((FIX-2Cx, item 2) Init's round noted as the on is sent (nav.js macAskNote).)
      const note = macAskNote();
      const a = await core(args, OPEN_TIMEOUT), list = trackList(a);
      if (this.closed) return;
      // ((FIX-2Cx, item 1) What a failure takes back: the run's notes, once its last on is answered and none recorded.)
      const back = macOnAnswered(T, ask, Boolean(list));
      // ((FIX-2Cq, REV-FIX-2Cl's Low 1) Its Inspector drawn again with the answer, as macStop does: macApply draws again only a
      // picture it changed, and with no picture yet (serve just started, a view waiting after a failed round) nothing else
      // drew it, so the row's dot stayed unlit for seconds while the hint said it was recorded, and a second click, which
      // the unlit dot invited, stopped it.)
      // ((FIX-2Cr, item 2; REV-FIX-2Cq's issue 2) While Init's round is still to run (a view waiting after a failed round), the
      // answer lists every terminal comet-core records, those the round will turn off too: only this terminal and what the view
      // draws already taken from it. Taken whole, a click on rg lit npm too, which the round's retry turned off by itself 3 s
      // on (10 s when comet-core can't be started).) ((FIX-2Cx, item 2; REV-FIX-2Cr's issue 4) And one that may come from before a
      // round's offs (nav.js macStale) is not taken: this terminal added to what the view draws, Init's list asked again.)
      if (list) { const stale = macStale(note); this.macTerms = stale ? [...new Set([...(this.macTerms ?? []), ...list.filter(t => t === T)])] : macPending() ? list.filter(t => t === T || (this.macTerms ?? []).includes(t)) : list; this.macWhyOf(a); this.macSay(); this.macHold(); this.say(`${MAC_NAME} records ${shown(d.label)} now: what it runs shows as it touches files anywhere on this Mac`, cx, () => isMac(this.space?.id) && (this.macTerms ?? []).includes(String(d.terminal))); this.macApply(cx); this.refresh({ insp: true }, cx); this.askNow?.(); if (stale) this.macAsk(cx); return; }
      // ((FIX-2Cr, item 1; REV-FIX-2Cq's issue 1) Not recorded: out of comet.mac's list, the round's KEEP and the layout's record
      // again, each that didn't name it before the ask. Left there, the kept layout back drew its dot lit for one to three
      // frames (main.js macStart reads the record while a round is to run, comet.mac's list when none is; the round writes its
      // KEEP into that list as it ends), though comet-core never recorded it.) ((FIX-2Cx, item 1) Before the run's first ask, and
      // only at its last answer with none recorded: nothing else, not even its words, while another on of it is unanswered or
      // after one recorded it.)
      if (!back) return;
      if (!back.had) macShare(macTermsShared().filter(x => x !== T));
      if (!back.kept) macUnkeep(T);
      if (back.layout && !back.held) layoutDrop(T);
      const no = noMac(a, "track");
      if (no) { this.macLost(no, cx); return; }
      this.say(`${MAC_NAME} couldn't record ${shown(d.label)}: ${a.ok ? `comet-core answered ${a.answer?.kind}` : macWords(a)}`, cx);
    });
  }
  // ((TRACK-2Cc) This view changed what Init records: shared comet.mac stamped for the other views showing Init (render asks
  // them again), this one's own render taking the stamp as seen.)
  // ((FIX-2Cc) With the list it holds now (comet.mac's terms: nav.js macShare), for a view of Init ending (main.js close).)
  macSay() { this.macSeenAt = macShare(this.macTerms ?? [], true); }
  // ((FIX-2Cn) The layout's copy on Init: its list as comet-core just gave it, the layout's view's record of Init (nav.js
  // layoutHeld, under the mark's stamp), which Init's round and a pane's end spare and keep through ← RAM. A pane's isn't
  // kept: it records every terminal Init records while it lives (nav.js macOthers). Not while a round is to run (macPending):
  // a list asked then (a drop's answer, a round that failed) still names what the round will turn off, and Init's next view
  // on a mark moved onto Init kept the terminals from before his close that way.)
  macHold() { if (this.form !== "pane" && isMac(this.space?.id) && Array.isArray(this.macTerms) && !macPending()) layoutHeld(this.macTerms); }
  // ((FIX-2Ch, REV-FIX-2Cc's issues 1 and 2; the lead's call) This view on Init while comet.mac's mark for Init's round is
  // there: the round run here (nav.js macRound), not waiting on another copy's (each round turns off what it lists, so two
  // at once only ask twice), its promise for the loop, the list's ask and a drop's on to wait on; null with no mark. Until
  // its list is asked after it, nothing is drawn as recorded (macTerms none, the picture's running ones ended: macSeen).
  // One at a time for a mark (a round older than ROUND_STALE_MS is taken for cut off: a reload).
  macGated() {
    const f = macPending();
    if (!f || !isMac(this.space?.id)) return null;
    const g = this.macGate, now = Date.now();
    if (g && g.live && g.at === Number(f.at) && now - g.since < ROUND_STALE_MS) return g.p;
    // ((FIX-2Cq, REV-FIX-2Cl's Nit 5) The layout back on its view of Init kept through a switch: from its record, what the
    // round spares for it (macStart), not none: its first frames drew T4 unlit though the round spared it and comet-core went
    // on recording it.)
    if (this.macTerms == null) this.macTerms = this.macStart() ?? [];
    const n = { at: Number(f.at), since: now, live: true, p: null };
    // ((FIX-2Cn) Its KNOWN taken as its list at once when the round is done (and the layout's record of it, macHold), not
    // only by macAsk, which may ask on its own after the loop has opened Init: the first picture, taken right after the
    // round, drew every process ended for a frame (macTerms none) though the round spared their terminals.)
    n.p = macRound(this, { nav: this.nav }).then(r => {
      n.live = false;
      if ((r?.how === "done" || r?.how === "kept") && Array.isArray(r.known) && !this.closed && isMac(this.space?.id) && this.macGate === n) { this.macTerms = r.known; this.macHold(); }
      return r;
    }, () => { n.live = false; return { how: "failed" }; });
    this.macGate = n;
    return n.p;
  }
  // ((FP) This comet-core has no Whole Mac (NO: noMac's, an engine from before it or one standing aside for Herdr's own
  // space mac): Whole Mac's view says so (the cue in its empty process Inspector, the map's notice and the hint line: the
  // state "nomac") and asks it nothing more, its loop ended (a call waiting let go), the drop outline and the running
  // commands gone, until Whole Mac is shown again or the cue's click asks again (macRetry).)
  macLost(no, cx) {
    if (!isMac(this.space?.id)) return;
    this.macNo = no;
    this.macTerms = [];
    this.wake?.();
    this.fail({ code: "nomac", ...no }, cx);
  }
  // ((FP, the lead) Why Whole Mac can't keep the terminals it records (track answer A's why, as E7d's engine gives it:
  // null, or a sentence such as a save that failed): its cue in the process Inspector's head (macWhyEl), the sentence on
  // the hint line; each answer decides.)
  macWhyOf(a) {
    const why = trackWhy(a);
    if (why === (this.macWhy ?? null)) return;
    this.macWhy = why;
    this.insp?.set_props({ key: this.pk });
  }
  // Whether answer A of Whole Mac's open or next says this comet-core has none (then macLost).
  macGone(a, cx) {
    const no = isMac(this.space?.id) ? noMac(a, "space") : null;
    if (no) this.macLost(no, cx);
    return Boolean(no);
  }
  // ((M4: FP's track list and why with E6's run) Picture PIC taken in Whole Mac with another run than the picture before it
  // (serve started again, an engine rolled back to one before E6 or brought back, or Whole Mac's record begun again):
  // comet-core asked again which terminals it records and why (track, at the Inspector's next draw), since a serve started
  // again goes back to the terminals track.json last kept (E7d: a change it couldn't write is lost, and its why with it).
  // The first picture's run is only kept (undefined: none taken in Whole Mac since another space's); null (no run: an
  // engine before E6) counts as a run, so a rollback asks too.
  macRunOf(pic) {
    const r = isMac(this.space?.id) ? runOf(pic) : undefined;
    if (r !== undefined && this.macRun !== undefined && r !== this.macRun) this.macAsked = false;
    this.macRun = r;
  }
  // The cue's click (the owner installed the newer comet-core): comet-core asked again, once (track, then open and next).
  macRetry(cx) {
    if (!isMac(this.space?.id) || !this.macNo) return;
    this.macNo = null;
    this.macAsked = false;
    this.nav.openAgain = 0;
    this.gen++;
    this.looping = false;
    this.wake?.();
    this.state = "starting";
    this.problem = null;
    this.startLoop(cx);
    this.refresh({ top: true, map: true, insp: true, hint: true }, cx);
  }
  // ---------------------------------------------------------------- (FW) Whole Mac finished
  // The running commands under Whole Mac's empty process Inspector in the full layout (RAM's HEAP isn't on screen there: a
  // docked pane has it beside it, and takes a HEAP row's drop as built): mac.js macRows of Herdr's terminals, panes and
  // spaces, those comet-core records lit; null elsewhere, or once a comet shows (the list then holds the comets).
  macList() {
    const D = this.D;
    if (!isMac(this.space?.id) || this.form === "pane" || (D && (D.kind !== "space" || D.procs.length))) return null;
    return macRows(terminals() ?? [], panes() ?? [], spaces() ?? [], this.macTerms);
  }
  // A row's click: comet-core records that terminal in Whole Mac (macTrack, as a HEAP row's drop), or, recorded already,
  // stops recording it (macStop): a second click undoes the first.
  macPick(r, cx) {
    if (!r?.terminal) return;
    if ((this.macTerms ?? []).includes(r.terminal)) this.macStop(r.terminal, r.label, cx);
    else this.macTrack({ terminal: r.terminal, label: r.label, space: null, at: Date.now() }, cx);
  }
  // Stops recording terminal T in Whole Mac (comet-core track --space mac --terminal T off): what it recorded stays, its
  // processes shown ended from now on the monitor's clock (macStops[T], macApply); the hint line says so. LABEL: how to
  // name it (else its row's).
  macStop(terminal, label, cx) {
    const name = label ?? this.macName(terminal);
    if (this.macNo) { this.say(trouble("nomac", this.macNo, this.platform).hint, cx); return; }
    const args = trackArgs(terminal, false);
    if (!args) { this.say(`${MAC_NAME} couldn't stop recording ${shown(name)}: comet doesn't know which terminal it is`, cx); return; }
    cx.spawn(async cx => {
      // ((FIX-2Cx, item 2) Init's round noted as the off is sent (nav.js macAskNote).)
      const note = macAskNote();
      const a = await core(args, OPEN_TIMEOUT), list = trackList(a);
      if (this.closed) return;
      if (list) {
        // ((FIX-2Cr, item 2) While Init's round is still to run, as a click's answer that records (macTrack): only what this view
        // draws already taken from it. A second click on the lit row in the wait after a failed round (its ✕) lit npm, which the
        // round then turned off by itself.) ((FIX-2Cx, item 2) One that may come from before a round's offs (nav.js macStale) not
        // taken: this terminal out of what the view draws, Init's list asked again.)
        const stale = macStale(note);
        this.macTerms = stale ? (this.macTerms ?? []).filter(t => t !== terminal) : macPending() ? list.filter(t => (this.macTerms ?? []).includes(t)) : list;
        this.macWhyOf(a);
        this.macSay();
        // ((FIX-2Cn) Stopped for every view of Init: the layout's view's record without it (nav.js layoutDrop), this one's
        // own list its record when it's the layout's.)
        layoutDrop(terminal);
        this.macHold();
        this.macStops = { ...(this.macStops ?? {}), [terminal]: this.now() };
        this.macHot = null;
        this.say(`${MAC_NAME} stopped recording ${shown(name)}: what it recorded stays, its programs dimmed as ended`, cx, () => !(this.macTerms ?? []).includes(terminal));
        this.macApply(cx);
        this.refresh({ insp: true, hint: true }, cx);
        if (stale) this.macAsk(cx);
        return;
      }
      const no = noMac(a, "track");
      if (no) this.macLost(no, cx);
      else this.say(`${MAC_NAME} couldn't stop recording ${shown(name)}: ${a.ok ? `comet-core answered ${a.answer?.kind}` : macWords(a)}`, cx);
    });
  }
  // How to name terminal T on the hint line: its HEAP row's words ("&N name") when Herdr still has it, else its top row's
  // process, else its id.
  macName(terminal) {
    const r = macRows(terminals() ?? [], panes() ?? [], spaces() ?? [], [terminal]).find(x => x.terminal === terminal);
    if (r) return r.label;
    const pr = (this.pic?.procs ?? []).find(p => p.terminal === terminal && !p.parent);
    return pr ? `${pr.name} (terminal ${terminal})` : `terminal ${terminal}`;
  }
  // The picture Whole Mac shows (PIC, mutated: its procs only): a running process of a terminal it no longer records ended
  // (mac.js macEnded), so its cable goes and its rows stay, dimmed as ended; PIC as it is elsewhere, or while the list of
  // recorded terminals isn't known yet.
  // ((FIX-2Cq, REV-FIX-2Cl's Nit 5) The terminals the layout's copy on Init draws as recorded before its own list comes, when
  // it's back on its view of Init kept through a switch (nav.js layoutTerms: the mark still the one its record has): from its
  // first frame (the running commands' dots under its empty Inspector, then its first picture). While a round is to run, its
  // record: what the round spares for it (nav.js macRound's held), so T4 is drawn recorded from the frame it comes back, not
  // unlit for the one to three frames before its first picture (the review's probe Q1: macGated took the list as none until
  // the round's end); with no round, comet.mac's list (every view's and round's last word, its record among them). Null for
  // any other view: a pane, the layout's copy on Init's next view, or, with no round to run, one come to Init live (its record
  // seeded from comet.mac's list as it came: the loop's macSeeded; it draws what comet-core lists as it answers, as before).
  // ((FIX-2Cq, REV-FIX-2Cl's Nit 4) A live one with a round to run (a pane on Init closed before its first list) starts from its
  // record too: what the round spares for it; it drew npm ended for a call though comet-core went on recording T4.)
  macStart() {
    if (this.form === "pane" || !isMac(this.space?.id)) return null;
    const held = layoutTerms();
    if (held === null) return null;
    if (macPending()) return held;
    return !this.macSeeded && Array.isArray(shared(MAC_CHANGED)?.terms) ? macTermsShared() : null;
  }
  macSeen(pic) {
    if (!isMac(pic?.space?.id) || !isMac(this.space?.id)) return pic;
    // ((FIX-2Cn) The layout back on its view of Init kept through a switch (nav.js layoutTerms: the mark still the one its
    // record has), with no round to run and no list of its own yet: Init's terminals as comet.mac lists them (every view's
    // and round's last word, the layout's record among them), until its own list comes (macAsk), so its first picture back
    // draws neither a program at work in a terminal no view records any more (one that ran while he was on RAM, its terminal
    // turned off with the pane that recorded it) nor one of its own recorded terminals ended. (Elsewhere a view with no list
    // yet draws the picture as it is, as before: FIX-2Ch's what's left 11.)) ((FIX-2Cq) The same rule as its first frames,
    // before any picture: macStart.)
    if (this.macTerms == null) { const s = this.macStart(); if (s) this.macTerms = s; }
    const e = macEnded(pic, this.macTerms ?? null, this.macStops ?? {});
    if (e !== pic) pic.procs = e.procs;
    return pic;
  }
  // The recorded terminals changed: the picture shown laid out again with a stopped one's processes ended.
  macApply(cx) {
    const p = this.pic;
    if (!p || !isMac(this.space?.id)) return;
    const before = p.procs;
    this.macSeen(p);
    if (p.procs === before) return;
    this.relayout();
    this.refresh({ map: true, insp: true, hint: true }, cx);
  }
  // Each recorded terminal's top row in the process Inspector (mac.js topRows): its process id -> the terminal.
  macTops() {
    const D = this.D;
    if (!isMac(this.space?.id) || D?.kind !== "space" || !this.macTerms?.length) return new Map();
    if (this.macTopsOf?.D === D && this.macTopsOf.terms === this.macTerms) return this.macTopsOf.map;
    const map = topRows(D.procs, procsById(this.pic), this.macTerms);
    this.macTopsOf = { D, terms: this.macTerms, map };
    return map;
  }
  // The pointer onto a comet row (PID) or off one: a recorded terminal's top row under it shows its ✕ (the Inspector drawn
  // again only when that changes).
  macHotAt(pid, on, cx) {
    const now = on ? (this.macTops().has(pid) ? pid : null) : this.macHot === pid ? null : this.macHot ?? null;
    if (now === (this.macHot ?? null)) return;
    this.macHot = now;
    this.insp?.set_props({ key: this.pk });
  }
  // The ✕ drawn now: {id (the row's process id), terminal}, or null.
  macStopNow() {
    const t = this.macHot ? this.macTops().get(this.macHot) : null;
    return t ? { id: this.macHot, terminal: t } : null;
  }
  // The ids of Whole Mac's parts in the process Inspector drawn now (the rows, the ✕): their hovers kept as it's drawn again.
  macIds() {
    const ids = (this.macList() ?? []).map(r => `insp-mac:${r.terminal}`), x = this.macStopNow();
    if (x) ids.push(`insp-mac-x:${x.id}`);
    // ((FP) The cue of a comet-core without Whole Mac, and the track answer's why: their words stay while they're drawn.)
    if (isMac(this.space?.id) && this.macNo) ids.push("insp-nomac");
    else if (isMac(this.space?.id) && this.macWhy) ids.push("insp-mac-why");
    return ids;
  }
  // A narrow pane's Inspector shows when the owner clicked something, and its \u2715 hides it.
  paneInsp() { return this.form === "pane" && !this.paneWide(); }
  // ((FP1) The Inspector floats over the map in every form: the map always fills the view.)
  overMap() { return true; }
  // (U1) A docked pane PANE_SIDE wide or more: its Inspector beside the map, as the layout's (the owner's choice kept).
  paneWide() { return this.form === "pane" && Number.isFinite(this.winW) && this.winW >= PANE_SIDE; }
  // (B1, U1) The Inspector in this form: shared comet.insp.<form> = {shown, w, h}: shown or hidden (absent: the layout's
  // and a wide pane's shown, a narrow pane's hidden), w the width the owner dragged its left edge to (absent: the default),
  // (U2) h the height he dragged its bottom edge to (null or absent: full height).
  // ((FP1) And at, x, y: its place as its distance to the view's corner nearest it, panel.js keptOf. Read once a window's
  // render (render) and kept: the canvas asks it at every pointer move.)
  inspState() { if (this.kept === undefined) this.kept = keptRead(this.form); return this.kept; }
  writeInsp(v) { this.placeV = null; this.kept = v; this.keptKey = JSON.stringify(v); setShared(`comet.insp.${this.form}`, v); }
  // ((IG1) It never hides (the owner: "We can't make the inspector dissappear, it's the core part of the grid"): no fold,
  // no ✕ or Esc, no top bar button, no key; an old kept `shown` is left aside.)
  inspShown() { return true; }
  // (IG1) Stay on top (shared comet.insp.<form>.pin): pinned, it stays put on screen (FP1's floating panel, kept by its
  // nearest corner); else (at first) it's on the grid, part of the map.
  pinned() { return this.inspState().pin === true || (this.inspState().pin !== false && this.treeFirst()); }
  // ((FW) Tree mode's first places (the reference's): with no Stay on top choice kept (no pin, true or false), both
  // Inspectors start pinned at the view's sides, the whole height, FIRST_PROCS and FIRST_FILES of its width (panelIn,
  // filesIn), the tree fitted between them (canvas.js free); a place kept wins; a docked pane narrower than PANE_SIDE keeps
  // the grid's rules, as boxes mode does.)
  treeFirst() { return this.form !== "pane" || this.paneWide(); }
  // ((FW) Fit, the least zoom, follow's zone and what's kept in view (canvas.js free), and the corner controls (span), keep
  // out from under the files Inspector too while it's pinned.)
  freeMore() { return this.treeOn() && this.filesPinned() ? [this.filesAt()] : []; }
  onGridNow() { return !this.pinned() || (this.treeOn() && !this.filesPinned()); }
  // (IG1) Its pin's click: it stays where it is on screen and becomes pinned there (kept by its nearest corner, inside
  // the view), or it's put on the grid where it is (its place in the map's px kept for this space); written once. The
  // view stays where it is, kept on the map (canvas.js cutMoved); the map laid out again when its room changed.
  pinInsp(cx) {
    if (this.list.on()) return;
    const st = this.inspState(), P = this.panelAt(), v = this.viewWH(), on = !this.pinned();
    if (on) { const B = this.panelBounds(v), r = placeOf({ at: "tl", x: P.x, y: P.y, w: P.w, h: P.h }, v.w, v.h, this.panelDef(v), B); this.writeInsp({ ...st, pin: true, ...keptOf(r, v.w, v.h) }); }
    else this.writeInsp({ ...st, pin: false, grid: { ...gridsOf(st), [this.gridKey()]: this.gridKept(P) }, w: Math.round(P.w), h: Math.round(P.h) });
    this.inspSized(cx);
    this.freeLaid(cx);
    this.canvas.cutMoved(cx);
    this.say(on ? "Stay on top: the Inspector stays put on screen as the map moves" : "The Inspector is on the grid: it moves with the map", cx, () => Boolean(this.pinned()) === on);
  }
  // Brightness fades over 30 s and a running circle's clock ticks: once a
  // second the map is laid out again for the time that passed, only while
  // something on it is still fading, and the window is on screen.
  // Only while something fades does the map draw again (once a second); a
  // running process's clock in the Inspector or on the hint line ticks alone.
  warm() {
    const now = this.now(), pic = this.pic;
    if (this.L?.mode === "tree") return this.lifeWarm(now, pic);
    return [...pic.files, ...pic.outside].some(f => f.last && now - f.last < FADE_MS + 1000)
      || pic.procs.some(p => p.ended && !p.running && now - p.ended < 6000)
      // (H1) while a box still loses ticks; (H2) while one held at 0 ticks isn't pointed at any more.
      || Boolean(this.filters.last?.decaying) || this.filters.letGo(this.pointed());
  }
  // (H2, the owner: "when I'm hovering on a row that row should wait till I let go of the hover. The health can still
  // drop but as long as my mouse is on that it [shouldn't] go away") What the pointer names, as the visible set reads it
  // at each layout (view.js pointedAt): the processes of the Inspector's comet rows under it (U1's row names), a picked
  // comet's file row's place and a comet row's current file (F3's), a box on the map (a folder: every box in it). Null:
  // nothing. Read, never kept: no layout for a move of the pointer.
  // (A part left less than LET_GO_MS ago names still: the canvas finds a box under a pointer moved onto the map a frame
  // or so later, canvas.js pace.)
  pointed() {
    const procs = [], paths = [], under = [], now = Date.now();
    if (this.lately?.length) this.lately = this.lately.filter(x => x.until > now);
    for (const { it, el } of [...this.hovers, ...(this.lately ?? []).map(x => x.h)]) {
      if (/^insp-(proc|child|who):/.test(el)) { if (it?.kind === "circle" && it.pid != null) procs.push(String(it.pid)); }
      else if (el.startsWith("insp-file:")) paths.push(el.slice(10));
      // ((FI) A files Inspector row names its file.)
      else if (el.startsWith("files-row:")) paths.push(el.slice(10));
      else if (el.startsWith("insp-procfile:")) { if (typeof it?.path === "string") paths.push(it.path); }
      else if (/^(file|dir|out|else):/.test(el) && typeof it?.path === "string") (it.kind === "card" || it.kind === "folded" || it.group || it.folder ? under : paths).push(it.path);
    }
    // ((H2) A history entry under the pointer names its files: the tree unfolds to them while it's there.)
    paths.push(...this.histNamed());
    return procs.length || paths.length || under.length ? { procs, paths, under } : null;
  }
  // (H2) The pointer has left part H: a box held only by it goes at the layout this asks for LET_GO_MS later (so a move
  // onto the box on the map, or onto the next row naming it too, keeps it; one at a time), or during a gesture or off
  // screen at the warm loop's (warm() says so: a part gone from the Inspector without an exit too).
  unhold(h, cx) {
    if (!this.filters.last?.held?.size || !cx?.timer) return;
    if (h) (this.lately ??= []).push({ h, until: Date.now() + LET_GO_MS });
    if (this.unholding) return;
    this.unholding = true;
    cx.timer.after(LET_GO_MS, cx => {
      this.unholding = false;
      if (this.closed || !this.pic || !this.filters.letGo(this.pointed())) return;
      // ((S2A) A scroll of the list is a gesture too: gesture().)
      if (this.gesture() || this.stagingNow() || hostWindow()?.visible === false || !this.nav.onScreen()) { this.keepFading(cx); return; }
      // ((S2C) In stages when heavy: relaySoon.)
      this.relaySoon(cx);
    });
  }
  ticking() {
    const it = this.find(this.sel), top = this.hovers.reduce((a, h) => !a || h.depth >= a.depth ? h : a, null)?.it;
    return Boolean((it?.kind === "circle" && it.pr?.running) || (top?.kind === "circle" && (top.pr?.running ?? true)) || (!it && this.pic?.procs.some(p => p.running)));
  }
  keepFading(cx) {
    if (this.fading || !this.L || this.closed) return;
    if (!this.warm() && !this.ticking()) return;
    this.fading = true;
    cx.timer.after(1000, cx => {
      this.fading = false;
      if (this.closed || !this.pic) return;
      if (this.offSeen()) return;
      // (LAG: not during a drag, a wheel or a pinch of the map ((S2A) or a scroll of the list): a second later.)
      if (this.gesture() || this.stagingNow()) { this.keepFading(cx); return; }
      // ((S2C) In stages when heavy: relaySoon.)
      if (this.warm()) this.relaySoon(cx);
      else { this.refresh({ insp: true, hint: true }, cx); }
    });
  }

  async commands(cx) {
    for (;;) {
      const c = await nextCommand();
      if (this.closed) return;
      if (c === "focus") this.kb.focus();
      else if (c === "back") this.back(cx);
      else if (c === "settings") this.settings(cx);
      else if (c === "watch") this.mark(cx);
    }
  }

  async close(_cx) {
    this.closed = true;
    if (this.alive) this.alive.closed = true;
    PARTS.delete(this.pk);
    // ((TRACK-2C) Herdr ending this copy (nav.js "closing ends what a view watched"): a pane's end (its pane, tab or space
    // closed, a cap's close, a quit) forgets the terminal it tracked, its own move's (Dock where?) not; the layout's (any
    // layout switch, q / ← RAM, a quit: Herdr can't tell them apart here) only when SWITCH_KEEPS says a switch forgets too.
    // A quit is caught at the next start either way (freshForget).)
    // ((TRACK-2Cb) And what narrowed it (nav.js calmPlace), the copy done so its end writes none of it back; the layout's copy
    // ending at a switch writes its own place as it was drawn (its saved stamp dropped), whatever another view's close
    // forgot meanwhile, so q / ← RAM and back show its search, chips and pick again.)
    // ((TRACK-2Cc) A view of Init so ended: the terminals Init records stop too (nav.js macForget, those this copy knows sent
    // at once, before close()'s 250 ms run out). SWITCH_KEEPS false (switchKeeps): the layout's end is a close, comet-core
    // asked to stop recording its space below, by the rule a pane's end uses (mayLetGo). A Q or a tab's ✕ still waiting for
    // comet-core (nav.js ENDING): the panes showing that space emptied now, as its answer would have.)
    // ((MERGE-2M2j) A pane's end forgets only a tracking from before its close was asked (nav.js closingAsked, forgetShown).)
    // ((FIX-2Cq; the lead's call: the same rule as Init's terminals) A pane's end keeps the track while the layout's view of its
    // space, live or kept through a switch, shows it (nav.js forgetEnded), and puts the kept layout's own narrowing back into the
    // place (calmEnded); the layout's copy ending at a switch keeps its view for that (layoutLeft: comet.layout as it last drew
    // it, with what narrowed it as its end writes it below).)
    const ends = this.form === "pane" ? !this.nav.movingNow() : !switchKeeps() && Boolean(this.space?.id);
    // ((FIX-2Cx7, item 1; REV-FIX-2Cx6's Low 1) Its pane marked as ending first (nav.js paneEnding): another comet pane Herdr ends in
    // the same pass, while it still lists this one, counts this one as gone (panesOn, macPanes, othersShow), so the last of them
    // calms the place, forgets the track, turns off Init's terminals and lets the space go.)
    if (this.form === "pane") { if (ends) { paneEnding(this.nav.myPane() ?? this.nav.ownPane ?? null); this.nav.forgetEnded(this.space?.id, closingAsked(this.nav.myPane() ?? this.nav.ownPane ?? null)); calmEnded(this.space?.id, this.nav.token); this.nav.done = true; } }
    else if (ends) { this.nav.forgetShown(this.space.id); this.nav.unmark(this.space.id); calmPlace(this.space.id); this.nav.done = true; }
    // ((FIX-2Cx6, item 2; REV-FIX-2Cx4's Low 3, edge (d); the lead's rule: RAM's Clear leaves the space plain) Nothing written over a
    // Clear that came under the copy (nav.js clearedUnder), as its follow holds back (FIX-2Cx5, item 1): RAM's Clear of its space
    // landing within a frame of the switch, the copy never drew it, and its forced save wrote the narrowing over the Clear's stamp, so the
    // layout next shown there drew what the Clear ended ("rg" in 30 of 30 frames: the review's probes d1, d2). DONE: its end writes none
    // of it back (Nav save). layoutLeft is passed by too, which changes nothing: after a Clear the mark is cleared or carries a new stamp,
    // and layoutLeft writes nothing then.
    else if (this.nav.clearedUnder()) this.nav.done = true;
    // ((FIX-2Cx6, item 3 (b); the lead's call: while a comet pane is open on the space every view of it shows the one shared narrowing,
    // the pane's, and nothing a view does as it leaves changes what an open pane shows) While a comet pane shows the space, nothing
    // written (DONE): forced, the layout's own narrowing went over the pane's, and the layout back drew its own rg while P drew "sleep",
    // the narrowing he set last (the review's probe fr). Its own is still kept for after the pane's end (layoutLeft: a pane's end puts it
    // back, calmEnded).
    // ((FIX-2Cx7, item 3; REV-FIX-2Cx6's Low 3, its trial vwr) Forced only on a bare place (nav.js placeBare: a pane's end left it), as
    // its follow is: with his layout in two Herdr windows, ← RAM in window B forced B's older "sleep" over window A's newer narrowing,
    // and A came back with B's search after RAM's move away and back (the review's probe wr). Unforced, it writes what changed since this
    // copy's last write (a pick let go since), the newest write winning, as at the mark's move.
    else { if (panesOn(this.space?.id)) this.nav.done = true; else if (placeBare(this.space?.id)) this.nav.saved = null; layoutLeft(this, this.layoutRec ?? null, this.nav.place()); }
    // ((FIX-2Cx3, item 4; REV-FIX-2Cx's issue 4) And every track the layout's copy kept for the spaces it followed the mark away from
    // goes as the copy ends at the switch (nav.js leftClosed; their narrowing stays): the kept track lives with the copy that kept
    // it, as built for its next start, but a later copy following the mark to such a space put it back (RAM marking it, after RAM's
    // Clear too: the review's probe 93). The track of the space it shows stays in comet.track, as FIX-2Cq keeps it through a switch.)
    // ((FIX-2Cx4, item 3; REV-FIX-2Cx3's Nit 3) At every end of the layout's copy: one that ends as a close (SWITCH_KEEPS false, the
    // switch that forgets) kept them, and the layout following RAM's next mark there tracked a terminal from before (the review's probe
    // 38z).)
    if (this.form !== "pane") leftClosed();
    // ((TRACK-2Cf) But not an Init watched all the time: spared (nav.js macAlways), as comet-core goes on recording it.)
    // ((FIX-2Cc, the lead's call on MERGE-2M2j's close) Every terminal it records asked off unread, nothing awaited (nav.js
    // macOff: this view's list and comet.mac's), as the close and the seen below: awaited (macForget's list round), a slow
    // comet-core ran it past Herdr's 250 ms, which cut it and left the terminals only Init's list named recorded.)
    // ((FIX-2Cn) But those another view of Init records (nav.js macOthers): every one while another pane shows Init, else the
    // layout's view's (a pane's end with the layout away on RAM: the layout's view kept through its switch).)
    if (ends && isMac(this.space?.id) && !macAlways(this)) macOff(this.macTerms ?? null, macOthers(this.form === "pane" ? this.nav.token : null));
    // ((TRACK-2Cf, REV-TRACK-2Cb's Low 3) Their close's answer comes to no one once this copy has gone (Herdr runs the command
    // to its end but drops its answer with the copy's tasks), so comet.open went on listing them and RAM's icon said
    // comet-core still records them: dropped from comet.open now, their close on its way, comet.open asking the next copy to
    // ask comet-core's own list, in case it refused (Nav openWithout, askOpen).)
    const left = [...this.nav.ending];
    for (const id of left) this.nav.emptyPanes(id);
    this.nav.ending.clear();
    if (left.length) this.nav.openWithout(left);
    // ((RENDERCUT-2C) The pump's timer, when this copy holds it, stops (pump.js: another copy's render arms its own).)
    pumpLeave(this);
    // ((RENDERCUT-2Cc, REV-RENDERCUT-2C's issue 9) And a cut render's mark that names this copy: with no other comet render to
    // come, it kept this Monitor.)
    if (RENDERING?.m === this) RENDERING = null;
    // ((SHARE-2Cd, REV-SHARE-2C issue 1) Its apply of the space's shared Book, when one goes on in slices, let go: its loop
    // never comes back to end it (Herdr drops a closed copy's sleeps), and every other view of the space would find the
    // Book busy for good (feedFits). The Book's next picture asked whole, the views waiting woken in their own copies. Here,
    // not in feedLeave: follow() runs that too, and a switch's own stand-down clears the old Book already (feed.js).)
    if (this.feed && this.book?.job && this.book.job.by === this) {
      this.book.clear("its view closed mid-apply");
      this.feed.whole = true;
      for (const h of this.feed.holders) if (h !== this && h.feedWaits) h.feedWake?.();
    }
    // ((SHARE-2Cd) Its change logs of the space's shared pictures let go: each holds this view's visible-set index's
    // records, which those pictures (the other views' too) would keep until the space's next one.)
    this.logsLeave();
    // ((CRASH4) Its series table left: gone with the space's last view.) ((SHARE-2C) Its Feed's holder no more: the Feed
    // goes with the space's last view, and the asks of this copy others waited on are given up, those views woken.)
    this.bookLeave();
    // ((MOD-2C3b, REV-MOD-2C3 finding 7) Its space's late store rests (its copies let go, each path's arrival kept, as at a
    // switch away: lateOf): kept for the build, a closed view's late copies stayed to its end (~5 MB in node for 4,000). A
    // view of the space still open makes its copies again once.)
    lateRest(this.book?.late);
    // ((MOD-2C3c, REV-MOD-2C3b finding 4) And, held by no other live view, its seen trimmed (lateQuiet: as at a Book made).)
    if (this.book?.late && !lateHeld().has(this.book.late)) lateQuiet(this.book.late);
    // ((M5) Its added spaces no longer keep them recorded (comet.joined: this copy's entry dropped).) ((R2F-a) Unless the
    // view keeps them: joinsClose.) ((CAP-2Cb, the review's finding 5) Its pane gone as below, a cap's close too.)
    const gone = this.ownGone();
    // ((CAP-2Cc, REV-CAP-2C's issue 4) Its cap's entry (nav.js LETGO) done with: this copy decides, below. ((CAP-2Cd,
    // REV-CAP-2Cb's Low 3) When it was this space's; one of another space is left to a watch: nav.js letGoOwn.)
    if (gone) this.nav.letGoOwn(this.space, null, true);
    this.joinsClose(gone);
    // ((CRASH2) Its history stays for the next copy; what only this copy's pictures used goes (History.rest). Its
    // background polls let go (the asks other views wait on given up: Herdr drops a closed copy's pending execs).)
    HISTORIES.get(this.histKey())?.rest?.();
    for (const b of this.bg?.values() ?? []) pollLeave(b, true);
    // (M2) The place written once more (and a pane gone, its entry in comet.panes dropped), and the view as it
    // was left (the space's zoom and place), for the next time it opens.
    // ((CAP-2Cb, the lead's call 2) GONE (ownGone, above, before ended() drops its record): the one place a closed pane's
    // space is let go, from either mod's dock.)
    this.nav.ended();
    this.canvas.save();
    // ((PS) A pane gone (Herdr's close): its space closed in the engine when no other view shows it; close() has 250 ms.)
    // (ENDS: a pane's end that isn't its own move (nav.js movingNow), or the layout's when SWITCH_KEEPS is false.)
    // ((CAP-2Cb) Nav mayLetGo: the same rule as every letGo.) ((MEM-2C3c) Each last call sent, neither read nor waited on,
    // so close() settles in its own turn (engine.js coreEnd: awaited and read, its reading ran past Herdr's 250 ms on the
    // Cloud Desktop at every switch and was cut once).) ((TRACK-2Cc) The layout ended as a close (SWITCH_KEEPS false)
    // too; Init's terminals (MAC, above) with it.) ((TRACK-2Ce, REV-TRACK-2Cb's Medium 2) And a pane on Init ended
    // (ENDS: not its own move), by the same rule: Herdr lists a pane until its close() has run, so GONE is false as Herdr
    // closes its tab, and Init stayed open in comet-core with its record of the last terminal's programs, which the next
    // view on Init showed, ended, with their files and no drop outline. (A pane's other ends, a quit or a mods restart,
    // close it at the next start anyway: Nav closeLeft.))
    // ((MERGE-2M2j, joining MEM-2C3c and TRACK-2Cc/2Cf) The close and the seen are sent unread (coreEnd), the branch's awaited
    // reads of their answers gone with them: at a switch close() awaits nothing, as MEM-2C3c traced it must. MAC alone is
    // awaited, after them: a view of Init ending (not its own move; never at a switch while SWITCH_KEEPS holds), its known
    // terminals' offs sent as close() began, then Init's list asked, the rest turned off and comet.mac stamped for the other
    // views on Init (nav.js macForget), which Herdr would drop once close() had settled.) ((FIX-2Cc) Not even MAC now: its
    // offs, every terminal this view and comet.mac know, sent unread as close() begins, comet.mac stamped then (macOff).)
    // ((FIX-2Ca, item 4) A pane on any space so ended, as on Init: Herdr closing a docked pane on another space closed
    // nothing in comet-core, which went on recording a space no view shows.)
    if ((gone || ends) && this.nav.mayLetGo(this.space, Boolean(this.always ?? this.pic?.space?.always))) {
      this.nav.letGone = this.space.id;
      // ((TRACK-2Cf, REV-TRACK-2Cb's Low 3) comet.open as the close leaves it, so RAM's icon doesn't say comet-core still
      // records it. ((MERGE-2M2j) Its answer isn't read (coreEnd, MEM-2C3c), so as for a copy ending before its close's
      // answer: the space dropped from comet.open now, its close on its way, and comet.open marked so the next copy asks
      // comet-core's own list once, should comet-core have refused it or been too slow (Nav openWithout, askOpen).)
      coreEnd(["close", "--space", this.space.id]);
      this.nav.openWithout([this.space.id]);
      return;
    }
    // The owner has looked: the alert count starts again from now (close() has 250 ms).
    if (this.space && this.state === "ok") coreEnd(["seen", "--space", this.space.id]);
  }

  // ---------------------------------------------------------------- the keyboard and the pointer

  // ((SHOW-M5) Never while one of comet's settings windows is open (settings.js settingsOpen): it holds the keyboard, and Esc
  // must still close it (the monitor took it on the ^b bar's comet.kb, so Esc went to the monitor).)
  claim(_cx) { if (!this.closed && !this.kb.is_focused() && settingsOpen().size === 0) this.kb.focus(); }
  // ((SHOW-M5) A pointer move over the monitor while it hasn't the keyboard: taken only when no other overlay holds it
  // (Herdr's palette, its settings or a rename prompt, another mod's dialog: a popup's backdrop doesn't stop the pointer,
  // so a move over comet took the keyboard from the palette's field). No mod API lists overlays, so `herdr-app status`
  // says (its `overlays`, as RAM's ^b bar asks it: part L-RAM7), at most once in flight and once every OVERLAY_ASK_MS,
  // the ones that never hold the keyboard left out (overlaysOpen); no answer in time: taken, as before.)
  claimMoved(cx) {
    if (this.closed || this.kb.is_focused() || settingsOpen().size > 0) return;
    const now = Date.now();
    this.movedOver = now;
    // ((MOD-2C1, REV-MOD-2C finding 10) A stamp, not a flag: an ask cut off after its await (no finally runs) left it set for
    // the view's life, and no pointer move claimed the keyboard again. Past OVERLAY_STALE_MS it's free.)
    if (this.overlayAsk && now - this.overlayAsk >= OVERLAY_STALE_MS) this.overlayAsk = false;
    if (this.overlayAsk || now - (this.overlayAsked ?? -Infinity) < OVERLAY_ASK_MS) return;
    this.overlayAsk = now; this.overlayAsked = now;
    cx.spawn(async cx => {
      let open = null;
      try { open = await overlaysOpen(); } finally { this.overlayAsk = false; }
      // ((SHOW-M6, the lead's call on the review of SHOW-M5, finding 7: late status answers never claim) Only an answer
      // naming no overlay that comes within MOVE_FRESH_MS of the pointer's last move over comet: no answer (a timeout) or
      // one after the pointer may have left (a click on a terminal, an overlay opened meanwhile) takes nothing.)
      if (open === null || open.length > 0 || this.closed || this.kb.is_focused() || settingsOpen().size > 0) return;
      if (Date.now() - (this.movedOver ?? -Infinity) > MOVE_FRESH_MS) return;
      this.claim(cx);
    });
  }
  // (B1) A press anywhere but on a menu's own button (KEEP: the chip, the dock button: their click opens or closes it)
  // closes the open menu.
  press(cx, keep = false) {
    if (keep) { if (this.form === "pane") this.keepMenu = true; }
    else { if (this.menu) this.closeMenu(cx); if (this.look) this.closeLook(cx); }
    // A press on the monitor's parts never drags the window (its block is window_drag). In a pane it goes on: Herdr
    // makes a clicked mod pane its focused pane from the pane's own wrapper (0.1.21 window.rs render_slot), so the
    // owner's pane keys (^b x and the like) then act on this pane, not the terminal beside it.
    if (this.form !== "pane") cx.stop_propagation();
    this.claim(cx);
  }
  // (FK) No key of comet's own (the owner, Dec 10 2026): typing in the search bar, and Esc closing the open menu (the kind
  // chips', the Look menu, the mark's list or "Dock where?"). Every other key goes on (chords with ^, ⌘, ⌥ or fn to Herdr).
  onKey(e, cx) {
    const m = e.modifiers ?? {};
    if (m.control || m.platform || m.alt || m.function) return;
    // (Part B2) Typing in the search bar takes the key first.
    if (this.filters.typeKey(e, cx)) { cx.stop_propagation(); return; }
    if (e?.key !== "escape") return;
    if (this.filters.menuKey(e, cx)) { cx.stop_propagation(); return; }
    if (this.look) { this.closeLook(cx); cx.stop_propagation(); return; }
    if (this.menu) { this.closeMenu(cx); cx.stop_propagation(); }
  }

  find(id) {
    const L = this.L;
    if (!L || !id) return null;
    if (id.startsWith("circle:")) { const c = L.circles.find(x => x.id === id.slice(7)) ?? L.strip?.circles.find(x => x.id === id.slice(7));
      if (c) return { ...c, id, kind: "circle" };
      // ((TRACK-2C) A narrowed view's pick only among its target (L.lens's processes, lens.js narrowLens): one outside it isn't
      // found, so the next layout's prune drops it as the narrowing starts.)
      const P = L.lens?.procs instanceof Set ? L.lens.procs : null;
      const pr = this.pic.procs.find(p => p.id === id.slice(7) && (P === null || P.has(p.id))); return pr ? { id, kind: "circle", pr, pid: pr.id } : null; }
    return L.order.find(x => x.id === id) ?? L.strip?.items.find(x => x.id === id) ?? null;
  }
  select(id, cx, { reveal = false } = {}) {
    if (this.sel === id) return;
    this.sel = id;
    // (A pick from a list or an alert: the view follows it only when it would leave the view.)
    if (reveal) this.reveal(id, cx);
    this.refresh({ map: true, insp: true }, cx);
  }
  // The picked part brought into view when it would leave it, when it's on the map (the strip doesn't move). (A2c)
  // While the view follows a comet, a box's pick leaves the view to the follow (else the two would take turns).
  reveal(id, cx) {
    const it = this.find(id);
    if (it && !it.strip && it.kind !== "else" && (it.kind === "circle" || !this.canvas.followOn)) this.canvas.follow(it, cx);
  }
  // (A2c) F and the crosshair: follow on or off, said on the hint line.
  toggleFollow(cx) {
    // ((R2F-e) The tree: round 2's follow, the list's (treeFollow).)
    if (this.list?.on()) { this.treeFollow(cx); return; }
    this.canvas.setFollow(!this.canvas.followOn, cx);
  }
  // ((R2F-e) Round 2's follow on the tree (list.js followTo: the list scrolls the least to keep the newest ripple's row in
  // view, at most once every 0.8 s; it waits while you scroll, the "↓" at the tree's bottom brings it back): the crosshair
  // turns it to wait or back on, lit while it follows. The list's scroll, the "↓" and its fit (a list that fits follows
  // again) keep the crosshair's light in step: the top bar drawn again when it turns (followLight).)
  r2feInit() {
    const Li = this.list, sc = Li.scrolled.bind(Li), rd = Li.redraw.bind(Li), lay = this.treeLay;
    Li.scrolled = cx => { sc(cx); this.followLight(); };
    Li.redraw = cx => { rd(cx); this.followLight(); };
    // ((M6b) A new size or text size placing the rows again (list.js changed: a list that now fits follows again) too.)
    const ch = Li.changed.bind(Li);
    Li.changed = cx => { ch(cx); this.followLight(); };
    // (The ⚠ chip's alert row held while it's picked: alertUnfold.)
    this.treeLay = (pic, now, T, vis, cx = null) => lay.call(this, pic, now, T, this.alertUnfold(vis, pic), cx);
  }
  followOn() { return this.list?.on() ? !this.list.scroll.waits : Boolean(this.canvas?.followOn); }
  followLight() {
    if (!this.list?.on()) return;
    if (this.L?.mode === "tree") this.list.places();
    const on = !this.list.scroll.waits;
    if (on === this.followLit) return;
    this.followLit = on;
    this.top?.set_props({ key: this.pk });
    // ((M7) P1's bar: follow's light is the "…" menu's Follow row, drawn again while the menu is open (overNow).)
    if (this.menu) this.menuPart?.set_props({ key: this.pk });
  }
  treeFollow(cx) {
    const Li = this.list, S = Li.scroll;
    if (S.waits) {
      S.resume();
      const k = S.pending;
      if (k != null) Li.followTo(k, cx); else Li.redraw(cx);
      this.say("Follow: the list scrolls to keep the newest ripple in view (scrolling it yourself makes it wait)", cx, () => !this.list.scroll.waits);
    } else {
      // ((FIX-2Cv7, item 5) A list that fits follows again at its next layout (screen.js fit: it has nothing to wait on), so
      // it isn't made to wait: the answer says so, as it stands. Before, "Follow waits: …" was said, untrue, and once that
      // note ended with its state it went at the next layout, or at once after a resize, before it could be read.)
      if (this.L?.mode === "tree") Li.places();
      if (!(S.max > 0)) { this.say("Follow stays on: the whole list is in view", cx, () => !(this.list.scroll.max > 0) && !this.list.scroll.waits); this.followLight(); return; }
      S.waits = true;
      Li.redraw(cx);
      // ((P1) Its button is the "…" menu's Follow row now.)
      this.say("Follow waits: the list stays where it is (\u2026 \u203a Follow, or the \u2193 at its bottom, follows again)", cx, () => Boolean(this.list.scroll.waits));
    }
    this.followLight();
  }
  // (Its words on the hint line.) ((FIX-2Cv8, item 3; REV-FIX-2Cv7's Nit 3) On a list that fits, Follow stays on at a click
  // (treeFollow: such a list can't wait), so its words offer no click: they ended "stop following", which the click no
  // longer does, drawn on his own layout's wider line.)
  treeFollowHint() {
    if (!this.list.scroll.waits && !(this.list.scroll.max > 0)) return { text: FOLLOW_FITS };
    return !this.list.scroll.waits
      ? { text: "Follow is on: the list scrolls to keep the newest ripple in view \u00b7 scrolling it yourself makes it wait", click: "stop following" }
      : { text: "Follow waits: the list stays where it is \u00b7 on, it scrolls to keep the newest ripple in view", click: "follow" };
  }
  // (A2c) Follow turned on or off (WHY: "drag" or "scroll" when the owner's own move did it): the crosshair, and words.
  followSaid(on, why, cx) {
    this.followShown(cx);
    this.say(on ? `Follow: the view keeps the picked comet, else the ${this.followFirst()} shown, in view (a drag or a scroll stops it)`
      : why ? "Follow is off: you moved the map (the crosshair follows again)" : "Follow is off (the crosshair follows again)", cx, () => Boolean(this.followOn()) === Boolean(on));
  }
  // (FW1) Which comet follow takes when none is picked: the first by the rank the comet count uses (the settings'
  // "Which comets win").
  followFirst() { return this.filters.settings.rank === "recent" ? "most recently active" : "busiest"; }
  // (FW1) Follow resting (ON: no running comet shows on the map, the count, the search, the kinds or tracking hide them)
  // or going on again: said on the hint line; its words go as soon as one shows.
  followRests(on, cx) {
    if (on) { this.say(`${FOLLOW_WAITS}: no running comet shows on the map \u00b7 it goes on when one does (the comet count, the search or the kinds show more)`, cx); return; }
    if (this.note?.text?.startsWith(FOLLOW_WAITS)) { this.note = null; this.showHint(true); }
  }
  followShown(_cx) { this.top?.set_props({ key: this.pk }); }
  pick(it, cx, e) {
    cx.stop_propagation();
    this.claim(cx);
    if (!it || !this.L) return;
    const n = e?.click_count ?? 1;
    const id = it.kind === "circle" ? `circle:${it.pid ?? it.pr?.id ?? String(it.id).replace(/^circle:/, "")}` : it.id;
    const found = this.find(id);
    if (!found) return;
    // ((FT) A tree row: a click on a folder's row opens or closes it (its chevron; the engine's folds and a folder
    // holding a sensitive file stay as they are); a file's row shows it in the Inspector, as a box does.)
    if (this.L.mode === "tree" && String(found.id).startsWith("row:")) { if (found.kind === "dir") { if (n < 2 && found.canOpen) this.toggleRow(found, cx); return; } }
    // A click on a box or a circle shows it in the Inspector ((IG1) always there: it never hides).
    if (n === 2 && isFile(found)) { this.select(id, cx); this.edit(cx); return; }
    // ((F3) A row of the Inspector's lists: what it names brought into the part of the map in view.)
    if (this.sel === id) this.refresh({ insp: true }, cx); else this.select(id, cx, { reveal: it.from === "list" });
  }
  // ((FT) The tree's folders opened or closed by their chevrons, per space (shared comet.tree.open.<space id>: key ->
  // true | false), and a chevron's click: written once, the tree laid out again at once.) ((MOD-2C3d, REV-MOD-2C3c
  // finding 5) A key kept only while it differs from what its folder shows with none. Opened by hand (true) always does:
  // tree.js shows such a folder's whole listing (comet-core's ls), which no default does. ((MOD-2C3e, REV-MOD-2C3d
  // findings 1 and 5) Closed by hand (false) does for every folder but a group: a group with no key is closed for good
  // (tree.js opens one only for true), so a group's close lets its key go. Any other close writes false, as 57db670b
  // did: a folder that reads closed with no key does so only for now (a busy fold, a gray row), and false keeps it closed
  // when touched again, never folded busy, never in a chain (ef22bc0b let such a key go, and the folder opened again by
  // itself at its next touch). One write and one layout a click.) ((MERGE-2M2b2) Merged with mod-2c-truth: the closed
  // value is MOD-2C4's close record, a group's too, so no close lets its key go (toggleRow below).) A key whose folder
  // had no row in this view's layouts of the space for OPEN_GONE_MS (an hour: a folder deleted, or long out of the tree)
  // goes at the next click in the space (openMark). Kept, the value (persisted, read at every layout) held a key for every
  // folder ever clicked.)
  // ((MOD-2C3e, REV-MOD-2C3d finding 6) So what these values hold, at most: one value per space ever clicked, each only
  // keys that differ from their folders' defaults, one a folder clicked. Pruning runs only at a click in the space and
  // counts the tree's gray memory as a row, so a space never clicked again, or deleted, keeps its value in shared.json
  // for good (small: his 22 folders' keys are 491 bytes, REV-MOD-2C3c), read only by its own layouts.)
  treeOpen() { const v = this.space ? shared(`comet.tree.open.${this.space.id}`) : null; return v && typeof v === "object" ? v : {}; }
  // ((MOD-2C4, item 7) A close by hand records the programs touching inside the folder now (tree.js closeRecord: their
  // runs, the time): it stays closed against them, and another program's touch inside it opens it again (treeReopen).)
  toggleRow(r, cx) {
    if (!this.space) return;
    const K = `comet.tree.open.${this.space.id}`, want = !r.open, was = this.treeOpen(), now = this.now(), open = {};
    // (The tree as it stands counts too: a quiet hour lays nothing out.)
    this.openMark(this.treeReal, was, now);
    const S = this.openSeenBy?.get(this.space.id) ?? null;
    for (const k in was) if (k !== r.key && !(S !== null && now - (S.get(k) ?? now) >= OPEN_GONE_MS)) open[k] = was[k];
    // ((MERGE-2M2b) The closed value is MOD-2C4's close record (tree.js closeRecord: the runs touching inside it now, after
    // Row life's floor as every reader takes it: rowlife.js floorFor), not false. ((MERGE-2M2b2, the lead's call Dec 14
    // 10:28) For every close by hand, a group's too: MOD-2C3e's key let go for a group gives way to the record, so a
    // group closed by hand opens again as REOPENED at a typed command's or an agent's touch inside it until that row
    // dies, as a folder does; a close never lets its key go, whatever the folder looks now (busy-folded, gray).)
    const close = want ? true : closeRecord(this.pic, r.key, now, (this.L?.rowlife ?? 10) * 1000, floorFor(shared(FLOOR_KEY), now));
    this.treeList(r, cx);
    setShared(K, { ...open, [r.key]: close });
    this.relayout();
    this.rowsHovered();
    this.refresh({ map: true, insp: true, hint: true }, cx);
  }
  // ((MOD-2C4, item 7) The closes by hand that KEYS (a layout's reopened) gave way to, forgotten in the shared state once
  // (a folder's key goes: it opens and folds on its own again; a group's is opened), only while each is still the close
  // the layout read: every copy of the space (the layout and its panes) works it out alike, the first writes.)
  // ((MOD-2C4d, the review's issue 14) A group's opened as reopened (tree.js REOPENED), not by hand: GONE (a layout's letGo,
  // the reopened groups whose row no longer lives) let go then, so it folds into its group row on its own again.)
  treeReopen(keys, pic, gone = []) {
    const sid = pic?.space?.id ?? this.space?.id ?? null;
    if (!sid || sid !== this.space?.id) return;
    const was = this.treeOpen(), next = { ...was };
    let n = 0;
    for (const k of keys) if (k in next && closeOf(next[k]) !== null) { if (groupKeyOf(k)) next[k] = REOPENED; else delete next[k]; n++; }
    for (const k of gone) if (next[k] === REOPENED) { delete next[k]; n++; }
    if (n) setShared(`comet.tree.open.${sid}`, next);
  }
  // ((FP) The row under the pointer after a click opened or closed it (or a group): the new layout's (a new object when
  // laid out afresh), so its words name the next click ("close it" once open), not the row as it was before the click.)
  rowsHovered() {
    const R = this.L?.row;
    if (R instanceof Map) this.hovers = this.hovers.map(h => String(h.el).startsWith("row:") && R.has(h.it?.key) ? { ...h, it: R.get(h.it.key) } : h);
  }
  // ((FT) A tree row's words: its full name, its folder, who touched it last and what it did, its +N.)
  // ((FIX-2Cy3, item 5; REV-FIX-2Cy2's Low 5) Of the row as drawn (rowDrawn): a group's ×N as its row says it.)
  rowHint(r0) {
    const r = this.rowDrawn(r0);
    // ((FIXF-2, item 55; videos 34 at 14 and 27 s) Its full name as its pill writes it (treedraw.js pillName: "~/…",
    // "$TMPDIR/…", "/…", a folder's with its slash, a group's with its count), and no more: the videos' hint bar names
    // the row so; a sensitive file's says so as the videos' files Inspector does (real_view3.py describe: "⚠ a sensitive
    // file"). What a click does stays at the line's end.)
    const click = r.kind === "dir" && r.canOpen ? (r.open ? "close it" : "open it") : r.kind === "file" ? "show it in the Inspector" : null;
    // ((SHOW-M, show-contract.md §4.1, §4.6) A library read's row and a backup's row say what they are, who and when.)
    // ((MOD-2C4) A folder's row by its own entry (its path, the row's key, among its members while it lives).)
    const at = r.kind === "file" && Array.isArray(r.members) ? r.members[0] : r.kind === "dir" && Array.isArray(r.members) && r.members.includes(r.key) ? r.key : null;
    // ((TRACK-2Cc, REV-TRACK-2C's Low 4) Through the narrowing, as its row was drawn (narrowEntry): a narrowed view's words
    // name the target's touches alone (a folder both rg and ssh listed: rg's listing), their times its own.)
    const e = this.narrowEntry(typeof at === "string" ? (this.pic?.files ?? []).find(x => x?.path === at) ?? (this.pic?.outside ?? []).find(x => x?.path === at) ?? null : null);
    // ((SHOW-M2, part ENG-LAG) A late touch's row says when it really happened (its row lives from its arrival).)
    const late = e && typeof e.real === "number" ? ` \u00b7 ${lateWords(e.real, this.now())}` : "";
    if (!r.sens && e && (e.library === true || typeof e.backup_of === "string" || e.device === true)) {
      const pr = r.by ? (this.pic?.procs ?? []).find(p => p.id === r.by) : null, name = pr ? shown(pr.name) : null, t = Number(e.real ?? e.last ?? (typeof e.gone === "number" ? e.gone : NaN));
      const ago = Number.isFinite(t) ? agoOf(this.now() - t) : null;
      // ((MOD-2C4c) A device's row (Settings › Show › Devices on) says what it is, as a library read's.)
      if (e.device === true) return { text: `${pillName(r)} \u00b7 ${deviceDid(e)}${name ? ` by ${name}` : ""}${ago ? ` ${ago}` : ""} \u00b7 a device (Settings \u203a Show)`, click };
      if (e.library === true) return { text: `${pillName(r)} \u00b7 read${name ? ` by ${name}` : ""}${ago ? ` ${ago}` : ""} \u00b7 a library read (Settings \u203a Show)`, click };
      return { text: `${pillName(r)} \u00b7 ${name ? `${name}'s` : "a"} backup while saving ${shown(baseName(e.backup_of))}${e.gone != null ? `, made and deleted${ago ? ` ${ago}` : ""}` : `, made${ago ? ` ${ago}` : ""}`}`, click };
    }
    // ((MOD-2C4b, the lead's item 5: round 3's V7) A folder's row by its own entry with a touch says what was done to it, when
    // and by whom (words.js folderWords), a sensitive place's ⚠ after; an engine's fold (.git/, target/: its entry's touches
    // are those inside it) and a file's row keep their name alone (FIXF-2).)
    // ((MOD-2C4d, issue 12) An "unlisted" folder's (ENG-2C3's fold of a folder nobody was seen making) as a listed one's.)
    const fw = r.kind === "dir" && e && e.folder && (!e.folded || unlistedOf(e)) && (Number.isFinite(e.last) || typeof e.gone === "number") ? folderWords(e, r.by, this.pic, this.now(), late !== "") : null;
    if (fw) return { text: `${pillName(r)} \u00b7 ${fw}${r.sens ? "  \u26a0 a sensitive place" : ""}${late}`, click };
    return { text: (r.sens ? `${pillName(r)}  \u26a0 ${r.kind === "dir" ? "a sensitive place" : "a sensitive file"}` : pillName(r)) + late, click };
  }
  clear(cx) {
    this.note = null;
    if (this.sel) this.select(null, cx); else this.showHint(true);
  }
  // The current picture at once, with the folders to unfold as they are now (the call waiting is left aside). A
  // call left aside holds its serve connection until it answers (serve takes 32 at once), so with MAX_ASKS in
  // flight the waiting one is let be: the next call, as soon as it answers, asks at once.
  askNow() {
    this.asap = true;
    this.quickUntil = Date.now() + QUICK_MS;
    if (this.asks < MAX_ASKS) this.wake?.();
  }
  // A double-click on a file: the picked file in $EDITOR, in a new tab of the space (RAM's Files' way).
  edit(cx) {
    const it = this.find(this.sel);
    if (!it || !isFile(it)) { this.say("A double-click on a file opens it", cx); return; }
    if (it.kind === "out" && it.count) { this.say(`${shown(it.path)} is ${num(it.count)} files: a double-click opens one file`, cx); return; }
    if (it.gone) { this.say(`${shown(it.path)} was deleted`, cx); return; }
    // ((B2-Y) A tree row: sensitive by its `sens` (T2's rows), opened at its real place (`real`: its `path` is the tree's
    // spelling, ~/…, $TMPDIR/… or /…).)
    // ((MOD-2C4d, the review's issue 1) And by its entry's own flag: a sensitive file whose details alone were read is drawn
    // as a details read (no alert: lens.js alarmOf), and is still never opened.)
    if (it.sensitive || it.sens || this.rowEntry(it)?.sensitive) { this.say(`${shown(it.path)} is a sensitive file: comet doesn't open it`, cx); return; }
    const path = typeof it.real === "string" && it.real ? it.real : it.kind === "out" ? it.path : `${this.pic.space.folder}/${it.path}`;
    const at = path.startsWith("/") ? { folder: parentOf(path) } : {};
    try {
      run("tab.new", { space: this.space.id, name: shown(baseName(path)), argv: ["exec", "sh", "-c", EDIT, "sh", path], ...at });
      this.say(`Opened ${shown(it.path)} in your editor: a new tab in ${shown(this.space.name)} (← to see it)`, cx);
    } catch (err) { this.say(`Couldn't open ${shown(it.path)}: ${hostWords(err)}`, cx); }
    // The new tab's terminal takes the keyboard, out of sight behind the monitor's layout: take it back. (A
    // pane's tab gives way to the new one, which keeps the keyboard.)
    if (this.form !== "pane") cx.timer.after(120, cx => this.claim(cx));
  }
  // W and the mark: watched all the time, on or off (comet-core always ID on|off).
  mark(cx) {
    // ((FIX-2Ce, item 8) With no space shown (only a "…" menu drawn before the space went still has the row): what works.)
    if (!this.space) { this.say("No space is shown: show one, then \u2026 \u203a Watched all the time", cx, () => !this.space); return; }
    if (this.state === "remote") { this.say("comet watches this machine's spaces only", cx); return; }
    const on = !(this.always ?? this.pic?.space?.always ?? false);
    this.marked = Date.now();
    this.always = on;
    this.refresh({ top: true }, cx);
    cx.spawn(async cx => {
      const a = await core(["always", this.space.id, on ? "on" : "off"]);
      if (this.closed) return;
      if (a.ok && a.answer.kind === "always") {
        setShared(ALWAYS_AT, Date.now());
        this.always = (a.answer.spaces ?? []).includes(this.space.id);
        openAlways(a.answer.spaces ?? []);
        const al = Boolean(this.always), sid = this.space.id;
        this.say(al ? `${shown(this.space.name)} is watched all the time now` : `${shown(this.space.name)} is watched only while this monitor is open`, cx, () => this.space?.id === sid && Boolean(this.always) === al);
      } else {
        // Not changed: the mark back as it was, and why (a slow comet-core isn't one that isn't there).
        this.always = !on;
        const why = a.code === "timeout" ? `comet-core took longer than ${a.secs} s to answer and was stopped` : trouble(a.code ?? "garbled", a, this.platform).hint;
        this.say(`Watched all the time stays ${on ? "off" : "on"}: ${why}`, cx);
      }
      this.marked = Date.now();
      this.refresh({ top: true }, cx);
    });
  }
  settings(cx, section = null) {
    try { openSettings(section); } catch (err) { this.say(`Couldn't open comet's settings: ${hostWords(err)}`, cx); }
  }
  // ((SHOW-M) The view's space, or its spaces joined, in the held-back mark's words.)
  heldName() {
    const names = (Array.isArray(this.pic?.spaces) && this.pic.spaces.length ? this.pic.spaces.map(s => s?.name ?? s?.id) : [this.pic?.space?.name ?? this.space?.name]).filter(Boolean).map(x => shown(x));
    return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] ?? "this space";
  }
  // ← RAM (and ^b M, the prefix mod's): back to the layout the monitor came from (shared comet.back),
  // or, when that's unset, gone or comet itself, to RAM when there's a ram layout, else to main.
  backTo() {
    const names = layouts() ?? [], b = shared("comet.back");
    if (typeof b === "string" && b && b !== "comet" && names.includes(b)) return b;
    return names.includes("ram") ? "ram" : "main";
  }
  back(cx) {
    // (While a dock waits for its pane: going now would end this copy before it records the pane, which then
    // couldn't close itself nor get the keyboard. The dock goes back by itself once the pane is there.)
    if (this.nav.docking) { this.say(`Putting the monitor beside your terminal: back in a moment, once its pane is there`, cx, () => Boolean(this.nav.docking)); return; }
    try { run("layout.switch", { name: this.backTo() }); } catch (err) { this.say(`Couldn't go back: ${hostWords(err)}`, cx); }
  }
  // ! and the alert count: the newest alert's file (on the map, or the strip's box for it).
  // ((TRACK-2C) A narrowed view's: its target's alerts alone (lens.js alertsThrough).)
  alerts(cx) {
    const list = alertsThrough(this.pic, this.L?.lens);
    if (!list.length) { this.say("No alerts", cx, () => !alertsThrough(this.pic, this.L?.lens).length); return; }
    // ((R2F-e) The tree: the alert's own row (treeAlert).)
    if (this.L?.mode === "tree") { this.treeAlert(cx); return; }
    const a = [...list].sort((x, y) => y.at - x.at)[0], it = this.L?.where(a.path);
    const id = it && it.kind !== "frame" && it.kind !== "smore" ? it.id : `circle:${a.proc}`;
    if (this.sel === id) this.refresh({ insp: true }, cx);
    else this.select(id, cx, { reveal: true });
  }
  // ((R2F-e) The ⚠ chip on the tree: the newest alert's own row picked and brought into view. A row its life has ended
  // (or never had) is unfolded to, as pointing at a file does (held in the visible set while it stays picked: alertUnfold),
  // never its folder's or `/`; at 0 the chip has nothing to show.)
  treeAlert(cx) {
    const shownAlerts = alertsThrough(this.pic, this.L?.lens);
    if (!((this.pic?.unseen ?? 0) > 0) || !shownAlerts.length) { this.say("No alerts since you last looked", cx, () => !((this.pic?.unseen ?? 0) > 0) || !alertsThrough(this.pic, this.L?.lens).length); return; }
    const a = [...shownAlerts].sort((x, y) => y.at - x.at)[0], rowOf = () => this.L?.rowOf?.get(a.path);
    this.alertHeld = { path: a.path, sel: null };
    let key = rowOf();
    if (key === undefined) { this.relayout(); key = rowOf(); }
    if (key === undefined) this.alertHeld = null;
    const id = key !== undefined ? `row:${key}` : `circle:${a.proc}`;
    if (this.alertHeld) this.alertHeld.sel = id;
    if (this.sel === id) this.refresh({ map: true, insp: true }, cx);
    else this.select(id, cx);
    if (key !== undefined) this.treeReveal(key, cx);
  }
  // (The visible set VIS with the alert's path held while its row stays picked; let go once the pick moves.)
  // ((ALERT-2C, the owner, Dec 14 ~23:00: "their life runs out like others. It does not have to wait for me to view") No
  // ⚠ hold: an alert's row lives its Row life and goes like any other, seen or not, ⚠ lit alone, with other chips or
  // with none (SHOW-M6's hold of every unseen alert's file while ⚠ was on went).)
  alertUnfold(vis, pic) {
    const A = this.alertHeld;
    if (!A) return vis;
    if (A.sel !== null && this.sel !== A.sel) { this.alertHeld = null; return vis; }
    if (!vis || typeof vis !== "object") return vis;
    if (![pic?.files, pic?.outside].some(l => (l ?? []).some(e => e?.path === A.path))) return vis;
    // (The whole space's set has no boxes (every own file shows): the hold alone, as T2 reads it.)
    if (!(vis.held instanceof Set)) vis.held = new Set();
    vis.held.add(A.path);
    if (vis.boxes instanceof Set) vis.boxes.add(A.path);
    return vis;
  }
  // (Row KEY brought into the list's view at once, the least scroll, whatever follow does (its wait and its pending
  // row kept).)
  treeReveal(key, cx) {
    const Li = this.list;
    if (!Li?.on()) return;
    const P = Li.places(), p = P.at.get(key);
    if (!p) return;
    const host = p.pocket != null ? P.at.get(p.pocket) ?? p : p, G = Li.geo(), S = Li.scroll, was = { waits: S.waits, pending: S.pending, at: S.followAt };
    S.waits = false; S.followAt = -Infinity;
    const moved = S.follow(host, G.tree.h, G.rowH, Date.now(), key);
    S.waits = was.waits; S.pending = was.pending;
    if (!moved) S.followAt = was.at;
    if (moved) Li.scrolled(cx);
  }

  // ---------------------------------------------------------------- (B1) the menus

  // KIND "mark" (@, the mark chip): Herdr's spaces, the marked one with comet's icon, Enter marks the one picked;
  // "dock" (|, the dock button): "Dock where?" (nav.js dockItems()). Opened again: closed.
  openMenu(kind, cx) {
    if (this.menu?.kind === kind) { this.closeMenu(cx); return; }
    // (One menu at a time: the kind chips' menu, e, closes as this one opens; (LM1) and the Look menu.)
    if (this.filters.menu) { this.filters.menu = null; this.refresh({ top: true }, cx); }
    this.closeLook(cx);
    let items, i = 0;
    if (kind === "mark") {
      // ((PS) In a pane: the space it shows carries comet's icon; (DOCK-2C) the space it sits in is only named on the hint
      // line, as a cue (Enter shows it as any other).)
      const pane = this.form === "pane", mk = pane ? this.space?.id ?? null : markOf(), r = pane && this.nav.token ? record()[this.nav.token] : null, own = r ? sitsIn(r.pane) : null;
      items = (spaces() ?? []).map(sp => ({ kind: "space", id: sp.id, label: shown(String(sp.name ?? sp.id)), marked: sp.id === mk, ...(pane && sp.id === own ? { own: true } : {}) }));
      if (!items.length) { this.say("Herdr has no space to mark", cx); return; }
      i = Math.max(0, items.findIndex(x => x.marked));
    } else if (kind === "overflow") {
      items = this.overItems();
      if (!items.length) return;
    } else {
      // ((DOCK-2C) In every state: a dock opens empty. A pane's list starts at a space's first tab.)
      items = this.nav.dockItems();
      i = Math.max(0, items.findIndex(x => x.kind !== "head"));
    }
    this.menu = { kind, items, i };
    this.menuPart.set_props({ key: this.pk });
    this.top.set_props({ key: this.pk });
    this.showHint(true);
  }
  closeMenu(_cx) {
    if (!this.menu) return;
    this.menu = null;
    this.hovers = this.hovers.filter(h => !h.el.startsWith("menu-"));
    this.menuPart.set_props({ key: this.pk });
    this.top.set_props({ key: this.pk });
    this.showHint(true);
  }
  // ((M7) The open "…" menu with its rows as they are now (the same rows in the same order: overGone's).)
  overNow() { const M = this.menu; if (M?.kind !== "overflow") return M; const items = this.overItems(); return items.length === M.items.length ? { ...M, items } : M; }
  menuPick(i, cx) {
    const M = this.overNow(), it = M?.items[i];
    if (!it || it.kind === "head") return;
    this.closeMenu(cx);
    // ((FTop2) A "…" row: what its part's click does (a menu of its own opens under the "…").)
    if (M.kind === "overflow") { it.run?.(cx); return; }
    if (M.kind === "mark") { if (this.form === "pane") this.nav.point(it.id, it.label, cx); else this.nav.markSpace(it.id, it.label, cx); }
    else this.nav.dockTo(it, cx);
  }
  // What a menu's item says on the hint line.
  menuHint(i) {
    const M = this.menu, it = M?.items[i];
    if (!it) return null;
    // ((FTop2) A "…" row: what its part says in the bar.)
    if (M.kind === "overflow") return it.hint ? this.hintOf(it.hint) : null;
    // ((PS) In a pane, @ picks what this pane alone shows; in the layout, the mark: the layout and RAM's icon show it.)
    // ((DOCK-2C) The space it sits in named as a cue: Enter shows it as it shows any other.) ((CAP-2Cj, the lead's call 2 on
    // CAP-2Ci) In a pane that came back the pick makes it the one kept: what the cap will close, in a move's words.)
    // ((CAP-2Ck, REV-CAP-2Ch's Low 2) First: at the end, a docked pane's hint line cut it before naming it (560 px wide).)
    if (M.kind === "mark" && this.form === "pane") {
      if (it.marked) return { text: `${it.label} shows in this pane${it.own ? " \u00b7 the space it sits in" : ""}` };
      const show = `Show ${it.label} in this pane alone${it.own ? " \u00b7 the space it sits in" : ""}`, lead = this.nav.pickLead(show);
      if (lead !== show) return { text: lead, click: "show it" };
      return { text: it.own ? show : `${show} (the mark and the other panes stay as they are)`, click: "show it" };
    }
    if (M.kind === "mark") return it.marked ? { text: `${it.label} is the marked space: the comet layout shows it (each pane shows the space picked in it)` }
      : { text: `Mark ${it.label}: the comet layout shows it (each pane shows the space picked in it)${markOf() ? ", and comet stops watching the space marked now (unless it's watched all the time or a pane shows it)" : ""}`, click: "mark it" };
    // ((DOCK-2C2, the review's finding 4) What a click does: from the layout a dock (an empty comet), in a pane a move of
    // this pane; a tab with a comet pane already gives it the keyboard (the layout) or refuses (a pane: nav.js moveTo).)
    if (it.kind === "beside") return this.nav.besideRow().hint;
    if (it.kind === "head") return { text: `${it.label}: its tabs, then a new tab` };
    const pane = this.form === "pane";
    if (it.kind === "tab") {
      const all = panes() ?? [], tabOf = id => all.find(p => p.pane === id)?.tab, mine = this.nav.myPane();
      if (pane && mine && tabOf(mine) === it.tab) return { text: `This pane is in ${it.spaceName} \u203a ${it.label}` };
      const there = Object.values(record()).find(r => r && typeof r === "object" && r.pane !== mine && tabOf(r.pane) === it.tab);
      if (there) return pane ? { text: `${it.spaceName} \u203a ${it.label} has a comet already, showing ${this.nav.spaceWord(paneShows(there))} (one comet a tab): this pane can't move there` }
        : { text: `${it.spaceName} \u203a ${it.label} has a comet already, showing ${this.nav.spaceWord(paneShows(there))} (one comet a tab): the keyboard goes to it`, click: "go there" };
      // ((CAP-2C) From the layout with a comet pane elsewhere: a move (nav.js movesWords).) ((CAP-2Ck, REV-CAP-2Ch's Low 1) In
      // a pane its move closes the comet panes over the cap too (docked()'s cap, this pane spared): what closes, first (nav.js
      // moveLead, (CAP-2Cm, REV-CAP-2Ck's Low 3) in every pane; at the end a narrow pane's hint line cut it).)
      const moves = pane ? "" : this.nav.movesWords({ kind: "tab" });
      return pane ? { text: this.nav.moveLead(`Move this pane to ${it.spaceName} \u203a ${it.label}, beside one of its terminals (the keyboard goes to that terminal)`), click: "move it there" }
        : moves ? { text: `Move comet to ${it.spaceName} \u203a ${it.label}, beside one of its terminals: it opens empty${moves}`, click: "move it there" }
        : { text: `Dock an empty comet in ${it.spaceName} \u203a ${it.label}, beside one of its terminals (the keyboard goes to that terminal)`, click: "dock it there" };
    }
    // ((CAP-2Cl) A new tab in its space: one alone in that space's only tab closes as the cap runs (nav.js movesWords).)
    const moves = pane ? "" : this.nav.movesWords({ kind: "tab", grows: it.space });
    return pane ? { text: this.nav.moveLead(`Move this pane to a new tab in ${it.spaceName}`, it.space), click: "move it there" } : moves ? { text: `Move comet to a new tab in ${it.spaceName}: it opens empty${moves}`, click: "move it there" } : { text: `Dock an empty comet in a new tab in ${it.spaceName}`, click: "dock it there" };
  }
  drawMenu(_cx) {
    if (!this.menu) return div().id("comet-menu-none").absolute().left(0).top(0).size(0);
    // ((P1) Tree mode: the "…" menu and those opened from it (the spaces', "Dock where?") under the "…", the videos' px.)
    // ((M7) The "…" menu's rows drawn as they are now (Watched all the time, Follow, the Whole space's on or off: a picture or
    // another copy can change them while it's open), where P1 drew those of its opening; menuPick takes the same list.)
    if (this.treeOn()) { const top = this.barH() + 4, room = Math.max(MENU_ROW_H, (Number.isFinite(this.winH) ? this.winH : 800) - top - this.hintH() - 8);
      const M = this.menu.kind === "overflow" ? this.overNow() : this.menu;
      return moreMenuEl(M, this.act, { top, room, right: this.menuAt?.more ?? 8, width: this.winW, see: this.see.panels }); }
    const at = this.menuAt ?? {}, pane = this.form === "pane", top = (pane ? PANE_TOP_H : TOP_H) + 4;
    const room = Math.max(MENU_ROW, (Number.isFinite(this.winH) ? this.winH : 800) - top - (pane ? PANE_HINT_H : HINT_H) - 8);
    // ((FTop2) The "…" menu under its button; "Dock where?" from it, under it too.)
    const right = this.menu.kind === "overflow" ? at.more : this.menu.kind === "dock" ? at.dock ?? at.more : null;
    return menuEl(this.menu, this.act, { top, room, left: this.menu.kind === "mark" ? at.chip : null, right, width: this.winW, see: this.see.panels });
  }

  // ---------------------------------------------------------------- the hint line

  // A message on the hint line (what a key or click just did): it stays 6 s, over the
  // words of the part under the pointer, until the pointer moves onto another part.
  say(text, cx, still = null) {
    // ((FIX-2Cv6, item 3) AT: when it was said (drawHint: said before a Safety step, it waits out the step's hold).)
    // ((FIX-2Cv7, item 5; REV-FIX-2Cv6's issue 8, the lead's call) STILL: for words that say how something stands (tracking,
    // the mark, follow, a pin, a recorded terminal...), whether it still does: they end when it changes, as followRests ends
    // FOLLOW_WAITS's, wherever the change came from (another copy's ✕, RAM, the engine, his own gesture), not after their
    // 6 s: "Tracking zsh in comet: only its comets show" stood 3.4 s after another copy stopped the tracking.)
    // (A STILL that doesn't hold as the note is said is left off, so a wrong one can't hide an answer: its note just lasts its 6 s.)
    // (Its looks (noteWatch) start from the first draw that shows it: drawHint.)
    const keep = typeof still === "function" && this.noteTrue({ still });
    this.note = { text, until: Date.now() + NOTE_MS, at: Date.now(), on: this.topHover()?.el ?? null, ...(keep ? { still } : {}) };
    this.showHint(true);
    cx?.timer?.after(NOTE_MS + 50, () => this.showHint(true));
  }
  // ((FIX-2Cv7, item 5) Whether note N is still true (its STILL; none: yes, a throw too).)
  noteTrue(n) { if (typeof n?.still !== "function") return true; try { return n.still() !== false; } catch { return true; } }
  // ((FIX-2Cv7, item 5) Note N's state looked at every NOTE_CHECK_MS, only while the hint line draws it (drawHint starts the
  // looks at a draw that shows it: noteDrawn) and the view is drawn. Most changes draw the line again anyway, and drawHint
  // looks then; these catch the rest (comet-core's answer to another view of Init, a list that fits again). When it no longer
  // holds the note ends, the line drawn without it.)
  noteWatch(n, cx) {
    n.watch = true;
    cx?.timer?.after(NOTE_CHECK_MS, cx => { n.watch = false; if (this.noteLook(n)) this.noteWatch(n, cx); });
  }
  // ((FIX-2Cv7, item 5) One look at note N: whether the looks go on. They stop with the note (its 6 s, another note, his
  // pointer on another part), when the line draws something else (a step's hold, a HEAP row over the pane, a part's words
  // over a soft note: drawHint's noteDrawn), and while the view isn't drawn (offSeen: the window hidden, a pane's tab not
  // shown or behind a zoomed pane, where Herdr still runs the copy's timers), the line then asked to draw, so the first frame
  // back looks (drawHint) and starts them again.)
  noteLook(n) {
    if (this.closed || this.note !== n || !(Date.now() < n.until) || this.noteDrawn !== n) return false;
    if (this.hidOn || this.offSeen()) { this.hint?.set_props({ key: this.pk }); return false; }
    if (this.noteTrue(n)) return true;
    this.note = null;
    this.showHint(true);
    return false;
  }
  // The parts under the pointer, each by its element's id (a circle's core and tag are two).
  // GPUI reports each part's entry and exit, top part first: they're kept until their exit
  // (or until the part goes away), and the deepest one speaks. ((POLISH-2C) OWN: told by comet's own hit test (the canvas's
  // parts, the tree's rows: canvas.js and list.js rehit, which tell their exits themselves), not by a GPUI hover listener.)
  hover(it, depth, on, cx, el = it.id, own = false) {
    // ((FIXF-2, N6) The moment column sliding back (closed: drawn MOMENT_GONE_MS more, behind the files Inspector) takes no
    // pointer: GPUI's hit test reaches it under the files Inspector's rows, and its head's words (a process's) stood in
    // for a files row's for 0.25 s+ (VR6, t 6.5). momentNow drops its entries as it closes.)
    if (on && /^moment-/.test(String(el)) && !this.moment?.open) return;
    // ((POLISH-2C) A part GPUI tells hovered again while its entry is still here (toldAgain): the parts deeper than it that
    // this move didn't tell again were left unseen, their exits told now.)
    if (on && !own) { const again = this.hovers.some(h => h.el === el); this.toldIn(el, cx); if (again) this.toldAgain(el, depth, cx); }
    const rest = this.hovers.filter(h => h.el !== el), gone = on ? null : this.hovers.find(h => h.el === el);
    this.hovers = on ? [...rest, { it, depth, el, ...(own ? { own: true } : {}) }] : rest;
    // ((H2) A box held at 0 ticks by what the pointer named goes once it names it no more.)
    if (gone) this.unhold(gone, cx);
    // (A2b) A row of the Inspector's lists under the pointer lights its comet's family on the map; (U1) and names
    // what its process touched (in the lines' layer).
    if (/^insp-(proc|child|who):/.test(el)) { this.relight(cx); this.lines.set_props({ key: this.pk }); }
    // ((F3) A row naming a place: resting on it brings that place into view, placeHover.)
    if (/^insp-(file|procfile):/.test(el)) this.placeHover(on ? (el.startsWith("insp-file:") ? el.slice(10) : it.path ?? null) : undefined, el, cx);
    // ((FK) A part of the Inspector left: its hold for a row's place goes once none is under the pointer, placeLet.)
    if (!on && String(el).startsWith("insp-")) this.placeLet(cx);
    // ((UX1) A comet-list row: resting on it shows every place its process touched, spreadHover.)
    if (el.startsWith("insp-proc:")) this.spreadHover(on ? String(it.pid ?? "") || null : undefined, el, cx);
    // ((FW) Whole Mac: a recorded terminal's top row under the pointer shows its ✕.)
    if (el.startsWith("insp-proc:") && isMac(this.space?.id)) this.macHotAt(String(it.pid ?? ""), on, cx);
    // ((C2) A tab under the pointer shows its + (tabHotAt).)
    if (/^top-tab(-name|-join)?:/.test(el)) this.tabHotAt();
    const top = this.topHover(), drop = Boolean(this.note && top && this.note.on !== top.el);
    if (drop) this.note = null;
    this.showHint(drop);
    if (on && CHIP_HOVER.test(el)) this.chipWatch(cx);
    if (this.H) this.hintWatch(cx);
    // ((PT) Pointing: a part held at once, what's pointed at a rest later: pointHover.)
    this.pointHover(it, el, on, cx);
    // ((H2) A history half under the pointer holds still (its order kept, new entries waiting), let go as it leaves.)
    if (el === "insp-hist" || el === "files-hist") this.histHold(el, on, cx);
    // ((LF) The pointer holding the tree or the files Inspector, or letting go: their rows drawn again. (M3) After
    // pointHover: the holds it reads are the pointing part's.)
    this.lifeHover(cx);
  }
  topHover() { return this.hovers.reduce((a, h) => !a || h.depth >= a.depth ? h : a, null); }
  // ((POLISH-2C) The parts GPUI told hovered in the move going on: one move's hover listeners run one after another, the
  // part before the parts around it (v0.1.21 window.rs dispatch_mouse_event: reverse paint order, and a part registers its
  // listener before its children paint), and neither a timer nor a draw runs until they're all done: the first after
  // them ends it (Monitor.render too).)
  toldIn(el, cx) {
    if (!this.told) { this.told = new Set(); cx?.timer?.after(0, () => { this.told = null; }); }
    this.told.add(el);
  }
  // ((POLISH-2C) Part EL (DEPTH deep) told hovered again while its entry is still here: GPUI counted nothing as hovered after
  // a key (its input modality) while Herdr dropped each part's "left" as long as the pointer stayed inside it
  // (materialize.rs), so this move tells again every part the pointer is in, EL after the parts inside it. An entry deeper
  // than EL that this move didn't tell is a part the pointer left with its "left" dropped (the rows' and the steppers'
  // words stood over the part around them): its exit told now. Not the canvas's or the tree's own (their hit tests tell
  // their exits themselves).)
  toldAgain(el, depth, cx) {
    for (const h of this.hovers.filter(x => x.el !== el && !x.own && x.depth > depth && !this.told?.has(x.el))) this.hover(h.it, h.depth, false, cx, h.el);
  }
  // ((POLISH-2C) A part with no words of its own told entered or left by GPUI (a strip, its slid-out panel, the tree's list:
  // list.js), the parts inside it DEPTH deep and more: kept as entered, so its entry told again with no exit between is
  // toldAgain's case too (a key, then the pointer onto the strip's own part: the chip's words stood).)
  toldPart(el, on, cx, depth = 0) {
    this.inParts ??= new Set();
    if (!on) { this.inParts.delete(el); return; }
    const again = this.inParts.has(el);
    this.inParts.add(el);
    this.toldIn(el, cx);
    if (again) this.toldAgain(el, depth - 1, cx);
  }
  // ((POLISH-2Cc, REV-POLISH-2C's issue 4) comet's whole view (its root), the part around every part: GPUI tells it after all
  // of them, so told entered again (a key, then a first move anywhere over comet: the top bar's search field and the hint
  // bar as well as the map's column, whose map-scroll did it alone) the entries its move didn't tell go (toldPart), a files
  // row's words over the search field's among them; and so does the tree's own row unless the move is over the tree's list
  // (map-scroll told in it: its hit test tells its own; after a key its "left" was dropped and it heard nothing since).)
  toldRoot(on, cx) {
    const again = Boolean(on && this.inParts?.has("comet"));
    this.toldPart("comet", on, cx);
    if (again && !this.told?.has("map-scroll")) this.ownLeft(cx);
    // (Moves in the window watched (winMoved) only while the pointer is over comet, or GPUI dropped the root's "left" after a
    // key: b2.mjs 124's rule, no window observer otherwise. The root drawn again for it, once each way.)
    if (Boolean(on) !== Boolean(this.rootIn)) { this.rootIn = Boolean(on); cx?.notify?.(); }
  }
  // ((POLISH-2Cc) The tree's and the canvas's own parts let go (their hit tests tell their exits): the pointer isn't over them.)
  ownLeft(cx) { this.list?.left?.(cx); this.canvas?.hovered?.(false, cx); }
  // ((POLISH-2Cc, REV-POLISH-2C's issue 4) Every pointer move in the window while the pointer is over comet (the root's window
  // observer, which runs before any part's listeners; drawn while rootIn): one off comet's box while entries are kept arms
  // one 0 ms timer, which runs once the move's listeners have. The entries still kept then are parts GPUI won't tell an exit
  // for (after a key it counted nothing as hovered and Herdr dropped each "left" while the pointer stayed inside, and a move
  // off comet tells comet nothing: a files row's words stood until HINT_REST_MS passed with no move over comet, and came
  // back with the next): their exits are told then and the observer goes (leftUnseen). A move over comet, or off it with
  // nothing kept, sets no timer.)
  winMoved(e, cx) {
    const l = e?.local_position, b = e?.bounds;
    if (!l || !b || !(b.width > 0 && b.height > 0)) return;
    this.offComet = !(l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
    if (!this.offComet || this.offTask || this.closed || !cx?.timer || (!this.hovers.length && !this.inParts?.size)) return;
    this.offTask = cx.timer.after(0, cx => { this.offTask = null; if (this.offComet && !this.closed) this.leftUnseen(cx); });
  }
  leftUnseen(cx) {
    if (this.rootIn) { this.rootIn = false; cx?.notify?.(); }
    if (!this.hovers.length && !this.inParts?.size) return;
    for (const h of this.hovers.filter(x => !x.own)) this.hover(h.it, h.depth, false, cx, h.el);
    this.ownLeft(cx);
    this.inParts?.clear();
  }
  // ((MOTION, item 4) A chip's words go when the pointer has left comet: GPUI tells no part the pointer went when it leaves
  // the window (its hover events come with moves; VR-PC1 saw a chip's words stay 12 s after the pointer was taken off
  // the window). While a chip is under the pointer, one timer: no move over comet for CHIP_REST_MS, its entry goes.)
  chipWatch(cx, ms = CHIP_REST_MS) {
    if (this.chipTask || !cx?.timer || this.closed) return;
    this.chipTask = cx.timer.after(ms, cx => {
      this.chipTask = null;
      if (this.closed || !this.hovers.some(h => CHIP_HOVER.test(h.el))) return;
      const idle = Date.now() - (this.movedAt ?? -Infinity);
      if (idle < CHIP_REST_MS - 1) { this.chipWatch(cx, CHIP_REST_MS - idle); return; }
      this.hovers = this.hovers.filter(h => !CHIP_HOVER.test(h.el));
      this.showHint(false);
    });
  }
  // (F3, the owner: "when I hover on the list from the inspector. It should focus on the file/folder and prioritize that
  // over the recent one") A row of the Inspector's lists that names a place (a picked comet's file, a comet-list row's
  // current file) under the pointer: PLACE_DWELL_MS later, still there, the place is brought into the part of the map in
  // view (canvas.js bringIn: gliding, (W1) a step a frame, the lines and names drawn at each, and only when it's outside
  // that part's middle, as follow moves), outlined with its
  // name pill (canvas.js lightEl). Meanwhile follow doesn't pull the view back (chase) and nothing is kept of the view
  // (settled); the pointer gone from the row, the view stays where it is and follow goes on by its own rule. A quick move
  // down the list moves nothing (each row's wait starts again) and writes nothing. PATH: the row's place (null: none),
  // undefined: the pointer left row EL.
  placeHover(path, el, cx) {
    const p = this.place;
    if (path === undefined) {
      if (p?.el !== el) return;
      this.place = null;
      if (p.it) this.canvas.redraw({ light: true }, cx);
    } else {
      if (p?.it) this.canvas.redraw({ light: true }, cx);
      if (!path) { this.place = null; return; }
      const token = {};
      this.place = { el, path, it: null, token };
      cx?.timer?.after(PLACE_DWELL_MS, cx => {
        const q = this.place;
        if (q?.token !== token || this.closed) return;
        const it = this.L?.where?.(q.path);
        if (!it || it.kind === "frame" || it.kind === "else" || it.kind === "smore") return;
        q.it = it;
        // ((FK) The Inspector on the grid held where it is on screen now while the view moves for it (placeHeld), so the
        // place comes to the middle of the part beside it; not held when the view doesn't move.)
        const was = this.heldAt() ?? { ...this.canvas.v }, before = this.placeV ?? null;
        if (!this.pinned()) this.placeV ??= was;
        if (!this.canvas.bringIn(it, cx)) this.placeV = before;
        this.canvas.redraw({ light: true }, cx);
      });
    }
    // ((W1) The pointer gone from the row while its place glides in, and not following: the glide stops where it is at
    // its next step, canvas.js glideStep.)
  }
  // (F3) The place a row under the pointer brought into view, once it has (null: none).
  placeHot() { return this.place?.it ?? null; }
  // (UX1, the owner: "when I hover on a process in comets, the focus should kinda zoomout and highlight all files and
  // folders and then zoom back in again to the zoom I had") A row of the Inspector's comet list under the pointer:
  // SPREAD_DWELL_MS later, still there, the view glides out to fit every file and folder its process touched in the free
  // part beside the Inspector (canvas.js spreadTo: W1's glide, the zoom too; a jump with Slide the view off), each
  // outlined (canvas.js lightEl, spreadHot) and named (rowNames' pills, as today); all in view already, nothing moves.
  // Leaving the row, the view glides back to exactly the view before (spreadBack). A quick move down the list moves
  // nothing (each row's wait starts again); follow waits meanwhile (canvas.js chase); nothing shared is written (the view
  // kept is the one before). PID: the row's comet (null: none); undefined: the pointer left row EL.
  spreadHover(pid, el, cx) {
    const p = this.spread;
    if (pid === undefined) {
      if (p?.el !== el) return;
      // ((MOD-2C1, REV-CRASH5 Low 3) The spread ended: its places' memo let go. It kept the layout and picture they were
      // worked out for, as list.js hidL did: after a cut's fresh node tree, a second tree until the next spread.)
      this.spreadMemo = null;
      this.spread = null;
      if (p.on) this.canvas.redraw({ light: true }, cx);
      this.canvas.spreadBack(cx);
      return;
    }
    if (p?.on) this.canvas.redraw({ light: true }, cx);
    // ((MOD-2C1) Another row's hover ends the spread before it too.)
    this.spreadMemo = null;
    if (!pid) { this.spread = null; return; }
    const token = {};
    this.spread = { el, pid, on: false, token };
    cx?.timer?.after(SPREAD_DWELL_MS, cx => {
      const q = this.spread;
      if (q?.token !== token || this.closed) return;
      const items = this.spreadItems(q.pid);
      if (!items.length) return;
      q.on = true;
      this.canvas.spreadTo(items, cx);
      this.canvas.redraw({ light: true }, cx);
    });
  }
  // (UX1) The places comet PID's process touched as the map draws them (a file's box, or the folded folder or card that
  // holds it; none for one the map doesn't show), the most recent first, SPREAD_MOST at most; kept for the layout.
  spreadItems(pid) {
    const L = this.L, memo = this.spreadMemo;
    if (memo && memo.L === L && memo.pid === pid && memo.pic === this.pic) return memo.items;
    const pr = (this.pic?.procs ?? []).find(x => String(x.id) === pid), items = [], seen = new Set();
    // ((PT) In tree mode the rows its pointing lights (it and the processes under it: point.js linked), the most recent
    // first.)
    if (L?.mode === "tree") {
      const rows = [...linked(L, this.pic, { kind: "proc", ref: pid }).rows].map(k => L.row.get(k)).filter(r => r && Number.isFinite(r.w));
      items.push(...rows.sort((a, b) => (b.last ?? 0) - (a.last ?? 0)).slice(0, SPREAD_MOST));
    } else if (pr?.files?.length && L?.where) for (const [path] of [...pr.files].sort((f, g) => (g[2] ?? 0) - (f[2] ?? 0))) {
      const it = L.where(path);
      if (!it || seen.has(it.id) || it.kind === "frame" || it.kind === "else" || it.kind === "smore" || !Number.isFinite(it.w)) continue;
      seen.add(it.id);
      items.push(it);
      if (items.length >= SPREAD_MOST) break;
    }
    this.spreadMemo = { L, pid, pic: this.pic, items };
    return items;
  }
  // (UX1) The places the comet row under the pointer has spread out, once it has (null: none).
  spreadHot() { const s = this.spread; return s?.on ? this.spreadItems(s.pid) : null; }
  // (A2b) The comet of the Inspector's row under the pointer (its list, a comet's children, a box's who), or null.
  listHot() { const h = this.hovers.find(x => /^insp-(proc|child|who):/.test(x.el) && x.it?.kind === "circle"); return h ? String(h.it.pid ?? "") || null : null; }
  // The comets drawn again when the family lit changed (canvas.js focus: the comet under the pointer, a row's, the pick).
  relight(cx) { if (this.L && this.canvas.focus() !== (this.canvas.lit ?? null)) this.canvas.redraw({ comets: true }, cx); }
  // ((FIX-2Cy3, item 5) QUIET: the words worked out, its part not told (drawnAgain inside the first frame back's render, its
  // part asked by awayDraw).)
  showHint(force, quiet = false) {
    const top = this.topHover();
    // ((FK) The pointer on nothing while the Look menu is open: the mouse ways, as with no menu.)
    let H = top ? this.hintOf(top.it) : null;
    // ((FIXF-2, item 55) The tree row whose pill shows (the list's own row under the pointer, list.hot: the pill's) names
    // itself in the hint bar, in the same draw as its light: when the top entry is the list's row (its object may be an
    // older layout's), and when no entry has words (VR6 saw the pill over Cargo.lock with the idle words).)
    const hot = this.list?.on?.() ? this.list.hot : null;
    if (hot && (!H || String(top?.el ?? "").startsWith("row:"))) H = this.rowHint(hot) ?? H;
    // ((MOTION, item 4) A files row the pointer rests on (the pointing part's: lit, the rest dimmed) says its full name
    // even when no hover entry names it (VR-PC1: the row lit, the hint bar on its idle words), as a tree row does.)
    const P = this.pointing?.P;
    if (!H && P?.kind === "file" && P.ref != null && this.treeOn() && (this.F?.rows ?? []).some(r => r.path === P.ref)) H = this.filesHint({ kind: "files-row", path: P.ref });
    // ((FIXF-2) No pointer move over comet for HINT_REST_MS (hintWatch): the idle words, until the next move.)
    if (this.hintRested) H = null;
    const key = JSON.stringify(H);
    if (!force && key === this.hintKey) return;
    this.hintKey = key;
    this.H = H;
    if (!quiet) this.hint.set_props({ key: this.pk });
  }
  // ((FIXF-2, items 55 and N5) While a hover's words show, one timer: with no pointer move over comet for HINT_REST_MS (the
  // pointer has left the window: Herdr tells no part so) the hint bar goes back to its idle words until the next move (the
  // root's on_mouse_move); no timer once they rest or while no hover speaks.)
  hintWatch(cx, ms = HINT_REST_MS) {
    if (this.hintTask || this.hintRested || !cx?.timer || this.closed) return;
    this.hintTask = cx.timer.after(ms, cx => {
      this.hintTask = null;
      if (this.closed || !this.H) return;
      const idle = Date.now() - (this.movedAt ?? -Infinity);
      if (idle < HINT_REST_MS - 1) { this.hintWatch(cx, HINT_REST_MS - idle); return; }
      this.hintRested = true;
      this.showHint(true);
    });
  }
  // ((FIXF-2) A pointer move over comet (the root's on_mouse_move): resting words come back, and their watch goes on.)
  hintMoved(cx) {
    this.movedAt = Date.now();
    if (this.hintRested) { this.hintRested = false; this.showHint(true); }
    if (this.H) this.hintWatch(cx);
  }
  hintOf(it) {
    if (String(it?.id ?? "").startsWith("row:")) return this.rowHint(it);
    if (String(it?.kind ?? "").startsWith("list-")) return this.list.hint(it);
    const pic = this.pic, now = this.now(), space = shown(this.space?.name ?? "");
    // ((FI) The files Inspector's parts.)
    if (it.kind?.startsWith?.("files-") || (it.kind === "frame-grip" && it.panel === "files")) return this.filesHint(it);
    switch (it.kind) {
      // (M2) The path's parts, the ✕, the dock button, ⤢, the nesting's control, the strip.
      // (U1) The Inspector's edge, its chevron and the tab that brings it back: words here, cues on them.
      // ((FP1) Its frame: the title moves it, an edge or a corner resizes it.)
      // ((IG1) Pinned: over the map, Fit and follow beside it; else on the grid, moving with the map.)
      case "frame-grip": { const back = this.pinned() ? (this.treeFirst() ? "back at the view's left edge, its first size" : "back at the top right, its default size") : "back beside the space's top right, its default size";
        return it.grip === "move" ? { text: this.pinned() ? "The Inspector's title \u00b7 Drag: move it anywhere over the map (the lines follow, Fit and follow centre in the room beside it)" : "The Inspector's title \u00b7 Drag: move it on the grid (it moves with the map, the lines follow)", double: back }
          : { text: `The Inspector's ${it.grip.length > 1 ? "corner" : "edge"} \u00b7 Drag: resize it`, double: back }; }
      case "insp-pin": return this.pinned() ? { text: "Stay on top is on: the Inspector stays put on screen as the map moves", click: "put it back on the grid" }
        : { text: "Stay on top is off: the Inspector sits on the grid and moves with the map", click: "keep it on top" };
      case "insp-chip": return { text: "The Inspector is off screen, that way", click: "bring it into view" };
      // ((FW) Whole Mac: a running command under the empty Inspector's drop outline, and a recorded terminal's ✕.)
      case "mac-row": return it.on ? { text: `${MAC_NAME} records ${shown(it.label)}${it.space ? ` in ${shown(it.space)}` : ""}: what it runs shows as it touches files anywhere on this Mac`, click: "stop recording it" }
        : { text: `${shown(it.label)}${it.space ? ` in ${shown(it.space)}` : ""}${it.what === "agent" ? " (an agent)" : ""}: ${MAC_NAME} then records what it runs anywhere on this Mac`, click: "record it" };
      case "mac-x": return { text: `Stop recording this terminal in ${MAC_NAME}: what it recorded stays, its programs dimmed as ended`, click: "stop recording it" };
      // ((FP) The cue where the drop outline was while this comet-core has no Whole Mac: why, what to install; a click asks again.)
      case "mac-no": return this.macNo ? { text: trouble("nomac", this.macNo, this.platform).hint, click: "ask comet-core again" } : null;
      // ((FP) The track answer's why: Whole Mac can't keep the terminals it records.)
      case "mac-why": return this.macWhy ? { text: `${MAC_NAME}'s recorded terminals: ${shown(this.macWhy)} \u00b7 comet-core doctor says how to fix it`, click: null } : null;
      // ((TRACK-2Cc, REV-TRACK-2C's Low 5) While narrowed, what the list holds: the tracked terminal's comets, the search's.)
      case "insp-list": return { text: `Comets: ${this.listWhat()} (${num(it.n ?? 0)}) \u00b7 Scroll: more`, click: null };
      case "path": return it.hidden ? { text: `\u2026 stands for ${it.hidden.map(p => shown(baseName(p))).join(" \u203a ")} · a click on a part of the path goes there` } : this.nav.partHint(it.path);
      // ((TRACK-2C) A close ends the tracking it showed: said while it tracks.) ((TRACK-2Cf) On an Init watched all the time,
      // that it goes on recording the terminals dropped on it (nav.js MAC_KEPT): the close spares them.) ((FIX-2Ce, item 7;
      // REV-TRACK-2Ci's issue 1) Right after what the click does, the route first (nav.js macKept: this view shows Init, so
      // the route alone, no "on Init"), the rest after it: the hint line cuts from the end, and the route is whole in the
      // layout from about 1,070 px. ((FIX-2Ci, item 3; REV-FIX-2Ce's issue 3) A docked pane's, Init's words alone and short
      // (nav.js MAC_KEPT_PANE): whole in the pane RAM docks, 565 px on the Mac, 754 on the PC.)
      case "close": { const tr = this.tracked(), stop = tr ? `, and stops tracking ${shown(tr.label)}` : "", kept = isMac(this.space?.id) && macAlways(this);
        if (kept) return this.form === "pane" ? { text: MAC_KEPT_PANE, click: "close it" }
          : { text: `Close the monitor for ${space} and clear the mark \u00b7 ${macKept(true)} \u00b7 the panes showing it stay, showing nothing \u00b7 \u2190 ${layoutWord(this.backTo())} keeps it`, click: "close it" };
        return this.form === "pane"
        ? (this.space ? { text: `Close this pane: comet stops watching ${space} unless the mark or another pane shows it (or it's watched all the time)${stop}`, click: "close it" } : { text: "Close this pane", click: "close it" })
        : { text: `Close the monitor for ${space} and clear the mark${tr ? `, and stop tracking ${shown(tr.label)}` : ""}: comet stops watching it (unless it's watched all the time), and the panes showing it stay, showing nothing · \u2190 ${layoutWord(this.backTo())} keeps it`, click: "close it" }; }
      // ((DOCK-2C2, the review's finding 4) In a pane a move; in the layout where its first row docks now (nav.js dockPlace).)
      // ((CAP-2Ck, REV-CAP-2Ch's Low 1) In a pane that came back a move closes the comet pane kept elsewhere: said first.)
      // ((CAP-2Cm, REV-CAP-2Ck's Nit 1) In every pane, what every row of Dock where? does, no more: nav.js dockLead.)
      case "dock": { if (this.form === "pane") return { text: this.nav.dockLead("Move this pane to another tab or space"), click: "choose" };
        const P = this.nav.dockPlace(), first = P.kind === "space" ? "In a new space, beside its terminal" : this.nav.besideRow(P).label;
        return { text: `Dock where? ${first}${P.kind === "space" ? "" : ", or in another tab or space"}`, click: "choose" }; }
      case "expand": return { text: `The monitor for ${space} in its own layout, filling the window`, click: "open it" };
      // (B1) the mark chip, the Inspector's button, a menu's item.
      case "chip": return this.form === "pane" ? (this.space ? { text: `This pane shows ${space}`, click: "show another here" } : { text: "This pane shows no space", click: "pick one" })
        : this.space ? { text: `${space} is the marked space: the comet layout shows it (each pane shows the space picked in it)`, click: "mark another" }
        : { text: "No space is marked: the comet layout shows the space you mark", click: "mark one" };
      // (A2c) Follow's crosshair.
      // ((FW1) Resting: none shown to follow, said so.)
      case "follow": return this.list?.on() ? this.treeFollowHint() : this.canvas.followOn ? { text: this.canvas.resting ? `Follow is on, waiting: no running comet shows on the map, it goes on when one does · a drag or a scroll stops it`
        : `Follow is on: the view keeps the picked comet, else the ${this.followFirst()} shown, in view, moving when it leaves the middle · a drag or a scroll stops it`, click: "stop following" }
        : { text: `Follow: the view keeps the picked comet, else the ${this.followFirst()} shown, in view, moving only when it leaves the middle`, click: "follow" };
      case "menu": return this.menuHint(it.i);
      // ((H2) The history's parts, the moment column's, the 🧹.)
      case "hist-proc": case "insp-hist-list": case "moment-row": case "moment-head": case "clear-history": return this.histHint(it);
      // (Part B2) the filters' parts.
      case "find": case "findClear": case "kind": case "kindRow": case "whole": case "count": case "life": return this.filters.hint(it, space);
      case "strip": return { text: `Elsewhere in ${space}: what's touched outside ${shown(this.nav.folder)}/, grouped by folder` };
      case "smore": return { text: `${num(it.count)} more touched elsewhere in ${space} aren't drawn here (a click on the path's first part shows them on the map)` };
      // (FTop) A tab, its ✕, the "+N" of those left out.
      case "tab": case "tab-x": { const t = this.tabsNow().find(x => x.id === it.tab); return t ? this.tabHint(t, it.kind === "tab-x") : null; }
      // ((C2) A tab's + or ✕ for this view, the Row life stepper.)
      case "tab-join": { const t = this.tabsNow().find(x => x.id === it.tab); return t ? this.joinHint(t) : null; }
      case "rowlife": return this.rowLifeHint(it.part);
      case "tab-more": return { text: `${num(it.n ?? 0)} more spaces comet records don't fit here`, click: "list the spaces" };
      // (FTop2) The "…" button.
      case "overflow": return this.treeOn() ? { text: `More: ${this.overItems().map(x => x.label).join(" \u00b7 ")}`, click: "the menu" }
        : { text: `What doesn't fit in this bar: ${this.overItems().map(x => x.label).join(", ")}`, click: "the menu" };
      // ((SHOW-M5) The kinds' menu: its rows turn kinds on or off, as the chips.)
      case "kinds-all": return { text: `The kinds: an eye read, a pencil written, a plus new, a \u2715 deleted, \u26a0 alerts, each with how many rows it counts \u00b7 ${chipsSaid(this.filters.kinds)} \u00b7 a row turns its kind on or off`, click: "the menu" };
      // (A2b) The tracking chip and its ✕.
      // ((TRACK-2Cc, REV-TRACK-2C's Low 5) No "and where it came from (dim)": tree mode draws no process a target came from
      // (flow.js L.comets: the visible set's own).)
      case "track": { const t = this.tracked(); return t ? { text: `Tracking ${shown(t.label)}: comet shows only what runs in that terminal` } : null; }
      case "track-x": { const t = this.tracked(); return t ? { text: `Stop tracking ${shown(t.label)}: every comet shows again, ${space} stays marked`, click: "stop" } : null; }
      // ((SHOW-M5) The ⚠ chip is the fifth toggle: the chips' words (filter.js), as every chip says them. ((ALERT-2C, the
      // owner: "It behaves like any other") Nothing more: no "alerts since you last looked" (nothing shows an alert not seen
      // yet) and no "files with an alert" (its count is the chip's own, as every chip's).)
      case "alerts": return this.filters.hint(it, space);
      case "missed": return { text: `missed ${num(pic?.missed ?? 0)}: the watcher dropped that many events because comet-core fell behind, so some touches aren't on the map` };
      // ((SHOW-M2, part ENG-LAG; the owner's words) The behind badge's sentence (the panel shows the cue only).)
      // ((SHOW-M4, the review of SHOW-M2's finding 9) Row life as it is: 0.5 s read "1 s".)
      case "behind": { const s = lagSecs(this.lagS()) ?? 0, life = this.L?.rowlife ?? 10;
        return { text: `comet-core is ${num(s)} s behind: what you see happened ${num(s)} s or more ago; late files still show for their ${lifeWords(life)} from when they arrive` }; }
      case "mark": {
        if (this.state === "remote") return { text: `${space} is ${this.space.machine ? `on ${this.space.machine}` : "on another machine"}: comet watches this machine's spaces only` };
        const on = this.always ?? pic?.space?.always ?? false;
        return on ? { text: `Watched all the time: on · comet keeps ${space}'s record even while this monitor is closed`, click: "turn it off" }
          : { text: `Watched all the time: off · ${space} is watched only while this monitor is open`, click: "turn it on" };
      }
      case "gear": return { text: "comet's settings: which events are watched, and the trail's length", click: "open" };
      // (LM1) The Look button and its menu's rows.
      case "look": return { text: "The look", click: "the menu" };
      case "lookRow": return this.lookHint(it.item);
      case "back": return { text: `Back to ${layoutWord(this.backTo())}`, click: "go back" };
      case "band": return { text: `Outside ${space}: files outside the project · ${num(pic?.hidden_reads ?? 0)} reads of the system's own files aren't drawn` };
      case "command": return { text: it.text };
      case "place": return { text: `Now on ${shown(tilde(it.path))}: the map shows it`, click: "pick the comet" };
      // ((SHOW-M, show-contract.md §4.2) The cable cap's pill.)
      // ((FIX-2Cv2, item 4; REV-FIX-2Cv's issue 8) Its words name what sets the cap: the setting (flowTake: comet.safety, on
      // unless false) by its path as the settings window draws it, not the step the hint line calls "Safety limit on" and
      // "off", so after "Safety limit off: …" they no longer read "(64 at most while the Safety limit is on)". Short enough
      // to show whole in RAM's 565 px pane (54-59 characters for +1 to +9,999; it holds 64 there, 61 at 540 px); the old
      // 143 were cut there after "their cables aren't d…".)
      case "flow-capped": { const n = Number(this.flow?.capped) || 0;
        return { text: `${num(n)} ${n === 1 ? "cable" : "cables"} not drawn: Settings \u203a Map \u203a Safety limit is on` }; }
      case "more": return { text: `${num(it.count)} more ${it.what} aren't drawn, to keep the map quick` };
      case "canvas": return this.canvas.hint(it);
      case "win": return { text: { "window.minimize": "Minimize the window", "window.maximize": "Maximize the window, or back", "window.close": "Close the window" }[it.command], click: "do it" };
      default: {
        if (!pic) return null;
        const found = it.kind === "circle" ? this.find(`circle:${it.pid ?? it.pr?.id ?? String(it.id).replace(/^circle:/, "")}`) : this.find(it.id) ?? it;
        const h = hintFor(found ?? it, pic, now);
        if (!h) return null;
        // ((H2) A live comet row whose moment column is out (History on): what it touched in its last row life.)
        const M = this.moment?.open ? this.moment.M : null;
        if (M?.live && this.histOn() && it.kind === "circle" && String(it.pid) === M.id) h.text = procWords(M, now, this.histLife(), shown);
        // A double-click opens a file (not a sensitive or a deleted one, nor a group of files).
        if (isFile(found) && !(found.kind === "out" && found.count) && !found.sensitive && !found.gone) h.double = "open in $EDITOR";
        // (U1) A comet on one box only has no tail: it hasn't moved.
        if (found?.kind === "circle" && !found.tail && !found.dim && found.pts?.length === 1) h.text += " · no tail: it touched one file only, so it hasn't moved";
        return h;
      }
    }
  }


  // ---------------------------------------------------------------- the parts

  drawTop(cx) {
    let drawn = [];
    // ((FRAMES-B1, cut 5) The chips the bar's own part (drawChips) where they can be: the bar lays them out from their
    // counts alone (chipsLaid) and says whether it holds them; when it doesn't (below wide, no room), their flashes are
    // worked out here, as before.)
    const own = this.chipsOwn && FRAMES.chips;
    let shown = false;
    const T = this.topT(() => own ? this.chipsLaid() : this.chipsBar(cx), ids => { drawn = ids; });
    if (own) { T.chipsView = this.chipsPart; T.chipsShown = on => { shown = on; }; }
    const el = topBar(T, this.act);
    // ((SHOW-M8) The badge's seconds this bar draws (0: none): the next --changes ask says them (--lag-drawn).)
    this.lagDrawn = T.lag;
    if (own) { this.chipsInBar = shown; this.barKey = shown ? barKeyOf(T) : null; if (!shown && T.filters) this.chipsBar(cx); }
    if (!this.overGone?.length && this.menu?.kind === "overflow") cx?.timer?.after(0, cx => this.closeMenu(cx));
    // ((C2) The spaces polled in the background follow the tabs (bgSync), checked as they change.)
    this.pollCheck(cx);
    this.countsKey = JSON.stringify(this.counts()); this.alertsKey = this.alertCount();
    // (A part of the path under the pointer that isn't drawn now, folded into "…" or gone: its words let go.)
    if (this.hovers.some(h => /^top-path/.test(h.el) && !drawn.includes(h.el))) cx?.timer?.after(0, () => {
      this.hovers = this.hovers.filter(h => !/^top-path/.test(h.el) || drawn.includes(h.el));
      this.showHint(true);
    });
    return el;
  }
  // ((FRAMES-B1, cut 5) The bar's T (draw.js topBar's), CHIPS() what its filters take of the chips, DRAWN told the path's
  // parts drawn; what the bar reads (drawTop, and chipsCounted's key).)
  topT(chips, drawn = null) {
    const pic = this.pic, pane = this.form === "pane";
    // Room for macOS's window buttons (about 100 points whatever the zoom); elsewhere a margin, and
    // the window's own buttons where the system draws none. A pane's bar is smaller (nav.js).
    const mac = this.platform === "macos";
    const left = pane ? PANE_EDGE : mac ? Math.ceil(100 / (this.zoom || 1)) : 16 * U;
    // ((SHOW-M2, part ENG-LAG) How far behind comet-core is: the bar's badge from 2 s.) ((SHOW-M4, finding 12) In the badge's
    // whole seconds: the bar is keyed on all of this.) ((SHOW-M8) lag: the answer's lag_s (0: no badge), never behind_ms.)
    return { left, parts: this.nav.parts(), here: this.nav.folder, unseen: pic?.unseen ?? 0, missed: pic?.missed ?? 0, lag: lagSecs(this.lagS()) ?? 0,
      always: Boolean(this.always ?? pic?.space?.always), backName: this.backTo(), buttons: !pane && !mac && Boolean(this.buttons), pane, width: this.winW,
      mark: this.space ? { name: shown(pic?.space?.name ?? this.space.name) } : null, menu: this.menu?.kind ?? null, follow: this.followOn(), look: Boolean(this.look), places: p => { this.menuAt = p; },
      track: this.tracked() ? { label: shown(this.tracked().label) } : null, see: this.see.panels,
      // ((DOCK-2C) A pane's ✕ always (it closes only by it), the layout's while a monitor is shown; the dock button always.)
      closable: pane || (Boolean(this.space) && !this.space.missing && this.state !== "none"), dockable: true, drawn: ids => drawn?.(ids),
      filters: this.space && this.state !== "remote" ? { ...this.filters.bar(), ...chips() } : null, chipsAt: right => { this.chipsRight = right; },
      // ((FTop) The tabs in the layout and in panes TABS_MIN wide or wider; the counts drawn, to tell when they change.)
      tabs: tabsShow(this.form, this.winW) ? this.tabsJoin() : null, tabsDrawn: ids => { this.tabsDrawn = ids; }, tabHot: this.tabHot ?? null,
      // ((FTop2) What gave way into the "…" menu.) ((P1) Tree mode: the videos' bar (topbar.js), its "…" holding every
      // other control (moreItems); the shown tab's dot while its space records.)
      overflow: ids => { this.overGone = ids; }, tree: this.treeOn(), live: this.state === "ok" && Boolean(pic) };
  }
  // ((DOCK-2C2) A pane whose picked space Herdr no longer has.)
  paneGone() { return this.form === "pane" && this.state === "gone"; }
  // ((DOCK-2C3, the review of DOCK-2C2's issue 2) A pane showing a space Herdr no longer lists (Herdr closed it meanwhile),
  // and a gone pane whose space Herdr lists again: either follows afresh (follow's SAME), from render or the loop.)
  paneLost() { return this.form === "pane" && Boolean(this.space) && !this.space.missing && this.nav.spaceOf(this.space.id)?.missing === true; }
  paneBack() { return this.paneGone() && Boolean(this.space) && this.nav.spaceOf(this.space.id)?.missing !== true; }
  pollCheck(cx) { const pk = this.pollKey(); if (pk !== this.pollWas) { this.pollWas = pk; cx?.timer?.after(0, cx => this.bgSync(cx)); } }
  // ((FRAMES-B1, cut 5) What the bar takes of the chips while they're a part of their own: their counts (for their room),
  // no flashes, as chipsBar's answer has them.)
  chipsLaid() { return { counts: chipCounts(this.counts(), this.alertCount()), flash: {}, ...this.chipsWay() }; }
  // ((FRAMES-B1, cut 5) Whether the chips are the bar's own part now (drawn there by drawChips).)
  chipsHere() { return Boolean(this.chipsOwn && FRAMES.chips && this.chipsInBar); }
  // ((FRAMES-B1, cut 5) The chips' counts changed with the map (refresh): the chips alone when the bar would be drawn the
  // same for them (its key: everything it reads, the chips' counts only as their room), else the bar with them.)
  chipsCounted() {
    if (this.chipsHere() && this.barKey === barKeyOf(this.topT(() => this.chipsLaid()))) {
      this.chipsPart.set_props({ key: this.pk });
      this.countsKey = JSON.stringify(this.counts()); this.alertsKey = this.alertCount();
    } else this.top.set_props({ key: this.pk });
  }
  // ((FRAMES-B1, cut 5) The bar's chips (ChipsPart): their counts and flashes as chipsBar works them out at their draw, the
  // kinds shown alone, drawn as the bar drew them (topbar.js topChipsRow).)
  drawChips(cx) {
    const F = this.space && this.state !== "remote" ? { ...this.filters.bar(), ...this.chipsBar(cx) } : null;
    return topChipsRow(topChips(F), F ?? {}, this.form === "pane", this.act);
  }
  // (Moving dots: settings' grid_motion, off by default; the monitor off screen: its window hidden, a pane's tab not shown.)
  motion() { return this.filters?.settings?.grid_motion === true; }
  offScreen() { return hostWindow()?.visible === false || !this.nav.onScreen(); }
  // ((POLISH-2Cg, REV-POLISH-2Ce's issue 1) Off screen (offScreen) as one of the copy's own timers finds it (the flow's frames,
  // the life timer, the fade's second; never a render): its spell marked then (hidSpell), as loopCheck marks it at its 1 s
  // checks and the loop at its turns. Herdr renders nothing of the pane meanwhile, so a look away under a second that fell
  // between two checks while the loop waited on comet-core came back unmarked: no part was asked to draw (awayDraw), the first
  // frame back drew every part's last tree, and the step back (flowCatch, from the root's size told again) moved the counts on
  // with nothing told to draw them: the strip's chips, its ⚠ and its files count held for about a second (write 3 for 6, ⚠ 0
  // for 1, files 3 for 7). While an agent works the flow's frames (every 16 ms while anything moves) find it within a frame.)
  offSeen() {
    if (!this.offScreen()) return false;
    if (!this.hidSpell && !this.closed && (this.form === "pane" || this.pic)) this.hidSpell = true;
    return true;
  }
  // ((MERGE-2M2c2, HARNESS-6C §2) A draw asked for (a new picture taken; a relayout alone, a row's death, doesn't count: no
  // new picture, little work): when, unless one is waiting already (the oldest not drawn yet counts), and how many new
  // pictures came after it (drawMore); any render of the copy or a part lets it go (seenAgain).)
  drawWanted() { if (this.drawAsked == null) { this.drawAsked = Date.now(); this.drawMore = 0; } else this.drawMore++; }
  // (Whether a draw asked for hasn't come in FRAMELESS_MS, no render of the copy or a part since, and pictures still come
  // (another new one taken since): a picture that stays undrawn while nothing new comes costs nothing, the ask waits.)
  frameless() { return this.drawAsked != null && this.drawMore > 0 && Date.now() - this.drawAsked > FRAMELESS_MS; }
  // ((RENDERCUT-2C) Whether the pump's timer goes on for this copy (pump.js): open, the window shown, frames coming (not
  // frameless), a pane on its screen (nav.js onScreen: comet's layout or another tab shown puts it off).)
  pumpShown() { return !this.closed && hostWindow()?.visible !== false && !this.frameless() && this.nav.onScreen(); }
  // ((RENDERCUT-2C) The cut guard (renderIn): VIEW, a part of this copy or its root, never returned from its render (NOW:
  // the view whose render found it, null from the pump's timer). Counted; asked again from a 0 ms timer unless it's the one
  // rendering now; the safety limit a step up when the same part was cut within CUT_TWICE_MS before.)
  renderCut(view, now, cx) {
    const name = String(view?.constructor?.name ?? "?"), at = Date.now();
    this.renderCuts = (this.renderCuts ?? 0) + 1;
    const by = this.cutBy ??= {}, b = by[name] ??= { n: 0, at: -Infinity };
    const twice = at - b.at <= CUT_TWICE_MS;
    b.n++; b.at = at;
    // ((RENDERCUT-2Cc, REV-RENDERCUT-2C's issue 2) Asked again by its entity (cx.notify(entity) redraws that part); the copy's
    // root, which has no entity, through the cx its init's timer gave it (Comet.cutAsk).) ((RENDERCUT-2Cd, REV-RENDERCUT-2Cb's
    // issue 1) Both, and the safety limit's step, from this copy's own scope: Herdr gives each copy its own generation, a
    // timer runs in the one of the scope that started it, and cx.notify(entity) and set_props refuse an entity of another
    // (mod.rs:2775-2780, :2720-2730), while the finder (CX: the render that found the cut, or the pump's timer) can be
    // another copy's (a docked pane beside the window). So the part's entity and the step wait here, and the root is woken
    // (its Task cx's bare notify has no such rule): its render, in this copy's scope, starts the timer that asks (cutRun).
    // A root that renders now (the finder) runs cutRun itself.)
    if (view !== now) { const ent = this.partEntity(view); if (ent) (this.cutAsks ??= new Set()).add(ent); }
    // ((COUNTS-2C, REV-MERGE-2M2e's finding 2) A cut meters render: the run records it wrote for the meters new in it
    // (treedraw.js listMeters' `run:<id>` with no `dur` yet, a running meter's first draw) let go. Herdr never showed that
    // render, so the render asked again found them and drew those meters run down already (a new element takes its first
    // value at once): a renewed file's meter a dot for its whole Row life. Without them it draws them at their level
    // first, then runs them down, as a render that wasn't cut does.)
    // ((POLISH-2Cd, REV-POLISH-2Cb's issue 2) Marked BACK instead (seenAgain's mark: drawn at the life they have left by
    // their end now, then run down a render on): let go, the first meters render back after a spell, cut, lost every mark
    // (each record there has no `dur`), and the render asked again drew each running meter at the layout's level, as old as
    // the spell (361.8 px for a true 239.9), a held one as a still bar at its goal from before it. One new in a cut render
    // with no spell gets its level now, which the layout's approximates.)
    if (view?.constructor === MetersPart && this.metersWas) for (const [k, r] of [...this.metersWas]) if (typeof k === "string" && k.startsWith("run:") && r && r.dur == null) r.back = true;
    if (twice) this.cutTwice = true;
    if ((view !== now || twice) && now !== this.root) this.root?.cutAsk(cx);
  }
  // ((RENDERCUT-2Cd) From the copy's root render (Comet.render, this copy's scope): the cut parts waiting asked again and the
  // safety limit's step, from a 0 ms timer of that render (in its generation, with the root as owner). Each root render
  // with some waiting starts one (a cut root render's timer may never come); the first that fires takes them all.)
  cutRun(cx) {
    if (!this.cutAsks?.size && !this.cutTwice) return;
    cx?.timer?.after?.(0, c => {
      const asks = this.cutAsks, twice = this.cutTwice;
      this.cutAsks = null; this.cutTwice = false;
      if (this.closed) return;
      for (const ent of asks ?? []) { try { c.notify(ent); } catch (_) { /* its build reloaded */ } }
      if (twice) this.cutSafe(c);
    });
  }
  // ((SHARE-2C) Woken from another copy (feed.js: an answer its loop waited on published, or that ask given up; polls.js the
  // same for its background polls): its root drawn again through its own Task cx (Comet.feedWake), and that render's 0 ms
  // timer, in this copy's scope, wakes the waits (feedRun). Its promises are never settled from the other copy: Herdr would
  // go on with its loop in that copy's scope, where cx.notify(entity) and set_props refuse this copy's parts.)
  // (Not a copy closed, nor one of a build taken over (its PARTS let go: takeOver): nothing of it is to run again, and its
  // root's notify would only keep it.)
  feedWake() { if (this.closed || PARTS.get(this.pk) !== this) return; this.feedWoken = true; this.root?.feedWake?.(); }
  // ((SHARE-2C) From the copy's root render (Comet.render, this copy's scope), as cutRun: the loop's wait on its Feed (only
  // while it still waits on one: feedWaits) and its background polls' waits on another view's ask (b.woken) woken from a
  // 0 ms timer of that render. Each root render while woken starts one; the first that fires takes them all.)
  feedRun(cx) {
    if (!this.feedWoken) return;
    cx?.timer?.after?.(0, () => {
      if (!this.feedWoken || this.closed) return;
      this.feedWoken = false;
      if (this.feedWaits) this.wake?.();
      for (const b of this.bg?.values() ?? []) if (b.woken) { b.woken = false; b.wake?.(); }
    });
  }
  // ((SHARE-2Cd, REV-SHARE-2C issue 1) Whether another view's apply of the space's Book goes on: one whose view is closed
  // (a close Herdr cut before close() let it go: closed is its first line) never ends, so it isn't waited on; the next
  // answer then misfits once (ApplyJob: another answer still being applied) and a whole picture is asked. (A hot reload
  // swaps the old views out without close(), but the new build's views hold Feeds and Books of their own: feed.js.))
  jobBusy() {
    const by = this.book?.job?.by;
    return Boolean(by) && by !== this && !by.closed;
  }
  // ((SHARE-2C) Whether answer X (asked with the --unfold folders KEY) still fits the space's Book (this view's Feed's):
  // "busy", another view's apply of an answer goes on; "moved", another view's answer moved the Book past the picture X
  // was asked after (changes after an older one; a whole picture of the same run older than the Book's, or the Book's own
  // for the same folders: the same answer to two asks) and the Feed holds a picture this view hasn't taken (taken from the
  // top); else "ok" (a misfit is the Book's to find, as before).)
  feedFits(x, key = null) {
    const B = this.book, F = this.feed;
    if (this.jobBusy()) return "busy";
    if (!B?.holds || !x || typeof x !== "object" || !F?.pic || F.n === this.feedN) return "ok";
    if (x.kind === "changes" && Number(x.after) !== B.seq) return "moved";
    if (x.kind === "picture" && runOf(x) === runOf({ run: B.run }) && (Number(x.seq) < B.seq || (Number(x.seq) === B.seq && key === B.ask))) return "moved";
    return "ok";
  }
  // ((RENDERCUT-2Cc) The entity of VIEW, a part of this copy (PART_AT, MAP_AT); null for its root or a view not its own.)
  partEntity(view) {
    const C = view?.constructor;
    if (PART_AT.has(C)) return this[PART_AT.get(C)] ?? null;
    return MAP_AT.has(C) ? this.mapPart?.[MAP_AT.get(C)] ?? null : null;
  }
  // ((RENDERCUT-2C) The same part cut twice within CUT_TWICE_MS: the safety limit a step up (its words on the hint line as
  // when its clock steps it: safeStep), and at step 2 the drawn picture laid out again with each folder's newest rows.)
  cutSafe(cx) {
    if (this.closed || !safetyOf(shared(SAFETY))) return;
    const S = this.safeOf();
    if (S.step >= 2) return;
    this.safeStep(S.step + 1, cx);
    this.safeSoon(cx);
    if (S.step >= 2 && this.pic) this.relaySoon(cx);
  }
  // ((RENDERCUT-2C) From the pump's timer (no render runs then): a render left marked was cut.)
  cutLook(cx) { const was = RENDERING; if (!was) return; RENDERING = null; renderCut(was, null, cx); }
  drawMap(cx, part) {
    this.canvas.drawn(cx);
    const L = this.L;
    let body = null;
    // (No mark: only the dot grid.)
    // ((DOCK-2C2, the review's finding 5) A pane whose picked space Herdr closed shows nothing, as one with no space: its words
    // on the hint line only.)
    if (!L && this.state !== "none" && !this.paneGone()) { const t = trouble(this.state, this.state === "remote" ? this.space : this.problem ?? {}, this.platform, this.treeOn()); body = notice(t.line, t.sub); }
    // ((L2) Tree mode: the file list (list.js), not the free map.)
    return this.list.el(L, part, body, cx);
  }
  // The map's parts at the view's zoom, in its region (the canvas moves them): no handlers of their own, the
  // canvas finds what's under the pointer (canvas.js). Then the hover light, then the circles above them.
  drawWorld(_cx) {
    // ((LAYOUT-2C3, option 1) A chip click's files rows waiting: asked once this frame, with the tree's rows in it, is drawn
    // (clickRestNow).)
    if (this.filesRest?.due && !this.filesRest.armed) { const R = this.filesRest; R.armed = true; _cx?.timer?.after?.(0, cx => { if (this.filesRest === R) this.filesRestNow(cx); }); }
    if (this.L?.mode === "tree") return this.listWorld(_cx);
    return div();
  }
  drawLight(_cx) { return this.list.lightEl(); }
  // (N1) The meters, at the world's view and region (drawn again with it).
  drawMeters(_cx) { if (this.L?.mode === "tree") return this.listMetersNow(_cx); return div(); }
  // ---------------------------------------------------------------- (L2) tree mode on any screen (list.js, screen.js)
  // monitor.geo: where everything is (the map area's px) from comet's own size: tier, the Inspectors (columns or strips
  // with their slide-outs), the pillars, the tree's viewport, the bottom controls' row, the row sizes and the scroll.
  get geo() { return this.list.geo(); }
  // monitor.rowBox(key): a row's box on screen (the map area's px), the pinned root always, null when scrolled out.
  rowBox(key) { return this.list.rowBox(key); }
  // monitor.followTo(key, cx): the least scroll that shows the row, at most once every 0.8 s, waiting while you scroll.
  followTo(key, cx) { return this.list.followTo(key, cx); }
  // The bottom-left group's elements (the Row life stepper, the 🧹): the other parts' (rowLifeEl, clearEl) when there.
  ctlLeft() { return [this.rowLifeEl?.(), this.clearEl?.()].filter(Boolean); }
  // ((M5) H2's 🧹 for L2's bottom-left group, beside C2's Row life stepper (halves.js clearEl: dim with nothing to clear).)
  clearEl() { return this.treeOn() ? clearEl(this.act, this.histAny(), this.form === "pane") : null; }
  // ((M5) C2's chips in L2's files strip (stripChips) drawn again with the bar's counts and flashes: the Inspectors'
  // layer, which holds the strips, while the files Inspector is a strip.)
  chipsDrawn() { if (this.list?.on() && !this.closed && this.geo?.files?.strip) this.over?.set_props({ key: this.pk }); }
  // ((M5) T2's gray rows forgotten (tree.js L.clearKept: the fold-back memory carried from layout to layout) for H2's 🧹;
  // the next layout shows none. The real layout's and a held one's memory alike.)
  clearGray(_cx) { for (const L of new Set([this.treeReal, this.L])) L?.clearKept?.(); }
  // The world in tree mode: the rows at the list's places, those around the view (list.js window()).
  listWorld(cx) {
    // ((FIX-2Cy3, item 6; REV-FIX-2Cy2's Low 6) The fold's memo and foldKeep's rows let go: they held the layout drawn on a first
    // frame back until the copy's next spell (4.45 MB on his reel with Busy folders open on, 0.76 MB off), and the layouts a
    // copy kept frameless while another view applied pictures held those pictures past their take (mem2c3b 1: pictures 8
    // and 9).) ((FIX-2Cy4, item 1; REV-FIX-2Cy3's Medium 2) Once their layout isn't the drawn one (foldsMoved): a settled
    // layout's rows whose light waits are worked out through the memo too (foldNow), which a release at every render on a
    // settled layout would walk again in each. Neither is read for another layout (foldOf, foldKeep).)
    this.foldsMoved();
    const P = this.list.places();
    const el = listRows(this.L, this.list.geo(), P, { sel: this.sel, fade: this.fadeHook(), waits: this.rowWaits(), was: this.rowsWas ??= new Map(), see: this.see.nodes,
      life: this.lifeUi("rows", cx), built: this.list.window(), pinned: this.list.pinned(), kinds: r => this.list.kindsOf(r), shows: this.list.shows(),
      // ((FIX-2Cw, item 1) Whether a part of a waiting file row's record still lives (list.js partAlive, the layout's clock).)
      // ((MERGE-SU: FIX-2Cz5's report, step 5) Judged as of now on a layout read as of now (BACK_LAYOUTS: one drawn back, or one
      // a hold drew rows dead on): at that layout's own clock a part dead by now was drawn alive in a hold (cat's read of .env,
      // its eye in cat's colour for 0.7 s while 👁 read 0). And a process's colour now (COLOR_OF), for a waiting file row
      // whose red has gone (treedraw.js livingWas's OFF).)
      partLive: r => { const p = Array.isArray(r?.members) ? r.members[0] : null, L = this.L; return p == null ? null : partAlive(BACK_LAYOUTS.has(L) ? { now: this.now(), floor: L.floor, rowlife: L.rowlife } : L, this.litFn(), p); },
      colorOf: id => { const pr = picProc(this.pic, id); return pr ? procColor(pr) : null; },
      // ((FIX-2Cy2, item 2) On a layout drawn on a first frame back, a folded row's own numbers as the live counts hold them.)
      // ((FIX-2Cy4, item 1) And on any tree layout a folded row whose light waits (foldNow), as the chips count its files.)
      // ((Item 3) BACK: a layout drawn on a first frame back, where a folded row leaving with no numbers kept for it goes at once.)
      // ((FIX-2Cy5, items 4 and 5) A real return's (RETURN_LAYOUTS), kept numbers or not.)
      fold: this.foldFn ??= r => this.foldNow(r), back: RETURN_LAYOUTS.has(this.L) });
    pruneWas(this.rowsWas, this.L);
    // ((FIX-2Ca, item 2) A turn of the flow (the narrowing ended, (item 3) or changed) holds until its rows are drawn:
    // flow.js drew.)
    this.flow?.drew?.(this.L);
    // ((MOTION) The rows' motion's next render, once this one has drawn it (a set of places taken here sets a move).)
    this.list.moveNext(cx);
    return el;
  }
  listMetersNow(cx) {
    const P = this.list.places(), fade = this.fadeHook(), life = this.lifeUi("meters", cx), G = this.list.geo();
    // ((POLISH-2Ch, REV-POLISH-2Ce's Nit 6) While the layout glides to a new size: each row's box on its way (list.js drawBox),
    // and the glide's frames asked to draw the meters again while one steps with its row (treedraw.js listMeters).)
    const boxAt = this.list.gliding?.() ? (k, t) => this.list.drawBox(k, t) : null;
    // ((FIX-2Ck) A row's end as drawn, for a running meter's end with a light still on its way under it: litEndsLanded.)
    const L0 = this.L, drawnEnd = life?.ends0 ? key => this.litEndsLanded(L0, life.ends0)?.get(key) : null;
    const meters = listMeters(this.L, G, P, { fade, waits: this.rowWaits(), was: this.metersWas ??= new Map(), life, drawnEnd,
      built: this.list.built ?? this.list.window(), pinned: this.list.pinned(), goalOnly: this.lookMeter ? (S => k => S.has(k))(this.lookMeter) : null,
      boxAt, stepped: () => { this.list.metersStep = true; } });
    pruneWas(this.metersWas, this.L);
    this.list.moveNext(cx);
    // (The meters in their scrolling layer, and the pinned `/` with its pointing level and life: list.js metersEl.)
    // ((MOD-2C4d, issue 10) `/` waits for its light as the rows do: their waits, its own last-drawn record.)
    return this.list.metersEl(meters, { fade, life, waits: this.rowWaits(), was: this.rootWas ??= new Map() });
  }
  // ((FIX-2Ck, REV-POLISH-2Cf's issue 3) The rows' ends as the meters draw them, {get(key)}: layout L's own (ENDS0, life.js
  // endsOf) with the lights the flow took after L that have landed by the flow's clock, by litEnds's rule (a row and the
  // folders above it no sooner than its light plus Row life). A row whose light is still on its way waits, drawn as before
  // its touch, so a folder lives by the rows under it as drawn: lifeEnds counts the lights to come too, and a folder's meter
  // by it ran down from full over more than Row life while a child's pulse travelled (polish2c "first"). Only the rows the
  // lights change kept, over ENDS0 (on his reel up to 1,074 lights kept and thousands of rows); made when a meter asks
  // (treedraw.js listMeters: one with a light still on its way under it), kept a layout and its lights until the next
  // landing.)
  // ((FIX-2Cv, REV-FIX-2Ck's Low 2) Kept by layout in a WeakMap, as litEnds's memo and the parts' are: a strong field held
  // the layout it was made for (thousands of rows on his reel) through a quiet spell with no light on its way, after
  // another space was shown, and in a pane left showing none.)
  litEndsLanded(L, ends0) {
    const F = this.flow, lit = F?.lit, rowOf = L?.rowOf, R = L?.row, at = F?.now;
    if (!ends0 || !lit?.size || !(rowOf instanceof Map) || !(R instanceof Map) || !Number.isFinite(at)) return ends0 ?? null;
    const M = this.landedFor ??= new WeakMap(), k = M.get(L);
    if (k && k.ends === ends0 && k.n === F.litN && at >= k.at && at < k.next) return k;
    const life = (Number(L.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, over = new Map();
    let next = Infinity;
    for (const [p, r] of lit) {
      if (!(r.at <= at)) { if (r.at < next) next = r.at; continue; }
      const key = rowOf.get(p);
      if (key == null) continue;
      const end = r.at + life;
      for (let q = key; q != null; q = R.get(q)?.parent ?? null) {
        const e = over.has(q) ? over.get(q) : ends0.get(q);
        if (e === undefined || !(e < end)) break;
        over.set(q, end);
      }
    }
    const rec = { ends: ends0, n: F.litN, at, next, get: q => (over.has(q) ? over.get(q) : ends0.get(q)) };
    M.set(L, rec);
    return rec;
  }
  drawCircles(_cx) {
    // ((FT, FF) In tree mode the heads are the flow's, with its ports: nothing from the boxes.)
    if (this.L?.mode === "tree") return this.flowCirclesNow(_cx);
    return div();
  }
  drawTails(_cx) {
    // ((FF) In tree mode the flow's pillars, cables, joins, ripples and sparks.)
    if (this.L?.mode === "tree") return this.flowTailsNow(_cx);
    return div();
  }
  // (FF) The flow in tree mode (flow.js, flowdraw.js). FLOW_NOW: its clock (the monitor's), so a frame's step and its
  // draw agree. A new layout: its cables and heads (L.circles), the new picture's ripples and sparks; boxes mode, none.
  flowNow() { return this.now(); }
  // ((M1) The pointing part's one alpha hook, monitor.fadeAt(kind, ref), 1 when absent: read by FT's rows ("row", key), FF's
  // cables, heads and sparks ("cable" | "proc", id; "row" for their rows) and FI's rows ("file", path; "proc", id).)
  fadeHook() { return typeof this.fadeAt === "function" ? (k, r) => this.fadeAt(k, r) : null; }
  // ((PT) The pointing part's answers (point.js Pointing): fadeAt, the level part KIND REF fades to (the tree's rows, their
  // meters and far bands, both Inspectors' rows: divs fading to it natively, point.js POINT_FADE); fadeNowAt, its level at
  // NOW, eased (the flow's paths take no opacity: they're drawn again each frame of the ease, flowNext). 1 outside tree
  // mode. flowFade: the flow's hook (a check's own fadeAt, when one is set, as it is).)
  fadeAt(kind, ref) { return this.pointing && this.L?.mode === "tree" ? this.pointing.fadeAt(kind, ref) : 1; }
  fadeNowAt(kind, ref, now) { return this.pointing && this.L?.mode === "tree" ? this.pointing.fadeNow(kind, ref, now) : 1; }
  flowFade(now) { return this.fadeAt === Monitor.prototype.fadeAt ? (k, r) => this.fadeNowAt(k, r, now) : this.fadeHook(); }
  pointEasing(now) { return Boolean(this.pointing?.easing(now)); }
  // ((PT) A hover's entry or exit (hover()), in tree mode: the part under the pointer held at once (the comet list, the
  // files list: their order kept, new rows waiting; a tree row: the tree's places kept), what it points at taken a rest
  // later (POINT_DWELL_MS: a sweep down a list lights nothing on its way), a hold let go a rest after the pointer left it
  // (holdsCheck).)
  pointHover(it, el, on, cx) {
    const H = this.holds ??= { procs: null, files: null, tree: null };
    if (this.L?.mode === "tree" && on) {
      if (el === "insp-list" && this.D?.kind === "space" && !H.procs) H.procs = listHold(this.D.procs, r => String(r.id));
      else if (el === "files-list" && !H.files) H.files = listHold(this.F?.rows ?? [], r => r.path);
      else if (el.startsWith("row:") && !H.tree && !this.L.held) H.tree = this.treeHoldNow(this.L);
      // ((M3) Back on a row while the hold's leftovers flicker: held again, the flicker off at once.)
      else if (el.startsWith("row:") && H.tree?.leftover) H.tree.leftover = null;
    } else if (!on && el.startsWith("row:")) this.treeLeft = Date.now();
    // ((FP2) Leaving eases back at once: the part pointed at no longer under the pointer, its light goes now (the rest is
    // for arriving only; the tree's grace keeps its rows' places, not the dimming), as the reference's (hover.py: nothing
    // lit while the pointer travels).)
    this.pointLeft(cx);
    if (this.L?.mode === "tree" || this.pointing?.P || H.procs || H.files || H.tree) this.pointSoon(cx);
  }
  // ((FP2) What's pointed at let go now when the pointer no longer names it (the parts that read the levels drawn again,
  // the flow stepped to now first so its ease starts here); what it names next is taken a rest later (pointSoon).)
  pointLeft(cx) {
    const pt = this.pointing;
    if (!pt?.P || samePoint(this.L?.mode === "tree" ? pointedOf(this.hovers) : null, pt.P)) return;
    const now = this.flowNow();
    if (this.flow && this.L?.mode === "tree") { this.flow.step(now); if (this.flowRowsDue(this.flow)) this.flowRowsShow(cx); }
    if (pt.set(null, this.L, this.pic, now)) this.pointShown(cx);
  }
  // ((PT) What's pointed at taken POINT_DWELL_MS after the pointer's last change (one timer at a time).)
  pointSoon(cx) {
    this.pointDue = Date.now() + POINT_DWELL_MS;
    if (this.pointWait || !cx?.timer) return;
    this.pointWait = true;
    cx.timer.after(POINT_DWELL_MS, cx => this.pointTick(cx));
  }
  pointTick(cx) {
    this.pointWait = false;
    if (this.closed) return;
    const rest = (this.pointDue ?? 0) - Date.now();
    if (rest > 1) { this.pointWait = true; cx.timer.after(rest, cx => this.pointTick(cx)); return; }
    this.pointNow(cx);
  }
  // ((PT) The pointer at rest: the holds it left let go; the deepest part under it that names something (point.js
  // pointedOf) lit with what's linked to it, the rest faded (or, nothing named, all back at 1); the parts that read the
  // levels drawn again (pointShown), the flow stepped to now first so its ease starts here.)
  pointNow(cx) {
    this.holdsCheck(cx);
    const pt = this.pointing ??= this.pointingNew(), P = this.L?.mode === "tree" ? pointedOf(this.hovers) : null;
    if (samePoint(P, pt.P)) return;
    const now = this.flowNow();
    if (this.flow && this.L?.mode === "tree") { this.flow.step(now); if (this.flowRowsDue(this.flow)) this.flowRowsShow(cx); }
    if (pt.set(P, this.L, this.pic, now)) this.pointShown(cx);
  }
  // ((FP2) The pointing part, its links by each path's life on the map now (the boxes' Health: view.js Health.since).)
  pointingNew() {
    const pt = new Pointing();
    pt.since = p => this.filters?.health?.since?.(p) ?? -Infinity;
    // ((P3) The programs' own files the files Inspector lists (filesAll): linked as the tree's alive paths are.)
    pt.own = () => this.filters?.last?.folded ?? null;
    // ((H2) The history: a history entry's links (point.js linked's H).)
    pt.hist = this.histLinks();
    return pt;
  }
  // ((PT) The parts that read the levels: the tree's rows and meters, the flow's tails and heads, both Inspectors.)
  pointShown(_cx) {
    // ((H2) A process entry pointed at: the moment column; anything else: it slides back.)
    this.momentNow(_cx);
    const part = this.mapPart, key = { key: this.pk };
    part?.world?.set_props(key);
    part?.meters?.set_props(key);
    part?.tails?.set_props(key);
    part?.circles?.set_props(key);
    this.insp?.set_props(key);
    if (this.filesPart && this.L?.mode === "tree") this.filesPart.set_props(key);
  }
  // ((PT) A new layout (refresh's map) while pointing: what's linked worked out on it (new touches light); a part named
  // gone from under the pointer (prune): taken again a rest later.)
  pointTake(cx) {
    const pt = this.pointing;
    if (!pt) return;
    pt.take(this.L?.mode === "tree" ? this.L : null, this.pic);
    // ((FP2) The part pointed at gone from under the pointer with the new layout: let go now, as a leave.)
    this.pointLeft(cx);
    const H = this.holds;
    if (!samePoint(this.L?.mode === "tree" ? pointedOf(this.hovers) : null, pt.P) || (this.L?.mode !== "tree" && (H?.procs || H?.files || H?.tree))) this.pointSoon(cx);
  }
  // ((PT) The holds let go: a list once the pointer has left it (drawn again in its order now); the tree once no row has
  // been under the pointer for TREE_GRACE_MS and it isn't over the tree's rows (the gap between two rows holds it), then
  // laid out as it is now (the rows glide to their places) when a layout came meanwhile.)
  holdsCheck(cx) {
    const H = this.holds, tree = this.L?.mode === "tree";
    if (!H) return;
    const on = el => this.hovers.some(h => h.el === el);
    if (H.procs && !(tree && on("insp-list"))) { H.procs = null; if (this.pic) this.refresh({ insp: true }, cx); }
    if (H.files && !(tree && on("files-list"))) { H.files = null; this.filesShown(cx); }
    if (!H.tree) return;
    if (tree && this.hovers.some(h => h.el.startsWith("row:"))) { if (H.tree.leftover) { H.tree.leftover = null; this.lifeHover(cx); } return; }
    const left = TREE_GRACE_MS - (Date.now() - (this.treeLeft ?? 0));
    if (tree && (left > 1 || this.inTreeBox())) { if (H.tree.leftover) { H.tree.leftover = null; this.lifeHover(cx); } this.holdSoon(cx, left > 1 ? left : TREE_GRACE_MS); return; }
    // ((M3, LF's leftovers) Rows that ran out while the pointer held the tree (they stayed, dimmed): their bulb for
    // LEFTOVER_MS first, the tree still held (nothing moves meanwhile), then let go: they go or turn gray as the rest
    // eases to the new layout.)
    if (tree && !H.tree.leftover) {
      const keys = this.leftoversOf(H.tree);
      if (keys.size) { H.tree.leftover = { until: this.now() + LEFTOVER_MS, keys }; this.lifeHover(cx); this.holdSoon(cx, LEFTOVER_MS); return; }
    } else if (tree && H.tree.leftover.until - this.now() > 1) { this.holdSoon(cx, H.tree.leftover.until - this.now()); return; }
    const used = H.tree.used;
    H.tree = null;
    // ((S2C) In stages when heavy: relaySoon.)
    if (used && this.pic) this.relaySoon(cx);
    // ((M3) One hold: the rows' life reads it (lifeHolds), so its end draws them again (their loops back on).)
    else this.lifeHover(cx);
  }
  // ((M3) The tree held from layout L (point.js treeHold) with when it began and every row's end then (life.js endsOf):
  // what ran out while it held is told by them at its release (leftoversOf).)
  treeHoldNow(L) {
    const H = treeHold(L, this.treeKey());
    H.since = this.now();
    H.ends = this.lifeFn && this.lifeFnL === L ? endsOf(L, this.lifeFn) : null;
    return H;
  }
  // ((M3) The rows of hold H that ran out while it held: shown now (the tree's layout as held) and ended between its start
  // and now by their ends then, gone from the layout now or gray there (or no layout came since: still in it, past
  // their end). Sensitive rows never.)
  leftoversOf(H) {
    const out = new Set(), ends = H?.ends, now = this.now(), L = this.L, real = this.treeReal;
    if (!(ends instanceof Map) || !Number.isFinite(H.since) || L?.mode !== "tree") return out;
    for (const r of L.rows ?? []) {
      const e = ends.get(r.key);
      if (!(e > H.since && e <= now) || r.sens) continue;
      const q = L.held ? real?.row?.get(r.key) : r;
      if (!L.held || !q || q.gray || !(q.ticks > 0)) out.add(r.key);
    }
    return out;
  }
  holdSoon(cx, ms) {
    if (this.holdWait || !cx?.timer) return;
    this.holdWait = true;
    cx.timer.after(ms, cx => { this.holdWait = false; if (!this.closed) this.holdsCheck(cx); });
  }
  // ((PT) Whether the pointer is over the tree's rows (between the first row's top and the last's bottom, the tree's left
  // and right edges), in the canvas's own place for it.)
  inTreeBox() {
    // ((L2) Tree mode: the pointer over the file list's rows, the gaps between them too (list.js overRows).)
    if (this.list?.on()) return this.list.overRows();
    const p = this.canvas?.ptr, L = this.L, v = this.canvas?.v, rows = L?.rows;
    if (!p || !L?.tree || !rows?.length || !v) return false;
    const X = v.x + p.x / v.z, Y = v.y + p.y / v.z, last = rows[rows.length - 1];
    return X >= L.tree.x && X <= L.tree.right && Y >= rows[0].y && Y <= last.y + last.h;
  }
  // ((PT) What arranged the tree: a change of it (the owner's own: the nesting, a folder opened, the group switch, Dead
  // boxes, the folder shown, another space) shows at once, the tree held from there.)
  // ((M5) And the folders opened by hand whose listing came (treeList): asked for while the pointer is on the tree,
  // they show at once, as a folder opened by hand does (its key changes). (M6: a busy folder never opens in place now:
  // R2F-b's hover list shows its rows, so T2's in-place opening is gone.))
  treeKey() {
    const sid = this.space?.id ?? null, ls = this.treeLs?.get(sid);
    const listed = ls ? [...ls].filter(([, v]) => v && v.entries).map(([k]) => k).sort() : [];
    return JSON.stringify([sid, this.nav.folder ?? null, this.treeOpen(), groupOf(shared("comet.try")), shared(DEAD) ?? null, listed]);
  }
  // ((PT) Layout REAL as the tree shows it: held still while the pointer is on it (point.js heldTree), else itself.)
  treeHeldOf(real) {
    const H = this.holds?.tree;
    if (!H || real?.mode !== "tree") return real;
    const key = this.treeKey();
    if (H.key !== key) { this.holds.tree = this.treeHoldNow(real); return real; }
    return heldTree(H, real);
  }
  // ((PT) The comet list's rows and the files Inspector's as their hold shows them (point.js holdList).)
  procsHeld(rows) { return holdList(rows, this.L?.mode === "tree" ? this.holds?.procs ?? null : null, r => String(r.id), ["depth"]); }
  filesHeld(rows) { return holdList(this.filesRedNow(rows), this.holds?.files ?? null, r => r.path); }
  // ((FIX-2Cz4, item 2; REV-FIX-2Cz's by-reading note) An alert's look ends at its end on a layout read as of now too (one drawn
  // back, one a hold drew rows dead on: BACK_LAYOUTS), as a dead row is drawn dead there: its row stays while it lives on, its
  // red goes and ⚠ drops then, as the layout after it would draw them. Under his wheel or a staged take (no layout until the
  // hold ends) an alert whose look ended while its row lived on (a details read of the file since: ls -la, the prompt's stat)
  // stayed red, cfg/ above it too, and ⚠ counted it, until the hold ended. The ends: life.js redEndsOf, by the lights known
  // now, kept for a layout and the flow's lights (a WeakMap: it holds no layout).
  redEnds(L = this.L) {
    if (L?.mode !== "tree" || !(L.alarms instanceof Set) || !L.alarms.size) return null;
    const M = this.redEndsMap ??= new WeakMap(), n = this.flow?.litN ?? 0, k = M.get(L);
    if (k && k.n === n) return k.E;
    const E = redEndsOf(L, this.litFn());
    M.set(L, { n, E });
    return E;
  }
  /** ((FIX-2Cz4, item 2) Whether one of layout L's alerts' looks ended after SINCE, by NOW (the hold's dead draw looks then). */
  redEnded(L, since, now) { const E = this.redEnds(L); if (E) for (const e of E.values()) if (e > since && e <= now) return true; return false; }
  /** ((FIX-2Cz4, item 2) The next end of one of layout L's alerts' looks after NOW (ms; Infinity: none). */
  redNext(L, now) { let at = Infinity; const E = this.redEnds(L); if (E) for (const e of E.values()) if (e > now && e < at) at = e; return at; }
  /** ((FIX-2Cz4, item 2) On layout L read as of now, the plain look at NOW of a red row whose alert's look has ended while it
   * lives on (its red gone, in its toucher's colour: tree.js lightOf's, as the next layout draws it), a function row ->
   * {color} or null (drawn as it is); null for no such row. A row red by its own alert (`sens`) is plain once each alert of
   * its path has ended; a red folder (`sensIn`) once no alert under it, or standing in it, is drawn still. A row whose life has
   * run out too keeps the look it had at its end, drawn dead (life.js lifeOf): plain if its red went before it, its red tint
   * if an alert's look lasted to its end (FIX-2Cz3's item 1). Judged by now alone, its red came back at its death in the same
   * hold (.env and cfg/ red again from 54 ms past their end, ⚠ 0). (treedraw.js listRows, listMeters.) */
  redOffAt(L, now) {
    if (L?.mode !== "tree" || !BACK_LAYOUTS.has(L) || !Number.isFinite(now)) return null;
    const E = this.redEnds(L), R = L.row, rowOf = L.rowOf, ends = this.lifeEnds();
    if (E === null || !(R instanceof Map) || !(rowOf instanceof Map) || !ends) return null;
    let off = false;
    // (OWN: the latest end of the alerts on each row; SUB: of those on it or under it, for its folders.)
    const own = new Map(), sub = new Map();
    for (const p of L.alarms) {
      const k = rowOf.get(p), e = E.get(p);
      if (k == null) continue;
      if (!(e > now)) off = true;
      const t = typeof e === "number" && !Number.isNaN(e) ? e : Infinity;
      if (!(own.get(k) >= t)) own.set(k, t);
      for (let q = k; q != null && !(sub.get(q) >= t); q = R.get(q)?.parent ?? null) sub.set(q, t);
    }
    if (!off) return null;
    const pic = this.pic, colorOf = id => { const pr = id == null ? null : picProc(pic, id); return pr ? procColor(pr) : null; };
    return r => {
      if (!r || r.gray || !(r.sens || r.sensIn)) return null;
      const M = r.sens ? own : sub, e = M.get(r.key), end = ends.get(r.key);
      if (e === undefined && r.sens) return null;
      // (Red now while one of its alerts' looks goes on; past its own end, as it was at that end.)
      const red = e !== undefined && (end <= now ? e >= end : e > now);
      return red ? null : { color: colorOf(r.by) };
    };
  }
  /** ((FIX-2Cz4, item 2) The files Inspector's ROWS on a layout read as of now: a file whose alert's look has ended (it's still
   * listed: its row lives on) without its red and its ⚠ mark, in its last toucher's colour (files.js looksOf's, hues.js
   * lastBy's rule). */
  filesRedNow(rows) {
    const L = this.L, E = BACK_LAYOUTS.has(L) ? this.redEnds(L) : null, now = this.now();
    if (E === null || !rows.some(f => f?.sens && E.get(f.path) <= now)) return rows;
    const pic = this.pic, colorOf = p => {
      let b = null;
      for (const w of picEntry(pic, p)?.who ?? []) if (Array.isArray(w) && (!b || (Number(w[3]) || 0) > (Number(b[3]) || 0))) b = w;
      const pr = b ? picProc(pic, b[0]) : null;
      return pr ? procColor(pr) : MUTED;
    };
    return rows.map(f => (f?.sens && E.get(f.path) <= now ? { ...f, sens: false, alert: false, color: colorOf(f.path) } : f));
  }
  // ((M1) Whether row KEY's light waits for its pulse: FF's ripple to it hasn't arrived yet (flow.arrives); the tree's
  // drawing shows it as before the touch until then. ROWS_WAIT: the keys drawn so, the world drawn again once they've arrived.)
  // ((FXJ) Travelling comets: a row also waits while a comet is on its way there (flow.js waits: its queued places' rows,
  // Infinity), and lights once it has got there and its ripple has arrived; drawn or not before (outside the region).)
  // ((F2) Round 2: each ripple's row until it arrives, and each row not shown yet (flow.js lightWaits).)
  // ((MOD-2C6, REV-MERGE-2C-B's Medium) And a red parent (tree.js sensIn: the project row, a folder between it and the
  // file) while every red row it leads to still waits: drawn as last drawn, so its red comes with the alert's own row, ⚠
  // and the files Inspector (redWaits). Kept apart (redWait): rowsWait is the flow's waits alone, whose ends flowRowsDue
  // looks for each frame, and one of those ending is what lets these go.)
  rowWaits() {
    const F = this.flow;
    const wait = F?.lightWaits ? F.lightWaits(F.now) : null;
    this.rowsWait = wait?.size ? wait : null;
    const red = this.redWait = wait?.size ? this.redWaits(wait) : null;
    // ((MOD-2C6b) And a folder whose new hue and meter wait for the first row under it that lights (lookWaits).)
    // ((MOD-2C6c) Not a red folder's row: lookWaits keeps those apart (lookMeter), the meters' goalOnly, their level alone held.)
    this.lookMeter = null;
    const look = this.lookWait = wait?.size ? this.lookWaits(wait) : null;
    return wait?.size ? red || look ? key => wait.has(key) || (red !== null && red.has(key)) || (look !== null && look.has(key)) : key => wait.has(key) : null;
  }
  // ((MOD-2C6) The red parents WAIT (the flow's waits) holds: above each red row with no red row under it (a live sensitive
  // row; a red folder whose file isn't a row of its own, folded), the sensIn rows up to the first that isn't, those with
  // every such row under them waiting; null for none. Worked out once a layout and flow step, only while a red row waits.)
  redWaits(wait) {
    const L = this.L, R = L?.row, F = this.flow;
    if (!(R instanceof Map) || !F) return null;
    const red = r => Boolean(r) && ((r.sens && r.live) || r.sensIn);
    let any = false;
    for (const k of wait.keys()) if (red(R.get(k))) { any = true; break; }
    if (!any) return null;
    const M = this.redFor ??= new WeakMap(), got = M.get(L);
    if (got && got.now === F.now && got.n === wait.size) return got.set;
    const under = new Set();
    for (const r of L.rows ?? []) if (r.parent != null && red(r)) under.add(r.parent);
    // ((FIX-2Cv6, item 1) A red row drawn red already while its last part's light waits (partLooks: one alert's process lit,
    // another's touch still to come; its record APART and red, for a row apart now: PART_SIGS) leads its red parents as a lit
    // one does: cfg/ turned red 208 ms after cfg/.env, with the second alert's light.) ((FIX-2Cv7, item 3) A folder drawn red so
    // for a sensitive file folded in it (sensIn: partLooks' FOLD) the same.)
    const PS = this.partSigs?.get(L) ?? null, drawnRed = k => PS !== null && PS.has(k) && this.rowsWas?.get(k)?.apart === true && (this.rowsWas.get(k).sens === true || this.rowsWas.get(k).sensIn === true);
    let held = null, lit = null;
    for (const r of L.rows ?? []) {
      if (!(r.sens && r.live) && !(r.sensIn && !under.has(r.key))) continue;
      const w = wait.has(r.key) && !drawnRed(r.key);
      for (let p = r.parent; p != null; p = R.get(p)?.parent ?? null) {
        if (!R.get(p)?.sensIn) break;
        if (w) (held ??= new Set()).add(p); else (lit ??= new Set()).add(p);
      }
    }
    if (held && lit) for (const p of lit) held.delete(p);
    const set = held?.size ? held : null;
    M.set(L, { now: F.now, n: wait.size, set });
    return set;
  }
  // ((MOD-2C6b, REV-MOD-2C6's Low 3; the lead's call, Dec 14 20:28: cable first for a folder's hue too) The folders WAIT (the
  // flow's waits) holds as last drawn while their new look waits: a folder row's hue and meter are its newest entry's
  // toucher's (tree.js lightOf: `by`), so an existing folder took a new program's hue and meter at the take, 600 ms before
  // that program's cable landed and a second before its row lit. Above each row lit by `by` itself (none under it lit by
  // the same), the rows that share its `by` (not one lit by its own touch, `self`: `/` and a space's row light as the cable
  // lands; nor, on the way up from a sensitive row, a red one (sensIn), whose red redWaits holds), those with every such row
  // under them waiting: so a folder changes with the first row under it that lights.
  // ((MOD-2C6c, REV-MOD-2C6b's issue 1) From a plain row the way goes on through a red folder: drawn RED whatever its `by`,
  // its meter is still its newest toucher's, so under a live alert a new program's meter reached cfg/ at the take, a second
  // before its row lit.)
  // ((MOD-2C6d, the 20:28 rule's meter: a folder's meter never moves for a touch before that touch's row lights) And a
  // folder's meter alone (lookMeter) on the way up from each waiting row through the folders that share its `by` (not
  // `self`), red ones too from any row, until a row on such a way under it lights after L was laid out (SEEN: the rows
  // waiting at some look since; one that waits no more lit since). A row lit before doesn't let it go: its light is in
  // the meter as drawn. So the same program touching again where its row is lit (C38: the meter at the take, 0.4 s before
  // the new row lit), after its cable's rest (a second before, before the regrown cable landed), and a second alert under
  // a red folder (eza's cfg/.secret under cat's lit .env: cfg/'s at the take) all wait for their row's light.
  // Null for none. Worked out once a layout and flow step, only while a waiting row's folder shares its `by`.)
  lookWaits(wait) {
    const L = this.L, R = L?.row, F = this.flow;
    if (!(R instanceof Map) || !F) return null;
    // (S: the way started at a sensitive row.)
    const up = (r, s) => { const p = r.parent == null ? null : R.get(r.parent); return p && p.by === r.by && !p.self && !(s && p.sensIn) ? p : null; };
    // ((MOD-2C6d) A meter's way up: red folders too, from any row.)
    const upM = r => { const p = r.parent == null ? null : R.get(r.parent); return p && p.by === r.by && !p.self ? p : null; };
    let any = false;
    for (const k of wait.keys()) { const r = R.get(k); if (r?.live && r.by != null && upM(r)) { any = true; break; } }
    if (!any) return null;
    const M = this.lookFor ??= new WeakMap(), got = M.get(L);
    if (got && got.now === F.now && got.n === wait.size) { this.lookMeter = got.meter; return got.set; }
    // (SEEN: the first look's waits (the flow's map, made for it), copied only once a row waits that it doesn't hold.)
    let seen = got?.seen ?? wait;
    if (got) for (const k of wait.keys()) if (!seen.has(k)) { if (!(seen instanceof Set)) seen = new Set(seen.keys()); seen.add(k); }
    const under = new Set();
    for (const r of L.rows ?? []) if (r.live && r.by != null && up(r, r.sens)) under.add(r.parent);
    let held = null, lit = null, sens = null, more = null;
    // ((MOD-2C6c, REV-MOD-2C6b's nit) A way up ends at a folder already in the set it would join: the rest of the way is in it
    // already (3,000 rows under shared folders walked the same ways again). A sensitive row's way stops sooner (at red
    // folders), so those go last: a plain row's way never ends at a folder only a sensitive row's way reached.)
    const walk = (r, s) => {
      const w = wait.has(r.key);
      for (let p = up(r, s); p; p = up(p, s)) { const set = w ? (held ??= new Set()) : (lit ??= new Set()); if (set.has(p.key)) break; set.add(p.key); }
    };
    for (const r of L.rows ?? []) {
      if (!r.live || r.by == null) continue;
      // ((MOD-2C6d) One under another (a folder's own touch) that waits holds its folders' meters: walked below.)
      if (under.has(r.key)) { if (wait.has(r.key)) (more ??= []).push(r); continue; }
      if (r.sens) (sens ??= []).push(r); else walk(r, false);
    }
    // ((MOD-2C6d) The meters' hold (MH): the ways up from the waiting rows, red folders too. A plain row's is the way up it has
    // walked (up without S is upM), so the folders held so far start it, each with its whole way.)
    let mh = held !== null ? new Set(held) : null, ml = null;
    if (sens !== null) for (const r of sens) walk(r, true);
    if (held && lit) for (const p of lit) held.delete(p);
    // ((MOD-2C6c) A red folder held here keeps its meter alone (lookMeter: listMeters' goalOnly, in its colour now; (MOD-2C6d)
    // by the meters' hold below, its way up there too). Its row, RED whatever its `by`, shows its red with its alert as
    // redWaits says: held as last drawn, a red folder whose alert lit while a plain row under it still waited stayed unlit
    // with ⚠ lit (merge-f1's real scene, truth2c 24's "red fresh").)
    if (held) for (const k of [...held]) if (R.get(k)?.sensIn) held.delete(k);
    // ((MOD-2C6d) Then the sensitive rows' and the ones under others that wait, and (ML) the ways up from the rows lit since
    // (SEEN, waiting no more), whose folders go; the folders held whole (their row) aside. A meter's way doesn't hang on where
    // it starts, so it ends at a folder already in its set.)
    const walkM = (r, set) => { for (let p = upM(r); p; p = upM(p)) { if (set.has(p.key)) break; set.add(p.key); } };
    if (sens !== null) for (const r of sens) if (wait.has(r.key)) walkM(r, mh ??= new Set());
    if (more !== null) for (const r of more) walkM(r, mh ??= new Set());
    if (mh !== null && seen.size > wait.size) for (const k of seen.keys()) { if (wait.has(k)) continue; const r = R.get(k); if (r?.live && r.by != null) walkM(r, ml ??= new Set()); }
    let meter = null;
    if (mh) for (const k of mh) if (!(ml !== null && ml.has(k)) && !(held !== null && held.has(k))) (meter ??= new Set()).add(k);
    const set = held?.size ? held : null;
    M.set(L, { now: F.now, n: wait.size, set, meter, seen });
    this.lookMeter = meter;
    return set;
  }
  // ((LF) The rows' life in tree mode (life.js): what one layer's render of it needs (LAYER "rows", "meters" or "files":
  // each keeps the targets it drew last, so a fall glides, a rise is at once and a dying row's div new there starts its
  // way down a render later). The rows' layer (CX given) plans the one timer from it: lifeNext.)
  lifeUi(layer, cx = null) {
    // ((POLISH-2Cd) This layer drawn after its records were marked back (drawnAgain): its first render back done. (POLISH-2Cf)
    // FIRST: this render is that one (life.js lifeOf draws a row new then as of now, too).)
    const first = this.backDue?.has(layer) === true;
    this.backDue?.delete(layer);
    const L = this.L;
    if (L?.mode !== "tree") return null;
    const T = this.filters.ticks();
    // ((BUSY-2Cb) Each row's end, once per layout (lifeEnds: by the layout's first render, or before it by warmRows).)
    this.lifeEnds(T);
    const was = (this.lifeWas ??= {})[layer] ?? new Map(), put = new Map();
    this.lifeWas[layer] = put;
    const held = this.lifeHolds();
    let soon = false;
    // ((POLISH-2Ce, REV-POLISH-2Cc's issue 1) A layout drawn on a first frame back, still the one drawn (BACK_LAYOUTS): its rows'
    // levels read as of now, its age (a share of Row life) taken off each (life.js rowLevel's AGED).)
    const aged = BACK_LAYOUTS.has(L) && Number.isFinite(L.now) ? Math.max(0, this.now() - L.now) / ((Number(L.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000) : 0;
    // ((ALERT-2Cc) LIT: the lights' rule, for when an alert's look ends (life.js nextLife's redNextOf).)
    // ((POLISH-2Cg, item 7) ENDS0: the layout's own ends, before the lights the flow took since (life.js lifeOf's `lit`).)
    const ends0 = this.lifeFn ? endsOf(L, this.lifeFn) : null;
    // ((FIX-2Cw5, item 1) TINTS: the folders' newest lights the flow took after the layout (litTints: life.js overOf); LNOW: the
    // layout's clock (lifeOf: a row lit after it as a layout made when that light came).)
    const u = { now: this.now(), lnow: Number(L.now), ends: ends0 ? this.litEnds(L, ends0) : null, ends0, tints: this.litTints(L), flicker: flickerMs(T.tick_s), dead: deadOf(shared(DEAD)), lit: this.litFn(),
      holds: layer === "files" ? held.tree || held.files : held.tree, was, put, after: this.lifeAfter ?? -Infinity, left: this.leftAt(), aged, life: (Number(L.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, first,
      later: () => { if (!soon && cx) { soon = true; this.lifeTimer(cx, LATER_MS, false); } },
      // ((FP2) A dying row's next loop joins at its window's middle: the rows drawn again then (the one life timer).)
      soon: ms => { if (cx && ms > 0) this.lifeTimer(cx, ms, false); } };
    // ((FIX-2Cz4, item 2) RED_OFF: on a layout read as of now, a red row whose alert's look has ended while it lives on drawn
    // plain (redOffAt), its meter too (treedraw.js listRows, listMeters).)
    u.redOff = this.redOffAt(L, u.now);
    if (layer === "rows") { this.lifeHeldDrawn = held.tree; this.lifeU = u; if (cx) this.lifeNext(cx, u); }
    if (layer === "files") {
      this.lifeFilesHeld = held.files;
      // ((POLISH-2Cf, REV-POLISH-2Cd's issue 1) A files row whose tree row's light waits drawn as before too, as the tree's rows
      // and meters are (treedraw.js: rowWaits): by the flow's waits as filesFollow holds those rows (once it has taken this
      // layout). It took its layout's level at the take, a second before its tree row lit (+0.13 over its life as before its
      // touch), and on a first frame back its light's, still on its way (+0.09).)
      const F = this.flow, W = F && F.took === L && !F.first && typeof F.lightWaits === "function" ? F.lightWaits(F.now) : null;
      if (W?.size) u.waits = key => W.has(key);
    }
    return u;
  }
  // ((BUSY-2Cb) Each row's end (life.js endsOf, with the lights the flow took: litEnds) for the layout now, worked out once a
  // layout, Health and tick speed: by the layout's first render, or before it by warmRows in the turn that made the layout.
  // T: the ticks, when the caller has them.)
  lifeEnds(T = this.filters.ticks()) {
    const L = this.L;
    if (L?.mode !== "tree") return null;
    const H = this.filters.health;
    // (Each row's end, once per layout: its paths' ends by the Health's clock, comet.ticks' speed.)
    if (this.lifeFnL !== L || this.lifeTick !== T.tick_s || this.lifeH !== H) {
      this.lifeFnL = L; this.lifeTick = T.tick_s; this.lifeH = H;
      // (A drawn comet keeps the box it's on whatever its ticks (view.js visibleSet's ON): such a path never ends here, nor
      // do the folders holding it. ((ALERT-2C) An alert's box ends on its ticks as any other's: no longer held while unseen.)
      const tick = T.tick_s, V = this.filters.last, on = new Set();
      if (V?.procs instanceof Set) for (const pr of this.pic?.procs ?? []) if ((V.procs.has(pr.id) || V.dim?.has?.(pr.id)) && typeof pr.at === "string") on.add(pr.at);
      this.lifeFn = H && typeof H.endsAt === "function" ? p => (on.has(p) ? Infinity : H.endsAt(p, tick)) : null;
    }
    const fn = this.lifeFn;
    return fn ? this.litEnds(L, endsOf(L, fn)) : null;
  }
  // ((MOD-2C6, the lead's call, Dec 14 18:55) Layout L's rows' ENDS with the lights the flow took after L was laid out
  // (flow.js lit): a live path's row, and the folders above it, no sooner than its light plus Row life, so the death's
  // layout and the dying bulb wait for it (that layout then lays the row out from its light). Kept a layout and lights.)
  litEnds(L, ends) {
    const F = this.flow, lit = F?.lit, rowOf = L?.rowOf, R = L?.row;
    if (!ends || !lit?.size || !(rowOf instanceof Map) || !(R instanceof Map)) return ends;
    const M = this.litEndsFor ??= new WeakMap(), k = M.get(L);
    if (k && k.ends === ends && k.n === F.litN) return k.out;
    const life = (Number(L.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000;
    let out = null;
    for (const [p, r] of lit) {
      const key = rowOf.get(p);
      if (key == null) continue;
      const end = r.at + life;
      for (let q = key; q != null; q = R.get(q)?.parent ?? null) {
        const e = (out ?? ends).get(q);
        if (e === undefined || !(e < end)) break;
        (out ??= new Map(ends)).set(q, end);
      }
    }
    M.set(L, { ends, n: F.litN, out: out ?? ends });
    return out ?? ends;
  }
  // ((FIX-2Cw5, item 1; REV-FIX-2Cw4's Low; the rule: no meter, mark or folder in a process's colour that isn't the toucher of
  // that row's newest light) Layout L's folder rows whose newest light came after L was laid out: a light the flow took since
  // (flow.js lit), later than the one the row's colour comes from (tree.js bt: its best touch's, as L read it). A light at the
  // take (flow.js AT_ONCE) comes after the layout that coloured the rows above its file, so until the next layout the space
  // row's meter, and a folder's colour, showed the process that touched before (inv2d 2a: the space row's meter in rg's colour
  // while kiro's read was its newest light, 34-44 of 89 frames). Key -> [{at, p, key, by, color, did, lib}], the latest first
  // (between two at once the first path by name, as tree.js beats), one a light time: each light (its row's own light rule:
  // flow.js litRowOf through L's lens, past L's floor), its path and own row, its entry's last toucher and that one's colour (as
  // tree.js colours a row), the entry's own kind and whether it's a library's or a device's own folder entry. The walk goes on
  // past a still bar's row (the space's: its end is Infinity, where litEnds stops) to the root, as tree.js's best does. A row
  // draws the latest one come by then (life.js overOf, treedraw.js tintOf). Kept a layout and lights, as litEnds: worked out
  // in the turn that made the layout (warmRows), its renders reading it.)
  // ((FIX-2Cw6, item 1; REV-FIX-2Cw5's Low: a folder coloured by a light still on its way) And a folder whose colour's own light
  // (tree.js bp's, its best touch's) is still to come now: its ripple in flight when L was laid out (bt later than L's clock),
  // or the take after L re-lit it (L read a new touch at its touch, the take lit it at its ripple's arrival). Its list then holds
  // the newest light come under it as the flow lights things now (tree.js comeUnder: among the entries the flow lights as L read
  // them; one the take re-lit is the flow's, below), and the flow's lights later than that one, so it draws the newest light that
  // has come until its own comes (its DUE, kept on the list: life.js overOf). Before, the lights it took were only those later
  // than bt: inv2d 2g's space row in cc's colour for 350 ms while kiro's read lit at the take was its newest light (cc's place 900
  // ms on), and a folder of his reel in a process's colour while another's newer light had come and the first one's new touch
  // was on its way (78 of 622 stale meter- and frame-frames; the other 544 the first kind).
  litTints(L) {
    const F = this.flow, lit = F?.lit, rowOf = L?.rowOf, R = L?.row;
    if (!lit?.size || !(rowOf instanceof Map) || !(R instanceof Map) || F.took !== L) return null;
    const M = this.litTintsFor ??= new WeakMap(), k = M.get(L);
    if (k && k.n === F.litN) return k.out;
    const pic = this.pic, lens = L.lens ?? null, floor = floorFor(L.floor, Number(L.now)), now = this.now();
    // (A before B: the later light, or the first path by name of two at once.)
    const over = (a, b) => a.at > b.at || (a.at === b.at && a.p < b.p);
    // (Path P's entry as L's lens sees it, its newest touch and its row's light as the flow lights it now: flow.js litRowOf.)
    const seen = p => { const e0 = picEntry(pic, p), e = lens && e0 ? lensEntry(e0, lens) : e0, t0 = Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null; return !e || t0 === null || !(e.did || e.gone) ? null : { e, t0, at: F.litRowOf(p, e, t0, floor) }; };
    // (Light AT of path P's entry E (on row KEY) drawn: its last toucher and that one's colour (as tree.js colours a row), the
    // entry's own kind, and whether it's a library's or a device's own folder entry (LIB: its own row half bright).)
    const tintOf = (p, e, at, key) => {
      let w = null;
      for (const v of e.who ?? []) if (Array.isArray(v) && (!w || (Number(v[3]) || 0) > (Number(w[3]) || 0))) w = v;
      const pr = w ? picProc(pic, String(w[0])) : null;
      return pr ? { at, p, key, by: pr.id, color: procColor(pr), did: ownKind(e), lib: Boolean(e.folder) && (e.library === true || e.device === true) } : null;
    };
    // ((FIX-2Cw7, item 1; REV-FIX-2Cw6's Low; the lead's reading: a folder may take a light's colour once that light's drawn ripple
    // has reached it, never before, and a touch that no ripple carried and whose row still waits has no light yet) HELD(e, key, at):
    // light AT of entry E on row KEY, or later: while the row waits and E's toucher (its last, as tintOf takes it) has a part still
    // to come there standing for its touch (flow.js partsOf, partLit: its ripple on its way or one carrying it, a light or a wait it
    // holds; main.js litMerge's rule, the chips' and the files Inspector's), E lights with that part. A part of a later batch (its
    // t0 after the touch) doesn't hold it: that touch lit already; nor a light or a wait (no batch) a touch drawn already (a light
    // kept for it, or older than REST_MS): his reel's folder re-took an 11 s old read. Before, a folder above a busy fold held for
    // another process's look took the colour of a read in the fold that no ripple carried (litOf: its touch, so comeUnder took it as
    // come, or the light AHEAD kept at its cable's landing), lit with the fold 461-676 ms on: his reel drawn every 16 ms, 20 meter-
    // and frame-items in 10 frames on 3 folders, 5 of them as on 66c621c0 (inv2d 2k, busy2c 5).)
    // (TH: each touch held so (path -> {t: its toucher's touch, at: when it lit}), kept from computation to computation: a light
    // that has reached its folders stays at that time, never back at its touch's (a layout after its part came reads it there),
    // till its entry is touched again, or the take after makes another plan (no part holds it now, before that time), or its
    // Row life is long over.)
    // ((FIX-2Cw7, item 2; REV-FIX-2Cw6's Low: litTints at the engine's cap) LAST(key): the last part still to come on row KEY (a
    // wait, a light, a ripple's last part: flow.js lightWaits's, by the row's own maps and the few ripples, not a map of every
    // waiting row made each time: the cap's 3,999 rows waiting for their cable's landing).)
    let RL = null;
    const last = key => {
      if (RL === null) { RL = new Map(); for (const r of F.ripples) { if (r.mid) continue; const a = lastOf(r); if (a > now && !(RL.get(r.key) >= a)) RL.set(r.key, a); } }
      const a = F.waiting.get(key), b = F.lights.get(key), c = RL.get(key);
      let t = a > now ? a : -Infinity;
      if (b > now && b > t) t = b;
      return c > t ? c : t;
    };
    const TH = this.tintHeld ??= new Map(), PO = new Map(), held = (e, key, at) => {
      const h = TH.size ? TH.get(e?.path) : undefined;
      if (h === undefined && !(last(key) > at)) return at;
      let w = null;
      for (const v of e?.who ?? []) if (Array.isArray(v) && (!w || (Number(v[3]) || 0) > (Number(w[3]) || 0))) w = v;
      if (!w) return at;
      const t = Number(w[3]) || 0;
      if (last(key) > at) {
        const id = String(w[0]);
        let m = PO.get(key), P;
        if (m === undefined) PO.set(key, m = new Map());
        if ((P = m.get(id)) === undefined) m.set(id, P = F.partsOf(key, id, now));
        // (litMerge's partLit, but a light or a wait the toucher holds there (no batch: its every touch) holds only a touch no
        // light kept stands for and new by its rest (REST_MS, as the take takes touches new): one drawn already isn't held again.)
        let x = null;
        if (P !== null) { const fresh = !F.litHas(e.path, t) && now - t <= REST_MS; for (const q of P) { if (q.t0 === undefined ? !fresh : q.t0 > t) continue; if (!(x >= q.at)) x = q.at; } }
        if (x !== null && x > at) { TH.set(e.path, { t, at: x }); return x; }
      }
      if (h !== undefined) { if (h.t !== t || h.at > now) TH.delete(e.path); else if (h.at > at) return h.at; }
      return at;
    };
    // (DUE: each folder row whose colour's light is still to come, that light's time; BASE: the newest light come under it, its
    // lights' floor (REF) below.)
    let due = null, base = null;
    // ((FIX-2Cw7, item 2) BPS: the paths folder rows' colours come from (bp), once a layout: the cap's 3,999 lights in flight
    // walked up from their rows before.)
    const BK = this.tintBps ??= new WeakMap();
    let BPS = BK.get(L);
    if (BPS === undefined) { BPS = new Set(); for (const r of L.rows ?? []) if (r.kind === "dir" && typeof r.bp === "string") BPS.add(r.bp); BK.set(L, BPS); }
    for (const [p, x] of lit) {
      if (!(x.at > now) || !BPS.has(p)) continue;
      const k0 = rowOf.get(p);
      if (k0 === undefined) continue;
      let at = null;
      for (let q = k0; q != null; q = R.get(q)?.parent ?? null) {
        const r = R.get(q);
        if (!r || r.bp !== p) break;
        if (r.kind !== "dir" || r.self || r.by == null) continue;
        if (at === null) { const c = seen(p); at = c ? held(c.e, k0, c.at) : x.at; }
        if (!(at > now)) break;
        (due ??= new Map()).set(q, at);
      }
    }
    if (due !== null) {
      // (An entry the flow lights as L read it: no light kept for it but its touch, or the one L took (none on its way since).)
      // ((FIX-2Cw7, item 1) Nor one whose row waits with its toucher's part still to come there (HELD): it lights with that part,
      // and goes on the lists below then (TH).)
      const same = x => { const p = x.e.path, l = lit.get(p); if (l !== undefined && l.at > now) return false; const k = rowOf.get(p); if (k !== undefined && held(x.e, k, x.t) > x.t) return false; if (l === undefined && !F.litOld.has(p)) return true; const t0 = Number.isFinite(x.e.last) ? x.e.last : typeof x.e.gone === "number" ? x.e.gone : null; return t0 !== null && F.litRowOf(p, x.e, t0, floor) === x.t; };
      const memo = new Map();
      for (const q of due.keys()) { const c = comeUnder(L, q, same, now, memo), tn = c ? tintOf(c.e.path, c.e, c.t, rowOf.get(c.e.path) ?? q) : null; (base ??= new Map()).set(q, tn); }
    }
    // (AFTER: whether light AT of path P beats row R's floor, its base for one waiting, else its colour's own light (bt, its path
    // bp): the later light, or the first path by name of two at once, as tree.js beats has it. ((FIX-2Cw6, item 4) A light at the
    // same moment as the row's own was left out whatever its path: inv2d 2h's mix/ in dd's colour for 500 ms while rg's read, lit
    // at the take at the moment dd's ripple arrived, was its newest light by name.)
    const after = (r, at, p) => { const b = base !== null && base.has(r.key) ? base.get(r.key) : undefined, ra = b === undefined ? r.bt : b?.at ?? -Infinity, rp = b === undefined ? r.bp : b?.p ?? null; return at > ra || (at === ra && typeof rp === "string" && p < rp); };
    let out = null;
    const listOf = q => { let l = (out ??= new Map()).get(q); if (!l) { out.set(q, l = []); if (due !== null && due.has(q)) l.due = due.get(q); } return l; };
    // (PUT: light AT of path P (its entry as seen: C) on the lists of its row KEY and the folders above it it beats.)
    const put = (p, key, r0, c, at, fly) => {
      if (!(at > floor) || (!after(r0, at, p) && !fly)) return;
      let tn = null;
      const k0 = { at, p };
      for (let q = key; q != null; q = R.get(q)?.parent ?? null) {
        const r = R.get(q);
        if (!r) break;
        if (r.kind !== "dir") continue;
        if (!after(r, at, p)) break;
        const come = at <= now, l = listOf(q);
        // (Its place: the first that doesn't beat it, by halves.)
        let lo = 0, hi = l.length;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (over(l[mid], k0)) lo = mid + 1; else hi = mid; }
        // (Never the row's latest come, now or later: one at its time that beats it (the first path by name), or one come already
        // that beats it when it's come too. It's the same at every row above it reaches, so the walk ends.)
        const b = lo > 0 ? l[lo - 1] : null;
        if (b !== null && (b.at === at || (come && b.at <= now))) break;
        if (tn === null && (tn = tintOf(p, c.e, at, key)) === null) break;
        // (Those it makes never the latest come let go: one at its time, and, come, those come already: one a row at most, so
        // a row's list holds one light a time (the ripples in flight, the cables landing, now): no growing with the paths.)
        if (come) { let j = lo; while (j < l.length && l[j].at > now) j++; l.length = j; }
        if (lo < l.length && l[lo].at === at) l.splice(lo, 1);
        l.splice(lo, 0, tn);
      }
    };
    const grp = new Map();
    let putP = null;
    for (const [p, x] of lit) {
      const key = rowOf.get(p), r0 = key === undefined ? undefined : R.get(key);
      // (A light the layout read is no later than its row's: most of them stop here.) ((FIX-2Cw6, item 1) Not one still in flight
      // while a folder waits for its colour's light: the layout read it, so it's under that folder's bt, and it comes before:
      // truth2c 24's burst, eza's b1.txt lit 80 ms before b3.txt, cfg/'s colour, drawn by less's older light meanwhile.)
      const fly = due !== null && x.at > now;
      if (r0 === undefined || (!after(r0, x.at, p) && !fly)) continue;
      // ((FIX-2Cw7, item 2; REV-FIX-2Cw6's Low: litTints at the engine's cap) One in flight on a row at the moment of one before it
      // by name there (GRP: a process's cable landing, one ripple's parts) lights when that one does, held or not, so it beats
      // nothing that one doesn't: let go before its entry is looked up (seen), unless an older touch's light is kept for it, it
      // has a held touch's (TH) or a narrowed view's kinds may see it otherwise. The cap's 3,999 reads lit as their cable lands
      // went through seen(), HELD and the walk, each, in every computation.)
      const g = fly && lens === null && !F.litOld.has(p) ? grp.get(key) : undefined;
      if (g !== undefined && g.at === x.at && g.p < p && !TH.has(p)) continue;
      const c = seen(p);
      if (c === null) continue;
      // ((FIX-2Cw7, item 1) Its light with its row's while that row waits for its toucher's part (HELD): the light AHEAD kept at its
      // cable's landing, one its own ripple brought while a later part of its process holds the row.)
      put(p, key, r0, c, held(c.e, key, c.at), fly);
      if (fly && lens === null && !F.litOld.has(p) && (g === undefined || g.at !== x.at || p < g.p)) grp.set(key, { at: x.at, p });
      (putP ??= new Set()).add(p);
    }
    // ((FIX-2Cw7, item 1) And each touch held now or lit so (TH), at its light: from then the folders above it take it (a read with
    // no light kept is in no list above, nor one whose kept light, an older touch's, the first filter above let go).)
    if (TH.size) {
      const life = (Number(L.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000;
      for (const [p, h] of TH) {
        if (h.at + life < now) { TH.delete(p); continue; }
        if (putP !== null && putP.has(p)) continue;
        const key = rowOf.get(p), r0 = key === undefined ? undefined : R.get(key), c = r0 === undefined ? null : seen(p);
        if (c === null) { TH.delete(p); continue; }
        const at = held(c.e, key, c.at);
        if (at > c.at) put(p, key, r0, c, at, at > now);
      }
    }
    // (Each row waiting for its colour's light: the newest light come under it last, unless one come later is on its list.)
    if (base !== null) for (const [q, tn] of base) {
      const l = listOf(q);
      if (tn !== null && !l.some(x => x.at <= now)) l.push(tn);
    }
    M.set(L, { n: F.litN, out });
    return out;
  }
  // ((LF, the lead's 10-minute CPU run on the PC, Dec 11: after the last picture nothing changed on screen from +9 s to
  // +32 s while the boxes' 30 s fade by age kept the warm loop laying out and drawing each second) In tree mode a row's
  // brightness is its ticks' (life.js), not its age's: the map is laid out again each second only while something on it
  // can change: a drawn row still living on its ticks (dimming, its meter gliding; dying), a box held at 0 ticks let go
  // (H2). ((R2F-c) No more for an ended process within its KEEP (6 s, the old dim cable's) or a touch within its cable's
  // rest: a cable that ends or rests fades out and goes by the flow's own frames (flow.js), so neither costs a layout.)
  lifeWarm(_now, _pic) {
    if (this.filters.last?.decaying && (this.L?.rows ?? []).some(r => lives(r) && r.ticks > 0)) return true;
    return this.filters.letGo(this.pointed());
  }
  // ((LF) Whether the pointer holds the tree's rows (on a row) and the files Inspector's (on its list): no flicker there
  // meanwhile, the rows stay, dimmed (contract: the dying flicker, "none while held"; the holds themselves are the
  // pointing part's). (M3) One hold: the pointing part's own (PT's holds.tree and holds.files: from the pointer on a row
  // or the list until it lets go), the tree's not while its leftovers flicker (leftAt).)
  lifeHolds() {
    const H = this.L?.mode === "tree" ? this.holds : null;
    return { tree: Boolean(H?.tree && !H.tree.leftover), files: Boolean(H?.files) };
  }
  // ((M3) The leftovers' end (lifeOf's U.left): key -> when its bulb ends, while the hold's leftovers flicker.)
  leftAt() {
    const o = this.L?.mode === "tree" ? this.holds?.tree?.leftover : null;
    return o ? key => (o.keys.has(key) ? o.until : undefined) : null;
  }
  // ((LF) A hold begun or ended: the rows drawn again (their loops off or on), the files Inspector's too.)
  lifeHover(cx) {
    if (this.L?.mode !== "tree" || this.lifeHeldDrawn === undefined) return;
    const held = this.lifeHolds();
    if (held.tree !== this.lifeHeldDrawn) this.canvas.redraw({ world: true }, cx);
    if (this.filesPart && (held.tree || held.files) !== (this.lifeFilesHeld || this.lifeHeldDrawn)) this.filesRedraw();
  }
  // ((LF) The one life timer: at the next row's dying window (its rows, meters and files rows drawn again: the bulb starts)
  // or its end (laid out again: it goes, or turns gray, the rows below closing up on their springs), and LATER_MS after a
  // render that drew a dying row's div for the first time; none when nothing dies, off screen or outside tree mode. A
  // timer due sooner than one already waiting replaces it (the older does nothing when it fires).)
  lifeNext(cx, u = this.lifeU) {
    if (!cx?.timer || this.closed || !this.pic || this.L?.mode !== "tree" || this.offScreen() || !u) return;
    // ((S2C) Not while a staged job goes on (a picture's, a relayout's): a render between two of its stages draws the layout
    // before, whose rows' ends it is laying out now, so a death found there is that job's own (it would lay the map out
    // again for nothing); its commit's render looks again, from the new layout.)
    if (this.stagingNow()) return;
    let ev = nextLife(this.L, u);
    // ((FIX-2Cs, item 4) Or a part's end while its row lives on: a layout then, as at a death (partNext), when the rows'
    // ends are timed at all (nextLife's own rule: none while the ticks are stopped, lf's last section).)
    const pn = u.flicker > 0 && u.ends ? this.partNext(this.L) : null;
    if (pn !== null && pn > u.now && (!ev || pn <= ev.at)) ev = { at: pn, death: true };
    // (A death's layout a little after the end, so the row's last tick has gone by then.) ((SHOW-M6, SHOW-M3's next step 2)
    // Deaths within a frame batched into one layout: a death's layout no sooner than DEATH_EVERY_MS after the last one
    // began, so with Settings › Show › Busy folders open's ~290 deaths a second each layout takes every row that died
    // in the frame before (a row goes at most that much later), not one or two of them.)
    if (ev) this.lifeTimer(cx, ev.death ? Math.max(ev.at - u.now + LIFE_PAST, (this.deathAt ?? -Infinity) + DEATH_EVERY_MS - Date.now()) : ev.at - u.now, ev.death);
  }
  /** ((FIX-2Cs, item 4; the lead's rule, Dec 17: each part of a row lives its own Row life from its own light, the row as long
   * as its longest part) The first end after layout L's clock of a part of a live file row that dies while its row lives on
   * (each kind's newest touch, its own light: flow.js litOf, through L's lens), or null: a layout then (lifeNext, as at a
   * death), so its icon (list.js kindsOf), its kind in the files Inspector (filesParts) and the chip counting it (LiveCounts:
   * the counts taken again with the layout) go together. Once a layout; a file with one kind skipped at once. */
  partNext(L) {
    if (L?.mode !== "tree" || !Array.isArray(L.rows) || !this.pic) return null;
    // ((FIX-2Cw, item 1) And a waiting row's record's part (waitPartNext), worked out each time: the waits move within a layout.)
    const w = this.waitPartNext(L), k0 = this.livePartNext(L);
    return w !== null && !(k0 !== null && k0 <= w) ? w : k0;
  }
  // ((FIX-2Cw, item 1b) Its lights read over partCands' rows alone, the rows with two kinds or more: the scan of every row of
  // the layout (6,221 on his reel at cut 2's moment with Busy folders open, 42 passing the scan's first test, 8 with two kinds)
  // was ~0.9-2.4 ms of the WorldPart's first render back in node (FIX-2Cu's probe), and is made by warmRows now, outside the
  // renders. The same answer, from the same lights at the same call.)
  livePartNext(L) {
    const M = this.partNextFor ??= new WeakMap(), k = M.get(L);
    if (k !== undefined) return k;
    const C = this.partCands(L), lit = this.litFn(), now = Number(L.now), floor = floorFor(L.floor, now), life = lifeMs(L);
    let at = Infinity;
    for (let i = 0; i < C.length; i += 5) {
      const p = C[i];
      let end = -Infinity, first = Infinity;
      // ((FIX-2Cw, item 2) The floor by each part's light.)
      for (let j = i + 1; j < i + 5; j++) { const t = C[j]; if (!(t > -Infinity)) continue; const l = lit(p, t); if (!(l > floor)) continue; const x = l + life; if (x > end) end = x; if (x > now && x < first) first = x; }
      if (first < end && first < at) at = first;
    }
    const out = at < Infinity ? at : null;
    M.set(L, out);
    return out;
  }
  /** ((FIX-2Cw, item 1b) Layout L's live file rows whose entry in the picture (through L's lens: lens.js lensEntry) has two
   * kinds or more with a time (lens.js kindTimesOf), flat [path, its four kinds' times, ...]: the only rows whose part can end
   * before the row does (livePartNext; a row of one kind ends with it). Kept a layout and a picture, made outside the renders
   * by warmRows (BUSY-2Cb's way for the rows' ends), else by the first livePartNext. No lights: those are read when asked. */
  partCands(L) {
    const M = this.partCandsFor ??= new WeakMap(), k = M.get(L);
    if (k !== undefined && k.pic === this.pic) return k.list;
    const lens = L.lens ?? null, KT = [0, 0, 0, 0], list = [];
    for (const r of L.rows) {
      if (r.kind !== "file" || !r.live || !Array.isArray(r.members)) continue;
      const p = r.members[0], e0 = picEntry(this.pic, p), who = e0?.who;
      if (!Array.isArray(who) || (who.length < 2 && typeof e0.gone !== "number" && !(who[0]?.[4] !== null && typeof who[0]?.[4] === "object" && Object.keys(who[0][4]).length > 1))) continue;
      const e = lens && e0 ? lensEntry(e0, lens) : e0;
      if (!e) continue;
      kindTimesOf(e, KT);
      if ((KT[0] > -Infinity) + (KT[1] > -Infinity) + (KT[2] > -Infinity) + (KT[3] > -Infinity) > 1) list.push(p, KT[0], KT[1], KT[2], KT[3]);
    }
    M.set(L, { pic: this.pic, list });
    return list;
  }
  /** ((FIX-2Cw, item 1; REV-FIX-2Cs's Medium; the lead's call, Dec 17: nothing holds a dead part) The first end after layout
   * L's clock of a part a waiting file row is drawn with (its last-drawn record's parts: treedraw.js livingWas leaves the dead
   * ones out), or null: a layout then, so the part leaves the tree's row, the chips and the files Inspector together while a
   * re-touch's ripple is on its way (scene 401r: ssh's read again 240 ms before the first read's end, its eye kept 220 ms past
   * it, 👁 and the list with it, as nothing was laid out or counted again before the new read lit). */
  waitPartNext(L) {
    const F = this.flow, W = F?.lightWaits ? F.lightWaits(F.now) : null, was = this.rowsWas;
    if (!W?.size || !was?.size) return null;
    const lit = this.litFn(), now = Number(L.now), floor = floorFor(L.floor, now), life = lifeMs(L);
    let at = Infinity;
    for (const [key, until] of W) {
      const r = L.row?.get?.(key), rec = r?.kind === "file" && Array.isArray(r.members) ? was.get(key) : undefined;
      // ((MERGE-SU: FIX-2Cz5's report, step 8) A red record's parts too, once its alert's look is over (AE: its end, main.js
      // redEnds): until then the row is its alert's; after it, a part of it ending inside the wait is timed as any other's.)
      if (!rec || rec.gone) continue;
      const ae = rec.sens ? this.redEnds(L)?.get(r.members[0]) ?? -Infinity : -Infinity;
      // ((FIX-2Cw, item 1's follow-up; s2a's staged commit) Only a part that ends before the row's light comes (UNTIL): one
      // ending after it is the lit row's own (livePartNext), or gone with the new touch; timed here it laid the map out again
      // at a part's end from the layout before, with nothing to change.)
      for (const x of partsOf(rec)) { if (!Number.isFinite(x.t)) continue; const l = lit(r.members[0], x.t); if (!(l > floor)) continue; const e = l + life; if (e > now && e < at && e < until && e > ae) at = e; }
    }
    return at < Infinity ? at : null;
  }
  /** ((FIX-2Cs, item 4) Files rows ROWS each with only its kinds whose parts live at layout L's clock (list.js partAlive), its
   * name in the colour of its newest part still alive: a read 3 s before a write leaves the row 10 s after the read's light
   * as its eye leaves the tree's row; the same row kept while the layout and the row are. ((FIX-2Cw, item 1; REV-FIX-2Cs's
   * Medium) A row filesFollow listed from the merge's entry while its tree row waits (FILES_FROM: that entry) judged by that
   * entry's touches, as the chips count it, not by the picture's newest touch of each kind: that one, a re-touch still to
   * light, lies ahead and kept alive a read whose life had ended (scene 401p: 3 frames after 👁 dropped it); none of its
   * kinds alive, not listed.) */
  filesParts(rows) {
    const L = this.L;
    if (L?.mode !== "tree" || !Array.isArray(rows) || !this.pic) return rows;
    const M = this.filesPartsFor ??= new WeakMap(), lit = this.litFn(), lens = L.lens ?? null, FR = this.filesFrom ?? null;
    // (Kept a layout: its rows' answers held by nothing once the layout's let go; each with the entry it was judged by.)
    let R = M.get(L);
    if (R === undefined) M.set(L, R = new WeakMap());
    let out = null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], fe = FR !== null && r ? FR.get(r) : undefined;
      if (!r || !Array.isArray(r.kinds) || (r.kinds.length < 2 && fe === undefined) || r.alert) { if (out) out.push(r); continue; }
      const e0 = fe !== undefined ? fe : picEntry(this.pic, r.path), x = R.get(r);
      let d;
      if (x !== undefined && x.e0 === e0) d = x.d;
      else {
        d = r;
        const e = lens && e0 ? lensEntry(e0, lens) : e0, by = {};
        if (e) {
          for (const w of Array.isArray(e.who) ? e.who : []) kindsDone(w, (q, t) => { if (!by[q] || t >= by[q].t) by[q] = { id: String(w[0]), t }; });
          if (typeof e.gone === "number" && !(by.gone?.t >= e.gone)) by.gone = { id: by.gone?.id ?? null, t: e.gone };
          const live = partAlive(L, lit, r.path), ks = r.kinds.filter(x => !by[x.k] || live(by[x.k].t));
          if (!ks.length && fe !== undefined) d = null;
          else if (ks.length && ks.length < r.kinds.length) {
            let top = null;
            for (const x of ks) { const b = by[x.k]; if (b && (!top || b.t > top.t)) top = b; }
            const pr = top?.id ? picProc(this.pic, top.id) : null;
            d = { ...r, kinds: ks, color: r.sens ? r.color : pr ? procColor(pr) : r.color };
          }
        }
        R.set(r, { e0, d });
      }
      if (d !== r) out ??= rows.slice(0, i);
      if (out && d) out.push(d);
    }
    return out ?? rows;
  }
  // ((POLISH-2Cg, item 4) Whether the layout drawn is one drawn on a first frame back (BACK_LAYOUTS) with a row whose life has
  // run out by now (its end, the lights taken: lifeEnds), which it draws dead until its death's layout or the next take.)
  // ((FIX-2Co2, item 5) SINCE: a row whose life ran out after that time only.) ((FIX-2Cz, item 1) ANY: on any tree layout.)
  // ((FIX-2Cz3, item 1; REV-FIX-2Cz's issue 1) A red row's own end too, as nextLife counts it (it goes at its life): a red file
  // right under the space row has no folder whose end would start the dead draw for it.)
  deadOnBack(since = -Infinity, any = false) {
    const L = this.L;
    if (L?.mode !== "tree" || !(any || BACK_LAYOUTS.has(L))) return false;
    const ends = this.lifeEnds(), now = this.now();
    if (!ends) return false;
    for (const r of L.rows ?? []) if ((lives(r) || (r.sens && r.ticks != null && !r.gray)) && r.ticks > 0) { const e = ends.get(r.key); if (e <= now && e > since) return true; }
    // ((FIX-2Cz4, item 2) Or an alert's look whose end came then (its row living on or not): drawn plain from there (redOffAt).)
    if (this.redEnded(L, since, now)) return true;
    return false;
  }
  // ((FIX-2Co2, item 5) The time to the next end of a row living on its ticks on the layout drawn (ms; Infinity: none).)
  // ((FIX-2Cz3, item 1) A red row's too.)
  endNext() {
    const L = this.L, ends = L?.mode === "tree" ? this.lifeEnds() : null, now = this.now();
    let next = Infinity;
    // ((FIX-2Cz4, item 2) And an alert's look's end: the hold looks then.)
    if (L?.mode === "tree") next = this.redNext(L, now);
    if (ends) for (const r of L.rows ?? []) if ((lives(r) || (r.sens && r.ticks != null && !r.gray)) && r.ticks > 0) { const e = ends.get(r.key); if (e > now && e < next) next = e; }
    return next - now;
  }
  // ((FIX-2Cy, item 2) Whether the files Inspector's rows list a file the live counts no longer hold (LiveCounts.by: a file
  // whose every kind's life ran out), as of now (liveNow). Folders (a readdir's own row) aside, as the head counts them.)
  filesGone() {
    const rows = this.F?.rows, C = rows?.length ? this.liveNow() : null;
    if (!C) return false;
    for (const r of rows) if (r && !r.dir && !C.by.has(r.path)) return true;
    return false;
  }
  // ((FIX-2Cy, item 2) The live counts of the drawn picture as of now, on a layout drawn on a first frame back (counts: the
  // take of the same picture again, its expiry to now, which the bar's render takes in this frame anyway), so each file is
  // judged by its own life as the chips judge it, an end its row's light moved on read with that light (LiveCounts.expire).)
  liveNow(force = false) {
    this.counts(false, force);
    return this.liveCounts ?? null;
  }
  // ((FIX-2Cy2, item 2; REV-FIX-2Cy's Medium 2) Row R's own numbers as the live counts hold them when it folds files (a busy
  // row's count and kinds: its meter and two icons; a folder closed by hand's +N; a numbered group's ×N and +N) on a layout
  // drawn on a first frame back (BACK_LAYOUTS), whose numbers are from before the spell: for about a second after a return
  // (to the next layout) the tree said a folder held 60 (`+60`, `run-…/ ×6`) while the chips, the strip and the files
  // Inspector said 10. The counts as of their last take, taken to now on the first frame back (liveNow); foldOf.)
  foldNow(r) {
    const L = this.L;
    if (L?.mode !== "tree" || !foldsFiles(r)) return null;
    if (BACK_LAYOUTS.has(L)) return this.foldOf(L, r, this.backFresh ? this.liveNow() : this.liveCounts);
    // ((FIX-2Cy4, item 1; REV-FIX-2Cy3's Medium 2) On a settled layout, while the flow's light still waits for R (foldOf's WAITS,
    // the only way its files are counted otherwise than the layout counts them): its numbers as the chips count its files
    // (livesShown), the counts taken for L first (a rows' render can come before the bar's). A busy row of 60 said 90, with a
    // read segment and icon, as soon as rg's 30 new reads came in, while the strip said 60 and the read chip 0 until rg's
    // light landed about a second later: whenever a new process touched a busy folder.)
    // ((FIX-2Cy5, item 3; REV-FIX-2Cy4's Low 3) First, before the hold's real ×N below: a held group whose real layout gained a
    // folder from a process whose light waits was drawn `×7 +65` 958 ms before rg's light, beside the strip's 60 and the read
    // chip's 0.)
    const F = this.flow;
    if (F && F.took === L && !F.first) { this.countsTaken(L); const fo = this.foldOf(L, r, this.liveCounts, false, true); if (fo) return fo; }
    // ((FIX-2Cy4; found by item 5's check of REV-FIX-2Cy3's RX-3) Under the pointer's hold (L.held: point.js heldTree keeps a
    // row's ×N from the hold, one of its place fields), a group row the real layout still has with another ×N: its ×N and +N as
    // the real layout's. The pointer resting on it kept the hold's ×6 beside its own +50 once run6/'s files ran out (the pill
    // and the hint said ×5).)
    if (L.held && r.group > 0 && !r.open2) { const R = this.treeReal?.row?.get(r.key); if (R && R !== r && R.group > 0 && !R.open2 && R.group !== r.group) return { group: R.group, folded: R.folded }; }
    return null;
  }
  // ((FIX-2Cy5, item 2; REV-FIX-2Cy4's Low 2) The counts worked out for drawn layout L as the flow took it (countsFor.took:
  // LiveCounts.shown, and at a view move holdOld's held files), before a part counts L's files from them (foldNow, rowFiles'
  // open folder): at a staged view move's commit its refresh describes the card (rowFiles) before countsReady, and foldNow
  // found the counts made for L by the counts stage but not yet for the flow's take, so the plan was made before holdOld held
  // the staying process's files: the picked busy row and its card said 50 beside the read chip's 0 for about 100 ms.)
  countsTaken(L) {
    const k = this.countsFor, F = this.flow;
    if (k?.L !== L || (F?.took === L && !F.first && k.took !== L)) this.counts();
  }
  // ((FIX-2Cy4, item 1) The fold's memo and foldKeep's rows let go once their layout isn't the drawn one: neither is read for
  // another (foldOf, foldKeep). From listWorld and as the drawn layout moves on (alertsMoved), so a copy kept frameless holds
  // neither past its layout.)
  foldsMoved() {
    if (this.foldMemo && this.foldMemo.L !== this.L) this.foldMemo = null;
    if (this.foldRows && this.foldRows.L !== this.L) this.foldRows = null;
  }
  // ((FIX-2Cy2, item 2) Folded row R of layout L as live counts C hold its files (its members) as the rows show them (the
  // chips' own rule: LiveCounts.livesShown while its light waits; filesDescribe's alive lists them so), a busy or closed
  // folder's own entry left out as tree.js counts it, the group's ×N its folders holding one: {count, kinds, folded} for a busy
  // row (its kinds by tree.js's kindOf through the view's lens, KIND_RANK's order: busyKinds' two icons take the first of a
  // tie), {folded} for a closed one, {group, folded} for a group; null when they're its own. Kept per row (L and C the same)
  // until its first counted member's end (a row whose light waits: by its plan, foldPlan); worked out again from the members
  // it counted (within a layout a member let go never comes back), so a later look walks only those still living.)
  // ((FIX-2Cy4, item 1) WAITING (foldNow on a settled layout): null unless R's light waits.)
  foldOf(L, r, C, ahead = false, waiting = false) {
    if (!C || C.pic !== this.pic || !Number.isFinite(C.now)) return null;
    const F = this.flow, t = C.now, took = Boolean(F) && F.took === L && !F.first, wnow = took ? F.now : t, group = r.group > 0 && !r.open2;
    if (waiting && !took) return null;
    let M = this.foldMemo;
    if (!M || M.L !== L || M.C !== C) M = this.foldMemo = { L, C, at: NaN, lit: null, W: null, rows: new Map() };
    if (M.at !== wnow) { M.at = wnow; M.lit = took ? F.lightWaits(F.now) : null; M.W = null; }
    // (A member waits for its light only when its row does: every member's row is R, the files it folds. AHEAD (foldKeep): such
    // a row left to the look that draws it, by its clocks.)
    const waits = M.lit !== null && M.lit.has(r.key);
    if (waits ? ahead : waiting) return null;
    const had = M.rows.get(r.key);
    // ((FIX-2Cy4, the lead's costs of item 1) While its light waits: its plan (foldPlan).)
    if (waits) return this.foldPlan(L, r, C, M.W ??= this.pathWaits(L), wnow, M, had);
    // ((FIX-2Cy6, item 4; REV-FIX-2Cy5's issue 6) A plan made while R's light waited and still good for these counts (planGood),
    // its held members let go as their lights came (foldPlan): its numbers, as a walk of R's members would make them, not a
    // walk. On a layout read as of now without a return (fixo's deadLaid's mark) the row's first look after its light walked
    // its 3,030 members inside the rows' render.)
    if (this.planGood(had, C, t, wnow)) { const out = this.foldPlan(L, r, C, M.W ??= this.pathWaits(L), wnow, M, had); if (!had.groups.length) return out; }
    if (had && !had.held && had.t <= t && t < had.next) return had.out;
    const from = had && !had.held && had.t <= t ? had.alive : r.members, alive = [];
    const own = group ? null : r.key, LENS = r.busy ? L.lens ?? null : null;
    const k0 = group ? String(r.parent ?? "") : "", pre = k0 === "" || k0.endsWith("/") ? k0 : `${k0}/`, segs = group ? new Set() : null, K = r.busy ? {} : null;
    let n = 0, next = Infinity, stray = false, walked = 0;
    for (const p of from) {
      if (p === own) continue;
      walked++;
      const x = C.by.get(p);
      if (x === undefined) continue;
      const E = x.end;
      let d = E[0];
      if (E[1] > d) d = E[1];
      if (E[2] > d) d = E[2];
      if (E[3] > d) d = E[3];
      if (!(d > t)) continue;
      if (d < next) next = d;
      alive.push(p);
      n++;
      if (segs !== null) { if (typeof p === "string" && p.startsWith(pre)) { const i = p.indexOf("/", pre.length); segs.add(i < 0 ? p.slice(pre.length) : p.slice(pre.length, i)); } else stray = true; }
      if (K !== null) { const e0 = x.e ?? null, e = e0 && LENS ? lensEntry(e0, LENS) ?? e0 : e0, k = e?.gone ? "gone" : e?.did ?? "read"; K[k] = (K[k] ?? 0) + 1; }
    }
    FOLD_WORK[RENDERING !== null ? "render" : "out"] += walked;
    const out = foldOut(r, n, K, group ? (stray ? null : segs.size) : null);
    M.rows.set(r.key, { t, next, held: false, out, alive });
    return out;
  }
  // ((FIX-2Cy4, the lead's costs of item 1) Folded row R of layout L while its light waits (W: pathWaits) at the flow's clock
  // WNOW, as live counts C show its files (the chips' rule: each member as LiveCounts.livesShown and entryShown take it), from a
  // plan kept in the fold's memo (M) for the counts' take (C.now): one walk of R's members makes it, each counted as the rows
  // show it now (as it was while its own light waits: LiveCounts.heldTo, no later than its light as first seen; else as it
  // is), the held ones kept by when that light comes; as the flow's clock passes such a time only those members are read
  // again (let go to as they are, or held on to a light that moved on: flow.js keeps one light a row). Within a layout the
  // flow's waits only run out and a settled layout's take doesn't change, so a member let go stays so. Its walk is made
  // outside renders (foldWaitsKeep: in the take's turn, and as a light lands: flowRowsShow); before, foldOf walked the row
  // again at each step of the flow's clock, in the rows' render (a busy folder of 4,000 with a light waiting: 2.4-2.9 ms of
  // the render in node, 10-25x that in Herdr's engine on the Cloud Desktop, whose render budget is 50 ms). VER: a new number
  // whenever a member is counted otherwise (pocketLive's key: the hover list's entries follow it).)
  // ((FIX-2Cy6, item 4; REV-FIX-2Cy5's issue 6) Kept through a take of the counts that lets none of the members it counted go
  // (planGood: the same records, BY, and the counts' clock before DIES, the first end of a member it counts), as a layout read
  // as of now has them taken again (main.js counts' BACK take, outside renders): only its clock moved, so the walk was made
  // again in the next render, the plan being keyed by the clock alone (fixo's deadLaid's mark planted: 3,030 members read
  // inside renders, 0 unmarked).)
  foldPlan(L, r, C, W, wnow, M, had) {
    const t = C.now;
    let P = this.planGood(had, C, t, wnow) ? had : null;
    if (P !== null && P.wnow === wnow) { P.t = t; return P.out; }
    const group = r.group > 0 && !r.open2, LENS = r.busy ? L.lens ?? null : null, k0 = group ? String(r.parent ?? "") : "", pre = k0 === "" || k0.endsWith("/") ? k0 : `${k0}/`;
    const kindOf = e0 => { const e = e0 && LENS ? lensEntry(e0, LENS) ?? e0 : e0; return e?.gone ? "gone" : e?.did ?? "read"; };
    const lives = E => E != null && (E[0] > t || E[1] > t || E[2] > t || E[3] > t), endOf = E => Math.max(E[0], E[1], E[2], E[3]);
    // (Member P counted (D 1) or let go (D -1) with kind K: N, the busy row's kinds, the group's folders holding one.)
    const put = (A, p, k, d) => {
      A.n += d;
      if (A.K !== null) A.K[k] = (A.K[k] ?? 0) + d;
      if (A.seg === null) return;
      if (typeof p !== "string" || !p.startsWith(pre)) { A.stray += d; return; }
      const i = p.indexOf("/", pre.length), s = i < 0 ? p.slice(pre.length) : p.slice(pre.length, i), c = (A.seg.get(s) ?? 0) + d;
      A.seg.set(s, c);
      if (d > 0 ? c === 1 : c === 0) A.pos += d;
    };
    // (Member P as it is: counted with its kind ((FIX-2Cy6, item 4) and its end kept: DIES).)
    const asIs = (A, p) => { const x = C.by.get(p); if (x !== undefined && lives(x.end)) { put(A, p, A.K !== null ? kindOf(x.e ?? null) : "", 1); const d = endOf(x.end); if (d < P.dies) P.dies = d; } };
    // (Held till AT: K its kind as it was, null when it wasn't counted then.)
    const hold = (p, at, k) => { const g = P.groups; let i = g.length; while (i > 0 && g[i - 1].at > at) i--; if (i > 0 && g[i - 1].at === at) g[i - 1].ps.push([p, k]); else g.splice(i, 0, { at, ps: [[p, k]] }); };
    let read = 0, moved = false;
    if (P === null) {
      P = { t, by: C.by, dies: Infinity, wnow, held: true, plan: true, out: null, ver: 0, next: Infinity, alive: null, groups: [], A: { n: 0, K: r.busy ? {} : null, seg: group ? new Map() : null, pos: 0, stray: 0 } };
      const own = group ? null : r.key;
      for (const p of r.members) {
        if (p === own) continue;
        read++;
        const at = C.heldTo(p, W);
        if (at !== null && at > wnow) { const w = C.prev.get(p), k = lives(w.ends) ? (P.A.K !== null ? kindOf(w.e ?? null) : "") : null; if (k !== null) { put(P.A, p, k, 1); const d = endOf(w.ends); if (d < P.dies) P.dies = d; } hold(p, at, k); continue; }
        asIs(P.A, p);
      }
      moved = true;
    } else while (P.groups.length && P.groups[0].at <= wnow) {
      for (const [p, k] of P.groups.shift().ps) {
        read++;
        const at = C.heldTo(p, W);
        if (at !== null && at > wnow) { hold(p, at, k); continue; }
        if (k !== null) put(P.A, p, k, -1);
        asIs(P.A, p);
        moved = true;
      }
    }
    FOLD_WORK[RENDERING !== null ? "render" : "out"] += read;
    if (moved) P.ver = ++FOLD_VER;
    P.wnow = wnow; P.t = t;
    P.out = foldOut(r, P.A.n, P.A.K, group ? (P.A.stray > 0 ? null : P.A.pos) : null);
    M.rows.set(r.key, P);
    return P.out;
  }
  // ((FIX-2Cy6, item 4) Whether plan HAD (foldPlan) still counts its members as live counts C at T: the same records (no take
  // counted afresh since), T no earlier than its last look and before DIES (no member it counts has run out: a take since let
  // none of them go), the flow's clock WNOW not gone back.)
  planGood(had, C, t, wnow) { return Boolean(had?.plan) && had.by === C.by && had.t <= t && t < had.dies && wnow >= had.wnow; }
  // ((FIX-2Cy4, the lead's costs of item 1) Outside renders, on the drawn settled layout once the flow has taken it: each folded
  // row whose light waits worked out (foldNow: foldOf's plan, its one walk in the take's turn, then the members whose light
  // comes as it comes), and the open hover list's entries (list.js pocketList: busyEntries, worked out again as its row's
  // plan counts a member otherwise), so no render walks a busy folder's files (inv2c 19). From countsReady (the turn that
  // made the layout) and flowRowsShow (a held member's light landing is a count's next: flowRowsDue). A layout drawn on a first
  // frame back is left to its own rule (foldNow: its first frame's render takes the counts to now).) ((FIX-2Cy5, item 5) A real
  // return's (RETURN_LAYOUTS), not any layout read as of now: one marked so without a return (fixo's deadLaid) keeps this.)
  foldWaitsKeep() {
    const L = this.L, F = this.flow, R = L?.row;
    if (this.closed || L?.mode !== "tree" || !F || F.took !== L || F.first || RETURN_LAYOUTS.has(L) || !this.liveCounts || !(R instanceof Map)) return;
    const lit = F.lightWaits(F.now);
    for (const k of lit.keys()) { const r = R.get(k); if (r && foldsFiles(r)) this.foldNow(r); }
    const key = this.list?.busyOpen;
    if (key != null && R.get(key)?.busy) this.list.pocketList();
  }
  // ((FIX-2Cy6, item 4) On a layout read as of now without a return (counts' BACK take, outside renders): every folded row's
  // numbers for the counts' take (foldKeep: those whose light doesn't wait; foldWaitsKeep: those whose light waits, and the
  // open hover list), each walked only when its memo no longer holds (a member it counts ran out, or none made yet).)
  foldsBack() { if (this.swap) return; this.foldKeep(true); this.foldWaitsKeep(); }
  // ((FIX-2Cy2, item 2) While a spell is marked (loopCheck, each second, after countsKeep: a timer's task, never a render),
  // every folded row's numbers worked out as the counts hold them (foldOf), so the first frame back walks no member after a
  // quiet last second and only those still living at the last check otherwise (his reel's busy row folds 3,831 files).)
  // ((FIX-2Cy6, item 4) BACK: foldsBack's, while a stage goes on too (between its turns the fields are the drawn layout's).)
  foldKeep(back = false) {
    const L = this.L, C = this.liveCounts;
    if (this.closed || (back ? this.swap : this.staging) || L?.mode !== "tree" || !C || this.countsFor?.L !== L) return;
    // (L's folded rows found once a layout: with Busy folders open its thousands of rows fold few.)
    let R = this.foldRows;
    if (R?.L !== L) R = this.foldRows = { L, rows: (L.rows ?? []).filter(foldsFiles) };
    for (const r of R.rows) this.foldOf(L, r, C, true);
  }
  // ((POLISH-2Cg, item 4) On a layout drawn on a first frame back whose death's layout waits: the rows, meters and files rows
  // drawn again (those whose life ran out drawn dead: life.js lifeOf), the files Inspector's rows described again without
  // theirs, and the bar, its chips, the strips and the kinds menu drawn with the counts as of now (counts, alertCount).)
  deadDraw(cx) {
    if (this.closed || this.L?.mode !== "tree") return;
    this.canvas.redraw({ world: true }, cx);
    if (this.filesPart && this.treeOn()) { this.F = this.filesDescribe(); this.filesRedraw(); }
    const key = { key: this.pk };
    this.mapPart?.meters?.set_props(key); this.top?.set_props(key); this.chipsPart?.set_props(key); this.over?.set_props(key); this.kinds?.set_props(key);
  }
  // ((FIX-2Cz, item 1) A staged layout committed (stageCommit, relayCommit), laid out as of its stages' begin: a row whose life
  // ran out while they went on (his wheel holding them, Herdr's engine taking its time) drawn dead and out of the counts from
  // the commit's frame (BACK_LAYOUTS: read as of now; the files Inspector's rows described again without it), not drawn
  // alive, its bulb's loop on, and counted until its death's layout. Not while the pointer holds the tree (its rows stay), nor
  // before warmRows worked its rows' ends out (none while frameless: show5 8k i; the first frame back reads it as of now).)
  deadLaid(cx) {
    if (this.closed || this.lifeFnL !== this.L || this.lifeHolds().tree || !this.deadOnBack(-Infinity, true)) return;
    BACK_LAYOUTS.add(this.L);
    // ((MERGE-SU: fixo's mark with FIX-2Cy3's item 3; FIX-2Cy3's note 4, REV-FIX-2Cy4's note 10, FIX-2Cy6's note for the merge)
    // And its own take as of now, here in the commit's turn: since FIX-2Cy3 a render on a layout read as of now takes nothing
    // (counts), so marked here its counts stayed at its layout's clock until a take outside a render. The files rows'
    // describe takes them (filesDescribe's liveNow); with no files part, taken here. Either way counts draws every counting
    // part again when the take moved them (backTook) and works the folded rows out outside renders (foldsBack).)
    if (this.filesPart && this.treeOn()) this.filesShown(cx);
    else this.liveNow();
  }
  // ((FIX-2Cy3, item 3; the lead's call on REV-FIX-2Cy2's choice 3: when a take lets a file go, every part that counts it is
  // drawn again together, not a map layout at the earliest end, which costs more) A take on a layout drawn on a first frame
  // back, after that frame, moved the counts (counts, outside a render): the parts that count drawn again from it, each
  // reading it as last taken (counts, foldNow, filesDescribe's and alertCount's clock): the bar's chips and their part, the
  // strips, the kinds menu, the rows (a busy row's count and meter, a closed folder's +N, a group's ×N and +N) and the
  // meters' layer (a busy row's hover list), the files Inspector described again (its head and rows), a picked folder's card,
  // and the pill and the hint line over a folded row. The describe takes again (the same clock, or a moment on: drawn here
  // with the rest); a call inside it does nothing (BACK_TAKING: cut, it's let go a turn's budget on).)
  backTook() {
    if (this.closed || this.hidSpell || this.L?.mode !== "tree" || Date.now() - (this.backTaking ?? -Infinity) < BACK_TAKING_MS) return;
    this.backTaking = Date.now();
    const key = { key: this.pk }, part = this.mapPart;
    if (this.filesPart && this.treeOn()) { this.F = this.filesDescribe(); this.filesRedraw(); }
    if (this.pickFiles()) { this.D = this.describe(); this.insp?.set_props(key); }
    part?.world?.set_props(key); part?.meters?.set_props(key);
    this.top?.set_props(key); this.chipsPart?.set_props(key); this.over?.set_props(key); this.kinds?.set_props(key);
    if (foldsFiles(this.list?.hot)) { part?.light?.set_props(key); this.showHint(true); }
    this.backTaking = null;
  }
  lifeTimer(cx, ms, death) {
    if (!cx?.timer || this.closed) return;
    const wait = Math.max(16, Math.round(ms)), due = Date.now() + wait;
    if (this.lifeDue != null && this.lifeDue <= due + 8 && this.lifeDue >= Date.now()) return;
    const gen = this.lifeGen = (this.lifeGen ?? 0) + 1;
    this.lifeDue = due;
    cx.timer.after(wait, cx => {
      if (gen !== this.lifeGen) return;
      this.lifeDue = null;
      if (this.closed || !this.pic || this.L?.mode !== "tree" || this.offSeen()) return;
      // (LAG: not during a drag, a wheel or a pinch of the map ((S2A) or a scroll of the list): a little later.)
      // ((POLISH-2Cg, item 4) A death's layout waiting so on a layout drawn on a first frame back (a take staged first, as the
      // gate's after its 180 s spell): the rows whose life ran out drawn dead now and the counts without them (deadDraw).)
      // ((FIX-2Co2, item 5; REV-POLISH-2Cf's Low 6) Whichever timer waited when the hold began: as often a row's dying window or
      // its bulb's next loop as a death, and it kept its "no death" through the hold, so a row dying in it (his wheel over the
      // tree just after a return) flickered past its end, counted, until the hold ended. Each look now asks the layout: the
      // rows whose life ran out since the last such draw drawn dead (once: the rows' render arms a death's timer at once
      // while one is past its end, so drawing at every death's look drew the tree every frame of the hold), and the next look
      // at the next row's end, 250 ms at most.)
      // ((FIX-2Cz, item 1; REV-FIX-2Co's issue 5) On any tree layout, not only one drawn back: the review saw his wheel over
      // the tree while an agent worked leave src/f2.rs drawn alive, its bulb's loop on, from 54 ms past its end, and the strip
      // counting write 6 for 5 live, until 352 ms after his last wheel. The layout a hold drew rows dead on is read as of now
      // from then (BACK_LAYOUTS: the counts, the files Inspector, each row's level), as one drawn back is; not while the
      // pointer holds the tree (its rows stay, dimmed: lifeHolds). A dead draw no sooner than DEATH_EVERY_MS after the last,
      // as deaths' layouts are batched: never one every frame.)
      if (this.gesture() || this.stagingNow()) {
        const L = this.L, was = BACK_DEAD.get(L);
        // ((FIX-2Cz, item 7) Under the pointer's hold too on a layout drawn back: its rows read as of now die there (life.js
        // lifeOf draws a held one dead), so they're drawn dead and leave the counts at once.)
        if ((!this.lifeHolds().tree || BACK_LAYOUTS.has(L)) && this.deadOnBack(was?.[0] ?? -Infinity, true)) { BACK_LAYOUTS.add(L); BACK_DEAD.set(L, [this.now(), Date.now()]); this.deadDraw(cx); }
        const drew = BACK_DEAD.get(L)?.[1];
        this.lifeTimer(cx, Math.max(Math.min(250, this.endNext() + LIFE_PAST), Number.isFinite(drew) ? drew + DEATH_EVERY_MS - Date.now() : 0), death);
        return;
      }
      // ((S2C) In stages when heavy: relaySoon.)
      if (death) { this.lifeAfter = this.now(); this.deathAt = Date.now(); this.relaySoon(cx); }
      else { this.canvas.redraw({ world: true }, cx); if (this.filesPart) this.filesRedraw(); }
    });
  }
  flowTake(now, vis) {
    const L = this.L;
    // (No layout: no flow.)
    if (L?.mode !== "tree") { if (this.flow) this.flow.clear(); return; }
    // ((F2) Round 2: the rows' places from the geometry source (flowG), no travel.)
    // ((SHOW-M, show-contract.md §4.2) The cable cap while the Safety limit is on; the one pointed at and the one picked
    // keep theirs.)
    const keepIds = new Set([this.listHot?.(), ...(String(this.sel ?? "").startsWith("circle:") ? [String(this.sel).slice(7)] : [])].filter(x => typeof x === "string" && x));
    (this.flow ??= new Flow()).take(L, this.pic, now, { visible: vis ?? null, G: this.flowG(), cap: safetyOf(shared(SAFETY)) ? CABLES_MOST : Infinity, keep: keepIds });
    // ((FIX-2Cv7, item 4; REV-FIX-2Cv6's issue 6, older) The rows new to this layout (flow.js take's FRESH: in neither the layout
    // taken before nor the last drawn frame) lose their last-drawn records, so one that left the tree comes back, waiting for
    // its ripple, drawn as nothing of its old look: cfg/.env, its alert dead with its Row life, came back drawn red from its
    // record of that alert 120 ms before cat-b's ripple reached it and 128 ms before ⚠ counted the new alert. Those rows alone:
    // pruning every record not of the layout's rows at each layout's first draw (REV-FIX-2Cv6's fixW) walked every record at
    // every new layout, and soak's render on a real clock doubled over its run (0.94 -> 1.82 ms). Not the meters' records: a
    // going row's meter keeps its last one (MOTION-b).) ((FIX-2Cv8, item 1; REV-FIX-2Cv7's issue 1, new in dbd54dbe) Nor a
    // row the last rows render drew (rowmove.js `shown`: every row placed and every row on its way out it drew): the take
    // judges "new" by the layouts' rows alone, so a row still drawn going that the next layout brings back, waiting for a
    // new touch's light, lost its record and was drawn plain till that light, though it never left the screen (his reel:
    // fc5c16fe plain for frames 27-30 beside its blue meter, 6a382ede and 7906fe11 at 43, ae7c3a29 at 147-148).)
    const RW = this.rowsWas, onScreen = this.list?.rowMove?.shown ?? null;
    if (RW?.size) for (const k of this.flow.freshRows ?? []) if (!onScreen?.has(k)) RW.delete(k);
    // ((FIX-2Ce, item 1) A turn of the flow: the rows a staying process's light still holds drawn in the look it leaves them.)
    if (this.flow.turn) this.turnLooks();
    // ((FIX-2Cm, item 3) The rows whose parts light apart.)
    this.partLooks();
  }
  // ((FIX-2Ce, item 1; the lead's rules, Dec 16 18:31) At a turn of the flow (flow.js take: what narrows the view changed and
  // the processes shown aren't those the last drawn frame showed), a row a staying process's light still holds (its ripple
  // on its way, its cable growing: the flow's waits; a folder or a red parent held with them: redWaits, lookWaits) is drawn
  // as it was last drawn until that light comes, as ever (treedraw.js asBefore: its records, rowsWas or rootWas for `/`,
  // metersWas for its meter). But a process leaving view takes its look with it and a fresh one's is drawn as it stands: so
  // each such record is made again from the row as the turn's layout has it, with each part of a process whose light is
  // still to come (flow.js pendingBy) put back as it was drawn, or left out when it wasn't (treedraw.js turnLook). A row both
  // a staying and a leaving process touched is drawn at once in the staying one's look, lit only once that one's own light
  // has come; a fresh process's part of a row a staying one's ripple still holds shows at once (its rows lit at once).
  turnLooks() {
    const F = this.flow, L = this.L, R = L?.row;
    if (!F?.turn || !(R instanceof Map)) return;
    const W = F.lightWaits(F.now);
    if (!W.size) return;
    const keys = new Set(W.keys()), red = this.redWaits(W), look = this.lookWaits(W), meterOnly = this.lookMeter ?? null;
    if (red) for (const k of red) keys.add(k);
    if (look) for (const k of look) keys.add(k);
    if (meterOnly) for (const k of meterOnly) keys.add(k);
    const pic = this.pic, colorOf = id => { const pr = picProc(pic, id); return pr ? procColor(pr) : undefined; }, root = this.list?.pinned?.() ?? null, fresh = F.turn.fresh, stay = F.turn.stay;
    for (const k of keys) {
      const r = R.get(k);
      if (!r) continue;
      // (A folder held for its look: its own toucher's, while that one's rows wait.)
      const pend = F.pendingBy(k);
      if (!W.has(k) && r.by != null && F.turn.stay.has(r.by)) pend.add(r.by);
      const was = k === root && this.rootWas?.has(k) ? this.rootWas : (this.rowsWas ??= new Map()), rec = was.get(k) ?? null;
      // ((FIX-2Cm, item 4; the lead's gap (b), REV-FIX-2Ci's issue 4, probe 84) A kind whose part is a staying process's still
      // to come, never drawn, shows as the returning process did it (ownPart): at the ✕, ssh read src/shared.rs before rg's first
      // read of it, and ssh's eye was missing 416 ms (a row has one read part, the newest reader's), while a view never narrowed
      // drew it throughout.)
      // ((FIX-2Cp, item 2; the lead's gap (b) from the other side, REV-FIX-2Cm's issue 2, probe 104) And a staying process's own
      // touch whose light has come (flow.js touchLit), for a kind whose drawn part was a leaving process's: at "ssh" typed,
      // ssh's earlier read of src/plain.rs, drawn till then under rg's eye (a row has one read part, the newest reader's),
      // was missing 416 ms, 👁 0, while ssh's new write's ripple was on its way. Its new touch, its ripple on its way, waits.)
      const t = turnLook(r, rec, pend, this.list?.kindsOf?.(r) ?? null, colorOf, this.ownPart(r, (id, tk) => fresh.has(id) || (stay.has(id) && F.touchLit(k, id, tk)), colorOf));
      if (!meterOnly?.has(k) || W.has(k)) was.set(k, t);
      // ((FIX-2Ci, item 2; REV-FIX-2Ce's issue 2) A row not shown yet (a staying process's ripple on its way to it) whose look
      // has a part of a fresh process shows at once in that look, as that process is drawn as it stands, the staying one's
      // part still waiting for its own light: it was left out of the tree a quarter second at the ✕ while the files Inspector
      // listed it and 👁 counted it. (Its folders show with it: list.js hidden.)
      if (fresh.size && F.waits(k) !== null && partsOf(t).some(p => fresh.has(p.id))) { F.waiting.delete(k); F.waitBy.delete(k); F.shown = true; }
      // (Its meter as its look leaves it: none when nothing of it is lit, else in its look's colour.)
      const M = this.metersWas ??= new Map(), m = M.get(r.id);
      if (t.by === null && !t.sens && !t.sensIn) M.set(r.id, { goal: 0, color: null, sens: false });
      else M.set(r.id, { goal: m ? m.goal : r.goal ?? r.meter ?? 0, color: t.color, sens: t.sens === true });
    }
  }
  // ((FIX-2Cm, item 3; the lead's rule, Dec 17: an effect is never drawn before its cause, and no cause's effect waits longer
  // than it must) A row two processes touched whose parts light apart (flow.js apartKeys: ssh's ripple carries rg's read of
  // src/plain.rs, and rg's cable lands 200 ms after that ripple arrives) is drawn until its last light with each part whose
  // light has come as it is now and the rest as last drawn (treedraw.js turnLook, with ANY: a part of that kind stands as
  // drawn whoever's it was, as no process left the view), or (OWN_PART) as the processes lit so far did that kind, when none
  // was drawn: ssh's pencil with ssh's ripple, rg's eye when rg's cable has landed. The files Inspector lists it, and the chips
  // count it, by those parts (filesFollow: the record's APART; LiveCounts.asDrawn). Worked out again when a part lights (the
  // processes whose light is still to come changed: PART_SIGS) or the layout is another; a row nothing of which has lit yet is
  // drawn as last drawn, as every waiting row. Whether a record changed (flowRowsDue: drawn again).
  partLooks() {
    const F = this.flow, L = this.L, R = L?.row;
    if (!F || !(R instanceof Map) || F.took !== L || F.first) return false;
    // (PART_SIGS: by layout, what each row's parts waited on when its record was last made; a WeakMap, so it holds no layout:
    // one kept for itself held an emptied pane's picture, layout and index (share2c), and a hidden window's first picture
    // through a spell with no rows apart (track2c 30).)
    const keys = F.apartKeys(F.now), PS = this.partSigs ??= new WeakMap(), S = PS.get(L) ?? null;
    if (keys === null && S === null) return false;
    const sig = new Map(), pic = this.pic, root = this.list?.pinned?.() ?? null, colorOf = id => { const pr = picProc(pic, id); return pr ? procColor(pr) : undefined; };
    let moved = false;
    for (const k of keys ?? []) {
      const r = R.get(k);
      if (!r) continue;
      const pend = F.pendingBy(k), s = [...pend].sort().join("\u0001");
      sig.set(k, s);
      if (S !== null && S.get(k) === s) continue;
      const kinds = this.list?.kindsOf?.(r) ?? null, cur = r.kind === "file" && Array.isArray(kinds) && kinds.length > 1 ? kinds : partsOf(r);
      const was = k === root && this.rootWas?.has(k) ? this.rootWas : (this.rowsWas ??= new Map()), rec = was.get(k) ?? null;
      // ((FIX-2Cv6, item 1; REV-FIX-2Cv4's issue 1, older; the lead's rule: no alert waits longer than it must) A file row whose
      // drawn parts are all still to come, none of it drawn before, is drawn (OWN) as the processes of its own ripples lit so
      // far did it (TOLD: each ripple's own and carried parts; LIT: one of those with nothing still to come): cat-a and cat-b
      // read cfg/.env 200 ms apart, cat-b's touch took cat-a's ripple on before it started, the row's one read part was
      // cat-b's, and the row stayed plain from cat-a's light (⚠ and the files Inspector counting it red) until cat-b's,
      // 216 ms on. Only those: a process with no part on its way (an alert's row lit and dead long since) stands in for
      // nothing, nor does a part drawn before (the row as last drawn stays, as ever).)
      const told = new Set();
      for (const x of F.ripples) if (x.key === k && !x.mid && typeof x.by === "string") { told.add(x.by); for (const a of x.also ?? []) told.add(a.id); }
      const lit = id => told.has(id) && !pend.has(id), lit0 = cur.some(p => !pend.has(p.id));
      const own = !lit0 && r.kind === "file" && !partsOf(rec).length ? this.ownPart(r, lit, colorOf) : null;
      // ((FIX-2Cv7, item 3; REV-FIX-2Cv6's issue 4, older) A folder row that stands for a sensitive file folded in it (a
      // folder closed by hand: tree.js gives way only to another run's touch, so its newest toucher can be a process that
      // keeps touching inside it) is drawn red (FOLD) once a process of its own ripples whose alert names a file in it has
      // lit, as that file's row would be: cfg/ closed while nvim read cfg/app.toml, :!cat .env from nvim, and cfg/ and the
      // project row stayed plain 304 ms after ⚠ and the files Inspector counted the alert, till nvim's part lit. File rows
      // keep the path above: run through this one, a stale record counted cat-a's old entry and ⚠ went 1, 0, 1.)
      const fold = r.kind !== "file" && r.sensIn && alertsThrough(pic, L.lens).some(a => typeof a?.proc === "string" && lit(a.proc) && (r.members ?? []).includes(a.path));
      if (!lit0 && !cur.some(p => own?.(p.k)) && !fold) continue;
      const t = turnLook(r, rec, pend, kinds, colorOf, lit0 ? this.ownPart(r, id => !pend.has(id), colorOf) : own, true);
      // ((FIX-2Cv6, item 1) And red once a process whose alert names its file has lit (the view's alerts: lens.js alertsThrough),
      // as a lone alert's row is at its ripple: turnLook holds the red while the row's newest toucher waits.)
      if (r.kind === "file" && r.sens && !t.sens && alertsThrough(pic, L.lens).some(a => typeof a?.proc === "string" && lit(a.proc) && (r.members ?? []).includes(a.path))) { t.sens = true; t.color = RED; }
      if (fold && !t.sensIn) { t.sensIn = true; t.color = RED; }
      t.apart = true;
      was.set(k, t);
      const M = this.metersWas ??= new Map(), m = M.get(r.id);
      if (t.by === null && !t.sens && !t.sensIn) M.set(r.id, { goal: 0, color: null, sens: false });
      else M.set(r.id, { goal: m ? m.goal : r.goal ?? r.meter ?? 0, color: t.color, sens: t.sens === true });
      // (The chips count its files by those parts till its last light: LiveCounts.shown then takes them as they are.)
      // ((FIX-2Cp, item 1; REV-FIX-2Cm's issue 1) A file row's alone: a folder row draws one part, its newest toucher's, and
      // each file folded in it is counted by its own last toucher's part (pathWaits), not as that one process did it.)
      const C = this.liveCounts;
      if (C && r.kind === "file") for (const p of r.members ?? []) C.asDrawn(p, this.drawnEntry(p, t), F.now);
      if (this.countsFor && !(this.countsFor.next <= F.now)) this.countsFor.next = F.now;
      moved = true;
    }
    if (sig.size) PS.set(L, sig); else PS.delete(L);
    return moved;
  }
  // ((FIX-2Cm, items 3 and 4) For row R's look: its part of kind K as a process OK(id) did it, that process drawn as it stands
  // (its own newest touch of that kind in R's entry, seen through a narrowed view's lens), or null: K => {k, color, id, t}.)
  // ((FIX-2Cp, item 2) OK(id, t): that touch's time too.)
  ownPart(r, ok, colorOf) {
    const p0 = Array.isArray(r.members) ? r.members[0] : null, NV = this.L?.lens?.procs ? this.L.lens : null, e0 = p0 == null ? null : picEntry(this.pic, p0), e = NV !== null && e0 ? procEntry(e0, NV) : e0;
    if (!Array.isArray(e?.who)) return null;
    return k2 => {
      let best = null;
      for (const w of e.who) if (Array.isArray(w)) kindsDone(w, (k, tk) => { if (k === k2 && !(best?.t >= tk) && ok(String(w[0]), tk)) best = { t: tk, id: String(w[0]) }; }, false);
      return best ? { k: k2, color: colorOf(best.id) ?? null, id: best.id, t: best.t } : null;
    };
  }
  // (F2) The flow's geometry source ({geo, rowBox(key)}: the px of the layer the flow's parts are drawn in): L2's
  // monitor.geo and monitor.rowBox (round 2b) once they're there; until then a stand-in of the same shape from FT's layout
  // (its world places at the view's zoom: the canvas's layer is placed at the view, so these are the layer's px; one tier,
  // wide, glass pillars). Null outside tree mode.
  flowG() {
    // ((R2F-b) While a resize glides, the geometry on its way (list.js drawGeo, drawBox): the flow's painted parts move with
    // the divs' springs.)
    if (this.geo && typeof this.rowBox === "function") return this.list?.gl ? { geo: this.list.drawGeo(), rowBox: k => this.list.drawBox(k) } : { geo: this.geo, rowBox: k => this.rowBox(k) };
    const L = this.L, z = this.canvas?.view?.()?.z ?? 1;
    if (!L || L.mode !== "tree") return null;
    const box = b => b && Number.isFinite(b.x) && Number.isFinite(b.y) ? { x: b.x * z, y: b.y * z, w: (b.w ?? 0) * z, h: (b.h ?? 0) * z } : null;
    const row = L.row instanceof Map ? L.row : null;
    // (FT's guide: its rows' GUIDE_IN, 15 design px, in from a folder's left edge.)
    const rowBox = k => { const r = row?.get(k), b = box(r); if (b) b.guide = b.x + 18.75 * z; return b; };
    return { geo: { tier: "wide", prism: box(L.prism), pillar: box(L.pillar), tree: { x: (L.tree?.x ?? 0) * z, y: 0, w: (L.tree?.w ?? 0) * z, h: (L.h ?? 0) * z },
      rowH: 30 * 1.25 * z, indent: 26 * 1.25 * z, text: 1, scroll: 0 }, rowBox, w: (L.w ?? 0) * z, h: (L.h ?? 0) * z, stand: true };
  }

  // (FF) The Tails part: the flow at its step now; a frame later the next step while it moves (flowNext). ((F2) Round 2: placed
  // by the geometry source (flowG), the cables placed again first when what they hang on moved.)
  flowTailsNow(cx) {
    const L = this.L, F = this.flow;
    if (!L || !F) return div().id("flow-tails-none").absolute().left(0).top(0).size(0);
    const G = this.flowG();
    F.geo(G, F.now);
    // ((PT) The pointing's eased levels at the flow's now: flowFade.)
    const ui = { G, now: F.now, fade: this.flowFade(F.now) }, el = flowTails(L, F, ui);
    // ((FXJ) Drawn as it is: what the steps changed is on screen now.)
    F.changed = false;
    // ((FRAMES-B1, cut 4) Its key kept: what this draw read.)
    this.flowKept("tails", tailsKey(L, F, ui));
    this.flowNext(cx);
    return el;
  }
  flowCirclesNow(_cx) {
    const L = this.L, F = this.flow;
    if (!L || !F) { this.flowKept("circles", null); return div().id("flow-circles-none").absolute().left(0).top(0).size(0); }
    const ui = this.flowCirclesUi(), el = flowCircles(L, F, ui);
    this.flowKept("circles", circlesKey(L, F, ui));
    return el;
  }
  // ((FRAMES-B1, cut 4) What the Circles part's draw reads besides the flow (flowCirclesNow, flowKey).)
  // ((SHOW-M) The cable cap's pill: its words on the hint line. (POLISH-2C) Drawn by this part since, over the heads.)
  flowCirclesUi() { return { G: this.flowG(), sel: this.sel, focus: this.canvas.focus(), now: this.flow.now, fade: this.flowFade(this.flow.now),
    hover: (on, cx) => this.act.hover({ id: "flow-capped", kind: "flow-capped", n: this.flow?.capped ?? 0 }, 1, on, cx) }; }
  // ((FRAMES-B1, cut 4) Flow part P's key ("tails", "circles", "lines": what its draw would read now), kept as its draw's
  // (flowKept: with the layout and the flow it drew), and whether a draw now would draw anything new (flowAnew; always,
  // with FRAMES.keys off or no key kept).)
  flowKept(p, k) { (this.flowDrawn ??= {})[p] = k == null ? null : { L: this.L, F: this.flow, k }; }
  flowKey(p) {
    const L = this.L, F = this.flow;
    if (!L || !F) return null;
    if (p === "tails") return tailsKey(L, F, { G: this.flowG(), now: F.now, fade: this.flowFade(F.now) });
    if (p === "circles") return circlesKey(L, F, this.flowCirclesUi());
    return JSON.stringify(this.flowLinesIn());
  }
  flowAnew(p) {
    const was = this.flowDrawn?.[p];
    return !FRAMES.keys || !was || was.L !== this.L || was.F !== this.flow || was.k !== this.flowKey(p);
  }
  // (FF) The Lines part: the beams, screen px in the lines' layer (linesAt), from the Inspectors' slots (slotOf) to the
  // prism's input and from the second pillar's output. ((F2) Both from the geometry source: the stand-in's px are the
  // canvas layer's (placed at the view), L2's the lines layer's own.)
  flowLinesNow(_cx) {
    const i = this.flowLinesIn();
    // ((FRAMES-B1, cut 4) Its key kept: what this draw read.)
    this.flowKept("lines", JSON.stringify(i));
    if (!i) { this.linesDrawn = null; return div().id("insp-lines-none").absolute().left(0).top(0).size(0); }
    // ((A2b) Drawn: canvas.js redraws the lines' layer as the view moves.)
    this.linesDrawn = [];
    return div().id("insp-lines").absolute().left(0).top(0).size_full()
      .children(flowBeams(i.a, i.pin, i.pout, i.b, i.lit));
  }
  // ((FRAMES-B1, cut 4) What the beams are drawn from (flowLinesNow, flowKey): the slots, the prism's input and the second
  // pillar's output in the lines' layer, how they're lit; null: none drawn.)
  flowLinesIn() {
    const L = this.L, F = this.flow, v = this.canvas.v, G = this.flowG();
    const slot = k => typeof this.slotOf === "function" ? this.slotOf(k) ?? null : null;
    const a = slot("procs"), b = slot("files");
    if (!L || !F || !G || !v || (!a && !b)) return null;
    const { ox, oy } = this.linesAt(), dx = G.stand ? v.x * v.z : 0, dy = G.stand ? v.y * v.z : 0;
    const at = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: ox + p.x - dx, y: oy + p.y - dy } : null;
    return { a, pin: at(prismIn(G)), pout: at(pillarOut(G)), b, lit: { procs: F.flowing(), files: F.sparking(F.now) } };
  }
  // (FF) The flow's frames: one timer at most, FRAME_MS after a draw, while it moves (cables growing, heads gliding, ripples,
  // sparks, rows waiting to show, beads on the joined stretch) and the monitor is open and on screen; none when still (as
  // W1's glide). Each frame steps it and draws its parts alone (the tails, the circles, the beams while drawn); a frame that
  // changed nothing drawn draws nothing. ((F2) Round 2: no travel; the rows that waited drawn as they show (flowRowsShow);
  // follow handed the newest ripple's row (flowFollow).)
  flowNext(cx) {
    const F = this.flow;
    if (this.flowWait || !F || !cx?.timer || this.closed || this.offScreen()) return;
    // ((PT) And while the pointing's levels ease (point.js fadeNow: the flow's paths drawn again each frame of it).)
    const easing = this.pointEasing(this.flowNow());
    if (!F.moving(F.now) && !easing) return;
    this.flowWait = true;
    cx.timer.after(FRAME_MS, cx => {
      this.flowWait = false;
      if (this.closed || this.L?.mode !== "tree" || this.flow !== F || this.offSeen()) return;
      const was = F.moving(F.now), now = this.flowNow();
      F.geo(this.flowG(), now);
      F.step(now);
      // ((FIX-2Cv7, item 1) The pill's words with its count as this step left it.)
      this.capSeen(cx);
      const part = this.mapPart, key = { key: this.pk };
      const drawn = was || easing || F.takeChanged() || F.moving(F.now);
      // ((FRAMES-B1, cut 4) Each part drawn again only when its key says something it draws changed; the tails' draw asks
      // for the next frame, else this does.)
      const tails = drawn && Boolean(part?.tails) && this.flowAnew("tails");
      if (tails) part.tails.set_props(key);
      if (drawn && this.flowAnew("circles")) part?.circles?.set_props(key);
      if (this.flowRowsDue(F)) this.flowRowsShow(cx);
      // ((M1) The Inspectors' slots, lit as the flow says (slotLit): drawn again when that changed with the step.)
      const lit = `${this.slotLit("procs")}/${this.slotLit("files")}`;
      if (lit !== this.slotsKey) { this.slotsKey = lit; this.over?.set_props(key); }
      if (this.linesDrawn && !this.canvas.dragging() && this.flowAnew("lines")) this.lines?.set_props(key);
      this.flowFollow(cx);
      // (The tails not drawn: the next frame from here.)
      if (!tails) this.flowNext(cx);
    });
  }
  // (Whether flow F's step to its now showed or lit a row the parts drawn from the rows must take in (flowRowsShow): a frame's
  // check, and ((MERGE-2M2c2, MOD-2C4g's found 2) the pointer's rest's and leave's after their own step (pointNow,
  // pointLeft), which drew the tree's rows lit a frame before the chips and the files Inspector took them in.)
  flowRowsDue(F) {
    // ((FIX-2Cm, item 3) A part of a row lit apart from the rest: its record made again, the rows drawn again.)
    const parts = this.partLooks();
    // ((M1) A row whose light waited for its pulse, (F2) or that waited to show: the rows drawn again once it's there.)
    if (F.takeShown() || parts) return true;
    const W = this.rowsWait;
    if (W) { const lit = F.lightWaits(F.now); for (const k of W.keys()) if (!lit.has(k)) return true; }
    // ((MOD-2C4e) Or a row the files Inspector held back, or the chips, lit now (whether or not the tree drew it waiting).)
    if (this.filesHeldKeys?.size) { const lit = F.lightWaits(F.now); for (const k of this.filesHeldKeys) if (!lit.has(k)) return true; }
    // ((MOD-2C4g) By the flow's clock, as the rows and the counts are judged.) ((FIX-2Cp, item 1) A folded file the files
    // Inspector held back whose own last toucher's part lit (filesFollow's PART_NEXT), its folder's own light still to come.)
    const t = F.now;
    return t >= (this.countsFor?.next ?? Infinity) || t >= (this.alertsFor?.next ?? Infinity) || t >= (this.filesPartNext ?? Infinity);
  }
  // (F2) The rows that waited (flow.waits: not shown until their ripple reached their parents; or their light, lightWaits)
  // drawn now: the tree's rows and meters again (L2's rows read flow.waits as they're drawn).
  flowRowsShow(_cx) {
    // ((BUSY-2Cd) In a copy's first moments back from a spell without frames (rowmove.js unseenTo, Settings › Show › Busy
    // folders open only): the places these rows make worked out here, not by the renders asked below (warmRows).)
    if (Date.now() <= (this.list?.rowMove?.unseenTo ?? -Infinity)) this.warmRows();
    // ((FIX-2Cy4, the lead's costs of item 1) The folded rows whose light waits, and the open hover list, worked out to the
    // flow's step here (foldWaitsKeep: a held member's light that lands is a count's next), not by the renders asked below.)
    this.foldWaitsKeep();
    const part = this.mapPart, key = { key: this.pk };
    part?.world?.set_props(key);
    part?.meters?.set_props(key);
    // ((FIX-2Cy5, item 3) And the pill and the hint line over a folded row under the pointer, which name its ×N as its row now
    // draws it (rowDrawn): under the pointer's hold, the group's row said ×7 +65 as rg's light landed, its pill and hint ×6.)
    if (foldsFiles(this.list?.hot)) { part?.light?.set_props(key); this.showHint(false); }
    // ((FIX-2Cy2, item 1; REV-FIX-2Cy's Medium 1) The counts' next light read before the describe below: on a layout drawn on a
    // first frame back its liveNow takes the counts to now, which works out what they show and moves that next on, so the
    // chips' check found nothing due and drew no chips (the write chip 21, 61 under Busy folders open, beside the files
    // count's 91 for up to a second, until the next layout's refresh).)
    const due0 = this.countsFor?.next ?? Infinity;
    // ((MOD-2C4e, the review of MOD-2C4d's issue 4) The files Inspector's rows and the chips' counts that waited for these
    // rows (filesFollow, counts): described and drawn again as they light.)
    if (this.filesHeldBack) this.filesShown(_cx);
    // (The chips as a count change with the map draws them: refresh's rule, chipsCounted and the kinds menu.)
    // ((MOD-2C4f) Moved on here (due), not at the draws in between.)
    // ((MOD-2C4g, REV-MOD-2C4f's finding 1) By the flow's clock (counts, alertCount), so the chips light with the rows.)
    const now = this.flow?.now ?? this.now(), an = now >= (this.alertsFor?.next ?? Infinity);
    if (an) this.alertCount(true);
    // ((MOD-2C4g, REV-MOD-2C4f's finding 2) The kinds' counts moved on first, whether or not a held alert lit with them: a
    // held alert's row lighting with a file's held 👁 back a frame (`an ||` passed over counts(true), and chipsCounted drew
    // the counts as last counted).)
    const moved = now >= Math.min(due0, this.countsFor?.next ?? Infinity) && Boolean(this.top) && JSON.stringify(this.counts(true)) !== this.countsKey;
    if ((an || moved) && this.top) { this.chipsCounted(); this.kinds?.set_props(key); this.chipsDrawn?.(); }
    // ((FIX-2Cy4, item 1) A picked folder's card counts its files as the rows draw them (rowFiles: a folded row whose light
    // waits as the chips count it, an open folder's files below it likewise): described again while a row it counts waited
    // at the last rows' render (rowsWait), so its "files" light with that row (it said 60 beside the busy row's 90 after rg's
    // light landed, until the next picture).)
    if (this.pickWaited()) { this.D = this.describe(); this.insp?.set_props(key); }
  }
  // ((FIX-2Cy4, item 1) Whether the pick is a folder row (pickFiles) that is, or holds, a row whose light waited at the last
  // rows' render (rowsWait).)
  pickWaited() {
    const W = this.rowsWait, R = this.L?.row;
    if (!W?.size || !(R instanceof Map) || !this.pickFiles()) return false;
    const k0 = this.find(this.sel)?.key;
    if (k0 == null) return false;
    for (const k of W.keys()) for (let q = k, n = 0; q != null && n < 512; q = R.get(q)?.parent ?? null, n++) if (q === k0) return true;
    return false;
  }
  // (F2) Follow: the newest ripple's row, once each, to L2's monitor.followTo(key, cx) (it scrolls the least, at most once
  // every 0.8 s, and waits while the owner scrolls; CX for its one timer).
  flowFollow(cx) {
    const r = this.flow?.newest(this.flow.now) ?? null;
    if (!r || r === this.followRipple) return;
    this.followRipple = r;
    if (typeof this.followTo === "function") this.followTo(r.key, cx);
  }
  // ---- (H2, round 2) History (history.js) and the Inspectors' halves, the moment column and the 🧹 (halves.js): the
  // view's history lives in module scope (HISTORIES, by view: the layout, each pane by its dock token), so a copy ended by
  // a layout switch finds it again; its ✕ drops it, as does the mark cleared (Q, RAM's Close every comet).
  histInit(cx) {
    this.histScroll = { procs: null, files: null };
    this.moment = null;
    this.momentPart = cx.new(MomentPart, { key: this.pk });
    const close = this.act.close;
    Object.assign(this.act, {
      histWheel: (which, e, cx) => this.histWheel(which, e, cx), momentWheel: (e, cx) => this.momentWheel(e, cx),
      clearHistory: cx => { cx.stop_propagation(); this.claim(cx); this.clearHistory(cx); },
      close: cx => { this.histDrop(); close(cx); },
    });
    // (The tree's temporary unfold, until T2's own: each tree layout laid out with what a history entry under the pointer
    // names held in its visible set (histUnfold); wrapped here, treeLay itself unchanged.)
    const lay = this.treeLay;
    // ((M5) T2's CX passed on: the safety limit's step 1 and its timing read treeLay's fifth argument.)
    this.treeLay = (pic, now, T, vis, cx = null) => lay.call(this, pic, now, T, this.histUnfold(vis, pic), cx);
    // ((R2F-a) The guides from / to a pointed process's lit files traced in its colour (trace.js): a layer over the
    // world's rows, appended here, L2's listWorld itself unchanged.)
    const world = this.listWorld;
    this.listWorld = cx => world.call(this, cx).child(this.traceNow());
    // (A pane's history whose pane is gone from comet.panes: that pane closed, its history with it.)
    const panes = record() ?? {};
    for (const k of [...HISTORIES.keys()]) if (k.startsWith("pane:") && !Object.prototype.hasOwnProperty.call(panes, k.slice(5)) && k !== this.histKey()) HISTORIES.delete(k);
    // ((R2F-a) The view's added spaces, kept on its history, shared again (a copy after a layout switch).)
    this.joinsBack();
  }
  histKey() { return this.form === "pane" ? `pane:${this.nav?.token ?? this.pk}` : "layout"; }
  histView() {
    // ((R2F-a) Its added spaces go with it: no longer recorded for the layout.)
    if (this.form !== "pane" && !markOf() && HISTORIES.has("layout")) { const had = joinsIn(HISTORIES.get("layout")); HISTORIES.delete("layout"); if (had) this.joinShare(true); }
    const k = this.histKey();
    let H = HISTORIES.get(k);
    if (!H) HISTORIES.set(k, H = new History());
    return H;
  }
  histDrop() { const had = joinsIn(HISTORIES.get(this.histKey())); HISTORIES.delete(this.histKey()); this.moment = null; if (had) this.joinShare(true); }
  // ((R2F-a) As the copy ends: the view's added spaces stay with it while the view lives on (a layout switch: they come
  // back with it, still recorded: comet.joined keeps this view's entry); a pane Herdr closed, or a view with none kept
  // (dropped by its ✕ or the mark cleared): this copy's entry goes. And as a copy starts, the view's kept ones shared again
  // (joinsBack: comet.joined, the background polls of the spaces added).)
  joinsClose(gone = this.ownGone()) {
    if (gone || !joinsIn(HISTORIES.get(this.histKey()))) this.joinShare(true);
  }
  // ((CAP-2Cb, the lead's call 2) Whether this pane copy's pane went: Herdr no longer lists it, or a cap dropped its record
  // (comet's capTo and RAM's cometCap drop a closed pane's records before Herdr runs the close they queued; the copy keeps
  // its own pane: Nav ownPane). A quit or a reload ends the copy with its record and its pane still there: not gone.)
  ownGone() {
    if (this.form !== "pane") return false;
    const myPane = this.nav.myPane(), own = myPane ?? this.nav.ownPane ?? null;
    return Boolean(own) && (!myPane || !(panes() ?? []).some(p => p.pane === own));
  }
  // ((CAP-2Cg; REV-CAP-2Ce's probe P2) Whether this pane's own close is asked, by this copy (its ✕ or Q, its own move) or by
  // another closer, comet's or RAM's: its pane counts as closing (nav.js paneClosing), once seen kept (shutSeen; RAM's entry
  // counts CLOSING_MS, Herdr's close may come later). Its records go as the close is asked, so the copy follows to no space
  // until Herdr ends it: meanwhile it draws nothing (render), never "This pane shows no space yet: …".) ((CAP-2Ch,
  // REV-CAP-2Cg's Nit 3) Kept until Herdr ends the copy, or SHUT_WAIT_MS on with Herdr still listing the pane: a close it
  // never carries out (unshut). SHUTAT: when the copy first saw it.
  shutting() {
    if (this.form !== "pane") return false;
    if (!this.shutSeen && paneClosing(this.nav.myPane() ?? this.nav.ownPane ?? null)) { this.shutSeen = true; this.shutAt = Date.now(); }
    return this.shutSeen === true;
  }
  // ((CAP-2Ch, REV-CAP-2Cg's Nit 3; the lead's call) A close Herdr never carries out (it refused it as it ran it, with its own
  // red toast, or he said no to "Close space?") left a blank pane he couldn't use: SHUT_WAIT_MS after this copy first saw
  // its pane closing, Herdr still listing it (this copy runs, so it's alive), nothing counts it as closing any more (Nav
  // keptOpen: its CLOSING mark, its comet.closing entry, its record back showing nothing), and the pane draws its view again,
  // its hint line saying it didn't close. ((CAP-2Ci, the lead's call 1) The caps leave it alone until he acts on it: its
  // record's mark, nav.js cameBack.) Each loop check (LOOP_CHECK_MS), so a copy that draws nothing meanwhile (its tab not
  // shown) sees it too. ((CAP-2Cm, REV-CAP-2Ck's Low 1; the lead's call) And only once Herdr shows no "Close space?": a close
  // of a pane alone in its space's only tab is that question (v0.1.21 window.rs pane.close → tab.close → space.close, a
  // person's), which waits for his answer as long as he takes, the pane listed and its copy running, and a yes closes the
  // space with it. `herdr-app status` lists each open overlay by its mod's name, the question's CONFIRM (overlaysOpen), so
  // past the wait the copy asks it, one ask in flight at most and once a loop check, and the pane comes back once an answer
  // lists no CONFIRM: his No, or a click on the dimmed window around the dialog, closes it. No answer (none in SHUT_ASK_MS,
  // not JSON): it asks again at the next check. One alone in its space's only tab comes back too, its words saying that
  // closing it would close its space (its ✕ leaves it: closeMine).) Whether it asked.
  unshut(cx) {
    if (!this.shutting() || Date.now() - (this.shutAt ?? Date.now()) < SHUT_WAIT_MS) return false;
    const now = Date.now();
    // (A stamp, as claimMoved's: an ask cut off after its await, no finally run, is free past OVERLAY_STALE_MS.)
    if (this.shutAsk && now - this.shutAsk >= OVERLAY_STALE_MS) this.shutAsk = false;
    if (this.shutAsk) return false;
    this.shutAsk = now;
    cx.spawn(async cx => {
      let open = null;
      try { open = await overlaysOpen(SHUT_ASK_MS); } finally { this.shutAsk = false; }
      if (open === null || open.includes(CONFIRM)) return;
      this.shutBack(cx);
    });
    return true;
  }
  // ((FIX-2Cb, CAP-2Cm's what's left 3; the lead's call) His click in the blank pane, past SHUT_WAIT_MS: it comes back, as
  // unshut brings it once Herdr's status lists no "Close space?". With `herdr-app status` never answering (not found, the Mac
  // stalled, not JSON) the pane stayed blank for good. The click is itself the answer: while Herdr's question is open its
  // dialog's dim covers the window and takes every click (v0.1.21 window.rs, an OverlayKind::Dialog: absolute, inset_0,
  // occlude; a click on the dim closes it), so a click that reaches this pane means no question is open. Within
  // SHUT_WAIT_MS it does nothing: a Herdr that's only late may still carry the close out.)
  shutClick(cx) {
    if (!this.shutting() || Date.now() - (this.shutAt ?? Date.now()) < SHUT_WAIT_MS) return;
    this.shutBack(cx);
  }
  // The pane back from a close Herdr didn't carry out (unshut, shutClick): nothing counts it as closing (Nav keptOpen, while
  // Herdr still lists it), its view drawn again, the hint line saying it didn't close. Whether it came back.
  // ((FIX-2Cb, REV-CAP-2Cm's Nit 2) The tail "so it stays, showing no space" went: the pane shows the empty grid, and once the
  // note is done its hint line says "This pane shows no space yet: …".) ((FIX-2Cf, REV-FIX-2Cb's Nit 1) What closing does
  // comes first, "Herdr didn't close this pane" after it: the hint line cuts its words to the pane's width (draw.js hintLine,
  // look.js fit: (W - 64) / 7.8 characters, the last one "…"), so a docked pane too narrow for both cuts the less needed
  // half. "Its ✕ closes it" is whole down to 189 px, "Closing it would close its space" down to 322 px. (After "Herdr didn't
  // close this pane" it was cut below 423 px with company, 556 px alone in its space's only tab.) Nothing shows a cut hint
  // line whole: comet draws no tooltips, and the hint line takes no hover.)
  shutBack(cx) {
    if (this.closed || this.shutSeen !== true || !this.nav.keptOpen()) return false;
    this.shutSeen = false;
    this.shutAt = null;
    // ((FIX-2Cc, REV-MERGE-2M2j's issue 2; named in MERGE-2M2j's msg-4) A move's close Herdr refused ends its moving stamp
    // here, the refusal known (SHUT_WAIT_MS on), not CLOSING_MS (60 s) after the move: a pick and a track in the pane come
    // back, then Herdr closing it for real within the minute, read the close as a move (nav.js movingNow) and kept the
    // tracking and what narrowed the view, and on Init the terminals.) ((MERGE-2M2l) Here in shutBack, where FIX-2Cb moved
    // unshut's success path, so his click that brings the pane back (shutClick) ends it too.)
    this.nav.moving = 0;
    const mine = this.nav.myPane(), lone = Boolean(mine) && this.nav.lone(mine);
    this.say(this.backSaid(lone), cx);
    // ((FIX-2Cg) Its words follow the panes while it shows: backNow.)
    this.note.back = true;
    this.refresh({ top: true, map: true, insp: true, hint: true }, cx);
    cx.notify();
    return true;
  }
  // ((FIX-2Cg) The come-back words (shutBack, backNow): what its ✕ does, then that Herdr didn't close it. LONE: the pane is
  // alone in its space's only tab (nav.js lone), so its ✕ leaves it standing (closeMine).) ((FIX-2Cv7, item 6; REV-FIX-2Cv6's
  // Nit 10) Alone, "Herdr didn't close it" (56 characters, whole at 540 px with some to spare): "… · Herdr didn't close this
  // pane" (63) was drawn "…this p…" there.)
  backSaid(lone) { return lone ? "Closing it would close its space \u00b7 Herdr didn't close it" : "Its \u2715 closes it \u00b7 Herdr didn't close this pane"; }
  // ((FIX-2Cg, REV-FIX-2Cf's probe N; the lead's call) The come-back note says only what's true for its whole NOTE_MS. What
  // its ✕ does follows the panes (closeMine leaves a pane alone in its space's only tab standing), and a terminal joining
  // its tab or its space while the note showed left "Closing it would close its space" for the rest of its 6 s, its ✕ then
  // closing it. Each loop check while it shows, Herdr listing the pane, its words are those for the panes as they are now
  // (lone()): a pane with company's, and back once it's alone again. (Its "lone" state's words follow the panes too:
  // loneNow.) An empty list from Herdr tells nothing (they stay as they are); the note keeps its time and the part it's on.)
  backNow(_cx) {
    const n = this.note;
    if (!n?.back || this.closed || this.form !== "pane" || !(Date.now() < n.until) || this.shutting()) return;
    const mine = this.nav.myPane();
    if (!mine || !(panes() ?? []).some(p => p?.pane === mine)) return;
    const said = this.backSaid(this.nav.lone(mine));
    if (said === n.text) return;
    n.text = said;
    this.showHint(true);
  }
  // ((FIX-2Cb, REV-CAP-2Cm's Nit 1; the lead's call) A pane's "lone" words (its ✕ left it standing as its space's only pane:
  // nav.js closeMine) follow the panes as they are. lone() counts a pane whose close is asked as gone, so a ✕ while another
  // pane of the space is closing leaves this one standing, and when Herdr never carries that other close out (its copy takes
  // it back past SHUT_WAIT_MS, or its marks run out: comet.closing's CLOSING_MS, CLOSING once Herdr stops listing it) the
  // words "This pane is its space's only pane" were untrue until he acted on it. Each loop check, a pane in that state that
  // Herdr lists and that isn't alone in its space's only tab any more goes to a pane's words showing no space (true whatever
  // comes; its next ✕ closes it, as a pane with company's does).)
  loneNow(cx) {
    if (this.closed || this.form !== "pane" || this.state !== "lone" || this.shutting()) return;
    const mine = this.nav.myPane();
    if (!mine || !(panes() ?? []).some(p => p?.pane === mine) || this.nav.lone(mine)) return;
    this.state = "none";
    this.refresh({ top: true, map: true, insp: true, hint: true }, cx);
    cx.notify();
  }
  joinsBack() { if (joinsIn(HISTORIES.get(this.histKey()))) this.joinShare(); }
  histSecs() { return historyOf(shared(HISTORY)); }
  // ((SHOW-M, show-contract.md §5) What History's caps let go in the view's spaces since their history was last cleared
  // (WHICH "procs" | "files": history.js droppedOf, a space's count), for each Inspector's "+N older let go".)
  // ((TRACK-2Cb; the lead's call on TRACK-2C's choices, Dec 16 2026: a count that can't be narrowed to the target is not shown
  // while the view is narrowed, rather than shown for the whole space) None while a tracked terminal or a search narrows the
  // drawn layout (narrowed()): History's caps let go of the space's entries, not the target's.)
  histDropped(which) { if (this.narrowed()) return 0; const hv = this.histView(); return this.histSpaces().reduce((n, s) => n + hv.droppedOf(s, which), 0); }
  // ((TRACK-2Cb) Whether the drawn layout is narrowed to a target, a tracked terminal or a search (its lens with the target's
  // processes: lens.js narrowLens), so the whole space's counts no reader can narrow to it (History's "+N older let go",
  // comet-core's "+N" left out, the held-back mark: files.js leftOf, heldBackOf) aren't shown.)
  narrowed() { return this.L?.mode === "tree" && this.L.lens?.procs instanceof Set; }
  // ((TRACK-2Cc, REV-TRACK-2C's Low 5) What the process Inspector's comets are, in words: while narrowed, the tracked
  // terminal's and the search's ("every comet in this space" said so while it held the target's alone).)
  listWhat() {
    const t = this.narrowed() ? this.tracked() : null, find = this.narrowed() ? this.filters?.good ?? "" : "";
    if (t && find) return `the comets of ${shown(t.label)} the search matches`;
    if (t) return `the comets of ${shown(t.label)}`;
    if (find) return "the comets the search matches";
    return "every comet in this space";
  }
  // ((TRACK-2Cf, REV-TRACK-2Cb's Nit 7) Whose History the narrowed lists hold, in words to put after "the processes" (the
  // tracked terminal's, the search's), or null when nothing narrows (every process's).)
  histWho() {
    const t = this.narrowed() ? this.tracked() : null, find = this.narrowed() ? this.filters?.good ?? "" : "";
    if (t && find) return `of ${shown(t.label)} the search matches`;
    if (t) return `of ${shown(t.label)}`;
    return find ? "the search matches" : null;
  }
  histOn() { return this.treeOn() && this.histSecs() > 0; }
  // ((SHOW-M2) The setting as its steps read it (chips.js rowLifeOf: 0.5 s to 10 s by halves), as the layout's.)
  histLife() { return rowLifeOf(stepLifeOf(shared(ROWLIFE))); }
  // The spaces the view shows (C2: several in one view, this.spacesShown), else the one shown.
  histSpaces() { const s = Array.isArray(this.spacesShown) && this.spacesShown.length ? this.spacesShown : [this.space?.id]; return s.filter(x => x != null); }
  histOpts(pic, alive) {
    const byId = new Map((pic?.procs ?? []).map(p => [p.id, p]));
    // ((ALERT-2Cb, the owner: "It does not have to wait for me to view") No alerts handed over: History keeps an alert's
    // file by its setting, its caps and the 🧹 as any other, seen or not (H2 kept the unseen ones until seen).)
    // ((SHOW-M) A wrapper or a shell History skips only while its Show switch is off, as the Inspector folds it.)
    const fold = foldOf(pic, showOn(shared(SHOW_WRAPPERS)));
    // ((SHOW-M6, the review of SHOW-M5, finding 9; CRASH2, the review's L9) SHOWN: the spaces this view shows, whose entries
    // History's caps let go last (prune).)
    // ((MOD-2C3, REV-ROWLIFE2 finding 3) STEPS: Row life's changes as History asks for them (history.js take reads them only
    // when an entry needs the rule at a moment).) ((MOD-2C3d, REV-MOD-2C3c finding 4) POLLED: the spaces this view polls in
    // the background (bgSync): History lets go a spent state of a space neither shown nor polled (history.js forget).)
    const now = this.now();
    return { keep: this.histSecs(), life: this.histLife(), floor: floorFor(shared(FLOOR_KEY), now), steps: () => this.stepsNow(now), color: id => { const pr = byId.get(id); return pr?.hue ?? null; }, skip: pr => wrapperOf(pr, fold, byId), alive, shown: this.histSpaces(), polled: [...(this.bg?.keys() ?? [])] };
  }
  // A picture of the space shown, taken (take): what ended or ran out moves below the line, kept per space.
  histTake(pic, now) {
    // ((M5) The shown space's own picture (C2's rawOf: a merged picture's raw one), never the added spaces' entries.)
    pic = this.rawOf?.get(pic) ?? pic;
    const id = pic?.space?.id ?? this.space?.id;
    if (id == null || !this.treeOn()) return;
    const L = this.L, alive = L?.mode === "tree" && L.rowOf instanceof Map ? p => L.rowOf.has(p) && !L.row?.get?.(L.rowOf.get(p))?.gray : null;
    // ((SPEED-2b) History looks again only at what changed: the tree's answer is the same while the layout is (its key),
    // and none past the row life when the layout is the tree's own index of this very picture at this clock with the
    // same row life (aliveLife: its rowOf holds the live paths alone).)
    const raw = this.rawOf?.get(this.pic) === undefined, life = alive !== null && L.ix && L === this.treeReal && L.now === now && L.rowlife === this.histLife() && L.floor === floorFor(shared(FLOOR_KEY), now) && raw;
    this.histView().take(id, pic, now, { ...this.histOpts(pic, alive), aliveKey: alive ? L : null, aliveLife: Boolean(life), log: logOf(pic, this.filters?.health) });
  }
  /** (C2's interface) Every picture of each of the view's tabs' spaces, as they come in the background: its history kept
   * up to date (only the shown one draws). */
  onPicture(space, pic, index = null, n = undefined) {
    if (space == null || !pic || space === this.space?.id) return;
    // ((CRASH2) INDEX, N: the space's poll's History index and the answer's number (bgLoop): fed once for every view.)
    const o = this.histOpts(pic, null);
    this.histView().take(space, pic, Number.isFinite(Number(pic.at)) ? Number(pic.at) : this.now(), index ? { ...o, index, n } : o);
  }
  // (The holds of the history halves: while the pointer is on one, its rows keep their order (point.js listHold): new
  // ones wait, one gone keeps its last words; let go, the half takes its order now.)
  histHold(el, on, cx) {
    const H = this.histHolds ??= { procs: null, files: null }, which = el === "insp-hist" ? "procs" : "files";
    // ((SHOW-M2, the review's finding 5) Held without the lost row: withLost adds the count's row at the end afresh each time.)
    if (on && this.histOn()) { if (!H[which]) H[which] = listHold((which === "procs" ? this.D?.hist ?? [] : this.F?.hist ?? []).filter(h => !h?.lost), which === "procs" ? h => h.id : h => h.path); return; }
    if (on || !H[which]) return;
    H[which] = null;
    if (this.pic) this.refresh({ insp: true }, cx);
  }
  histHeld(which, rows) { const H = this.histHolds?.[which]; return H ? holdList(rows, H, which === "procs" ? h => h.id : h => h.path) : rows; }
  // The history rows of the spaces shown, newest first.
  histProcs() { return this.histOn() ? this.histNarrow(this.histView().procs(this.histSpaces()), "procs") : []; }
  histFiles() { return this.histOn() ? this.histNarrow(this.histView().files(this.histSpaces()), "files") : []; }
  // ((TRACK-2C; the owner, Dec 16, of a view tracking his terminal: "comet is a visual debugger"; ((TRACK-2Cc) a search
  // narrowing the same way is the lead's call, stated to him without objection, not his words) A narrowed view's history halves (the drawn layout's lens
  // with its target, lens.js narrowLens): its target's alone. A process below the line is the target's when it's one of the
  // visible set's (NV.procs) or, ended, it ran in the tracked terminal (its row's `terminal`) and matches the search (the
  // bar's pattern over its name and command line, as the search reads a running one); a file keeps only its touches by the
  // target's processes, living or ended, its kinds, counts, colours and triangle worked out from those (as History's
  // fileEntry does), and goes when none is left. The groups' lines and "+N older let go" stay as they are: History's caps
  // let go of the space's entries, not the target's (main.js histDropped). Kept while the rows and the target are the same.)
  histNarrow(rows, which) {
    const NV = this.L?.lens?.procs ? this.L.lens : null;
    if (NV === null || !Array.isArray(rows)) return rows;
    const t = this.tracked(), find = this.filters?.good ?? "", key = `${NV.pkey}\u0000${t?.terminal ?? ""}\u0000${find}`;
    const M = this.histNarrowMemo ??= { procs: null, files: null };
    if (M[which] && M[which].rows === rows && M[which].key === key) return M[which].out;
    const p = find ? pattern(find) : null, re = p?.ok ? p.re : null;
    let matchOK = true;
    const pred = h => {
      if (NV.procs.has(h.id)) return true;
      if (t && h.terminal !== t.terminal) return false;
      if (!re || !matchOK) return !re;
      try { re.pass?.(); return matches(re, { name: h.name, argv: [h.cmd ?? ""] }); } catch (_) { matchOK = false; return false; }
    };
    let out;
    if (which === "procs") out = rows.filter(h => !h || h.lost || h.group || typeof h.id !== "string" || pred(h));
    else {
      const ids = new Set(NV.procs), hues = new Map();
      for (const h of this.histView().procs(this.histSpaces())) if (h && typeof h.id === "string" && !h.lost && !h.group) { if (h.color) hues.set(h.id, h.color); if (pred(h)) ids.add(h.id); }
      const colorOf = id => this.histColor(id) ?? hues.get(id) ?? null;
      out = [];
      for (const h of rows) {
        if (!h || h.lost || h.group || typeof h.path !== "string") { out.push(h); continue; }
        const who = (h.who ?? []).filter(w => ids.has(w?.id));
        if (who.length === (h.who ?? []).length && who.length) { out.push(h); continue; }
        const gone = (h.kinds ?? []).some(x => x.k === "gone") && who.some(w => w?.t && Number.isFinite(Number(w.t.gone)));
        if (!who.length && !gone) continue;
        out.push(histFileThrough(h, who, gone, colorOf));
      }
    }
    M[which] = { rows, key, out };
    return out;
  }
  // ((SHOW-M5) The files history half through the chips' lens (the tree's, L.lens), as the video's files Inspector lists
  // the kinds on below its line too: a file with a touch of a kind on, its kinds and touches only those, its time its newest
  // kept touch's, newest first; an alert's file whole while ⚠ is on. Kept while the rows and the lens are the same.)
  histLens(rows) {
    const lens = this.L?.lens ?? null;
    if (!lens) return rows;
    // ((SHOW-M6, the review of SHOW-M5, finding 11) Kept while the rows, the lens's kinds and the alerts' paths are the
    // same: each visible-set pass makes a new lens with a new Set of alert paths.)
    const ak = lens.alert ? [...lens.alerts].join("\u0000") : "", c = this.histLensMemo;
    if (c && c.rows === rows && c.key === lens.key && c.ak === ak) return c.out;
    const out = [];
    for (const h of rows) {
      if (!h || h.lost || h.group || typeof h.path !== "string") { out.push(h); continue; }
      if (lens.alert && lens.alerts.has(h.path)) { out.push(h); continue; }
      const kinds = (h.kinds ?? []).filter(x => lens.kinds.has(x.k));
      if (!kinds.length) continue;
      if (kinds.length === (h.kinds ?? []).length) { out.push(h); continue; }
      // ((SHOW-M6, changes-protocol.md "Per-kind times in a file's who rows") A program's touches of the kinds on: its row's
      // kinds' times (t) when it has them, the newest of those its time.)
      const who = [];
      for (const w of h.who ?? []) {
        if (w?.t && typeof w.t === "object") {
          let at = -Infinity, k = null;
          for (const x in w.t) if (lens.kinds.has(x) && Number(w.t[x]) > at) { at = Number(w.t[x]); k = x; }
          if (k !== null) who.push(k === w.k && at === w.at ? w : { ...w, k, at });
        } else if (lens.kinds.has(w?.k)) who.push(w);
      }
      const at = who.reduce((a, w) => Number.isFinite(w.at) && w.at > a ? w.at : a, -Infinity);
      out.push({ ...h, kinds, who, last: Number.isFinite(at) ? Math.min(at, h.last ?? at) : h.last });
    }
    // (Newest first by the kept touches' times; a list with group rows keeps its order.)
    const sorted = out.some(h => h?.group) ? out
      : [...out.filter(h => h && !h.lost).sort((a, b) => (b.last ?? -Infinity) - (a.last ?? -Infinity)), ...out.filter(h => h?.lost)];
    this.histLensMemo = { rows, key: lens.key, ak, out: sorted };
    return sorted;
  }
  // ((M5, the lead's ruling: checklist 58) Path P (of SPACE's picture: the shown one's when absent) as the tree places it:
  // ~/…, $TMPDIR/… or /… (T2's places), the shown space's own files too; an added space's relative path from its folder.)
  pathView(p, space = null) {
    const PL = this.L?.mode === "tree" ? this.L.places : null;
    if (!PL?.abs || !PL?.show || typeof p !== "string") return p;
    if (space != null && space !== this.space?.id && !/^(~|\$TMPDIR|\/)/.test(p)) {
      const f = (this.L.spaces ?? []).find(s => s.id === space)?.folder ?? this.nav.spaceOf(space)?.folder ?? null;
      if (typeof f === "string" && f.startsWith("/")) return PL.show(p ? `${f.replace(/\/+$/, "")}/${p}` : f);
    }
    return PL.show(PL.abs(p));
  }
  // (describe) The comet list in tree mode with History on: running ones above the line, history below it.
  histDescribe(D) {
    // ((R2F-a) Several spaces in one view: each list grouped under its spaces' names (spaceGroups), History off too.)
    if (!D || D.kind !== "space" || !this.histOn()) { if (D) { D.half = null; if (D.kind === "space") D.procs = this.spaceGroups(D.procs, this.procSpace()); } return D; }
    // (Running ones only, each indented under the running ones it came from.)
    const stack = [], live = [];
    for (const p of D.procs) {
      while (stack.length && stack[stack.length - 1].d >= p.depth) stack.pop();
      const up = stack.reduce((n, s) => n + (s.on ? 1 : 0), 0);
      stack.push({ d: p.depth, on: Boolean(p.running) });
      if (p.running) live.push(p.depth === up ? p : { ...p, depth: up });
    }
    D.procs = live;
    // (Its head: the live count, as the files Inspector's.)
    D.title = num(live.length);
    D.procs = this.spaceGroups(live, this.procSpace());
    // ((SHOW-M, show-contract.md §5) Its oldest end: what History's caps let go, counted (halves.js withLost).)
    D.hist = withLost(this.spaceGroups(this.histHeld("procs", this.histProcs()), h => h.space), this.histDropped("procs"));
    // ((FIX) The line fixed in the middle whatever the counts (the owner's choice; P3b's halfFit reverted).)
    D.half = halfSizes(listBoxH(this.inspH()) - 2 * LIST_GAP, true);
    D.hlist = halfWindow(D.hist.length, D.half.hist, halfTopOf(D.hist, this.histScroll.procs, this.space?.id ?? null, h => h.id), true);
    this.histScroll.procs = halfAnchor(D.hist, D.hlist.top, this.space?.id ?? null, h => h.id);
    // ((R2F-a) What just ended slides across the line from its live row (slideCheck).)
    this.slideCheck(D);
    return D;
  }
  // (drawInsp) The process Inspector's line and history half, or null. ((R2F-a) CX: the slides' one timer.)
  histInspHalves(cx = null) {
    const D = this.D;
    if (!D?.half?.line || !D.hlist) return null;
    // ((P3) The rows' room as the Inspector's (draw.js inspector): less its padding and its border.)
    const inner = this.panelAt().w - 40 * U - 3 * U, now = this.now(), fade = this.fadeHook(), rows = [];
    // ((R2F-a) The rows sliding across the line (drawn in it); their history rows built once they've landed.)
    const over = this.slidesNow(D, inner, now, cx), sliding = this.slides;
    for (let i = D.hlist.from; i < D.hlist.to; i++) {
      const h = D.hist[i];
      if (h.group) rows.push([i, groupRow(h, "insp-hgroup", inner)]);
      else if (h.lost) rows.push([i, lostRow(h, "insp-hlost", inner)]);
      else if (!sliding?.has(String(h.id))) rows.push([i, histProcRow({ ...h, color: h.color ?? this.histColor(h.id) }, this.act, inner, now, { fade, lensDim: this.lensDim() })]);
    }
    // ((R2F-a) The history's count: its processes, not the spaces' groups ((SHOW-M) nor the lost row).)
    const n = D.hist.reduce((a, h) => a + (h.group || h.lost ? 0 : 1), 0);
    return { live: D.half.live, line: slideLine("insp-line", n, over),
      hist: halfList("insp-hist", D.hlist, rows, (e, cx) => this.histWheel("procs", e, cx), (on, cx) => this.act.hover({ id: "insp-hist", kind: "insp-hist-list", n }, 1, on, cx)) };
  }
  histColor(id) { const pr = (this.pic?.procs ?? []).find(p => p.id === id); return pr?.hue ?? null; }
  // ((SHOW-M5, finding 12) How far behind comet-core is now: a repeat answer's (lagNow) while its picture is the one shown,
  // else the shown picture's own.)
  behindMs() { const L = this.lagNow; return L && L.seq === this.pic?.seq ? L.ms : this.pic?.behind_ms; }
  // ((SHOW-M8, changes-protocol.md's last section) The badge's seconds now (an answer's lag_s: comet-core counts them), the
  // same way: a repeat answer's while its picture is the one shown, else the shown picture's own.)
  lagS() { const L = this.lagNow; return L && L.seq === this.pic?.seq ? L.s : this.pic?.lag_s; }
  // ((SHOW-M8) Whether the badge's seconds now aren't the ones the bar drew last (lagDrawn, drawTop's; 0: none drawn).)
  lagDue() { return (lagSecs(this.lagS()) ?? 0) !== (this.lagDrawn ?? 0); }
  // ((SHOW-M5) The process Inspector's dimming by the chips (lens.js lensLevel on the tree's layout), in tree mode.)
  // ((SHOW-M7, job 2) Right after a chip's click, until the layout that comes with it, the click's own lens and bright
  // processes (chipClick: lensNow, made on this layout).)
  // ((MEM-2C2, the review of MEM-2C's finding 1) Both looked up when the closure is called, not when it's made: it stays in
  // the last drawn frame (the process Inspector's rows), and one that held the layout kept it, after a cut in a hidden
  // window's spell a second node tree, until the Inspector drew again.)
  lensDim() { return this.treeOn() ? id => { const N = this.lensNow; return lensLevel(N && N.L === this.L ? N : this.L, id); } : null; }
  /** ((SHOW-M7, job 2: the owner likes things to snap; SHOW-M6 saw the fades start 0.13-0.36 s after a click on the busy
   * reel, the video's at once) A chip's click in two turns. The first, the click's own: the chips' state; the processes
   * the new lens shows bright, from the live files the chips count (LiveCounts.brightUnder: L.bright's rule) instead of a
   * layout; the process Inspector's dims (lensNow), the cables' and ripples' fades and each kind's level set from where
   * they are (Flow.lensTargets); the bar, the Inspector and the hint drawn. The second, once the frame that draws them has
   * been drawn (drawInsp asks for it, a timer at CLICK_REST_MS else): the layout with the new lens and everything it
   * draws (the tree's rows leaving and coming, the files Inspector), as the click made it in one turn before. The PC's
   * busy reel: the click's own turn took 10-213 ms there (the tree's layout up to 125 ms, the files Inspector's rows up
   * to 73 ms), so the dims and fades waited for it. Whether it could: a tree layout, the chips' counts as of it, no
   * search, no tracking.) */
  chipClick(cx) {
    const F = this.filters, L = this.L, pic = this.pic;
    if (L?.mode !== "tree" || !pic || !cx?.timer || F.good || F.typing || this.tracked()) return false;
    this.counts();
    const C = this.liveCounts;
    // ((POLISH-2Cg, item 4) On a layout drawn on a first frame back the live files are counted as of now (counts), so their
    // clock may be past the layout's.)
    if (!C || C.pic !== pic || (C.now !== L.now && !(BACK_LAYOUTS.has(L) && C.now > L.now))) return false;
    // ((FIX-2Cy5, the continuation's step 2: item 1 left the drawn live counts the drawn picture's while a stage runs, so a
    // click after a staged picture's or relayout's counts stage, which took the one-turn path above while LiveCounts held
    // that stage's picture or clock, took its two turns and the third: the lit chip and the dims in its first frame, its
    // layout a frame on, its files Inspector's rows, head and the strip's count two frames on (frame 1 drew the click's lens's
    // tree beside the head's and the strip's counts from before the click: 1,662 beside the read lens's 775). The click's own
    // counts land at once: its one turn, as before item 1 (St.countsRan: countsStage), every part of its answer in its first
    // frame.)
    // ((FIX-2Cy6, item 1; REV-FIX-2Cy5's Low 1) Not once a relayout made at once has marked the stage to begin again
    // (stage.again: the click before's one turn, relayout()): that relayout took the counts for the drawn layout, so a second
    // click there takes its two turns, its chip and dims in its first frame, as on 07b961eb (c7633d40: its one turn, 10.3-11.3
    // ms in node against 1.8-2.2, the whole layout before them); stageAgain lets the mark go for the stages run again.)
    if (this.stage?.countsRan && !this.stage.again) return false;
    // ((SHOW-M8, the review of SHOW-M7's finding 2) A staged picture or relayout begun before the click begins again from
    // its visible set with the new chips, as relayout() has it: committed between the two turns with the old chips', it
    // would put their dims and cables back.)
    if (this.stage) this.stage.again = true;
    // (As of now, as the layout a frame on: the live files kept as of the drawn layout, those that ended since left out.)
    const lens = F.lens(pic), life = L.rowlife * 1000, now = Math.max(L.now, this.now());
    const bright = lens ? C.brightUnder(lens, now, life, L.floor, L.alarmK ?? null) : null;
    this.lensNow = { lens, bright, L };
    this.flow?.lensTargets?.(lens, bright, this.flowNow());
    // ((LAYOUT-2C4, the review of LAYOUT-2C3's issue 4) A click before the click before's third turn (after its second, no
    // frame between): that turn let go and the files rows left out of this refresh. They'd be the click before's lens's,
    // made here by the full way (14-51 ms on the PC) before this click's dims are drawn; this click's own third turn makes
    // its own.)
    const late = this.filesRest ? { due: false, armed: false } : null;
    if (late) this.filesRest = null;
    this.refresh(late ? { top: true, insp: true, hint: true, filesLater: late } : { top: true, insp: true, hint: true }, cx);
    // ((SHOW-M8, finding 1) Below wide the chips are the files strip's (stripChips): the strip drawn in this frame too, the
    // clicked chip lit with the dims.)
    this.chipsDrawn();
    // (The flow's parts drawn in that frame too: the cables' and ripples' fades are stepped by the flow's frames, and the
    // layout's turn after it would hold the next one back.)
    { const part = this.mapPart, key = { key: this.pk }; part?.tails?.set_props?.(key); part?.circles?.set_props?.(key); }
    this.flowNext(cx);
    if (!this.clickRest) {
      const R = this.clickRest = { at: Date.now(), armed: false };
      cx.timer.after(CLICK_REST_MS, cx => { if (this.clickRest === R) this.clickRestNow(cx); });
    }
    return true;
  }
  // ((SHOW-M7, job 2) The click's second turn: the layout with the chips as they are now, and what it draws (the filters'
  // change, as a click made it before).)
  clickRestNow(cx) {
    if (!this.clickRest) return;
    this.clickRest = null;
    // ((SHOW-M8, finding 3) Let go before the layout (no render runs in between): one that throws or is cut off leaves the
    // dims the drawn tree's, and keeps no layout alive.)
    this.lensNow = null;
    if (this.closed) return;
    // ((LAYOUT-2C, the review of mod-2c's finding 8) The layout and what it draws marked (turnWork): Herdr cutting this turn
    // off (it took up to ~200 ms on the PC's busy reel) left the old chips' rows and dims until the next layout; cutMark sees
    // the mark and cutOff lays the picture out again.)
    // ((LAYOUT-2C2, the review's issue 7) Put back in a finally: Herdr's cut runs none, a throw does; an earlier job's kept.)
    const w0 = this.turnWork;
    this.turnWork = w0 || Date.now();
    // ((LAYOUT-2C3, option 1: the rows first) The files Inspector's rows (filesShown: 14-51 ms of this turn in the PC's real
    // app, 126 once) a frame after the tree's: refresh leaves them to filesRestNow (R.due), which the frame drawing the
    // tree's rows asks for (drawWorld), or FILES_REST_MS on. The dims, the chip and the cables' fades are the first turn's,
    // as before. ((MERGE-2M2i) The files strip's count below wide follows the rows as they're made: filesShown.)
    const R = FILES_LATER.on ? { due: false, armed: false } : null;
    this.filesRest = R;
    try { this.filters.changed(null, cx, R ? { filesLater: R } : null); } finally { this.turnWork = w0; }
    if (R && this.filesRest === R) {
      if (!R.due) this.filesRest = null;
      else cx?.timer?.after?.(FILES_REST_MS, cx => { if (this.filesRest === R) this.filesRestNow(cx); });
    }
  }
  // ((LAYOUT-2C3, option 1) The click's third turn: the files Inspector's rows for the layout the second turn drew, as its
  // refresh made them before (filesShown; a hovered row gone: the pointing let go, the hint's words again), marked as the
  // second turn is (turnWork: Herdr cutting it off is seen and the picture laid out and drawn again, cutOff; the rows'
  // cache is changed in place only by its quick way, which a lens's going off on the same picture keeps whole: no row
  // made). ((MERGE-2M2i) The files strip below wide, whose count is these rows': drawn again with them, by filesShown.)
  filesRestNow(cx) {
    const R = this.filesRest;
    if (!R) return;
    this.filesRest = null;
    if (this.closed || !this.pic) return;
    const w0 = this.turnWork;
    this.turnWork = w0 || Date.now();
    try {
      const n = this.hovers.length;
      this.filesShown(cx);
      if (this.hovers.length !== n) this.pointLeft(cx);
      this.showHint(false);
    } finally { this.turnWork = w0; }
  }
  // The wheel over a history half (WHICH: "procs" | "files"): it scrolls on its own, at most once a frame.
  histWheel(which, e, cx) {
    cx.stop_propagation();
    const dy = fin(e?.delta?.y), D = which === "procs" ? this.D : this.F, rows = D?.hist ?? [], W = D?.hlist;
    if (!dy || !W || !rows.length) return;
    // ((S2C, FIX item 6) A history half's wheel, the files Inspector's or the process Inspector's, is that Inspector's too:
    // a gesture until it settles (filesWheel).)
    this.wheelAt = Date.now();
    const N = halfWindow(rows.length, W.h, W.top - dy / (this.zoom || 1), true);
    if (N.top === W.top) return;
    D.hlist = N;
    this.histScroll[which] = halfAnchor(rows, N.top, this.space?.id ?? null, which === "procs" ? h => h.id : h => h.path);
    if (this.histWait) { this.histLater = (this.histLater ?? new Set()).add(which); return; }
    this.histWait = true;
    this.histRedraw(which);
    cx?.timer?.after(FRAME_MS, cx => { this.histWait = false; const l = this.histLater; this.histLater = null; if (l && !this.closed) for (const w of l) this.histRedraw(w); });
  }
  histRedraw(which) {
    if (which === "procs") this.insp?.set_props({ key: this.pk }); else this.filesRedraw?.();
    // (A history row no longer built: its hover ended, GPUI tells no exit for a part gone.)
    const D = which === "procs" ? this.D : this.F, pre = which === "procs" ? "insp-hist:" : "files-hist:", key = which === "procs" ? h => h.id : h => h.path;
    const built = new Set((D?.hist ?? []).slice(D?.hlist?.from ?? 0, D?.hlist?.to ?? 0).map(h => `${pre}${key(h)}`)), n = this.hovers.length;
    this.hovers = this.hovers.filter(h => !h.el.startsWith(pre) || built.has(h.el));
    if (this.hovers.length !== n) this.showHint(false);
  }
  // The 🧹: both Inspectors' history and the tree's gray rows (T2's clearGray) cleared for the spaces shown.
  clearHistory(cx) {
    const had = this.histView().clear(this.histSpaces(), this.now());
    if (typeof this.clearGray === "function") this.clearGray(cx);
    this.histScroll = { procs: null, files: null };
    // ((FIX-2Cv8, item 4; REV-FIX-2Cv7's Nit 4) "Nothing in the history to clear" says how the history stands, so it ends when
    // something comes into it (a process ending within its 6 s puts gray rows there and lights the 🧹 under the note), as
    // the other notes about a state do; what the click did ("History cleared: …") keeps its 6 s.)
    this.say(had ? "History cleared: both Inspectors' and the tree's gray rows; from now on only new things show" : "Nothing in the history to clear", cx, had ? null : () => !this.histAny());
    if (this.pic) { this.relayout(); this.refresh({ map: true, insp: true, hint: true }, cx); }
    this.nest?.set_props({ key: this.pk });
  }
  // ((H2) History rows keep ageing ("1 s ago", "2 s ago"... then each minute): the Inspectors drawn again when the words
  // would change, one timer at a time, none while nothing's below the lines.)
  histTickSoon(cx) {
    if (this.histTicking || !cx?.timer || this.closed) return;
    const now = this.now(), ages = [...this.histProcs().map(h => now - h.ended), ...this.histFiles().map(h => now - h.last)];
    if (!ages.length) return;
    const young = Math.min(...ages), ms = ageTickMs(young), second = Math.round(Math.max(0, young) / 1000) < 59;
    this.histTicking = true;
    cx.timer.after(Math.max(50, ms), cx => {
      this.histTicking = false;
      if (this.closed || !this.pic || !this.histOn()) return;
      // ((M8b) A second's step (SECOND: ageTickMs's) may leave the files Inspector to the pictures: filesFolded.)
      if (hostWindow()?.visible !== false && this.nav.onScreen()) this.refresh({ insp: true, aged: second }, cx);
      this.agedAt = Date.now();
      this.histTickSoon(cx);
    });
  }
  // ((FIX-2Co2, item 7; REV-MERGE-2M2l's part split, his reel's frames 366-398) The run times the Inspector shows (the comet
  // list's running rows in view, a picked running process's) count on as a clock does. Each is written to the second as the
  // Inspector is described (words.js clock) and was written again only when it was described for something else (a picture,
  // a layout, a death's layout), so a time showed its new second up to a second late (on his reel 245 of 428 frames drew
  // one late), and on the merged head, polish's once-a-second layout 16 ms sooner after a return and fixa's death's layout
  // half a second later, one read a second behind for half a second where every branch showed it on time. Now the next
  // second of any of them draws the Inspector again with each time as of then (runRetime: the times alone, its rows as
  // described), one timer at a time (a sooner one replaces it), none while none runs or Herdr draws none of the copy
  // (offSeen; back on screen drawnAgain writes them as of the first frame back and starts it again).)
  // (RUNROWS: [row, its process's start] for each running process whose time D shows; DRAWN: the comet list's rows in view.)
  runRows(drawn = false) {
    const D = this.D, pic = this.pic, out = [];
    if (!D || !pic) return out;
    // ((FIX-2Cz, item 5; REV-FIX-2Co's issue 1; the lead's call on the tick's cost: exact times, no tick while folded) None in
    // view while the process Inspector is folded into its strip (procsFolded: drawn 0 px wide, under 900 px of comet's width,
    // as his docked panes are): the tick redrew a folded list about 12.5 times a second on his reel. drawInsp writes the
    // times again and starts the tick as it slides out or unfolds.)
    if (drawn && this.procsFolded()) return out;
    const add = r => { const pr = r?.running ? picProc(pic, r.id) : null, t0 = Number(pr?.started); if (pr?.running && Number.isFinite(t0)) out.push([r, t0]); };
    if (D.kind === "space") { const L = D.procs ?? [], W = drawn ? D.list : null; for (let i = W ? Math.max(0, W.from) : 0, n = W ? Math.min(L.length, W.to) : L.length; i < n; i++) add(L[i]); }
    else if (D.kind === "proc") add(D);
    return out;
  }
  // ((FIX-2Cz, item 5) Whether the process Inspector is drawn 0 px wide, folded into its strip (list.js procsHidden: its rows
  // in a 0-wide clipped box once its box has narrowed to nothing on its spring).)
  procsFolded() { return Boolean(this.list?.on?.() && this.list.procsHidden()); }
  // (Each run time D shows written as of NOW; whether one changed.)
  runRetime(now = this.now()) {
    let moved = false;
    for (const [r, t0] of this.runRows()) { const s = runClock(now - t0); if (r.time !== s) { r.time = s; moved = true; } }
    return moved;
  }
  runTickSoon(cx) {
    if (!cx?.timer || this.closed) return;
    const now = this.now();
    let next = Infinity;
    for (const [, t0] of this.runRows(true)) { const t = t0 + (Math.floor(Math.max(0, now - t0) / 1000) + 1) * 1000; if (t < next) next = t; }
    if (!Number.isFinite(next) || (this.runDue != null && this.runDue <= next && this.runDue > now)) return;
    const gen = this.runGen = (this.runGen ?? 0) + 1;
    this.runDue = next;
    cx.timer.after(Math.max(1, Math.ceil(next - now)), cx => {
      if (gen !== this.runGen) return;
      this.runDue = null;
      if (this.closed || !this.pic || this.offSeen()) return;
      // ((FIX-2Cz, item 5) Folded since it was armed: it stops, nothing drawn (drawInsp starts it again).)
      if (!this.runRows(true).length) return;
      if (this.runRetime()) this.insp?.set_props({ key: this.pk });
      this.runTickSoon(cx);
    });
  }
  // What the 🧹's words and look say: anything below either line.
  histAny() { return this.histProcs().length > 0 || this.histFiles().length > 0; }
  // (Pointing) What the history tells the links: a history process's files at its moment, the history processes that
  // touched a path, a history file's touchers (point.js linked's H).
  histLinks() {
    return { proc: id => this.histOn() ? this.histView().proc(id, this.histSpaces()) : null,
      file: p => this.histOn() ? this.histView().file(p, this.histSpaces()) : null,
      touchers: p => this.histOn() ? this.histView().touchers(p, this.histSpaces()) : [] };
  }
  // The visible set VIS with what a history entry under the pointer names (histNamed) in its boxes and held, those in
  // picture PIC: the tree lays them out at 0 ticks while they're named; the old hold's let-go lays it out again once
  // they aren't (unhold: filters.letGo).
  histUnfold(vis, pic) {
    if (!vis || !(vis.boxes instanceof Set) || !this.hovers?.length) return vis;
    const named = this.histNamed();
    if (!named.length) return vis;
    const inPic = new Set();
    for (const l of [pic?.files, pic?.outside]) for (const e of l ?? []) if (e && typeof e.path === "string") inPic.add(e.path);
    if (!(vis.held instanceof Set)) vis.held = new Set();
    for (const p of named) if (inPic.has(p)) { vis.boxes.add(p); vis.held.add(p); }
    return vis;
  }
  // ((H2) The paths a history entry under the pointer names (pointed(): the tree's temporary unfold): a history process's
  // files at its moment (the newest UNFOLD_MOST), a history file.)
  histNamed() {
    const paths = [];
    for (const { it, el } of this.hovers) {
      if (el.startsWith("insp-hist:")) { const h = this.histLinks().proc(String(it?.pid ?? el.slice(10))); if (h) for (const f of h.files.slice(0, UNFOLD_MOST)) paths.push(f.path); }
      else if (el.startsWith("files-hist:")) paths.push(el.slice(11));
      else if (el.startsWith("moment-row:") && typeof it?.path === "string") paths.push(it.path);
    }
    return paths;
  }
  // The moment for process P's id REF: a history process's entry, else the live one's files in its last row life (null:
  // neither). {id, name, count, color, live, started, ended, files, more}.
  momentOf(ref) {
    const h = this.histLinks().proc(ref);
    // ((MOD-2C4) A folder's own entry written with its slash.)
    if (h) return { ...h, files: h.files.map(f => ({ ...f, view: this.pathView(f.path, h.space) + (f.dir ? "/" : "") })), color: h.color ?? this.histColor(h.id), live: false, hist: true };
    const pr = (this.pic?.procs ?? []).find(p => p.id === ref);
    if (!pr || !this.treeOn()) return null;
    // (The picture's files by path, made once a picture.)
    if (this.histIdx?.pic !== this.pic) { const m = new Map(); for (const l of [this.pic.files, this.pic.outside]) for (const e of l ?? []) if (e && typeof e.path === "string") m.set(e.path, e); this.histIdx = { pic: this.pic, idx: m }; }
    // ((P3) Its files from the picture's entries' `who` (halves.js whoFiles): the engine lists a process's newest 50 only.)
    // ((ROWLIFE-2C2, the review's finding C) A live one's files by the rule now; an ended one's by the rule at its end
    // (rowlife.js ruleAt: the files whose rows were alive when it ended, whatever changes of Row life came since).)
    const mine = whoFiles(this.pic, pr.id), idx = this.histIdx.idx, now = this.now(), end = pr.running ? now : pr.ended ?? now;
    const rule = { rowlife: this.histLife(), floor: floorFor(shared(FLOOR_KEY), now) }, R = pr.running ? { life: this.histLife() * 1000, floor: rule.floor } : ruleAt(end, { ...rule, steps: this.stepsNow(now) });
    const { files, more } = filesAt(mine ? { ...pr, files: mine } : pr, idx, end, R.life, R.floor);
    return { id: pr.id, name: String(pr.name ?? ""), count: Math.max(1, Number(pr.count) || 1), color: pr.hue ?? null, live: Boolean(pr.running), started: pr.started ?? null, ended: pr.ended ?? null, files: files.map(f => ({ ...f, view: this.pathView(f.path, pr.space) + (f.dir ? "/" : "") })), more,
      bin: binWords(pr) };
  }
  // ((H2) What's pointed at changed (pointShown): a process entry, live or history, slides the moment column out with its
  // files; anything else slides it back (kept drawn while it slides, then gone). A history process whose files aren't on
  // the tree: laid out again with them named (pointed(): held), and again as it's let go (the old H2 hold's unhold).)
  momentNow(cx) {
    const P = this.pointing?.P, was = this.moment, ask = this.momentAsk = (this.momentAsk ?? 0) + 1;
    if (P?.kind === "proc") {
      const ref = String(P.ref), h = this.histLinks().proc(ref);
      // (A history process's moment is kept: out at once, its files unfolded on the tree a frame later; a live one's
      // files worked out a frame later, the lights first: each frame's script within its budget with a build's 3,600
      // files (tests/probes/comet-h2).)
      if (h) { this.momentShow(this.momentOf(ref), was); cx?.timer?.after(FRAME_MS, cx => { if (ask === this.momentAsk) this.momentUnfold(cx); }); return; }
      if (cx?.timer) { cx.timer.after(FRAME_MS, () => { if (ask === this.momentAsk && String(this.pointing?.P?.ref) === ref) this.momentShow(this.momentOf(ref), this.moment); }); return; }
      this.momentShow(this.momentOf(ref), was);
      return;
    }
    if (!was?.open) return;
    this.moment = { ...was, open: false, at: Date.now() };
    // ((FIXF-2, N6) Sliding back it takes no new pointer (hover); gone, its parts' hovers go with it (GPUI tells no exit for
    // a part no longer drawn, and a moment row's entry, the deepest, would stand over the files row the pointer is on).)
    cx?.timer?.after(MOMENT_GONE_MS, () => { if (this.moment && !this.moment.open && Date.now() - this.moment.at >= MOMENT_GONE_MS - 1) { this.moment = null; this.momentPart?.set_props({ key: this.pk }); this.momentLet(); } });
    this.momentPart?.set_props({ key: this.pk });
  }
  // ((FIXF-2, N6) The moment column gone: its parts' hovers let go, the hint bar said again when one was there.)
  momentLet() {
    const n = this.hovers.length;
    this.hovers = this.hovers.filter(h => !/^moment-/.test(String(h.el)));
    if (this.hovers.length !== n) this.showHint(false);
  }
  // The moment column out with M (WAS: the one before: its scroll kept for the same process).
  momentShow(M, was) {
    if (!M) return;
    const rows = momentRows(M), W = halfWindow(rows, Math.min(MOMENT_ROWS, Math.max(1, rows)) * HALF_STEP - HALF_GAP, was?.M?.id === M.id ? was.W.top : 0);
    this.moment = { M, W, open: true, at: Date.now() };
    this.momentPart?.set_props({ key: this.pk });
    // (A live process's words in the hint bar now that its moment is out.)
    if (M.live && this.histOn()) this.showHint(false);
  }
  // A history process's files not on the tree: laid out again with them named (pointed(): histUnfold), and again as
  // it's let go (the old hold's unhold).
  momentUnfold(cx) {
    const M = this.moment?.open ? this.moment.M : null;
    if (M?.hist && this.pic && this.L?.rowOf instanceof Map && M.files.slice(0, UNFOLD_MOST).some(f => !this.L.rowOf.has(f.path))) { this.relayout(); this.refresh({ map: true }, cx); }
  }
  momentWheel(e, cx) {
    cx.stop_propagation();
    const m = this.moment, dy = fin(e?.delta?.y);
    if (!m?.open || !dy) return;
    const W = halfWindow(momentRows(m.M), m.W.h, m.W.top - dy / (this.zoom || 1));
    if (W.top === m.W.top) return;
    m.W = W;
    this.momentPart?.set_props({ key: this.pk });
  }
  // The moment column (its part: drawn behind the files Inspector, in its box), sliding out to the room left of it.
  drawMoment(_cx) {
    const m = this.moment;
    if (!m || !this.treeOn()) return div().id("comet-moment-none").size(0);
    // ((M5, the lead's rule: h2-report question 3) On L2's screen: out from the files Inspector's left edge (list.js
    // momentEdge), as wide as its rows need (momentFitW), at least MOMENT_LEAST_PX, at most half the tree's width; over the
    // second pillar and, where the rows reach that far, their right ends; the tree never moves.)
    if (this.list?.on()) {
      const E = this.list.momentEdge(), w = Math.max(MOMENT_LEAST_PX, Math.min(momentFitW(m.M, this.now(), shown), E.most));
      // ((R2F-a) From a strip, nearer its edge: over the second pillar's line.)
      const F = this.geo.files, gap = F.column || F.open ? MOMENT_GAP : MOMENT_GAP_STRIP;
      return momentEl(m.M, { top: MOMENT_TOP, left: m.open ? -w - gap : 0, w, open: m.open }, m.W, this.act, this.now(), shown, { see: this.see?.panels });
    }
    const f = this.filesAt(), v = this.canvas?.v ?? { x: 0, y: 0, z: 1 }, L = this.L;
    let right = -Infinity;
    for (const r of L?.rows ?? []) if (Number.isFinite(r.x) && Number.isFinite(r.w)) right = Math.max(right, (r.x + r.w - v.x) * (v.z || 1));
    const P = momentPlace(0, Number.isFinite(right) ? f.x - right : NaN);
    return momentEl(m.M, { top: MOMENT_TOP, left: m.open ? P.out : 0, w: Math.min(P.w, f.w), open: m.open }, m.W, this.act, this.now(), shown, { see: this.see?.panels });
  }
  // The words of the history's parts on the hint line.
  histHint(it) {
    const now = this.now(), life = this.histLife();
    switch (it.kind) {
      case "hist-proc": { const h = this.histLinks().proc(String(it.pid)); return h ? { text: `${procWords(h, now, life, shown)}${h.cmd && h.cmd !== h.name ? ` \u00b7 ${shown(h.cmd)}` : ""}`, click: null } : null; }
      case "files-hist": { const h = this.histFileShown(it.path); return h ? { text: `${fileWords(h.path, h.who, now, shown)} \u00b7 ${shown(this.pathView(h.path, h.space))}${h.dir ? "/" : ""}`, click: null } : { text: shown(this.pathView(it.path)), click: null }; }
      case "moment-head": { const M = this.moment?.M; return M ? { text: M.live ? procWords({ ...M, live: true }, now, life, shown) : procWords(M, now, life, shown), click: null } : null; }
      case "moment-row": { const M = this.moment?.M, f = M?.files.find(x => x.path === it.path); return f ? { text: `${shown(f.view ?? f.path)} \u00b7 ${shown(M.name)}: ${f.kinds.map(kindSaid).join(", ")}${f.at != null ? ` \u00b7 ${agoOf(now - f.at)}` : ""}`, click: null } : null; }
      // ((TRACK-2Cf, REV-TRACK-2Cb's Nit 7) While narrowed, whose History they hold (histWho: as listWhat names them).)
      case "insp-hist-list": { const who = this.histWho(); return { text: `History: the processes ${who ? `${who} ` : ""}that ended in the last ${this.histWords()}, the newest at the top \u00b7 Scroll: more`, click: null }; }
      case "files-hist-list": { const who = this.histWho(); return { text: `History: the files ${who ? `the processes ${who} touched ` : ""}whose rows ran out in the last ${this.histWords()}, the newest at the top \u00b7 Scroll: more`, click: null }; }
      case "clear-history": return { text: "Clear history: both Inspectors and the tree's gray rows; from now on only new things show", click: "clear it" };
    }
    return null;
  }
  histWords() { const s = this.histSecs(); return s >= 60 ? `${s / 60} min` : `${s} s`; }
  // ((TRACK-2Cc, REV-TRACK-2C's Low 4) History file P as its row shows it: while a target narrows the view, the narrowed
  // History's row (histFiles: the target's touches alone), so its words name no other process; else the whole History's.)
  histFileShown(p) {
    if (!this.narrowed()) return this.histLinks().file(p);
    return (this.histFiles() ?? []).find(h => h && !h.lost && !h.group && h.path === p) ?? null;
  }
  // ---- (R2F-a, round 2's hovering) The guides traced in a pointed process's colour (trace.js; checklist 95, video 25
  // at 10.5-15 s): while a process (a live or history entry, a head) is pointed at, the guides from / down each path to
  // its lit files in its colour, the folders on the way plain; leaving, they fade back with everything else. The layer
  // is drawn with every world (empty and at 0 while nothing's traced, so a trace fades in); the last trace is kept a
  // fade's time after leaving (traceWas), drawn at 0 so it fades out where it was.
  traceNow() {
    const pt = this.pointing, P = pt?.P, L = this.L, G = this.list.geo(), Pl = this.list.places(), h = Math.max(Pl.height, G.tree.h);
    const T = P?.kind === "proc" && pt.lit && L?.mode === "tree" ? traceOf(L, pt.lit) : null, color = T ? this.traceColor(P.ref) : null, on = Boolean(T && color);
    if (on) this.traceWas = { lit: pt.lit, color, until: null };
    else if (this.traceWas) { this.traceWas.until ??= Date.now() + TRACE_MS; if (Date.now() >= this.traceWas.until) this.traceWas = null; }
    const W = on ? { T, color } : this.traceWas ? { T: traceOf(L, this.traceWas.lit), color: this.traceWas.color } : null;
    const els = W?.T ? traceEls(L, G, Pl, W.T, W.color, { built: this.list.built, pinned: this.list.pinned() }) : [];
    return traceLayer(els, on, G.w, h);
  }
  // ---- (R2F-a, round 2: checklist 123; video 28 at 12 s) Several spaces in one view: the process Inspector's live and
  // history lists grouped under thin lines with each space's name (draw.js groupRow): the shown space first, then the
  // added ones in the order they were added (the merged picture's spaces); each group's rows in their own order (a
  // family stays together); a space with no rows in a list has no group there. ROWS: a list (group rows from a hold
  // dropped first: they're made again), SPACE(row): its space (one the picture doesn't name: the shown space's).
  spaceGroups(rows, space) {
    const S = this.pic?.spaces, list = (rows ?? []).filter(r => !r?.group);
    if (!Array.isArray(S) || S.length < 2 || !(this.spacesShown?.length > 1)) return list.length === (rows ?? []).length ? rows : list;
    const by = new Map(S.map(s => [s.id, []])), first = by.get(S[0].id);
    for (const r of list) { const s = space(r); r.space ??= s; (by.get(s) ?? first).push(r); }
    const out = [];
    for (const s of S) { const l = by.get(s.id); if (l.length) out.push({ group: true, id: `group:${s.id}`, space: s.id, name: shown(String(s.name ?? s.id)) }, ...l); }
    return out;
  }
  // A live row's space: its process's in the merged picture (join.js gives each its space), else the row's own.
  procSpace() {
    const m = new Map();
    for (const p of this.pic?.procs ?? []) if (p && p.space != null) m.set(String(p.id), p.space);
    return r => r.space ?? m.get(String(r.id)) ?? null;
  }
  // Process REF's colour: its hue (in the picture: live, or ended and still there), else its history entry's (gray for
  // one the view never saw with a hue, as its row); null: neither.
  traceColor(ref) {
    const id = String(ref), pr = (this.pic?.procs ?? []).find(p => String(p.id) === id);
    if (pr) return procColor(pr);
    const h = this.histLinks().proc(id);
    return h ? h.color ?? this.histColor(h.id) ?? MUTED : null;
  }
  // ---- (R2F-a, round 2's history) An ended process's row slides across the line into history (halves.js slideEl;
  // checklist 79 and 132, video 21 from 16.4 s). slideCheck (in describe, the Inspector's last description still in
  // this.D): each process below the line now that was a live row in view just before and wasn't below it gets a slide
  // from that row's place (px from the line's top: the live half and a gap above it). slidesNow (drawn): each slide at its
  // start, then (SLIDE_GO_MS later: one timer) on its way to its history row's place at the top of the history stack,
  // gone SLIDE_MS on; its history row is built once it has landed. One whose history row isn't in the half's view (the
  // half scrolled away from its top) doesn't slide: its row shows at once.
  slideCheck(D) {
    const was = this.D, S = this.slides ??= new Map();
    if (!was || was.kind !== "space" || !was.half?.line || !was.list || !Array.isArray(was.procs)) return;
    const live = new Map(), had = new Set((was.hist ?? []).map(h => String(h.id)));
    was.procs.forEach((p, i) => { if (!p?.group) live.set(String(p.id), i); });
    for (const h of D.hist ?? []) {
      const id = String(h?.id), i = live.get(id);
      if (h?.group || i === undefined || had.has(id) || S.has(id)) continue;
      const y = i * LIST_STEP - was.list.top;
      if (y < -0.5 || y > was.list.h - LIST_STEP + LIST_GAP + 0.5) continue;
      // ((FIX) From the fixed line: it never moves as a row crosses it.)
      S.set(id, { id, p: was.procs[i], from: y - LIST_GAP - was.half.live, drawn: false, go: false, at: null });
    }
  }
  slidesNow(D, inner, now, cx) {
    const S = this.slides, out = [];
    if (!S?.size) return out;
    const H = D.hlist, top = LINE_H + LIST_GAP, t = Date.now();
    for (const [id, s] of S) {
      const j = D.hist.findIndex(h => !h?.group && String(h.id) === id), to = j < 0 ? null : top + H.pad + j * HALF_STEP - H.top;
      if (to === null || to < top - 0.5 || to > top + H.h - HALF_STEP + HALF_GAP + 0.5 || (s.go && t - s.at >= SLIDE_MS)) { S.delete(id); continue; }
      s.h = { ...D.hist[j], color: D.hist[j].color ?? this.histColor(D.hist[j].id) };
      out.push(slideEl(s, s.go ? to : s.from, inner, now, s.go));
      s.drawn = true;
    }
    if (S.size) this.slideSoon(cx);
    return out;
  }
  // The slides' one timer: those drawn at their start set on their way (the Inspector drawn again), then those landed
  // gone (drawn again: their history rows built); none once no slide is left.
  slideSoon(cx) {
    const S = this.slides;
    if (this.slideWait || !cx?.timer || this.closed || !S?.size) return;
    const t = Date.now(), starts = [...S.values()].some(s => s.drawn && !s.go);
    const ms = starts ? SLIDE_GO_MS : Math.max(16, Math.min(...[...S.values()].filter(s => s.go).map(s => s.at + SLIDE_MS - t)));
    if (!Number.isFinite(ms)) return;
    this.slideWait = true;
    cx.timer.after(ms, cx => {
      this.slideWait = false;
      if (this.closed) return;
      const now = Date.now();
      for (const s of S.values()) if (s.drawn && !s.go) { s.go = true; s.at = now; }
      for (const [id, s] of S) if (s.go && now - s.at >= SLIDE_MS) S.delete(id);
      this.insp?.set_props({ key: this.pk });
      this.slideSoon(cx);
    });
  }
  drawInsp(cx) {
    // ((FIX-2Cz, item 5) Its run times as of this frame and their tick on: while the process Inspector was folded the tick
    // skipped it (runRows), so the frame that slides it out or unfolds it draws them true.)
    if (this.runRows(true).length) { this.runRetime(); this.runTickSoon(cx); }
    // ((SHOW-M7, job 2) A chip's click waiting for its second turn: asked once this frame, with the Inspector's dims in
    // it, is drawn (chipClick).)
    if (this.clickRest && !this.clickRest.armed) { const R = this.clickRest; R.armed = true; cx?.timer?.after?.(0, cx => { if (this.clickRest === R) this.clickRestNow(cx); }); }
    // ((FTop2) Whole Mac shown: comet-core is asked once which terminals it records there (track --space mac), before
    // anything is dropped; another space shown: that list let go.)
    if (isMac(this.space?.id) && !this.macAsked) { this.macAsked = true; cx?.timer?.after(0, cx => this.macAsk(cx)); }
    else if (!isMac(this.space?.id) && this.macAsked) { this.macAsked = false; this.macTerms = null; this.macNo = null; this.macWhy = null; }
    // ((FIX-2Cq, REV-FIX-2Cl's Nit 5) The layout back on its view of Init kept through a switch: what it records, from its first
    // frame (macStart), before its own list or any picture comes.)
    if (isMac(this.space?.id) && this.macTerms == null) { const s = this.macStart(); if (s) this.macTerms = s; }
    // ((UX1) Each row's port on the side its line leaves from: rowSides.)
    const ports = this.rowSides();
    this.portsDrawn = portsKey(ports);
    // ((FTop) Whole Mac: its drop outline while no comet shows, amber while a HEAP row is over it.)
    // ((FP) No Whole Mac in this comet-core (macLost): its cue in the outline's place, nothing offered to record.)
    const drop = isMac(this.space?.id) ? { hot: Boolean(this.heapInsp) && !this.macNo, no: this.macNo ?? null } : null;
    // ((FW) In the full layout, the running commands under it while it's empty (macList); a recorded terminal's top row
    // under the pointer, its ✕ (macStopNow).)
    if (drop && !drop.no) { drop.rows = this.macList(); drop.why = this.macWhy ?? null; }
    const stop = this.macStopNow();
    // ((FI) Tree mode: no per-row ports; the pointing part's fade hook, when there.)
    // ((FIXF-2, N5) Tree mode: no frame grips (nothing is dragged, resized or put back: their move and resize cursors and
    // the free map's words were left over, and their title band lay over the first rows).)
    return inspector(this.D, this.act, this.panelAt().w, { edge: !this.treeOn(), pin: this.pinned(), dragging: Boolean(this.edge), see: this.see.panels, ports, tree: this.treeOn(), fade: this.treeOn() ? this.fadeHook() : null, drop, stop, halves: this.histInspHalves(cx), over: this.slidOut("procs"), lensDim: this.lensDim() });
  }
  // (FP1) The Inspector floating over the map at its place and size now (a drag going on: the copy's, this.edge.r).
  // ((IG1) On the grid, at its place in the view now (drawn again with every move of the view, canvas.js redraw); off
  // screen, the chip at the view's edge nearest it, pointing to it.)
  drawOver(_cx) {
    // ((L2) Tree mode: each Inspector at monitor.geo's box, the strips (list.js).)
    if (this.list.on()) return this.list.overEl(this.insp, this.filesPart, w => this.slotLit(w), this.momentPart);
    const r = this.panelRect(), c = this.chipNow();
    let el = div().id("comet-insp").absolute().left(r.x).top(r.y).w(r.w).h(r.h).child(this.insp);
    if (c) el = el.child(chipEl(c, r.x, r.y, this.act, this.see.panels));
    // ((FI) In tree mode: the process Inspector's one output slot on its right edge, and the files Inspector beside it (its
    // place from the Inspector's: they're drawn together, as the chip is) with its input slot on its left edge, its chip.)
    if (this.treeOn()) {
      el = el.child(slotEl("insp-slot", r.w, r.h / 2, this.slotLit("procs")));
      const f = this.filesAt(), fc = this.filesChipNow();
      el = el.child(div().id("comet-files").absolute().left(f.x - r.x).top(f.y - r.y).w(f.w).h(f.h).child(this.momentPart).child(this.filesPart).child(slotEl("files-slot", 0, f.h / 2, this.slotLit("files"))));
      if (fc) el = el.child(filesChipEl(fc, r.x, r.y, this.act, this.see.panels));
    }
    return el;
  }
  drawNest(_cx) {
    // ((L2) Tree mode: the bottom controls' places (list.js ctlEl): the left group (monitor.ctlLeft) and the text size.)
    return this.list.ctlEl(this.ctlLeft());
  }
  // (Part B2) The kind chips' menu, under the chips (where topBar says they end), while e has it open.
  drawKinds(_cx) {
    const M = this.filters.menu;
    if (!M) return div().id("kind-menu-none").absolute().right(0).top(0).size(0);
    // ((P1b) Tree mode: at the videos' px, 4 px under the bar as the "…" menu (draw.js kindMenu's TREE).)
    const tree = this.treeOn();
    return kindMenu({ kinds: this.filters.kinds, top: this.barH() + (tree ? 4 : 2 * U), right: this.chipsRight ?? 0, see: this.see.panels, tree }, this.act);
  }
  // ---------------------------------------------------------------- (LM1) the Look menu

  // The palette button and its key: the menu under the button, or closed when it's open (one menu at a time: the mark's
  // list, "Dock where?" and the kind chips' menu close as it opens).
  toggleLook(cx) {
    if (this.look) { this.closeLook(cx); return; }
    if (this.menu) this.closeMenu(cx);
    if (this.filters.menu) { this.filters.menu = null; this.kinds.set_props({ key: this.pk }); }
    this.look = { from: 0 };
    this.lookPart.set_props({ key: this.pk });
    this.top.set_props({ key: this.pk });
    this.showHint(true);
  }
  closeLook(_cx) {
    if (!this.look) return;
    this.look = null;
    this.hovers = this.hovers.filter(h => !String(h.el).startsWith("look-row:"));
    this.lookPart.set_props({ key: this.pk });
    this.top.set_props({ key: this.pk });
    this.showHint(true);
  }
  lookWheel(e, cx) {
    cx.stop_propagation();
    const L = this.look, dy = Number(e?.delta?.y ?? 0), fit = Math.min(lookList().length, this.lookFit ?? lookList().length);
    if (!L || !Number.isFinite(dy) || !dy) return;
    // (The rows shown move a row a step.)
    L.from = Math.max(0, Math.min(lookList().length - fit, (L.from ?? 0) + (dy < 0 ? 1 : -1)));
    this.lookPart.set_props({ key: this.pk });
  }
  // The values the presets are compared with: comet-core's view settings as this copy has them, the Try switches ((G1)
  // and the Trail width). ((CUR) And the see-throughs, Tint and Group numbered folders, as presets hold them.)
  lookCurrent() {
    const t = objOf(shared(TRY));
    return { settings: { ...DEFAULTS, ...(this.filters.settings ?? {}) }, try: { ...Object.fromEntries(TRY_KEYS.map(k => [k, tryOn(t, k)])), width: widthOf(t) },
      see: { nodes: this.see.nodes, panels: this.see.panels }, tint: this.see.tint !== false, group: groupOf(t) };
  }
  // The preset the values are now (null: custom). ((TR1) The see-throughs too. (CUR) And Tint; the map's own presets, by
  // what that map shows: settings.js sameIn.)
  lookPresetNow() {
    const c = this.lookCurrent();
    return presetsFor().find(p => sameIn(p, c)) ?? null;
  }
  // Each item with its value now.
  lookItems() {
    const t = objOf(shared(TRY)), s = this.filters.settings ?? DEFAULTS, pnow = this.lookPresetNow();
    return lookList().map(x => {
      if (x.tint) return { ...x, on: this.see.tint !== false };
      // ((CUR) Cable width: thin or thick (an old tapered reads thin).)
      if (x.cable) return { ...x, options: [["thin", "thin"], ["thick", "thick"]], value: widthOf(t) === "thick" ? "thick" : "thin" };
      if (x.try) return { ...x, on: tryOn(t, x.try) };
      if (x.id === "grid-motion") return { ...x, on: s.grid_motion === true };
      // ((TR1) A see-through: its share now, as the settings window's row.)
      if (x.see) { const v = this.see[x.see], i = SEES.indexOf(v); return { ...x, value: `${Math.round(v * 100)}%`, less: i > 0, more: i < SEES.length - 1 }; }
      return { ...x, options: presetsFor().map(p => ({ name: p.name, on: p === pnow })), custom: !pnow };
    });
  }
  // Item ID changed as HOW says, every one a click ("click" the row, "less" its −, "more" its +, an option's value, a
  // preset's name): drawn at once (lookShown; comet-core's settings as soon as it takes them, lookEngine); the menu stays.
  // ((CUR) KB1's leftovers gone: no keyboard row, no preset stepping.)
  lookDo(id, how, cx) {
    const L = this.look, it = this.lookItems().find(x => x.id === id);
    if (!L || !it) return;
    if (it.kind === "switch") {
      const on = !it.on;
      // ((FS) Tint: one write, the fills drawn again in the click, as a see-through's.)
      if (on !== it.on && it.tint) { setShared(SEE_TINT, on); this.seeTake(); this.seeShown(cx); }
      else if (on !== it.on && it.try) { setShared(TRY, { ...objOf(shared(TRY)), [it.try]: on }); this.lookShown(cx); }
      else if (on !== it.on) this.lookEngine([it.engine, on ? "on" : "off"], it.label, cx);
    } else if (it.kind === "choice") {
      const vs = it.options.map(o => o[0]), at = vs.indexOf(it.value);
      const v = vs.includes(how) ? how : vs[(at + 1) % vs.length];
      if (v !== it.value && it.width) { setTrailWidth(v); this.lookShown(cx); }
      else if (v !== it.value) this.lookEngine([it.engine, v], it.label, cx);
    } else if (it.kind === "steps" && it.see) {
      // ((TR1) A see-through: one write, the parts drawn again in the click.)
      const si = SEES.indexOf(this.see[it.see]), to = how === "less" ? si - 1 : how === "more" ? si + 1 : si;
      if (to >= 0 && to < SEES.length && to !== si) { setShared(it.see === "nodes" ? SEE_NODES : SEE_PANELS, SEES[to]); this.seeTake(); this.seeShown(cx); }
    } else {
      const p = presetsFor().find(x => x.name === how);
      if (p) this.lookPreset(p, cx);
    }
    this.lookPart.set_props({ key: this.pk });
    this.showHint(true);
  }
  // A Try switch or a preset's just written: this copy lays the map out again now (comet.try, the key its render
  // watches, taken as it is, so it doesn't do it twice); every other copy does on its next draw (render). ((B2-X) The ticks
  // and Dead boxes are no preset's: render sees another copy's change of them.)
  lookShown(cx) {
    this.tryKey = JSON.stringify(shared(TRY) ?? null);
    // ((S2C) In stages when heavy: relaySoon.)
    if (this.pic) this.relaySoon(cx);
    this.lookPart.set_props({ key: this.pk });
  }
  // (TR1) The see-throughs as shared now (comet.see.nodes, comet.see.panels; a bad value 0): whether they changed.
  seeTake() {
    // ((FS) And Tint, shared comet.see.tint: the fills' colours (look.js see) take it.)
    const key = JSON.stringify([shared(SEE_NODES) ?? null, shared(SEE_PANELS) ?? null, shared(SEE_TINT) ?? null]);
    if (key === this.seeKey) return false;
    this.seeKey = key;
    this.see = { nodes: seeOf(shared(SEE_NODES)), panels: seeOf(shared(SEE_PANELS)), tint: tintOf(shared(SEE_TINT)) };
    setTint(this.see.tint);
    return true;
  }
  // (TR1) Every part with a fill drawn again with the see-throughs now (nothing laid out: only colours change): the world
  // and the strip (the nodes), the canvas (its zoom control), the top bar, the Inspector, the corner controls, the menus
  // and the hint line. (The root, with the Inspector's fold tab, is drawn again by Herdr on the shared write itself.)
  seeShown(cx) {
    if (this.closed) return;
    const key = { key: this.pk };
    if (this.L) this.canvas.redraw({ canvas: true, world: true }, cx);
    for (const part of [this.top, this.insp, this.nest, this.kinds, this.menuPart, this.lookPart, this.hint]) part?.set_props(key);
    // ((FI) The files Inspector too.)
    this.filesPart?.set_props(key);
  }
  // A comet-core setting changed (`comet-core settings ARGS`): its answer drawn here as soon as it comes and shared
  // (comet.settings.at carries it) for every other copy; refused or failed: said on the hint line, nothing changed.
  lookEngine(args, title, cx) {
    if (checking()) return;
    cx.spawn(async cx => {
      const a = await core(["settings", ...args]);
      if (this.closed) return;
      if (a.ok && a.answer?.kind === "settings") this.shareSettings(a.answer, cx);
      else this.say(`${title} wasn't changed: ${this.lookWhy(a)}`, cx);
      this.lookPart.set_props({ key: this.pk });
    });
  }
  lookWhy(a) {
    if (!a.ok && a.code === "bad_args") return "comet-core here doesn't have this setting yet";
    return a.code === "timeout" ? `comet-core took longer than ${a.secs} s to answer and was stopped` : trouble(a.code ?? "garbled", a, this.platform).hint;
  }
  shareSettings(answer, cx) {
    setShared(SETTINGS_AT, { at: Date.now(), answer });
    this.settingsKey = JSON.stringify(shared(SETTINGS_AT) ?? null);
    this.applySettings(answer, cx);
  }
  // Preset P: comet-core's settings that differ, one command at a time (each drawn as it's taken), then its Try switches
  // and see-throughs (as the settings window does: only once every command went through; a setting comet-core here
  // doesn't have is left to its default). ((B2-X) No ticks, Trail fade, Bursts or Dead boxes: no preset holds them.)
  lookPreset(p, cx) {
    const c = this.lookCurrent(), cmds = VIEW_ROWS.filter(v => p.settings[v.field] !== c.settings[v.field]).map(v => [v.id, v.options.find(o => o[0] === p.settings[v.field])[1]]);
    const local = cx => {
      // ((G1) Its Trail width too, even when it's all that differs.)
      // ((CUR) Group numbered folders with them, in comet.try.)
      const t = objOf(shared(TRY)), width = widthOf(p.try), group = p.group !== false;
      if (TRY_KEYS.some(k => tryOn(t, k) !== p.try[k]) || widthOf(t) !== width || groupOf(t) !== group) setShared(TRY, { ...t, ...p.try, width, ...(groupOf(t) !== group ? { group } : {}) });
      // ((TR1) Its see-throughs, each written only if it changes.)
      // ((CUR) And its Tint; never Slide the view.)
      const sn = seeOf(p.see?.nodes), sp = seeOf(p.see?.panels), tint = tintOf(p.tint), seen = sn !== this.see.nodes || sp !== this.see.panels || tint !== (this.see.tint !== false);
      if (sn !== this.see.nodes) setShared(SEE_NODES, sn);
      if (sp !== this.see.panels) setShared(SEE_PANELS, sp);
      if (tint !== (this.see.tint !== false)) setShared(SEE_TINT, tint);
      if (seen) { this.seeTake(); this.seeShown(cx); }
      this.lookShown(cx);
    };
    if (!cmds.length || checking()) { local(cx); return; }
    cx.spawn(async cx => {
      for (const args of cmds) {
        const a = await core(["settings", ...args]);
        if (this.closed) return;
        if (a.ok && a.answer?.kind === "settings") { this.shareSettings(a.answer, cx); continue; }
        if (!a.ok && a.code === "bad_args") continue;
        this.say(`${shown(p.name)} was applied only in part: ${this.lookWhy(a)}`, cx);
        this.lookPart.set_props({ key: this.pk });
        return;
      }
      local(cx);
    });
  }
  // A row's words on the hint line (the pointer on it).
  lookHint(id) {
    const it = this.lookItems().find(x => x.id === id);
    if (!it) return null;
    const flip = it.on ? "switch it off" : "switch it on";
    // ((CUR) The tree's items, in its words. (B2-X) Moving dots, the one switch of comet-core's, says its row's words.)
    if (it.cable) return { text: "Cable width: how each process's cable from the prism to its folder is drawn: thin, one bright line; thick, the same line thicker", click: it.value === "thick" ? "thin" : "thick" };
    if (it.try === "glow") return { text: "Glow: a soft glow round each cable", click: flip };
    if (it.tint) return { text: `Tint ${it.on ? "on" : "off"}: a light milky wash over the see-through fills of the tree's rows and of the panels (nothing at 0% see-through)`, click: flip };
    if (it.kind === "steps" && it.see === "nodes") return { text: `Rows see-through ${it.value}: how much of the dot grid and the stars shows through the rows' fills (0%: solid; their names, icons and meters stay solid)` };
    if (it.kind === "steps" && it.see) return { text: `Panels see-through ${it.value}: how much of the map shows through both Inspectors, the bars, the corner controls and the menus (0%: solid; their words and icons stay solid)` };
    if (it.id === "group") return { text: "Group numbered folders: sibling folders whose names differ only in their numbers (3 or more) share one row, prefix-\u2026 \u00d7N", click: flip };
    if (it.kind === "switch") return { text: `${it.label}: ${VIEW_ROWS.find(v => v.id === it.engine)?.about ?? ""}`, click: flip };
    const now = it.options.find(o => o.on)?.name;
    return { text: `Presets: each sets the whole look at once \u00b7 ${now ? `${now} now` : "custom now: your own mix (comet's settings can save it as a preset)"} \u00b7 a click picks one` };
  }
  drawLook(_cx) {
    if (!this.look) return div().id("look-menu-none").absolute().right(0).top(0).size(0);
    // ((P1b) Tree mode: under the "…" at the videos' px, as its menu (draw.js lookSizes: 28 px rows, 13 px words).)
    const tree = this.treeOn(), { u, row } = lookSizes(tree), top = this.barH() + 4 * u;
    const room = Math.max(4 * row, (Number.isFinite(this.winH) ? this.winH : 800) - top - this.hintH() - 8 * u);
    // (The rows that fit when the menu is taller than its room: the wheel moves them, lookWheel.)
    const L = this.look, fitN = lookFit(room, tree);
    this.lookFit = fitN;
    return lookMenu({ ...L, items: this.lookItems(), top, room, right: this.menuAt?.look ?? this.menuAt?.more ?? 8 * u, see: this.see.panels, tree }, this.act);
  }
  // ((R2F-e) History off, tree mode: an ended process stays in the process Inspector only while it keeps its hue: KEEP_MS
  // after it ended, as hues.js frees it then (the same clock), so a colour never names two processes at once and none
  // turns gray while listed; one with no hue (an outsider) the same KEEP_MS. Each row left indented under the ones kept
  // it came from. Before the list's hold (procsHeld): while the pointer holds the list nothing moves, a newcomer waits
  // (so no hue shows twice), and the ended ones leave once it lets go.)
  endedGo(rows) {
    if (this.L?.mode !== "tree" || this.histOn() || !Array.isArray(rows)) return rows;
    const now = this.now(), by = new Map((this.pic?.procs ?? []).map(p => [p?.id, p]));
    const keep = p => { if (p.running) return true; const pr = by.get(p.id); return Boolean(pr) && Number.isFinite(pr.ended) && now - pr.ended < KEEP_MS; };
    const stack = [], out = [];
    for (const p of rows) {
      while (stack.length && stack[stack.length - 1].d >= p.depth) stack.pop();
      const up = stack.reduce((n, s) => n + (s.on ? 1 : 0), 0), on = keep(p);
      stack.push({ d: p.depth, on });
      if (on) out.push(p.depth === up ? p : { ...p, depth: up });
    }
    return out;
  }
  // What the Inspector shows: the picked part, or the space when nothing is picked.
  describe() {
    const pic = this.pic, now = this.now();
    if (!pic) return null;
    const it = this.find(this.sel);
    // ((H2) With History on: running ones above the line, history below it: histDescribe.)
    if (!it) { const D = inspectSpace(pic, now, this.L, { wrappers: showOn(shared(SHOW_WRAPPERS)) }); D.procs = this.procsHeld(this.endedGo(D.procs)); this.histDescribe(D); D.list = this.listWin(D); return D; }
    if (String(it.id).startsWith("row:")) return inspectBox(this.rowAsBox(it), pic, now);
    return it.kind === "circle" ? inspectProc(it.pr, pic, this.L, now) : inspectBox(it, pic, now);
  }
  // ((B2-Y) Tree row R's picture entry by its key first, the engine's path (the space's own files are space-relative there;
  // the row's `path` is the tree's spelling, ~/… or $TMPDIR/…), then by its path; null when none.) ((TRACK-2Cc, REV-TRACK-2C's
  // Medium 3) Through the narrowing as the tree took the row (tree.js take: the target's touches alone, procEntry; one it
  // never touched the map's bare entry), so a picked file's card in a narrowed view names no other terminal's process.)
  rowEntry(r) {
    const pic = this.pic;
    if (!pic || !r) return null;
    const at = p => p == null ? null : (pic.files ?? []).find(x => x?.path === p) ?? (pic.outside ?? []).find(x => x?.path === p) ?? null;
    return this.narrowEntry(at(r.key) ?? at(r.path));
  }
  // ((TRACK-2Cc) Entry E as the drawn layout's narrowing has it (its lens with a target: a tracked terminal's or a search's):
  // the target's touches alone, or the map's bare entry when it never touched it; E itself when nothing narrows.)
  narrowEntry(e) {
    const NV = this.L?.lens?.procs ? this.L.lens : null;
    return NV !== null && e ? procEntry(e, NV) ?? bareEntry(e) : e ?? null;
  }
  // ((M1) A picked tree row (a file row's click, a files Inspector row's) shown as the box it stands for (words.js
  // inspectBox): its picture entry, its colour as a box's (a box's by is its toucher's colour, a row's the process id), a
  // folder as a card, an engine's fold as folded, a file outside the space as an outside box.)
  rowAsBox(r) {
    const e = this.rowEntry(r);
    return { ...r, kind: r.kind === "dir" ? (r.engine ? "folded" : "card") : r.root === "" ? "file" : "out", by: r.color, sensitive: r.sens, entry: e ?? {}, count: e?.count ?? this.rowFiles(r) };
  }
  // ((FIX-2Cy3, item 2; REV-FIX-2Cy2's Medium 2) The files folder row R holds as the rows draw them, for its card: a folded
  // row's own number as drawn (its +N, a busy row's count: on a layout drawn on a first frame back the live counts', foldNow;
  // the layout's said 60 beside the row's 10 on the first frame back, and 50 beside 47 after a pick then); an open folder's,
  // the files of the rows below it as the chips count them (each folded one's number as drawn; its r.folded is 0: "files 0"
  // once a fold opened with 10 live files in it). A file row's, its layout's.)
  rowFiles(r) {
    const L = this.L, back = BACK_LAYOUTS.has(L);
    // ((FIX-2Cy4, item 1) foldNow on a settled layout too, where it gives a folded row whose light waits its numbers as drawn.)
    if (foldsFiles(r)) return this.foldNow(r)?.folded ?? r.folded;
    // ((FIX-2Cy5, item 2) An open folder's files below it from the counts worked out for the flow's take (countsTaken).)
    if (!back && L?.mode === "tree" && r?.kind === "dir") this.countsTaken(L);
    const rows = L?.rows, C = back && this.backFresh ? this.liveNow() : this.liveCounts;
    if (r?.kind !== "dir" || r.engine || !Array.isArray(rows) || !C || C.pic !== this.pic || !Number.isFinite(C.now)) return r?.folded;
    let i = rows.indexOf(r);
    if (i < 0) i = rows.findIndex(x => x?.key === r.key);
    if (i < 0) return r.folded;
    // (The chips' rule, foldOf's: each file as the rows show it (livesShown while its row's light waits), at the take's clock.)
    const F = this.flow, t = C.now, wnow = F && F.took === L && !F.first ? F.now : t, W = this.pathWaits(L);
    let n = 0;
    for (let j = i + 1; j < rows.length && rows[j].depth > r.depth; j++) {
      const d = rows[j];
      if (!d || d.gray || !Array.isArray(d.members)) continue;
      if (foldsFiles(d)) { n += this.foldNow(d)?.folded ?? d.folded ?? 0; continue; }
      // (A folder's own entries (its listing) aren't its files, as tree.js counts them; an open group's are its rows below.)
      if (d.kind === "dir") continue;
      for (const p of d.members) if (W !== null ? C.livesShown(p, t, W, wnow) : C.lives(p, t)) n++;
    }
    return n;
  }
  // ((FIX-2Cy3, item 4; REV-FIX-2Cy2's Low 4) On a layout L drawn on a first frame back, how the busy row's hover list judges
  // its entries (list.js busyEntries): {now: the live counts' last take, lives(path): counted as the rows show it, foldOf's
  // rule}; null otherwise (the layout's own clock).)
  // ((FIX-2Cy4, item 1; REV-FIX-2Cy3's Medium 2) And on a settled layout while the open row KEY's light waits, as its row's
  // count then (foldNow): the list held rg's 30 new reads, their meters and colours, while the row said 60 and the read chip
  // 0. KEY: the memo's (list.js pocketList). ENTRY: a file whose light waits as it was (LiveCounts.entryShown), else
  // undefined.)
  // ((FIX-2Cy4, the lead's costs of item 1) The open row's numbers worked out first (foldNow: while its light waits, foldOf's
  // plan, which foldWaitsKeep makes outside renders), and KEY its plan's VER then: the list is worked out again as one of its
  // files is counted otherwise, not at each step of the flow's clock (each a walk of the row's files, in the meters'
  // render). The counts' waits read only when an entry asks.)
  pocketLive(L, key = null) {
    if (L !== this.L || L?.mode !== "tree") return null;
    const F = this.flow, took = Boolean(F) && F.took === L && !F.first, r = key == null ? null : L.row?.get?.(key) ?? null;
    if (r !== null && foldsFiles(r)) this.foldNow(r);
    const M = this.foldMemo, P = took && M?.L === L && M.at === F.now && M.lit?.has(key) ? M.rows.get(key) : undefined;
    const C = this.liveCounts, plan = P?.plan && P.t === C?.now ? P : null;
    if (!BACK_LAYOUTS.has(L) && plan === null) return null;
    if (!C || C.pic !== this.pic || !Number.isFinite(C.now)) return null;
    const t = C.now, wnow = took ? F.now : t;
    let W;
    const waits = () => W === undefined ? (W = this.pathWaits(L)) : W;
    return { now: t, key: plan !== null ? `${t}|${plan.ver}` : t, lives: p => { const w = waits(); return w !== null ? C.livesShown(p, t, w, wnow) : C.lives(p, t); },
      entry: p => { const w = waits(); return w !== null && C.prev.has(p) ? C.entryShown(p, w, wnow) : undefined; } };
  }
  // ((FIX-2Cy3, item 5; REV-FIX-2Cy2's Low 5) Row R as it's drawn, for its pill and the hint line: a folded row of a layout
  // drawn on a first frame back with its numbers as the live counts hold them (foldNow, as listRows draws it); R itself
  // otherwise (a copy only when its numbers differ). Over a group the pill and the hint said ×6 while its row said ×1 on the
  // first frame back. (The row under the pointer is the drawn layout's: the pointer on the tree holds it, point.js heldTree.)
  // ((FIX-2Cy4, item 1) And a settled layout's folded row whose light waits (foldNow). (Item 2; REV-FIX-2Cy3's Medium 1) A held
  // row gone from the layout (dead: true) with the numbers its last frames showed, as listRows draws it (FOLDS_KEPT): over the
  // dissolved group the pill and the hint said ×6 beside the write chip's 10 while the pointer rested.)
  rowDrawn(r) {
    if (!r || r.slot != null) return r;
    // ((FIX-2Cy5, item 3) The drawn layout's own row of its key: the row the pointer found (list.hot) can be another layout's
    // object (under the pointer's hold, the real layout's), drawn as it was: over a held group whose real layout gained a
    // folder the pill and the hint said ×7 while the row said ×6, and ×6 after the light.)
    const d0 = this.L?.row?.get?.(r.key);
    if (d0 === undefined) return r;
    r = d0;
    const fo = r.dead === true ? this.rowsWas?.get(FOLDS_KEPT)?.get(r.key) ?? null : foldsFiles(r) ? this.foldNow(r) : null;
    if (!fo) return r;
    const d = { ...r };
    if (fo.group !== undefined) d.group = fo.group;
    if (fo.folded !== undefined) d.folded = fo.folded;
    if (r.busy && fo.count !== undefined) d.busy = { ...r.busy, count: fo.count, kinds: fo.kinds ?? r.busy.kinds };
    return d;
  }
  // ((FIX-2Cy3, item 2) Whether the Inspector's card is a picked folder row's (its files counted from the rows: rowFiles).)
  pickFiles() {
    const s = this.sel;
    if (typeof s !== "string" || !s.startsWith("row:") || this.L?.mode !== "tree") return false;
    return this.find(s)?.kind === "dir";
  }
  // (U2) The comet list's scroll, the copy's own (listAt {space, top, id, off}: px down the list, the row at its top and
  // how far into it): kept while the list changes, a row coming in above leaving the rows in view where they are (the
  // top row stays put, as a chat list's; at the very top the list stays at the top, so new comets show); a space of
  // its own starts at the top.
  listWin(D) {
    const s = this.listAt, here = this.space?.id ?? null;
    let top = 0;
    if (s && s.space === here && s.top > 0) { const j = s.id === null ? -1 : D.procs.findIndex(p => String(p.id) === s.id); top = j >= 0 ? j * LIST_STEP + s.off : s.top; }
    const W = listWindow(D.procs.length, D.half?.line ? D.half.live : listBoxH(this.inspH()), top);
    this.listAt = listAnchor(D.procs, W.top, here);
    return W;
  }
  // (U2) The wheel or the trackpad over the comet list: it scrolls (Herdr's px, its zoom taken off), the rows near the
  // view built again and the lines from them, at most once a frame (listDraw); the map doesn't move.
  listWheel(e, cx) {
    cx.stop_propagation();
    const D = this.D;
    if (D?.kind !== "space" || !D.list) return;
    const dy = fin(e?.delta?.y);
    if (!dy) return;
    // ((FIX, item 6) A wheel over the process Inspector's comet list is a gesture until it settles, as the files Inspector's.)
    this.wheelAt = Date.now();
    const W = listWindow(D.procs.length, D.list.h, D.list.top - dy / (this.zoom || 1));
    if (W.top === D.list.top) return;
    D.list = W;
    this.listAt = listAnchor(D.procs, W.top, this.space?.id ?? null);
    this.listDraw(cx);
  }
  listDraw(cx) {
    if (this.listWait) { this.listLater = true; return; }
    this.listWait = true;
    this.listLater = false;
    this.listShown(cx);
    cx?.timer?.after(FRAME_MS, cx => { this.listWait = false; if (this.listLater && !this.closed) this.listDraw(cx); });
  }
  // The list at its scroll now: its part and the lines drawn again; a row no longer built, its hover ended (GPUI tells
  // no exit for a part gone).
  listShown(cx) {
    const ids = new Set(inspectorIds(this.D)), n = this.hovers.length, hot = this.listHot();
    this.hovers = this.hovers.filter(h => !/^insp-(proc|procfile):/.test(h.el) || ids.has(h.el));
    if (this.place && !ids.has(this.place.el)) this.placeHover(undefined, this.place.el, cx);
    if (this.spread && !ids.has(this.spread.el)) this.spreadHover(undefined, this.spread.el, cx);
    // ((FIX-2Co2, item 7) The rows come into view with their run times as of now, and the tick on the rows in view now.)
    this.runRetime(); this.runTickSoon(cx);
    this.insp.set_props({ key: this.pk });
    this.lines.set_props({ key: this.pk });
    if (this.hovers.length !== n) { if (hot !== this.listHot()) this.relight(cx); this.showHint(false); }
  }
  // (FP1) The view the Inspector floats in: the map's area (the canvas's size), or before Herdr told it, the body's.
  viewWH() {
    const cv = this.canvas;
    if (cv.w > 0 && cv.h > 0) return { w: cv.w, h: cv.h };
    const W = Number.isFinite(this.winW) ? this.winW : 1200, H = Number.isFinite(this.winH) ? this.winH : 800, pane = this.form === "pane";
    const ch = this.chrome();
    return { w: Math.max(1, W - 2 * ch.x), h: Math.max(1, H - (ch.top + ch.hint + 2 * ch.y)) };
  }
  // (FP1) Its default size: the layout's width as beside the map before (28% of the window, INSP_W at the most), a pane's
  // INSP_W; the view's whole height. At the top right.
  panelDef(v) {
    const W = Number.isFinite(this.winW) ? this.winW : 1200;
    return { w: this.form === "pane" ? INSP_W : Math.max(180 * U, Math.min(INSP_W, W * 0.28, W - MAP_MIN - 3 * EDGE)), h: v.h };
  }
  // (U1, U2, FP1) How small and big it may be: INSP_LEAST wide and its head with three rows tall at the least, INSP_MOST
  // of the monitor's width and the view's height at the most, never bigger than the view.
  panelBounds(v) {
    const W = Number.isFinite(this.winW) ? this.winW : 1200;
    return boundsOf(v.w, v.h, { w: INSP_LEAST, h: INSP_H_LEAST }, { w: W * INSP_MOST, h: v.h });
  }
  // (FP1) Where it is in the view (the map's px): a drag's copy while one goes on, else the kept place read against the
  // view's size now (its distance to its nearest corner kept, inside the view, within its bounds). panelRect: null while
  // it's folded or hidden.
  // ((IG1) On the grid: its size so too (kept or the default, within its bounds), at its place on the grid in the view now.)
  panelAt() { if (this.list?.on()) return this.list.boxOf("procs"); return this.edge?.r ?? this.panelIn(this.viewWH()); }
  panelIn(v) {
    // ((FW) Pinned in tree mode with no choice kept (no pin, no corner): its first place, flush with the view's left edge,
    // its whole height, FIRST_PROCS of its width.)
    if (this.pinned() && this.treeFirst() && typeof this.inspState().pin !== "boolean" && !this.inspState().at) { const b = this.panelBounds(v); return placeOf({ ...this.inspState(), at: "tl", x: 0, y: 0 }, v.w, v.h, { w: firstW(v.w, FIRST_PROCS, b), h: v.h }, b); }
    if (this.pinned()) return placeOf(this.inspState(), v.w, v.h, this.panelDef(v), this.panelBounds(v));
    const r = placeOf({ ...this.inspState(), at: "tl", x: 0, y: 0 }, v.w, v.h, this.gridDef(v), this.panelBounds(v));
    return onScreen(this.gridPlace(r), r.w, r.h, this.heldAt() ?? this.canvas.v);
  }
  // (UX1 at IG1's merge) While a comet row's rest shows its places or the view glides back from them (spreadHover; canvas.js
  // back), the Inspector on the grid holds where it was on screen in the view before, as if it stayed on top: the row under
  // the pointer stays under it, the places fit in the free part beside it, and landing back (that view again) it's where the
  // grid has it; nothing of it written. The view it's held against (null: not held).
  heldAt() { const cv = this.canvas; return !this.pinned() && cv && (this.spread?.on || cv.back) ? cv.back?.v ?? cv.v : this.placeHeld(); }
  // (FK) And while a row naming a place (placeHover) has moved the view: held where it was on screen in the view before
  // the row's first move, so the row stays under the pointer as the view glides, and from row to row; the hold goes when
  // no part of the Inspector is under the pointer (placeLet) or its place is written (writeInsp). The view it's held
  // against (null: not held).
  placeHeld() { return this.pinned() ? null : this.placeV ?? null; }
  // (FK) The pointer off the Inspector (at the next frame: a move from one of its parts to another keeps the hold): the
  // hold goes, the Inspector gliding to where the grid has it in the view now (placeGo).
  placeLet(cx) {
    if (!this.placeV) return;
    const token = this.placeLetT = {};
    cx?.timer?.after(FRAME_MS, cx => this.placeGo(token, null, null, cx));
  }
  // (FK) The hold going: the view it's held against eased to the view now over PLACE_LET_MS, a step a frame (the lines with
  // it, as W1 steps a glide), so the Inspector glides onto its place on the grid; at once with Slide the view off. The
  // pointer back on the Inspector meanwhile: it stops where it is, held there.
  placeGo(token, t0, from, cx) {
    if (this.placeLetT !== token || this.closed || !this.placeV) return;
    if (this.place || this.hovers.some(h => String(h.el).startsWith("insp-"))) return;
    const now = Date.now(), v = this.canvas.v, a = from ?? { ...this.placeV }, start = t0 ?? now;
    const k = this.canvas.slides() ? Math.min(1, (now - start) / PLACE_LET_MS) : 1, e = k * k * (3 - 2 * k);
    this.placeV = k >= 1 ? null : { x: a.x + (v.x - a.x) * e, y: a.y + (v.y - a.y) * e, z: a.z + (v.z - a.z) * e };
    this.canvas.redraw({ canvas: true }, cx);
    if (this.placeV) cx?.timer?.after(FRAME_MS, cx => this.placeGo(token, start, a, cx));
  }
  // (IG1) Its default size on the grid: its width as pinned, GRID_H of Fit's room's height (so Fit holds it beside the map).
  gridDef(v) { return { w: this.panelDef(v).w, h: Math.max(1, Math.round(GRID_H * (v.h - 2 * FIT_IN - CTRL_H))) }; }
  // (IG1) The space its place on the grid is kept for (comet.insp.<form>.grid.<space>).
  gridKey() { return String(this.space?.id ?? this.pic?.space?.id ?? ""); }
  // (IG1) Its place on the grid (the map's px): kept for this space, else just outside the top right of the space's frame
  // (the whole map's while there's no frame), GRID_GAP right of it; before any map, the view's top right (R: its size).
  gridPlace(r) {
    const k = gridsOf(this.inspState())[this.gridKey()];
    // ((M1) Kept in tree mode by its right edge, the one facing the tree (gridKept: rx), so zooming never pushes its slot
    // away from the prism.)
    if (k && fin(k.x, NaN) === k.x && fin(k.y, NaN) === k.y) { if (this.treeOn() && fin(k.rx, NaN) === k.rx) { const hv = this.heldAt() ?? this.canvas.v; return { x: k.rx - r.w / hv.z, y: k.y }; } return { x: k.x, y: k.y }; }
    // ((FI) In tree mode the source sits left of the tree: its right edge GRID_GAP left of the tree (its prism and rows) at
    // every zoom (it keeps its on-screen size), level with the tree's top.)
    const T = this.treeBox();
    if (T) { const hv = this.heldAt() ?? this.canvas.v; return { x: T.x0 - GRID_GAP - r.w / hv.z, y: T.y0 }; }
    const L = this.L, F = L?.frame ?? (L ? { x: 0, y: 0, w: L.w, h: L.h } : null), v = this.canvas.v;
    if (F) return { x: F.x + F.w + GRID_GAP, y: F.y };
    return { x: v.x + Math.max(0, (this.viewWH().w - r.w)) / v.z, y: v.y };
  }
  // ((M1) The place on the grid written for R (the view's px): its top left in the map's px, and in tree mode its right edge
  // too (rx), the edge facing the tree, which gridPlace keeps at every zoom (the files Inspector's facing edge is its left,
  // its x already).)
  gridKept(r) { const v = this.canvas.v, g = roundG(onGrid(r, v)); if (this.treeOn()) g.rx = Math.round((onGrid(r, v).x + r.w / v.z) * 100) / 100; return g; }
  // (IG1) For the canvas (Fit, the least zoom, what's kept in view): on the grid, its place G and its size on screen.
  // ((FI) In tree mode the files Inspector on the grid too: more (or alone while the process Inspector is pinned).)
  gridAt() {
    const F = this.treeOn() && !this.filesPinned() ? this.filesAt() : null, fb = F ? { g: onGrid(F, this.canvas.v), w: F.w, h: F.h } : null;
    if (this.pinned()) return fb ? { ...fb, more: [] } : null;
    const P = this.panelAt(), g = onGrid(P, this.canvas.v), k = gridsOf(this.inspState())[this.gridKey()], T = k ? null : this.treeBox();
    // (At first in tree mode it's held by its right edge, GRID_GAP left of the tree: gridPlace; (M1) a kept place too.)
    if (T) g.rx = T.x0 - GRID_GAP;
    else if (this.treeOn() && fin(k?.rx, NaN) === k?.rx) g.rx = k.rx;
    return { g, w: P.w, h: P.h, more: fb ? [fb] : [] };
  }
  // (IG1) The free-part rule and the corner controls stepping aside: only from a pinned Inspector.
  pinRect() { return this.pinned() ? this.panelAt() : null; }
  // ((UX1) The free part beside it (canvas.js free): a pinned one's, or one held for a comet row's rest (heldAt); the corner
  // controls stay where they are on the grid meanwhile (pinRect).)
  freeRect() { return this.pinned() || this.heldAt() ? this.panelAt() : null; }
  // (IG1) The chip pointing to it while it's off screen (null: in view, or pinned).
  chipNow() { if (this.pinned()) return null; const cv = this.canvas, v = this.viewWH(); return chipOf(this.panelAt(), cv.w > 0 ? cv.w : v.w, cv.h > 0 ? cv.h : v.h); }
  chipRect() { return this.chipNow(); }
  // (IG1) The chip's click: the view glides to it (canvas.js glideOver).
  toInsp(cx) {
    const P = this.panelAt(), v = this.canvas.v, g = onGrid(P, v);
    this.hovers = this.hovers.filter(h => h.el !== "insp-chip");
    this.canvas.glideOver({ x: g.x, y: g.y, w: P.w / v.z, h: P.h / v.z }, cx);
    this.showHint(true);
  }
  // ---------------------------------------------------------------- (FI) the files Inspector and the two slots
  // (FI) Tree mode (the flow redesign: L from FT's tree.js treeLayout, L.mode "tree"): the files Inspector and the two
  // Inspectors' slots show only then; boxes mode is as before.
  // ((FW) And before there's a tree laid out: before the first picture (Whole Mac's, a space loading) the files Inspector
  // shows, empty, as the process Inspector does. ((B2-X) The tree is the only map: always; kept as the name the tree's
  // code calls.)
  treeOn() { return true; }
  // ((P3) Whether the WHICH Inspector ("procs" | "files") is a strip's, drawn slid out over the tree when it shows: its card
  // clear (the slide-out's 84% fill and Tint's wash let the tree through), the files one's live list down the whole panel.)
  slidOut(which) { return Boolean(this.list?.on() && this.list.geo()?.[which]?.strip); }
  // The files Inspector's place kept for this form (shared comet.files.<form>, as the Inspector's comet.insp.<form>: pin,
  // at, x, y, w, h, grid {space: {x, y}}), read once a window's render (render reads it again when another copy wrote it).
  filesState() { if (this.fkept === undefined) this.fkept = filesRead(this.form); return this.fkept; }
  writeFiles(v) { this.fkept = v; this.fkeptKey = JSON.stringify(v); setShared(`comet.files.${this.form}`, v); }
  // Stay on top, its own pin (shared comet.files.<form>.pin); else (at first) on the grid, part of the map.
  filesPinned() { return this.filesState().pin === true || (this.filesState().pin !== false && this.treeFirst()); }
  // Its default size: FILES_W wide (a pane's FILES_W_PANE), as tall as the Inspector on the grid (GRID_H of Fit's room)
  // or, pinned, the view; within the Inspector's bounds (its own least height: its head and three rows).
  filesDef(v) { return { w: this.form === "pane" ? FILES_W_PANE : FILES_W, h: this.filesPinned() ? v.h : this.gridDef(v).h }; }
  filesBounds(v) { const W = Number.isFinite(this.winW) ? this.winW : 1200; return boundsOf(v.w, v.h, { w: INSP_LEAST, h: FILES_H_LEAST }, { w: W * INSP_MOST, h: v.h }); }
  // Where it is in the view (the map's px): a drag's copy while one goes on; pinned, kept by its nearest corner (at first
  // the top right); on the grid, its size kept or the default, at its place on the grid in the view now.
  filesAt() { if (this.list?.on()) return this.list.boxOf("files"); return this.fedge?.r ?? this.filesIn(this.viewWH()); }
  filesIn(v) {
    // ((FW) Pinned in tree mode with no choice kept (no pin, no corner): its first place, flush with the view's right edge,
    // its whole height, FIRST_FILES of its width.)
    if (this.filesPinned() && this.treeFirst() && typeof this.filesState().pin !== "boolean" && !this.filesState().at) { const b = this.filesBounds(v); return placeOf({ ...this.filesState(), at: "tr", x: 0, y: 0 }, v.w, v.h, { w: firstW(v.w, FIRST_FILES, b), h: v.h }, b); }
    if (this.filesPinned()) return placeOf(this.filesState(), v.w, v.h, this.filesDef(v), this.filesBounds(v));
    const r = placeOf({ ...this.filesState(), at: "tl", x: 0, y: 0 }, v.w, v.h, this.filesDef(v), this.filesBounds(v)), cv = this.filesHeldAt() ?? this.canvas.v;
    return onScreen(this.filesPlace(r, cv), r.w, r.h, cv);
  }
  // ((M3) UX1's zoom-out (a comet row's rest showing its places: spreadHover; canvas.js back, gliding home after) holds the
  // files Inspector on the grid where it was on screen too, as the process Inspector's (heldAt): the view it's held
  // against (null: not held, or pinned). Nothing of it written.)
  filesHeldAt() { const cv = this.canvas; return !this.filesPinned() && cv && (this.spread?.on || cv.back) ? cv.back?.v ?? cv.v : null; }
  // Its place on the grid (the map's px): kept for this space, else GRID_GAP right of the tree (its rows and pillars),
  // level with the tree's top; before any tree, the view's top right (R: its size, V the view).
  filesPlace(r, v = this.canvas.v) {
    const k = gridsOf(this.filesState())[this.gridKey()];
    if (k && fin(k.x, NaN) === k.x && fin(k.y, NaN) === k.y) return { x: k.x, y: k.y };
    const T = this.treeBox();
    if (T) return { x: T.x1 + GRID_GAP, y: T.y0 };
    return { x: v.x + Math.max(0, (this.viewWH().w - r.w)) / v.z, y: v.y };
  }
  // The tree's box in the map's px ({x0, y0, x1, y1}: its rows, the prism, the second pillar), worked out once a layout;
  // null outside tree mode or with nothing in it. ((MOD-2C1, REV-CRASH5 Low 3) Kept by the layout as a weak key: only
  // an Inspector on the grid with no place kept asks it, so with both pinned or placed nothing asked again, and the layout
  // of its last call (a second node tree after a cut's fresh one) stayed for good.)
  treeBox() {
    const L = this.L;
    if (!this.treeOn() || L?.mode !== "tree") return null;
    const M = this.treeBoxes ??= new WeakMap(), had = M.get(L);
    if (had !== undefined) return had;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of [L.prism, L.pillar, ...(L.rows ?? [])]) if (b && [b.x, b.y, b.w, b.h].every(Number.isFinite)) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
    const box = Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
    M.set(L, box);
    return box;
  }
  // The chip pointing to it while it's off screen (null: in view, pinned, or not in tree mode), as the Inspector's.
  filesChipNow() { if (!this.treeOn() || this.filesPinned()) return null; const cv = this.canvas, v = this.viewWH(); return chipOf(this.filesAt(), cv.w > 0 ? cv.w : v.w, cv.h > 0 ? cv.h : v.h); }
  // Whether point P (the view's px) is on it or on its chip: the canvas leaves those to them (canvas.js inInsp).
  inFiles(p) { return this.treeOn() && (under(this.filesAt(), p) || under(this.filesChipNow(), p)); }
  // Its chip's click: the view glides to it (canvas.js glideOver).
  toFiles(cx) {
    const P = this.filesAt(), v = this.canvas.v, g = onGrid(P, v);
    this.hovers = this.hovers.filter(h => h.el !== "files-chip");
    this.canvas.glideOver({ x: g.x, y: g.y, w: P.w / v.z, h: P.h / v.z }, cx);
    this.showHint(true);
  }
  // Its pin's click: pinned where it is on screen (kept by its nearest corner), or put on the grid where it is (its place in
  // the map's px kept for this space); written once; the view stays.
  pinFiles(cx) {
    if (this.list.on()) return;
    const st = this.filesState(), P = this.filesAt(), v = this.viewWH(), on = !this.filesPinned();
    if (on) { const r = placeOf({ at: "tl", x: P.x, y: P.y, w: P.w, h: P.h }, v.w, v.h, this.filesDef(v), this.filesBounds(v)); this.writeFiles({ ...st, pin: true, ...keptOf(r, v.w, v.h) }); }
    else { const g = roundG(onGrid(P, this.canvas.v)); this.writeFiles({ ...st, pin: false, grid: { ...gridsOf(st), [this.gridKey()]: g }, w: Math.round(P.w), h: Math.round(P.h) }); }
    this.filesSized(cx);
    this.say(on ? "Stay on top: the files Inspector stays put on screen as the map moves" : "The files Inspector is on the grid: it moves with the map", cx, () => Boolean(this.filesPinned()) === on);
  }
  // Drawn at its place and size now: the over part (it's drawn with the Inspector's), (unless only moved: MOVED) its rows,
  // and the lines' layer (FF's beam to its slot).
  filesSized(cx, moved = false) {
    this.over.set_props({ key: this.pk });
    if (!moved) this.filesShown(cx);
    this.lines.set_props({ key: this.pk });
  }
  // Its frame dragged (its own grips, panel.js frameGrips with filesGrips): as the Inspector's (frameDown, frameMove,
  // frameUp): the title moves it, an edge or a corner resizes it, a double-click on any puts it back at its default place
  // and size; drawn at most once a frame meanwhile, written once at the release (on the grid: its place for this space).
  filesDown(e, cx, kind = "move") {
    cx.stop_propagation();
    this.claim(cx);
    // ((L2) Tree mode: never dragged, resized or put back by hand.)
    if (this.list.on()) return;
    if (fin(e?.click_count) > 1) { this.fedge = null; this.filesDefault(cx); return; }
    const r0 = this.filesAt();
    this.fedge = { kind, x: fin(e?.position?.x), y: fin(e?.position?.y), r0, r: r0, moved: false, wait: false, later: false, grid: !this.filesPinned() };
    this.filesPart.set_props({ key: this.pk });
  }
  filesMove(e, cx) {
    const d = this.fedge;
    if (!d) return;
    if (!e?.pressed_button) { this.filesUp(cx); return; }
    const z = this.zoom || 1, v = this.viewWH(), dx = (fin(e.position?.x, d.x) - d.x) / z, dy = (fin(e.position?.y, d.y) - d.y) / z, B = this.filesBounds(v);
    let r;
    if (d.grid) {
      const far = 1e6, n = d.kind === "move" ? { ...d.r0, x: d.r0.x + dx, y: d.r0.y + dy } : dragged(d.kind, { ...d.r0, x: d.r0.x + far, y: d.r0.y + far }, dx, dy, v.w + 2 * far, v.h + 2 * far, B);
      r = d.kind === "move" ? { x: Math.round(n.x), y: Math.round(n.y), w: d.r0.w, h: d.r0.h } : { x: Math.round(n.x - far), y: Math.round(n.y - far), w: Math.round(n.w), h: Math.round(n.h) };
    } else {
      const n = dragged(d.kind, d.r0, dx, dy, v.w, v.h, B), w = Math.round(n.w), h = Math.round(n.h);
      r = { x: Math.max(0, Math.min(Math.round(n.x), v.w - w)), y: Math.max(0, Math.min(Math.round(n.y), v.h - h)), w, h };
    }
    // ((M2) On the dots as the process Inspector (frameMove, FS): its corner moved, the edges it drags resized; on the grid
    // anywhere, pinned inside the view.)
    r = snapped(d.kind, r, this.canvas.v, { pinned: !d.grid, vw: v.w, vh: v.h, b: B });
    if (r.x === d.r.x && r.y === d.r.y && r.w === d.r.w && r.h === d.r.h) return;
    d.r = r;
    d.moved = true;
    this.filesDraw(cx);
  }
  filesDraw(cx) {
    const d = this.fedge;
    if (!d) return;
    if (d.wait === true) { d.later = true; return; }
    d.wait = true;
    d.later = false;
    this.filesSized(cx, d.kind === "move");
    cx?.timer?.after(FRAME_MS, cx => { d.wait = false; if (this.fedge === d && d.later && !this.closed) this.filesDraw(cx); });
  }
  filesUp(cx) {
    const d = this.fedge;
    if (!d) return;
    this.fedge = null;
    if (d.moved && d.grid) { const st = this.filesState(); this.writeFiles({ ...st, grid: { ...gridsOf(st), [this.gridKey()]: roundG(onGrid(d.r, this.canvas.v)) }, w: d.r.w, h: d.r.h }); }
    else if (d.moved) { const v = this.viewWH(), { at: _a, x: _x, y: _y, w: _w, h: _h, ...rest } = this.filesState(); this.writeFiles({ ...rest, ...keptOf(d.r, v.w, v.h) }); }
    this.filesSized(cx);
    this.showHint(true);
  }
  filesDefault(cx) {
    if (!this.filesPinned()) { const { w: _w, h: _h, ...st } = this.filesState(), { [this.gridKey()]: _g, ...grid } = gridsOf(st); this.writeFiles({ ...st, grid }); }
    else { const { at: _a, x: _x, y: _y, w: _w, h: _h, ...rest } = this.filesState(); if (this.treeFirst()) delete rest.pin; this.writeFiles(rest); }
    this.filesSized(cx);
    this.say(this.filesPinned() ? (this.treeFirst() ? "The files Inspector is back at the view's right edge, at its first size" : "The files Inspector is back at the top right, at its default size") : "The files Inspector is back right of the tree, at its default size", cx);
  }
  // Its rows and their window now (files.js filesRows; the scroll kept by the row at its top, as the comet list's).
  // ((FIX-2Cu, item 2) AGAIN: described as a second describe of the same rows would be (drawnAgain's one describe for two):
  // its tops compared with its own (CMP none: glideOK finds no move), so the rows glide, their springs drawn at rest.
  // ((FIX-2Cy, item 4) drawnAgain's every describe: the first frame back draws every element anew.))
  filesDescribe(again = false) {
    const on = this.histOn(), here = this.space?.id ?? null;
    // ((H2) With History on, a file whose tree row is gray (its life ran out) is below the line, not above it.)
    // ((R2F-d) Its rows kept from layout to layout (files.js FilesCache, this copy's): a refresh of the same one costs nothing.)
    // ((P3) Every live file, the programs' own included: filesAll adds those the tree folds into their comets (the visible
    // set's own files), filesRows' answer taken as it is.)
    const base = this.treeOn() ? filesRows(this.L, this.pic, { group: this.T?.group, cache: this.filesLens(this.L), log: logOf(this.pic, this.filters?.health) }) : [];
    const all0 = this.treeOn() ? filesAll(this.L, this.pic, base, this.filters?.last ?? null, { group: this.T?.group, cache: this.filesOwn ??= new FilesOwn() }) : [];
    // ((MOD-2C4e, the review of MOD-2C4d's issue 4) As the tree's rows show them: filesFollow.)
    // ((POLISH-2Cg, item 4) On a layout drawn on a first frame back, a file whose tree row's life ran out (its end, the lights
    // taken, as of now) left out, as its row is drawn dead (life.js lifeOf) until its death's layout or the next take.)
    // ((FIX-2Cy, item 2; REV-FIX-2Cu's Medium (b)) A file folded in a folder or busy row (its row not its own) by its own life,
    // the live counts' rule (LiveCounts.lives: the chips' own), not the row's: such a row lives by its newest file, so the
    // first frame back listed files whose life ran out while away (inv2c 7, 6 s, Busy folders open off: 1,080 listed for the
    // write chip's 600).)
    // ((FIX-2Cy3, item 3) By the counts' clock (C.now: their last take), so the files list judges each file with the chips.)
    const L = this.L, ends = this.treeOn() && BACK_LAYOUTS.has(L) ? this.lifeEnds() : null, C = ends ? this.liveNow() : null, t = C && Number.isFinite(C.now) ? C.now : this.now();
    const alive = f => { const r = ends ? rowFor(L, f?.path) : null; if (r && r.kind !== "file" && C) return C.lives(f.path, t); const e = r ? ends.get(r.key) : undefined; return !(e <= t); };
    const all1 = this.treeOn() ? this.filesParts(this.filesFollow(all0)) : all0, all = ends ? all1.filter(alive) : all1, rows = this.filesHeld(on ? this.filesLive(all) : all);
    // ((H2) With History on: the live half's window, the line, the history half's (newest first, its own scroll).)
    // ((FIX) The line fixed in the middle, in a column and slid out alike (the owner's choice in the design questions; the
    // lead's corrected bullet, Dec 12 ~04:30): P3's halfRide and P3b's halfFit reverted. Slid out, its live half lists every
    // live file and scrolls (checklist 67).)
    const hist0 = on ? this.histHeld("files", this.histLens(this.histFiles())) : null, box = filesBoxH(this.filesAt().h);
    const half = !on ? null : halfSizes(box - 2 * FILES_GAP, true);
    const W = filesWindow(rows.length, half ? half.live : box, filesTopOf(rows, this.filesScroll, here));
    this.filesScroll = filesAnchor(rows, W.top, here);
    // ((P3) Rows never overlap: they glide to their new places only when none passes another and none new is placed on a
    // moving row's way (files.js glideOK, against the tops this list was last described at); else placed at once.)
    const liveTop = i => i * FILES_STEP, was = this.filesGlide, cmp = again ? null : was, glide = glideOK(cmp?.live, rows, W.from, W.to, liveTop, FILES_ROW);
    this.filesGlide = { live: drawnTops(rows, W.from, W.to, liveTop), hist: was?.hist ?? null };
    // ((R2F-c) The touched files comet-core left out of the picture (its budget), for the head's badge.)
    // ((TRACK-2Cb) Neither while the view is narrowed to a target (narrowed()): both count the whole space.)
    const left = this.treeOn() && !this.narrowed() ? leftOf(this.pic) : null;
    // ((SHOW-M, show-contract.md §5) What the shown view holds back, for the head's eye-off mark.)
    const held = this.treeOn() && !this.narrowed() ? heldBackOf(this.pic) : null;
    // ((FIX-2Cy4, item 4; REV-FIX-2Cy3's Medium 8) With Dead boxes gray, the rows listed that the live counts don't count: the
    // head and the strip count the rest, as the chips do (filesNotLive).)
    const gray = this.treeOn() ? this.filesNotLive(rows, L) : null;
    if (!half) return { rows, list: W, half: null, left, held, glide, gray };
    // ((SHOW-M, show-contract.md §5) Its oldest end: what History's caps let go, counted.)
    const hist = withLost(this.histViews(hist0), this.histDropped("files")), hlist = halfWindow(hist.length, half.hist, halfTopOf(hist, this.histScroll.files, here, h => h.path), true);
    const histTop = i => hlist.pad + i * HALF_STEP, hglide = glideOK(cmp?.hist, hist, hlist.from, hlist.to, histTop, HALF_STEP - HALF_GAP);
    this.filesGlide.hist = drawnTops(hist, hlist.from, hlist.to, histTop);
    this.histScroll.files = halfAnchor(hist, hlist.top, here, h => h.path);
    return { rows, list: W, half, hist, hlist, left, held, glide, hglide, gray };
  }
  // ((FIX-2Cy4, item 4; REV-FIX-2Cy3's Medium 8) With Dead boxes gray, how many of the files rows ROWS (filesDescribe's, for
  // layout L) the live counts don't count: {rows, files} (FILES: not folders' rows), null for none. A run-out file keeps its
  // tree row, gray, and the files Inspector lists it (gray once its tree row is); one folded in a folder row that lives on (a
  // busy row, a group) is listed by that row until a layout opens it. Each not counted as the chips count it (the counts' last
  // take, as the rows show it: livesShown while its light waits), or hanging on a gray row. Once 50 of 60 ran out the head said
  // "60 live files" beside the write chip's 10. With Dead boxes go a run-out file isn't listed: none.)
  // ((FIX-2Cy5, item 1) No take inside a stage (m.swap): a staged picture's files stage took the drawn layout's live counts for
  // its own picture there, a stage before its counts stage; its rows are described again at the commit.)
  filesNotLive(rows, L) {
    const R = L?.row;
    if (deadOf(shared(DEAD)) !== "gray" || !(R instanceof Map) || !Array.isArray(rows) || !rows.length) return null;
    if (L === this.L && !this.swap && this.countsFor?.L !== L) this.counts();
    const C = this.liveCounts, ok = Boolean(C) && C.pic === this.pic && Number.isFinite(C.now) && this.countsFor?.L === L, F = this.flow, t = ok ? C.now : NaN;
    const wnow = ok && F && F.took === L && !F.first ? F.now : t, W = ok ? this.pathWaits(L) : null;
    // ((FIX-2Cy5, item 6; REV-FIX-2Cy4's Low 5) OUT, OUT_FILES: those of them folded in a folder row that lives on, listed with its
    // life (bright), apart from the rows on a gray tree row (drawn gray): the head's hint called all of them gray.)
    let n = 0, f = 0, o = 0, of = 0;
    for (const r of rows) {
      const tr = r ? R.get(r.key) : undefined;
      if (!tr) continue;
      const gray = tr.gray === true;
      if (!gray && !(ok && tr.kind !== "file" && !(W !== null ? C.livesShown(r.path, t, W, wnow) : C.lives(r.path, t)))) continue;
      n++;
      if (!r.dir) f++;
      if (!gray) { o++; if (!r.dir) of++; }
    }
    return n ? { rows: n, files: f, out: o, outFiles: of } : null;
  }
  // ((LAYOUT-2C3, the lead's call on LAYOUT-2C2's option 4) The files rows' cache for layout L: a chip's lens makes its rows
  // in a cache of its own while the no-lens one waits aside (filesKept: its rows, records and log as the last no-lens
  // layout left them), taken back once the lens is off, so the rows after a chip goes off are mostly that cache's (its
  // quick way on the same picture; else each kept row whose entry is the same) instead of made again from the lens's rows.
  // Both are staged fields (stage.js ST_KEYS): a staged picture's files stage copies the one it takes.)
  // ((LAYOUT-2C4, the review of LAYOUT-2C3's issue 3) Kept aside as a copy that holds no layout or picture: its L (the last
  // no-lens layout, with its quick index and node tree, otherwise let go under a search, a tracked terminal or the whole
  // space with the lens), its pic, the warm's layout (wL) and the cache it was copied from (rowsOwner, which holds them).
  // Its first use after the lens sets them again; until then nothing reads them (filesRows' first test fails, quickRows and
  // the full way read none, and deltaRows stops at the layout's rowLog, which is from the lens's layout).)
  filesLens(L) {
    const C = this.filesCache;
    if (L?.lens) { if (C instanceof FilesCache && (C.lk ?? null) === null && C.L) { this.filesKept = Object.assign(cacheCopy(C), { L: null, pic: null, wL: null, rowsOwner: null }); this.filesCache = new FilesCache(); } }
    else if (this.filesKept) { this.filesCache = this.filesKept; this.filesKept = null; }
    return this.filesCache ??= new FilesCache();
  }
  // ((MOD-2C4e, the review of MOD-2C4d's issue 4: round 2's order, video 21 at 14-16 s, checklist 77) The files rows ALL as
  // the tree's rows show them: a row whose tree row's light waits (its cable growing to `/`, its ripple on its way: the
  // flow's lightWaits by its row's key) joins the list as its row lights (a new one isn't listed yet; one listed before
  // stays as it was drawn, in its place), so the Inspector never lists a touch the tree hasn't lit. Only once the flow has
  // taken the layout (before, its waits are another layout's: the rows as they are, nothing kept); FILESDRAWN: the rows as
  // they were last described so; filesHeldBack: whether some wait (flowRowsShow describes them again as they light). The
  // view's first picture of a space is listed at once (flow.js `first`).)
  // ((FIX-2Cs, item 5) The rows as last drawn (FILES_SEEN, else the last described) by path, made once for each such list (a
  // held row listed as it was: filesFollow made this map of ~2,000 rows again at every describe with one held), in a loop:
  // a pair for each row was most of its cost on his reel.)
  filesSeenBy() {
    const R = this.filesSeen ?? this.filesDrawn ?? [];
    if (this.seenByOf !== R) { this.seenByOf = R; const M = this.seenByMap = new Map(); for (let i = 0; i < R.length; i++) M.set(R[i].path, R[i]); }
    return this.seenByMap;
  }
  filesFollow(all) {
    const F = this.flow, L = this.L, settled = Boolean(F) && F.took === L, W = settled && !F.first && F.lightWaits ? F.lightWaits(F.now) : null;
    // ((FIX-2Cw, item 1) FILES_FROM: each row listed from the merge's entry, with it (filesParts judges it by it), this call's.)
    this.filesFrom = null;
    if (!settled) return all;
    // ((FIX-2Ce, item 1) S1: the processes the narrowed view shows (its lens's), null for the whole view.)
    const S1 = L?.lens?.procs ?? null;
    // (DUE: each held row's light as it was first seen, the most it's held: a row touched again while its light waits, or
    // lit later with a newer ripple, joins at the first.)
    const due = this.filesDue ??= new Map();
    // ((FIX-2Ci, item 1) A light a turn handed on (flow.js hand: its ripple gone with its process, the row waiting for a staying
    // one's cable) is that row's light as first seen from the turn on: the row waits for it, unlisted.)
    // ((FIX-2Cp, item 1) A folded file's due by its row's key and its path (KEY_OF: the row's key of either).)
    const keyOf = k => { const j = typeof k === "string" ? k.indexOf("\u0000") : -1; return j < 0 ? k : k.slice(0, j); };
    if (F.turn !== null && F.handed?.size && this.filesTurnSeen !== F.turn) { this.filesTurnSeen = F.turn; for (const k of [...due.keys()]) if (F.handed.has(keyOf(k))) due.delete(k); }
    if (!W?.size) { if (this.filesN !== F.drawnN) { this.filesSeen = this.filesDrawn; this.filesSeenSet = this.filesDrawnSet; this.filesN = F.drawnN; this.seenByOf = this.seenByMap = null; } this.filesHeldBack = false; this.filesHeldKeys = null; this.filesPartNext = Infinity; this.filesDrawn = all; this.filesDrawnSet = S1; due.clear(); return all; }
    for (const k of [...due.keys()]) if (!W.has(keyOf(k))) due.delete(k);
    // ((MOD-2C4g, REV-MOD-2C4f's finding 6) What's held worked out in locals and set at the end: a cut in the loop (Herdr
    // stopping a turn that ran too long) leaves the rows held as they were, so the next frame describes the Inspector again
    // as they light; they were let go before the loop, and a cut there left it short of lit rows until a relayout.)
    let by = null, out = null, moved = false, back = false, keys = null;
    // ((FIX-2Ce, item 1; the lead's rules, Dec 16 18:31) A row whose tree row's light waits is listed as it was drawn (a new
    // one isn't listed yet), as ever, the files Inspector following the rows: since the flow's turn (flow.js take) keeps
    // waiting only what a process the last drawn frame showed and that stays holds, its rows go in their order, and a fresh
    // process's aren't held at all (listed as they are, at once). But a row drawn under a set of processes one of which has
    // left the view since (SD: the set the rows were last described under, null for the whole view) held that one's touches:
    // it's listed as it is now, through the narrowing, once the tree draws it lit in a staying process's look (turnLooks),
    // else not yet; and at a turn a held row a fresh process touched too is listed as it is now, its part with its rows.
    // (Before: TRACK-2C's rule (a row drawn under another target waits unlisted for its light) and TRACK-2Cf's (a change of
    // target lists every row at once), keyed on the target's text: they listed a staying process's new file at once at a
    // change of search that kept the same processes, and left the Inspector short of its rows at the narrowing's start.)
    // ((FIX-2Ce, item 1) As last drawn: the rows of the describe before the frame the flow drew last (FILES_SEEN; a describe
    // no frame drew since, as a narrowing typed and taken back between two frames, isn't what's on screen).)
    if (this.filesN !== F.drawnN) { this.filesSeen = this.filesDrawn; this.filesSeenSet = this.filesDrawnSet; this.filesN = F.drawnN; this.seenByOf = this.seenByMap = null; }
    const Sd = this.filesSeen !== undefined ? this.filesSeenSet : this.filesDrawnSet, turn = F.turn ?? null, root = this.list?.pinned?.() ?? null;
    const whoOf = p => { const e = picEntry(this.pic, p); return Array.isArray(e?.who) ? e.who : null; };
    const leaks = p => { if (S1 === null || Sd === undefined) return false; const who = whoOf(p); return Boolean(who) && who.some(w => Array.isArray(w) && !S1.has(w[0]) && (Sd === null || Sd.has(w[0]))); };
    const shares = p => { if (turn === null) return false; const who = whoOf(p); return Boolean(who) && who.some(w => Array.isArray(w) && turn.fresh.has(w[0])); };
    const recOf = k => (k === root && this.rootWas?.has(k) ? this.rootWas : this.rowsWas)?.get(k) ?? null;
    // ((FIX-2Cz5, item 1) Whether the alert at path P, as last listed, has ended by now: its look's end (redEnds) passed while the
    // layout drawn still draws it, or the layout draws it no more.)
    const ended = p => (L?.alarms?.has?.(p) ? this.redEnds(L)?.get(p) <= this.now() : true);
    // ((FIX-2Cp, item 1; REV-FIX-2Cm's issue 1) A file folded in a folder row waits for its own last toucher's part of that row
    // (partWait), not the row's last part, its due its own (by its path): every file folded in the comet-dev state folder was
    // listed as the folder's newest process had touched it, the head 699 falling to 667 on his reel. PART_NEXT: the first of
    // those lights to come (flowRowsDue describes the list again then; the row's own light still waits).)
    let partNext = Infinity;
    // ((FIX-2Cs, items 1-3; the lead's rule, Dec 17: an effect is never drawn before its cause, no cause's effect waits longer
    // than it must, and every count and list agrees with what's drawn) A row whose tree row's light waits, outside a turn's
    // narrowing (leaks, shares), is listed as its entry's touches have lit, each process's from its own part of the row
    // (litMerge: lens.js litEntry, the chips' rule too), the rest as the chips counted them before (their record's state,
    // else the entry they count), not whole at one light: a folded file was let go at its last toucher's part (an older
    // toucher's touch listed 200 ms early, a file whose own touch had lit held for that process's next batch), and a file row
    // at the light first seen for it (a newer toucher's read listed 700 ms before its row drew its eye). PART_NEXT: the first
    // still to light.)
    const MG = this.litMerge(L), C = this.liveCounts, byId = { get: id => picProc(this.pic, id) };
    // (BEFORE_OF: the chips' record's state (their merge's last, else the entry counted before the change); a record with none
    // (made at a turn: LiveCounts.holdOld) undefined, the rule below; no record, the entry they count (the picture before's,
    // when they haven't taken this one yet; undefined when they took it afresh: a change's count before is gone then).)
    // (ASK: whether there's one at all, null for yes, so the entry isn't looked up for a row that needs none.)
    const beforeOf = (p, ask = false) => { const w = C?.prev?.get(p); if (w !== undefined) return w.b === undefined ? undefined : ask ? null : w.m !== undefined ? w.m : w.b; if (C && C.pic === this.pic && C.afresh) return undefined; if (ask) return null; const x = C?.by?.get(p); return x !== undefined ? x.e ?? null : null; };
    for (let i = 0; i < all.length; i++) {
      const r = all[i];
      let t = r?.key != null ? W.get(r.key) : undefined;
      const tr = t !== undefined ? L.row?.get?.(r.key) ?? null : null, fold = tr !== null && tr.kind !== "file";
      const turnless = t !== undefined && MG !== null && !leaks(r.path) && !shares(r.path);
      // ((FIX-2Cs, item 5) Listed as it is now by the frame drawn last, its entry the same since (its row the same object): as
      // it is (a folder's other files, held while one of them waits for its part).)
      if (turnless) { by ??= this.filesSeenBy(); if (by.get(r.path) === r) { if (out) out.push(r); continue; } }
      const mg = turnless && beforeOf(r.path, true) !== undefined ? MG(r.path, () => beforeOf(r.path), r.key) : undefined;
      if (mg !== undefined) {
        if (mg === null || !(mg.at > F.now)) { if (out) out.push(r); continue; }
        out ??= all.slice(0, i);
        back = true;
        (keys ??= new Set()).add(r.key);
        if (mg.at < partNext) partNext = mg.at;
        // (A file row whose parts its tree row draws apart (partLooks: its record's APART) listed as drawn, its name in the
        // frame's colour and each kind in its part's, as before; else, and a folded file, so. Not listed while nothing of it so
        // is alive: a file dead before and touched again, its new touch still to light. ((FIX-2Cs, item 5) Nothing new lit
        // since (SAME): its row as last described, made no new.))
        const rec = fold ? null : recOf(r.key);
        let d;
        if (rec?.apart === true) d = this.filesAsDrawn(r, rec);
        else if (mg.e === null) d = null;
        else if (mg.same) d = by.get(r.path) ?? null;
        else d = C && !C.livesAs(mg.e, F.now) ? null : rowAs(r, mg.e, byId, L.lens ?? null);
        // ((MERGE-SU: FIX-2Cz5's report, step 7) Not an alert whose look has ended (ENDED), on this path either: held back as on
        // the path below, listed again as its new light lands.)
        if (d?.alert && ended(d.path)) d = null;
        if (d && rec?.apart !== true) (this.filesFrom ??= new Map()).set(d, mg.e);
        if (d) { out.push(d); if (d.last !== r.last) moved = true; }
        continue;
      }
      if (fold) {
        const dk = `${r.key}\u0000${r.path}`;
        t = this.partWait(tr, r.path, t) ?? undefined;
        if (t === undefined) due.delete(dk);
        else { const d = due.get(dk); if (d === undefined) due.set(dk, t); else if (d < t) t = d; if (t > F.now && t < partNext) partNext = t; }
      } else if (t !== undefined) { const d = due.get(r.key); if (d === undefined) due.set(r.key, t); else if (d < t) t = d; }
      if (t === undefined || !(t > F.now)) { if (out) out.push(r); continue; }
      out ??= all.slice(0, i);
      back = true;
      (keys ??= new Set()).add(r.key);
      // ((FIX-2Ci, item 2; REV-FIX-2Ce's issue 2) Listed by the parts its tree row draws (filesAsDrawn), not as it is now: at
      // the ✕ it listed rg's read of src/shared.rs 400 ms before the row drew it.)
      // ((FIX-2Cm, item 3) And a row whose parts light apart, once one has (partLooks: its record's APART).) ((FIX-2Cp, item 1)
      // A file row's: a folder row's one part isn't its folded files'.)
      if (leaks(r.path) || shares(r.path) || (!fold && recOf(r.key)?.apart === true)) { const d = this.filesAsDrawn(r, recOf(r.key)); if (d) { out.push(d); if (d !== r) moved = true; } continue; }
      by ??= this.filesSeenBy();
      // ((FIX-2Cz5, item 1; REV-FIX-2Cz3's issue 2) Not an alert whose look has ended while its row waits: its part died with it,
      // its tree row is dark till its new light (treedraw.js listRows), so it's held back, listed again as that light lands. Listed
      // as last drawn, .env stayed red with its ⚠ mark 0.7 s past the alert's end while ⚠ and 👁 read 0.)
      if (by.get(r.path)?.alert && ended(r.path)) continue;
      const old = by.get(r.path);
      if (old) { out.push(old); if (old !== r) moved = true; }
    }
    const res = out === null ? all : moved ? out.sort(filesOrder) : out;
    this.filesDrawn = res; this.filesDrawnSet = S1; this.filesHeldBack = back; this.filesHeldKeys = keys; this.filesPartNext = partNext;
    return res;
  }
  // ((H2, SPEED-3) The files rows ALL whose tree row isn't gray (History on: a gray row's files are below the line): all of
  // them when the layout has no gray row (the tree index's layouts: a gray row holds no live path), with no lookup per
  // row; the same answer for the same rows and layout.)
  filesLive(all) {
    const L = this.L, R = L?.row;
    if (!(R instanceof Map)) return all.filter(r => !this.L?.row?.get?.(r.key)?.gray);
    const M = this.filesLiveOf;
    if (M && M.all === all && M.L === L) return M.out;
    let gray = null;
    for (const [k, r] of R) if (r?.gray) (gray ??= new Set()).add(k);
    const out = gray === null ? all : all.filter(r => !gray.has(r.key));
    this.filesLiveOf = { all, L, out };
    return out;
  }
  // ((SPEED-3) The history half's rows with their places as the tree writes them (pathView): the same answer for the same
  // rows (History.rows keeps it while nothing changed), and each row's copy kept while it and the places are the same, so
  // a picture's describes (the files stage's, the commit's) copy and place none of the 2,000 again. (A row of another
  // space than the shown one placed each time: its folder may come from the navigation's list.))
  histViews(rows) {
    const PL = this.L?.mode === "tree" ? this.L.places : null, sid = this.space?.id ?? null;
    const key = PL ? `${PL.home}\u0000${PL.tmp}\u0000${PL.F}\u0000${sid}\u0000${(this.L.spaces ?? []).map(s => `${s.id}\u0001${s.folder}`).join("\u0002")}` : "";
    let M = this.histViewsOf;
    if (!M || M.key !== key) M = this.histViewsOf = { key, src: null, out: null, by: new WeakMap() };
    if (M.src === rows) return M.out;
    const out = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      const h = rows[i], mine = h.space == null || h.space === sid;
      let v = mine ? M.by.get(h) : undefined;
      if (v === undefined || v.space !== h.space) { v = { ...h, view: this.pathView(h.path, h.space) }; if (mine) M.by.set(h, v); }
      out[i] = v;
    }
    M.src = rows; M.out = out;
    return out;
  }
  // Its rows worked out again and drawn (a row no longer built: its hover ended, GPUI tells no exit for a part gone); the
  // slots drawn again when how bright they are changed. Nothing while not in tree mode (once as it ends).
  filesShown(cx) {
    // ((LAYOUT-2C3, option 1) Made now: a chip click's third turn waiting has nothing left to do.)
    this.filesRest = null;
    const on = this.treeOn();
    if (!this.filesPart || (!on && !this.filesWas)) return;
    this.filesWas = on;
    this.F = this.filesDescribe();
    this.filesRedraw();
    // (Tree mode begun or ended, or a slot lit or dimmed: the over part drawn again, with the files Inspector and the slots
    // or without them.)
    const lit = on ? `${this.slotLit("procs")}/${this.slotLit("files")}` : "";
    if (lit !== this.slotsKey) { this.slotsKey = lit; this.over?.set_props({ key: this.pk }); }
    // ((MERGE-2M2i) Below wide the files strip (the over part's, list.js stripEl) shows these rows' count: drawn again when
    // the count it drew is another, whichever turn made the rows (a chip click's third turn, a refresh's own), since Herdr
    // draws a nested part again only when it's told (a shared change draws each copy's root alone). LAYOUT-2C3's rule, the
    // strip drawn again at the click's third turn only when the over part had drawn since its second, left it at the
    // count from before the click when nothing drew it between the turns, and a refresh making the rows never told it.)
    else if (on && this.geo?.files?.strip && this.stripDrew !== stripN(this.F)) this.over?.set_props({ key: this.pk });
  }
  filesRedraw() {
    // ((M8b) When it was last drawn (its words are as old as that draw: files.js reads the clock as it draws): filesFolded.)
    this.filesDrewAt = Date.now();
    const ids = new Set([...filesIds(this.F), ...gripIds("files")]), n = this.hovers.length;
    this.hovers = this.hovers.filter(h => !h.el.startsWith("files-") || ids.has(h.el));
    this.filesPart.set_props({ key: this.pk });
    if (this.hovers.length !== n) this.showHint(false);
  }
  // ((M8b, FRAMES-A's cut 6) The files Inspector drawn once a picture: at the history's age tick of a second's step (WHAT.aged:
  // histTickSoon), while pictures come (one drew it since the tick before) it's left to the next picture's commit, so its
  // words ("42 s ago") follow there or at the next tick, about a second later at most; with no picture since the tick
  // before (quiet), or at a minute's step, the tick draws it as before. Only while its rows carry their springs (F's glide,
  // hglide: the last draw didn't place them at once): the tick's draw is the one that puts them back on, at rest, so the
  // next picture's rows glide (Herdr springs only a top given after a draw with the spring on, P3's glideOK).)
  filesFolded(what) { return Boolean(what?.aged) && FILES_ONCE.on && this.filesDrewAt > (this.agedAt ?? Infinity) && this.F?.glide !== false && this.F?.hglide !== false; }
  // The wheel or the trackpad over its list: it scrolls (Herdr's px, its zoom taken off), at most once a frame.
  filesWheel(e, cx) {
    cx.stop_propagation();
    const F = this.F, dy = fin(e?.delta?.y);
    if (!F?.rows?.length || !dy) return;
    // ((S2C) A wheel over the files Inspector's list is a gesture until it settles, as the tree list's (gestureLeft): a
    // picture's stages and the relayouts wait for it.)
    this.wheelAt = Date.now();
    const W = filesWindow(F.rows.length, F.list.h, F.list.top - dy / (this.zoom || 1));
    if (W.top === F.list.top) return;
    F.list = W;
    this.filesScroll = filesAnchor(F.rows, W.top, this.space?.id ?? null);
    if (this.fwait) { this.flater = true; return; }
    this.fwait = true;
    this.flater = false;
    this.filesRedraw();
    cx?.timer?.after(FRAME_MS, cx => { this.fwait = false; if (this.flater && !this.closed) { this.flater = false; this.filesRedraw(); } });
  }
  // A row's click: its file's row in the tree picked (sel), brought into view when it would leave it.
  filesPick(path, cx, _e) {
    cx.stop_propagation();
    this.claim(cx);
    const key = this.L?.rowOf?.get?.(path), row = key != null ? this.L.row?.get?.(key) : null;
    if (!row) return;
    const id = row.id ?? `row:${key}`;
    if (this.sel === id) this.refresh({ insp: true }, cx); else this.select(id, cx, { reveal: true });
  }
  drawFiles(_cx) {
    if (!this.treeOn()) return div().id("comet-files-none").size(0);
    if (!this.F) this.F = this.filesDescribe();
    // ((FIXF-2, N5) Tree mode: no frame grips (files.js filesInspector's frame), as the process Inspector's.)
    // ((FIX-2Cz4, item 2) Each files row's tree row as the tree draws it: a red one whose alert's look ended drawn plain (its
    // life as a living row's: life.js lifeOf, redOffAt).)
    const life = this.lifeUi("files", _cx), plainOf = r => { const pl = r ? life?.redOff?.(r) ?? null : null; return pl ? { ...r, sens: false, sensIn: false, color: pl.color } : r; };
    return filesInspector(this.F, this.act, this.filesAt().w, { frame: !this.treeOn(), pin: this.filesPinned(), dragging: Boolean(this.fedge), see: this.see.panels, fade: this.fadeHook(), grips: this.filesGrips, life, row: k => plainOf(this.L?.row?.get(k) ?? null), now: this.now(), over: this.slidOut("files") });
  }
  // The files Inspector's words on the hint line.
  filesHint(it) {
    const pinned = this.filesPinned();
    if (it.kind === "frame-grip") { const back = pinned ? (this.treeFirst() ? "back at the view's right edge, its first size" : "back at the top right, its default size") : "back right of the tree, its default size";
      return it.grip === "move" ? { text: pinned ? "The files Inspector's title \u00b7 Drag: move it anywhere over the map" : "The files Inspector's title \u00b7 Drag: move it on the grid (it moves with the map)", double: back }
        : { text: `The files Inspector's ${it.grip.length > 1 ? "corner" : "edge"} \u00b7 Drag: resize it`, double: back }; }
    switch (it.kind) {
      case "files-pin": return pinned ? { text: "Stay on top is on: the files Inspector stays put on screen as the map moves", click: "put it back on the grid" }
        : { text: "Stay on top is off: the files Inspector sits on the grid and moves with the map", click: "keep it on top" };
      case "files-chip": return { text: "The files Inspector is off screen, that way", click: "bring it into view" };
      // ((H2) The history half's parts.)
      case "files-hist": case "files-hist-list": return this.histHint(it);
      // ((MOD-2C4) The folders a program touched have rows too: counted apart.)
      // ((FIX-2Cy4, item 4) With rows on gray tree rows (Dead boxes gray: their life ran out), the live ones and the gray ones
      // apart, as the head counts the live alone.)
      // ((FIX-2Cy5, item 6; REV-FIX-2Cy4's Low 5 and 6) The rows run out apart (OUT: folded in a busy row or group that lives on,
      // listed bright, not counted) from the gray ones (on a gray tree row): "25 gray (run out)" named rows drawn bright. Short
      // enough to be whole at his widths (565 px holds about 64 characters, 754 about 88: FILES_HEAD_WORDS with a few to spare),
      // the list's order said when it fits; before, they were cut mid-word below about 870 px.)
      case "files-head": {
        if (!it.n) return { text: "Files: none yet; a file shows when a comet touches it", click: null };
        const nl = it.gray ?? 0, nlDirs = it.grayDirs ?? 0, out = it.out ?? 0, gray = nl - out, lf = it.n - it.dirs - (nl - nlDirs), ld = it.dirs - nlDirs;
        const parts = [`${num(lf)} live`];
        if (ld > 0) parts.push(`${num(ld)} ${ld === 1 ? "folder" : "folders"}`);
        if (out > 0) parts.push(`${num(out)} run out`);
        if (gray > 0) parts.push(`${num(gray)} gray`);
        const said = `Files: ${parts.join(", ")}`, order = [" \u00b7 alerts first, then newest", " \u00b7 alerts first"].find(o => [...said + o].length <= FILES_HEAD_WORDS) ?? "";
        return { text: said + order, click: null };
      }
      // ((FIX-2Cy6, item 5; REV-FIX-2Cy5's Low 8) Its files apart from the folders' rows (a process's listing of a folder:
      // files.js dirsOf), as the head's hint names them: "every file the map shows (91)" stood beside the head's 90 when rg
      // listed the busy folder itself. Whole at his widths (58 characters with 3,030 files and 12 folders: 540 px holds about
      // 61).)
      case "files-list": {
        const d = it.dirs ?? 0, f = (it.n ?? 0) - d, parts = [];
        if (f > 0 || d === 0) parts.push(`${num(f)} ${f === 1 ? "file" : "files"}`);
        if (d > 0) parts.push(`${num(d)} ${d === 1 ? "folder" : "folders"}`);
        return { text: `Files: the map's ${parts.join(" and ")} \u00b7 Scroll: more`, click: null };
      }
      // ((R2F-c, E9) The budget's badge (the head's or the strip's): the numbers as the picture has them.)
      case "files-left": return { text: `comet-core sends the newest ${num(it.sent ?? 0)} touched files; ${num(it.n ?? 0)} older ones aren't shown`, click: null };
      // ((SHOW-M, show-contract.md §5) The held-back mark: each count over 0, a click opening Settings › Show ((MERGE-2M2d1)
      // or Watch: files.js heldSection, its words naming it).)
      case "files-held": { const H = heldBackOf(this.pic); return H ? { text: heldWords(H, this.heldName()), click: null } : null; }
      case "files-row": {
        const r = (this.F?.rows ?? []).find(x => x.path === it.path);
        if (!r) return { text: shown(this.pathView(it.path)), click: null };
        // ((SHOW-M2, part ENG-LAG) A late touch's real time.) ((TRACK-2Cf, REV-TRACK-2Cb's Low 4) The narrowed view's own: the
        // entry as its narrowing has it (narrowEntry, as the row's tree words take it), whose `real` lens.js moves by the
        // whole entry's delay, the delay changes.js gave every touch of it: the target's own touch time, not another's.)
        const e = this.narrowEntry((this.pic?.files ?? []).find(x => x?.path === r.path) ?? (this.pic?.outside ?? []).find(x => x?.path === r.path)), real = typeof e?.real === "number" ? e.real : null;
        // ((MOD-2C4d, issue 11) A move's old name "moved away", as its tree row's words say.) ((MOD-2C4e, the review of
        // MOD-2C4d's issue 6) Reads that were all details reads (a stat: ls -la, the prompt) "details read N\u00d7".)
        const did = r.kinds.map(kindSaid).join(", "), when = real !== null ? ` \u00b7 last ${lateWords(real, this.now())}` : r.last != null ? ` \u00b7 last ${ago(this.now() - r.last)}${ago(this.now() - r.last) === "now" ? "" : " ago"}` : "";
        // ((MOD-2C4) A folder's row: its name with its slash, "a sensitive place" when it's one (~/.ssh listed).)
        return { text: `${shown(r.view ?? r.path)}${r.dir ? "/" : ""}${r.sens ? (r.dir ? " \u00b7 a sensitive place" : " \u00b7 a sensitive file") : ""}${did ? ` \u00b7 ${did}` : ""}${when}`, click: "show its row in the tree" };
      }
    }
    return null;
  }
  // (FI) Each Inspector's slot on screen (the view's px: the lines' layer's, linesAt), for FF's beams: the process
  // Inspector's output (the middle of its right edge), the files Inspector's input (the middle of its left edge); null
  // outside tree mode.
  slotOf(which) {
    if (!this.treeOn()) return null;
    if (this.list?.on()) return this.list.slotOf(which);
    if (which === "procs") { const P = this.panelAt(); return { x: P.x + P.w, y: P.y + P.h / 2 }; }
    if (which === "files") { const F = this.filesAt(); return { x: F.x, y: F.y + F.h / 2 }; }
    return null;
  }
  // How bright a slot is (1 lit, else SLOT_DIM): as FF's flow says (flow.slotLit(which)); without it, the process
  // Inspector's while comets show, the files Inspector's while a file it lists was touched in the last FILES_LIT_MS.
  slotLit(which) {
    const f = this.flow?.slotLit?.(which);
    if (typeof f === "boolean") return f ? 1 : SLOT_DIM;
    if (which === "procs") return this.L?.circles?.length ? 1 : SLOT_DIM;
    const now = this.now();
    return (this.F?.rows ?? []).some(r => r.last != null && now - r.last < FILES_LIT_MS) ? 1 : SLOT_DIM;
  }
  // (FP1) The room the map is laid out for in a W x H view (canvas.js lay: its width and shape): the free part beside the
  // Inspector in the layout and a wide pane (the map's parts beside it at 100%, as when it sat beside the map), a narrow
  // pane's whole map (its Inspector comes and goes over it: the map doesn't reflow for it).
  layArea(w = this.canvas.w, h = this.canvas.h) {
    if (!(w > 0 && h > 0)) return { w: this.mapW, h: 0 };
    // ((IG1) On the grid it's part of the map: the map doesn't reflow for it.)
    if ((this.form === "pane" && !this.paneWide()) || !this.pinned()) return { w, h };
    const v = { w, h }, F = freeOf(this.panelIn(v), w, h);
    return { w: F.w, h: F.h };
  }
  layWidth() { this.laidW = this.layArea(this.mapW, this.mapH ?? 0).w; return this.laidW; }
  // (FP1) The Inspector let go elsewhere, at another size, shown or folded: the map laid out again once when the room it's
  // laid out for is another width.
  freeLaid(cx) { if (this.pic && Number.isFinite(this.mapH) && Math.abs(this.layArea(this.mapW, this.mapH).w - (this.laidW ?? NaN)) >= 1) { this.relayout(); this.refresh({ map: true }, cx); return true; } return false; }
  // ((IG1) Always: it never hides.)
  panelRect() { return this.panelAt(); }
  // (A2b) How tall the Inspector is at full height: (FP1) the view's height.
  inspFull() { return this.viewWH().h; }
  // (U2, FP1) How tall it is now.
  // ((P1) Tree mode's head is the videos' (chrome.js TREE_HEAD, no label under it): the list's room taller by what
  // LIST_TOP counts for the boxes' head and label.)
  inspH() { return this.panelAt().h + (this.treeOn() ? INSP_HEAD + LIST_LABEL_H + LIST_GAP - TREE_HEAD : 0); }
  // (A2b) The lines from the Inspector's comet list (contract.md, Dec 10 ~05:10): from each row's hue dot a thin line
  // in its hue to its comet's head on the map, or, while the head is out of view, to the map's edge with a point
  // toward it. In a layer of its own above the canvas, only while the Inspector shows the list (a pane's comes over
  // the map: the lines come out from under it); the Try switch comet.try.lines (a missing key: on). Each line
  // {id, color, o, s: its start, c: its bend, e: its end, out: the point's direction when the head is out of view}, in
  // the layer's px: the layout's body (the map at EDGE, GAP), a pane's map. Null: no lines.
  // ((FP1) Each line leaves its row on the side facing its comet (panel.js sideFacing); a head under the floating Inspector
  // gets a line ending at its edge nearest the head with a point toward it (edgeOut), as a head off the map does at the
  // map's edge (offEdge).)
  linePlan() {
    // ((FI) Tree mode: no per-row wires (the flow's one beam leaves the Inspector's slot: FF's).)
    if (this.treeOn()) return null;
    const D = this.D, cv = this.canvas, L = this.L;
    // (Nothing of Herdr's read here: the Try switches as the map was laid out with them, the Inspector shown as the
    // window's render saw it.)
    if (!L || D?.kind !== "space" || !D.procs.length || !(this.inspNow ?? this.inspShown()) || this.T?.lines === false || !(cv.w > 0 && cv.h > 0)) return null;
    const v = cv.v, z = v.z, P = this.panelAt(), vw = cv.w, vh = cv.h, inset = 8 * U;
    if (vw < 40 * U || vh < 40 * U) return null;
    // ((IG1) On the grid it's part of the map: a line to a head off it ends on any edge of the view; from its rows wherever
    // it is, off screen too, coming into the view from its side.)
    const { room, not } = this.pinned() ? offRoom(P, vw, vh, inset) : offRoom(null, vw, vh, inset);
    const S = L.strip, onMap = new Map(L.circles.map(c => [c.id, c])), onStrip = new Map((S?.circles ?? []).map(c => [c.id, c]));
    const fam = L.tries?.family === false ? null : familyOf(L.circles, cv.focus()), hot = this.listHot();
    // ((U2) From the rows in view only: a row scrolled away has none.)
    const out = [], W = D.list ?? listWindow(D.procs.length, listBoxH(P.h), 0);
    for (let i = W.from; i < W.to; i++) {
      const p = D.procs[i], c = onMap.get(p.id) ?? onStrip.get(p.id);
      if (!c || !listSeen(i, W)) continue;
      // The head on screen: the map's moves with the view; the strip's stays (under the map: off it, below).
      const h = c.strip ? { x: STRIP_BORDER + c.x, y: vh + STRIP_MT + STRIP_BORDER + c.y } : { x: (c.x - v.x) * z, y: (c.y - v.y) * z };
      const inView = h.x >= 0 && h.x <= vw && h.y >= 0 && h.y <= vh, hid = inView && under(P, h), seen = inView && !hid;
      // ((UX1) Each start carries its side: the row's port (its hue dot) sits there, draw.js cometRow, rowSides.)
      const y = P.y + listRowY(i) - W.top, at = side => ({ x: side === "l" ? P.x + listDotX(p.depth) - 7 * U : P.x + P.w - ROW_OUT, y, side });
      let e, s;
      if (seen) { s = at(sideFacing(P, h)); e = h; }
      else if (hid) { e = edgeOut(P, h, vw, vh, inset); if (!e) continue; s = at(sideFacing(P, e)); }
      else { const side = not === "right" ? "l" : not === "left" ? "r" : sideFacing(P, h); s = at(side); e = offEdge(h, s, room, inset, not ?? "none", side, P); }
      const bend = { x: e.x + (s.x - e.x) * 0.55, y: s.y };
      if (seen) {
        // (It stops at the head's edge, as drawn: far out a head keeps its generation's size, draw.js headQ.)
        const r = (c.strip ? 6 * U : (c.r ?? 8 * U) * headQ(c.r ?? 8 * U, Math.max(z, KMIN))) + 2 * U, ux = e.x - bend.x, uy = e.y - bend.y, len = Math.hypot(ux, uy) || 1;
        e = { x: e.x - ux / len * r, y: e.y - uy / len * r };
      }
      const dx = h.x - e.x, dy = h.y - e.y, dl = Math.hypot(dx, dy) || 1;
      // (U1) Thinner and fainter than any tail (a thick tail is 3 px at the least, (T1) a thin one THIN_W, 2 px), so a
      // line doesn't read as one: 1 px, the hovered row's line brighter and 1.6 px.
      const me = hot !== null && hot === String(p.id), o = p.dim ? 0.2 : me ? 0.9 : !fam ? 0.32 : fam.has(p.id) ? 0.45 : 0.14;
      out.push({ id: p.id, color: p.dim ? DIM : c.color, o, w: me ? LINE_HOT_W : LINE_W, s, c: bend, e, out: seen ? null : { x: dx / dl, y: dy / dl } });
    }
    return out.length ? out : null;
  }
  // (UX1, the owner: "if the wires start from right, the port from which the wires come from should also go on right")
  // The comet-list rows whose line leaves from the Inspector's right side (linePlan's own sides), by comet id: their
  // port (the hue dot) is drawn at the row's right end, the row's other parts shifted left (draw.js cometRow); the rest
  // keep it on the left. Null: no lines.
  rowSides() {
    const plan = this.linePlan();
    return plan ? new Map(plan.filter(l => l.s.side === "r").map(l => [String(l.id), "r"])) : null;
  }
  // (UX1) A move of the view, the panel or the list that turns a row's line to its other side: the Inspector drawn again
  // with its ports there, in the same frame as the lines (no render may set a part's props: the view's own move does).
  portsMoved() { if (this.insp && portsKey(this.rowSides()) !== this.portsDrawn) this.insp.set_props({ key: this.pk }); }
  // (U1, FP1) Where the lines' layer is: over the map's area (the Inspector floats in it), the map at 0, 0 in it.
  linesAt() { return { over: true, ox: 0, oy: 0 }; }
  drawHint(cx) {
    // ((FIX-2Cv7, item 5) The note this draw shows, if any (noteLook: its looks run only while there is one).)
    this.noteDrawn = null;
    // ((P4) While a step of the safety limit is on its words sit at the line's right end (hintNow): the line's own words
    // fit in the room left of them. ((M7) That room by the words' box as hintNow draws it: P1b's sizes in tree mode.)
    const sw = this.safeWords(), room = this.hintRoom(sw);
    // ((PC-2Ce) Set by line() below when its words take the whole line (hintNow then draws no safety words).)
    this.safeAside = false;
    const H = this.H, keys = mouseWays(this.form, this.list?.on() ? this.list.geo().tier : null), pane = this.form === "pane", tree = this.treeOn();
    // ((FIX-2Cv2, item 2; REV-FIX-2Cv's issue 7) Any line's words that wouldn't show whole beside the safety limit's take the
    // whole line, those words stepping aside while they're shown (hintNow: safeAside), as a note's and a part's did (FIX-2Cv,
    // PC-2Ce): in a 565 px docked pane step 2's words left the lag words, the back-on-screen words and the search's typing
    // words hintLine's 40 px floor, their first four letters ("come…", "Reco…", "Sear…"). Words that fit keep the limit's
    // beside them, and so do the keys.)
    const line = (h, k) => {
      if (sw && !hintWhole(h, room, pane, tree)) { this.safeAside = true; return hintLine(h, k, this.winW, pane, this.see.panels, tree); }
      return hintLine(h, k, room, pane, this.see.panels, tree);
    };
    // ((FIX-2Cv3, item 1; FIX-2Cv2's what's left 2, the lead's call) While the words of a step that came on or changed hold
    // the line (safeHeld: SAFE_LINE_MS), these words wait where they'd take the whole line beside them, the keys drawn
    // beside them as with nothing to say: the search's typing words, the lag words ((FIX-2Cv4, item 4) and back-on-screen words
    // said before the step). So a step that comes on while they show is drawn at once. What he points at, drags or opens (a part's words, a HEAP row's, a menu's), what keeps the view from
    // showing its space, and a search pass's words (GO_ON_PASSES of GO_ON_MS at most) keep the line as before.)
    // ((FIX-2Cv4, item 1; REV-FIX-2Cv2's Medium) A note and the back-on-screen words said after the step take the line at
    // once (line): the hold held an answer to his click said after it ("… comet doesn't open it", "Couldn't open …"), in a
    // 565 px pane 2.5 s late, or never when the step changed again inside the 3 s (a heavy build's step 2 came 1.44 s after
    // step 1). ((FIX-2Cv6, item 3) Those said before it wait out its hold and come back (begun), as the typing and the lag
    // words begun before it do.)
    const held = sw !== null && this.safeHeld();
    const said = (h, k) => held && !hintWhole(h, room, pane, tree) ? line(null, k) : line(h, k);
    // ((FIX-2Cv6, item 2; REV-FIX-2Cv4's issue 2) The search's typing words and the lag words begun (AT: filter.js typingAt,
    // fail's lagAt) before the last step that came on or changed wait out its hold (said); begun after it, they take the line at
    // once (line), as words said after a step do: in RAM's 565 px pane typing begun 1 s into a hold waited out its other 2 s,
    // the search field red at once and "Not a pattern yet: …" 2 s later, and a lag begun then the same.)
    const begun = (at, h, k) => (at ?? -Infinity) < (this.safe?.lineAt ?? -Infinity) ? said(h, k) : line(h, k);
    // ((U2) A HEAP row from RAM dragged over this pane: what letting go does.)
    const hd = this.heapOver ? heapDragOf(this.heapSeen) : null;
    if (hd && isMac(this.space?.id) && this.macNo) return line({ text: trouble("nomac", this.macNo, this.platform).hint, click: null }, keys);
    if (hd && isMac(this.space?.id)) return line({ text: this.heapInsp ? `Let go to record ${shown(hd.label)} in ${MAC_NAME}: comet-core then records what it runs anywhere on this Mac` : `Drop it on the process Inspector to record ${shown(hd.label)} in ${MAC_NAME}`, click: null }, keys);
    if (hd) { const other = hd.space !== (this.space?.id ?? null) ? shown(String((spaces() ?? []).find(x => x.id === hd.space)?.name ?? hd.space)) : null;
      // ((CAP-2Ck, REV-CAP-2Ch's Low 2) In a pane that came back, what the pick closes first: at the end, a docked pane's hint
      // line cut it before naming it ("…the comet pane in ap…" at 700 px).)
      const say = `Let go to track ${shown(hd.label)} in comet${other ? ` (this pane then shows ${other})` : ""}`;
      return line({ text: other ? this.nav.pickLead(say) : say, click: null }, keys); }
    // ((FIX-2Cv7, item 5) A note whose state no longer holds (say's STILL) ends here too.)
    if (this.note && !this.noteTrue(this.note)) this.note = null;
    if (this.note && Date.now() < this.note.until && !(this.note.soft && H)) {
      // ((FIX-2Cv, REV-FIX-2Ck's Low 5) A note too long for the room beside the safety limit's words takes the whole line
      // while it shows (line): in a 565 px docked pane step 2's words left a note its first four letters ("Copi…"). One that
      // fits keeps them beside it.) ((FIX-2Cv6, item 3; the lead's call) Said before the last step that came on or changed, it
      // waits out that step's hold, then comes back for the rest of its NOTE_MS (begun), as the back-on-screen words do.)
      // ((FIX-2Cv7, item 5; REV-FIX-2Cv6's issue 9, the lead's call) Only with NOTE_BACK_MS of its time left at the hold's end
      // (its first frame drawn plus SAFE_LINE_MS); else it ends with the hold: a double-click's answer with the step 2.8 s on
      // came back for 150 ms, too short to read.)
      const N = this.note, h = { text: N.text, click: null }, S = this.safe;
      if (sw !== null && (N.at ?? -Infinity) < (S?.lineAt ?? -Infinity) && !hintWhole(h, room, pane, tree) && N.until - (S.lineTill ?? Date.now() + SAFE_LINE_MS) < NOTE_BACK_MS) this.note = null;
      else {
        // ((FIX-2Cv7, item 5) Drawn unless it waits out the hold (begun's said): its STILL looked at from now (noteWatch).)
        if (!((N.at ?? -Infinity) < (S?.lineAt ?? -Infinity) && held && !hintWhole(h, room, pane, tree))) { this.noteDrawn = N; if (N.still && !N.watch) this.noteWatch(N, cx); }
        return begun(N.at, h, keys);
      }
    }
    // (Part B2) Typing in the search bar: what it does, and how to leave it.
    if (this.filters.typing) return begun(this.filters.typingAt, { text: this.filters.typingWords(), click: null }, keys);
    if (H) {
      const click = [H.click ? H.click : null, H.double ? `double-click  ${H.double}` : null].filter(Boolean).join("  \u00b7  ");
      const h = { text: H.text, click: click ? `${click}${H.key ? `  ${H.key}` : ""}` : H.key ? H.key : null, plain: !H.click };
      // ((PC-2Ce) A part's words too long for the room beside the safety limit's take the whole line (line): cut to that room,
      // the eye-off mark's lost "· a click opens Settings › Show" (PC-2Cd's finding 5). Words that fit keep the limit's
      // beside them.)
      return line(h, keys);
    }
    if (this.menu) return line({ text: this.menu.kind === "overflow" ? (this.treeOn() ? "More: comet's other controls" : "What doesn't fit in this bar") : this.menu.kind === "mark" ? (this.form === "pane" ? "The space this pane shows" : "Mark a space: the comet layout shows it") : "Dock where?", click: `a row  \u00b7  a click outside closes it` }, keys);
    // ((DOCK-2C) A pane shows nothing until a space is picked in its @ list: what to do, here only (the panel has no words).)
    // ((ALERT-2Cc, HANDTEST-2C's finding) The layout's too names what marks a space in its bar: tree mode's has no chip at
    // its top left (topbar.js treeTopBar: its logo takes no click), "…" › Marked space lists the spaces.)
    if (this.state === "none") return line({ text: this.form === "pane" ? `This pane shows no space yet: ${this.treeOn() ? "\u2026 \u203a Space shown" : "the chip at the top left"} picks the one it shows` : `No space is marked: ${this.treeOn() ? "\u2026 \u203a Marked space picks" : "click the chip at the top left to pick"} the space comet shows`, click: null }, keys);
    // ((DOCK-2C3, the review of DOCK-2C2's issue 8) Its name as the copy kept it (goneAs), and what its ✕ does: a pane alone in
    // its space's only tab stays (closing it would close the space), its monitor closed.)
    if (this.paneGone()) { const mine = this.nav.myPane(), lone = Boolean(mine) && this.nav.lone(mine), named = this.goneAs?.id === this.space?.id ? this.goneAs?.name : null;
      return line({ text: `${named ?? "The space picked here"} isn't in Herdr any more \u00b7 ${this.treeOn() ? "\u2026 \u203a Space shown" : "the chip at the top left"} picks another \u00b7 ${lone ? "its \u2715 closes the monitor but leaves the pane (its space's only pane)" : "its \u2715 closes this pane"}`, click: null }, keys); }
    if (this.state !== "ok") return line({ text: trouble(this.state, this.state === "remote" ? this.space : this.problem ?? {}, this.platform, this.treeOn()).hint, click: null }, keys);
    // (RX3) A search pass going on over several ticks: said till it's done.
    if (this.filters.going) return line({ text: this.filters.goingWords(), click: null }, keys);
    // (A picture on the map, comet-core slow or not ready with the next one: said calmly where the keys go.)
    if (this.lag) return begun(this.lagAt, { text: this.lag, click: null }, keys);
    // ((FIX-2Cv4, item 4) Back-on-screen words said before the last step that came on or changed wait out its hold (said), then
    // come back while their minute lasts; said after it, they take the line at once.)
    if (this.since && Date.now() < this.since.until) return (this.since.at ?? -Infinity) < (this.safe?.lineAt ?? -Infinity) ? said({ text: this.since.text, click: null }, keys) : line({ text: this.since.text, click: null }, keys);
    return line(null, keys);
  }
  // (FP1) Its width now (a drag's while one goes on); a pane's the same.
  inspW() { return this.panelAt().w; }
  paneInspW() { return this.panelAt().w; }
  // (U1, F3, FP1) Its frame: a press on its title starts a move, on an edge or a corner a resize (the pointer followed,
  // within its bounds, inside the view); a double-click on any puts it back at the top right at its default size. The
  // drag ends at the release, or at a move with no button held (a release Herdr never told). While it goes on, the
  // place and size are the copy's (this.edge.r, panelAt), drawn at most once a frame (edgeDraw): its part, its rows
  // and lines, the corner controls; nothing shared is written and nothing laid out (pictures wait, canvas.js busy).
  // At the release the place is written once to shared comet.insp.<form> as its distance to its nearest corner (each
  // shared write draws every mod in the window again), the view fitted again in the free part when it was fitted, else
  // kept on the map there and the comet followed back to its middle (canvas.js freeMoved), a held picture taken.
  frameDown(e, cx, kind = "move") {
    cx.stop_propagation();
    this.claim(cx);
    // ((L2) Tree mode: never dragged, resized or put back by hand.)
    if (this.list.on()) return;
    if (fin(e?.click_count) >= 2) { this.edge = null; this.placeDefault(cx); return; }
    const r0 = this.panelAt();
    this.edge = { kind, x: fin(e?.position?.x), y: fin(e?.position?.y), r0, r: r0, moved: false, wait: false, later: false, size: null, grid: !this.pinned() };
    this.insp.set_props({ key: this.pk });
  }
  frameMove(e, cx) {
    const d = this.edge;
    if (!d) return;
    if (!e?.pressed_button) { this.frameUp(cx); return; }
    const z = this.zoom || 1, v = this.viewWH(), dx = (fin(e.position?.x, d.x) - d.x) / z, dy = (fin(e.position?.y, d.y) - d.y) / z;
    let r;
    if (d.grid) {
      // ((IG1) On the grid: moved anywhere (the pointer holds its title), resized within its bounds, the side not dragged staying.)
      const far = 1e6, n = d.kind === "move" ? { ...d.r0, x: d.r0.x + dx, y: d.r0.y + dy }
        : dragged(d.kind, { ...d.r0, x: d.r0.x + far, y: d.r0.y + far }, dx, dy, v.w + 2 * far, v.h + 2 * far, this.panelBounds(v));
      r = d.kind === "move" ? { x: Math.round(n.x), y: Math.round(n.y), w: d.r0.w, h: d.r0.h } : { x: Math.round(n.x - far), y: Math.round(n.y - far), w: Math.round(n.w), h: Math.round(n.h) };
    } else {
      const n = dragged(d.kind, d.r0, dx, dy, v.w, v.h, this.panelBounds(v));
      const w = Math.round(n.w), h = Math.round(n.h);
      r = { x: Math.max(0, Math.min(Math.round(n.x), v.w - w)), y: Math.max(0, Math.min(Math.round(n.y), v.h - h)), w, h };
    }
    // ((FS) On the dots: its corner moved, the edges it drags resized; on the grid anywhere, pinned inside the view.)
    r = snapped(d.kind, r, this.canvas.v, { pinned: !d.grid, vw: v.w, vh: v.h, b: this.panelBounds(v) });
    if (r.x === d.r.x && r.y === d.r.y && r.w === d.r.w && r.h === d.r.h) return;
    d.r = r;
    d.moved = true;
    this.edgeDraw(cx);
  }
  // (F3) The drag's place drawn: at once when nothing was drawn for it in the last FRAME_MS, else once that frame ends.
  edgeDraw(cx) {
    const d = this.edge;
    if (!d) return;
    if (d.wait) { d.later = true; return; }
    d.wait = true;
    d.later = false;
    this.inspSized(cx, d.kind === "move");
    cx?.timer?.after(FRAME_MS, cx => { d.wait = false; if (this.edge === d && d.later && !this.closed) this.edgeDraw(cx); });
  }
  frameUp(cx) {
    const d = this.edge;
    if (!d) return;
    this.edge = null;
    // ((IG1) On the grid: its place in the map's px for this space and its size, the view left where it is.)
    if (d.moved && d.grid) { const st = this.inspState(); this.writeInsp({ ...st, grid: { ...gridsOf(st), [this.gridKey()]: this.gridKept(d.r) }, w: d.r.w, h: d.r.h }); }
    else if (d.moved) { const v = this.viewWH(), { at: _a, x: _x, y: _y, w: _w, h: _h, ...rest } = this.inspState(); this.writeInsp({ ...rest, ...keptOf(d.r, v.w, v.h) }); }
    this.inspSized(cx);
    if (d.moved && !d.grid) { this.freeLaid(cx); this.canvas.freeMoved(cx); }
    this.gestureOver(cx);
    this.showHint(true);
  }
  // (FP1) A double-click on its frame: back at the top right at its default size (written once), the view as at a release.
  // ((IG1) On the grid: back just outside the top right of the space's frame, at its default size; the view stays.)
  placeDefault(cx) {
    if (!this.pinned()) {
      const { w: _w, h: _h, ...st } = this.inspState(), { [this.gridKey()]: _g, ...grid } = gridsOf(st);
      this.writeInsp({ ...st, grid });
      this.inspSized(cx);
      this.say("The Inspector is back beside the space's top right, at its default size", cx);
      return;
    }
    const { at: _a, x: _x, y: _y, w: _w, h: _h, ...rest } = this.inspState();
    // ((FW) In tree mode back at its first place: Stay on top as at first, no choice kept.)
    if (this.treeFirst()) delete rest.pin;
    this.writeInsp(rest);
    this.inspSized(cx);
    this.freeLaid(cx);
    this.canvas.freeMoved(cx);
    this.say(this.treeFirst() ? "The Inspector is back at the view's left edge, at its first size" : "The Inspector is back at the top right, at its default size", cx);
  }
  // The Inspector drawn at its place and size now: its part, (unless only moved: MOVED) its rows, the lines, and the
  // corner controls, which keep out from under it (canvas.js span()).
  inspSized(cx, moved = false) {
    this.over.set_props({ key: this.pk });
    if (moved) this.lines.set_props({ key: this.pk }); else this.refresh({ top: true, insp: true }, cx);
    if (!moved) this.insp.set_props({ key: this.pk });
    this.canvas.redraw({ canvas: true }, cx);
    this.fixedParts();
  }

  sized(size, cx) {
    const z = Number(hostSettings()?.zoom) || 1, w = size.width / z;
    const old = this.winW, roomWas = this.stripRoom(), hWas = this.winH;
    this.zoom = z;
    this.winW = w;
    this.winH = Number(size.height) / z;
    // ((POLISH-2Cd, REV-POLISH-2Cb's issue 1) The same size told again: Herdr tells a size at an element's first layout and
    // keeps it in that element's keyed state (herdr-shell materialize.rs observe_size), which it dropped while it drew none
    // of this pane, so this is the pane's first frame back after a spell, however short (loopCheck marks one only at its
    // second's checks; the loop at its turns). Every element is new then: drawnAgain, unless that frame's first render did
    // it (BACKFRESH).)
    if (Math.abs(old - w) <= 0.5 && Math.abs(hWas - this.winH) <= 0.5 && !this.backFresh && !this.closed) { if (this.hidSpell) this.seenAgain(cx); else this.drawnAgain(cx); }
    if (Math.abs(old - w) > 0.5) { cx.notify(); this.over?.set_props({ key: this.pk }); this.refresh({ top: true, insp: true, hint: true }, cx); }
    // ((U1) A pane as wide as PANE_SIDE or no longer: its Inspector shown or not at first, its lines with it.)
    if (this.form === "pane" && (old >= PANE_SIDE) !== (w >= PANE_SIDE)) { this.over?.set_props({ key: this.pk }); this.lines.set_props({ key: this.pk }); this.portsMoved(); }
    // (A2b) Taller or shorter: how many of the comet list's rows fit, and where the lines go.
    else if (Math.abs((hWas ?? 0) - this.winH) > 0.5) this.refresh({ insp: true }, cx);
    // (Tall enough for the strip "elsewhere" or no longer: laid out with it or without.)
    if (this.stripRoom() !== roomWas && this.pic) { this.relayout(); this.refresh({ map: true }, cx); }
  }
  // The map's area (comet-map): the layout is as wide as it, and the canvas fills it (canvas.js sized(), told here
  // and by its own element: the same size, whichever Herdr tells first; after the layout, so the canvas weighs the
  // map's shape as laid out for this width).
  mapSized(size, cx) {
    // ((F3) A drag of the Inspector's edge going on: the canvas alone resized, the map laid out once at the release.)
    if (this.edge) { this.edge.size = size; this.canvas.sized(size, cx); return; }
    const z = Number(hostSettings()?.zoom) || 1, w = size.width / z;
    const h = Number(size.height) / z, taller = Math.abs(h - (this.mapH ?? NaN)) >= 0.5 || !Number.isFinite(this.mapH);
    let laid = false;
    const wider = Math.abs(w - this.mapW) >= 1;
    this.mapW = w;
    this.mapH = h;
    // ((FP1) Laid out again when the room it's laid out for is another width: layArea.)
    if (wider || Math.abs(this.layArea(w, h).w - (this.laidW ?? NaN)) >= 1 || !Number.isFinite(this.laidW)) {
      this.relayout();
      this.refresh({ map: true }, cx);
      laid = true;
    }
    if (this.list.on()) this.list.sized(size, cx); else this.canvas.sized(size, cx);
    // ((FP1) The view another size: the Inspector where its kept place puts it now (its distance to its nearest corner),
    // its rows and lines with it.)
    if (laid || taller) { this.over?.set_props({ key: this.pk }); this.refresh({ insp: true }, cx); }
  }
  // (M2) Room for the strip "elsewhere": a map's area at least three strips tall (the window's height, less the top
  // bar, the hint line and the margins: it doesn't change with the strip, so showing it can't hide it again). The
  // corner controls' room is the canvas's (canvas.js corners()). Nothing past the map's area.
  stripRoom() {
    if (!Number.isFinite(this.winH)) return true;
    const pane = this.form === "pane", body = this.winH - (pane ? PANE_TOP_H + PANE_HINT_H + 2 * PANE_EDGE : TOP_H + HINT_H + 2 * GAP);
    return body >= 3 * STRIP_H;
  }

  render(cx) {
    // ((CRASH3, the crash-fix2 review's L3) This build takes over from the one before at its first render, not as its first
    // Monitor is made: Herdr renders a view only once it's installed, so a reload whose Monitor (or another view) throws
    // while it's made leaves the last good build's views as they were: their PARTS, polls, History and caches. Once taken
    // over, one property read.)
    takeOver();
    // ((POLISH-2C) A draw ends the move whose hover listeners ran before it: toldIn.)
    this.told = null;
    // ((CRASH4) A job of this copy Herdr cut off: the drawn values back first (cutSeen).)
    this.cutSeen(cx);
    this.seenAgain(cx);
    // ((RENDERCUT-2C) The pump's timer armed while a copy is on screen (pump.js pumpArm).)
    pumpArm(this, cx);
    // A popup over the monitor closed (comet's settings, the prefix mod's ^b bar: shared comet.kb's
    // `at` is newer than the last one seen): Herdr gave the keyboard to the window; take it back (a pane
    // only while it's the focused pane: the owner was in it).
    const kb = kbAt(shared(KB_BACK));
    if (kb > this.kbAt) { this.kbAt = kb; if (this.nav.mayTakeKeys()) cx.timer.after(0, cx => this.claim(cx)); }
    // comet's settings changed (shared comet.settings.at): read them again, from a timer (a task started in render
    // would be stranded).
    const tryKey = JSON.stringify(shared("comet.try") ?? null);
    // ((LM1) And an open Look menu shows the values another copy or the settings window wrote.) ((MERGE-2M2i, REV-RLLIFE-2C's
    // Low) And the open "…" menu's Look row, which names the preset the Look is now (overNow): Herdr draws the root alone
    // for a shared change, and the relayout's refresh has no `top`.)
    if (tryKey !== this.tryKey && this.menu) cx.timer.after(0, () => { if (this.menu) this.menuPart.set_props({ key: this.pk }); });
    if (tryKey !== this.tryKey) { this.tryKey = tryKey; if (this.pic || this.look) cx.timer.after(0, cx => { if (this.pic) this.relaySoon(cx); this.lookPart.set_props({ key: this.pk }); }); }
    const ticksKey = JSON.stringify(shared("comet.ticks") ?? null);
    if (ticksKey !== this.ticksKey) { this.ticksKey = ticksKey; if (this.pic || this.look) cx.timer.after(0, cx => { if (this.pic) this.relaySoon(cx); this.lookPart.set_props({ key: this.pk }); }); }
    this.treeKeysSeen(cx);
    // ((LIFE-2C) And what the bottom controls draw, changed elsewhere: fixedSeen.)
    this.fixedSeen(cx);
    // ((TR1) See-through changed (the settings window, another copy): taken now, so what this render draws has it; the
    // parts drawn again right after it.)
    if (this.seeTake()) cx.timer.after(0, cx => this.seeShown(cx));
    // ((GR1) Dead boxes changed elsewhere (another copy's whole-space button, Settings › Map, the Look menu): the map laid out again with the
    // whole space or the touched view, the whole-space button and the hint line with it; follow takes the first comet shown.)
    // ((SHOW-M, show-contract.md §2) The monitor's own Show switches (comet.show.busy, comet.show.wrappers) changed: every
    // copy lays its tree out again at once, its Inspectors with it.)
    const showKey = JSON.stringify([showOn(shared(SHOW_BUSY)), showOn(shared(SHOW_WRAPPERS))]);
    // (The hues read Wrappers from here (hues.js wrappersOn): the picture loop and its stages stay as they are.)
    if (this.hues) this.hues.wrappersOn = showOn(shared(SHOW_WRAPPERS));
    if (showKey !== this.showKey) { const was = this.showKey; this.showKey = showKey; if (was !== undefined && this.pic) cx.timer.after(0, cx => { this.canvas?.reaim?.(); this.relaySoon(cx, { top: true, map: true, insp: true, hint: true }); }); }
    // ((BUSY-2Cd) Busy folders open turned off during a spell marked while it was on: unmarked at once, so that relayout and
    // every take after it go as they did before the switch was on (rowmove.js unseenTo).)
    if (this.list?.rowMove?.unseenTo === Infinity && !showOn(shared(SHOW_BUSY))) this.list.rowMove.unseenTo = -Infinity;
    const deadKey = JSON.stringify(shared(DEAD) ?? null);
    if (deadKey !== this.deadKey) { this.deadKey = deadKey; if (this.pic || this.look) cx.timer.after(0, cx => { if (this.pic) { this.canvas?.reaim?.(); this.relaySoon(cx, { top: true, map: true, insp: true, hint: true }); } this.lookPart.set_props({ key: this.pk }); }); }
    // (A2b) What's tracked (shared comet.track) changed: laid out again with it, the chip with it.
    const trackKey = JSON.stringify(this.tracked());
    // ((FIX-2Cx, item 5 (c)) The layout's own track as it draws it, kept for its record of the space as it follows the mark away
    // (nav.js layoutWent): RAM's move clears comet.track in the turn it writes the mark, before this copy follows; a track
    // gone with the mark where it was is an untrack.)
    if (this.form !== "pane") { if (this.tracked()) this.trackRaw = shared(TRACK); else if ((this.nav.want() ?? null) === (this.space?.id ?? null)) this.trackRaw = null; }
    if (trackKey !== this.trackKey) { const was = this.trackKey; this.trackKey = trackKey; if (was !== undefined && this.pic) cx.timer.after(0, cx => { this.canvas.reaim(); this.relaySoon(cx, { top: true, map: true, insp: true, hint: true }); }); }
    // ((FIX-2Cq) The layout's view of the marked space as this copy draws it (nav.js layoutNow: its space, the mark's stamp, the
    // track it shows): comet.layout written after this render when it changed (layoutDrew), for a pane's end to keep what it
    // shows (Nav forgetEnded), and this copy's end at a switch to keep it (close: layoutLeft).)
    if (this.form !== "pane") {
      const lr = layoutNow(this), lk = lr ? JSON.stringify(lr) : null;
      if (lk !== this.layoutKey) { this.layoutKey = lk; this.layoutRec = lr; if (lr) cx.timer.after(0, () => layoutDrew(this, lr)); }
    }
    // ((LM1) Carrying comet-core's answer to the change ({at, answer}): taken at once, nothing asked; a bare time: asked.)
    const setRaw = shared(SETTINGS_AT) ?? null, setKey = JSON.stringify(setRaw);
    if (setKey !== this.settingsKey) {
      this.settingsKey = setKey;
      const ans = objOf(setRaw).answer?.kind === "settings" ? setRaw.answer : null;
      if (!checking()) cx.timer.after(0, cx => { if (ans) this.applySettings(ans, cx); else cx.spawn(async cx => this.readSettings(cx)); });
    }
    // ((FTop) What the tabs show changed (comet.open: the spaces comet records; the mark; the panes' records): the bar again.)
    const tabsKey = tabsShow(this.form, this.winW) ? JSON.stringify([shared(OPEN)?.spaces ?? null, markOf(), record()]) : null;
    if (tabsKey !== this.tabsKey) { const was = this.tabsKey; this.tabsKey = tabsKey; if (was !== undefined) cx.timer.after(0, () => this.top?.set_props({ key: this.pk })); }
    // (B1, PS) The space this copy shows changed (the layout: the mark moved; a pane: @'s point, its record): the copy
    // follows it (after this render: it redraws every part).
    if ((this.nav.want() ?? null) !== (this.space?.id ?? null) && !this.following) { this.following = true; cx.timer.after(0, cx => { this.following = false; this.follow(cx); }); }
    // ((DOCK-2C3, the review of DOCK-2C2's issue 2) A pane's space closed in Herdr while it shows it: the gone state at once;
    // listed again: shown afresh.)
    else if (!this.following && (this.paneLost() || this.paneBack())) { this.following = true; cx.timer.after(0, cx => { this.following = false; this.follow(cx, true); }); }
    // ((FIX-2Cx7, item 5; REV-FIX-2Cx6's Low 6, its trial vw2x; the lead's rule: RAM's Clear leaves the space plain) The layout's copy on
    // its marked space with RAM's Clear under it (nav.js clearedUnder: a Clear it never drew) takes its place again, as a follow does:
    // a window hidden through RAM's Clear and shown with the mark back on its space never follows (the mark names the space it shows),
    // so it went on drawing the narrowing the Clear ended, "rg" with its ✕ and rg picked in every frame (the review's probe w2x), and his
    // next edit there would have written it back. Its first frame back is its old tree (the take runs after the render), the next one
    // plain. One shared read a render (the place), the layout's copy alone.
    else if (!this.following && this.form !== "pane" && this.space && !this.space.missing && this.nav.clearedUnder()) { this.following = true; cx.timer.after(0, cx => { this.following = false; this.follow(cx, true); }); }
    // ((CAP-2C) A note a dock left for this pane (shared comet.note, nav.js docked(): what the one-pane cap closed): said on
    // the hint line once, after this render, and cleared (nav.js takeNote).)
    if (this.form === "pane" && !this.noteTaking && shared(PANE_NOTE)?.pane && shared(PANE_NOTE).pane === this.nav.myPane()) { this.noteTaking = true; cx.timer.after(0, cx => { this.noteTaking = false; this.nav.takeNote(cx); }); }
    // (A2b, PS) The mark moved to another space, or cleared: what was tracked in another space goes (comet.track names
    // its space). Every copy watches the mark for it, a pane too (no comet layout may be open), though a pane's own
    // space doesn't follow the mark.
    // ((F3, the owner's "I'm okay with your suggestions") It stays while any view shows its space (the mark, a pane, this
    // copy), even after the mark moved elsewhere.)
    const tr0 = trackOf(), seenKey = tr0 ? JSON.stringify([markOf() ?? null, record()]) : null;
    if (seenKey !== this.markSeen) {
      this.markSeen = seenKey;
      if (tr0 && !this.showsSpace(tr0.space)) cx.timer.after(0, () => { const t = trackOf(); if (t && !this.showsSpace(t.space)) setShared(TRACK, null); });
    }
    // ((FIX-2Cr, item 5; the lead's call, Dec 17 2026, told to him as ours) A space Herdr closed ends its tracks, whatever showed it:
    // the layout kept on it through a switch kept its record of the track, so a pane's end there spared it, and with no pane
    // nothing forgot it, so the layout back drew its tracking chip beside "The marked space isn't one of Herdr's spaces any more"
    // (the review's probe B4). Every copy watches for it, as for the mark above (no copy may show that space).)
    const trGone = tr0 && !isMac(tr0.space) && this.nav.spaceOf(tr0.space)?.missing === true ? tr0.space : null;
    if (trGone && trGone !== this.trackGone) cx.timer.after(0, () => { const t = trackOf(); if (t && t.space === trGone && this.nav.spaceOf(t.space)?.missing === true) setShared(TRACK, null); });
    this.trackGone = trGone;
    // ((TRACK-2Cc) What Init records changed in another view (shared comet.mac's stamp: nav.js macForget at a close, macTrack,
    // macStop): a copy showing Init asks comet-core again which it records (macAsk), so a terminal stopped there shows ended
    // here too, and one recorded there isn't shown ended (each view held its own list).)
    const macAt = isMac(this.space?.id) ? Number(shared(MAC_CHANGED)?.at) || 0 : null;
    if (macAt !== null && this.macSeenAt != null && macAt !== this.macSeenAt && this.macAsked) cx.timer.after(0, cx => this.macAsk(cx));
    this.macSeenAt = macAt;
    // (M2) A pane that just became Herdr's focused pane (pane.focus: docking where it is already) takes the keyboard.
    if (this.form === "pane") {
      const mine = this.nav.myPane(), on = Boolean(mine) && focused()?.pane === mine;
      if (on && !this.wasFocused && !this.kb.is_focused()) cx.timer.after(0, cx => this.claim(cx));
      this.wasFocused = on;
    }
    // Back on screen (the window was hidden or covered): draw the fades as they are now.
    const vis = hostWindow()?.visible !== false;
    if (vis && this.wasVisible === false && this.pic) cx.timer.after(0, cx => this.relaySoon(cx));
    this.wasVisible = vis;
    const pane = this.form === "pane";
    // (U2) A HEAP row dragged from RAM (shared ram.track.drag): a pane follows the window's moves while it lasts.
    const heap = pane ? heapDragOf() : null;
    this.heapSeen = heap;
    if (!heap && this.heapOver) { this.heapOver = false; cx.timer.after(0, () => this.hint.set_props({ key: this.pk })); }
    // ((FP1) The Inspector's kept place changed elsewhere (shared comet.insp.<form>: another pane's drag): read again, its
    // parts drawn again where it now is.)
    const kept = keptRead(this.form), keptKey = JSON.stringify(kept);
    if (keptKey !== this.keptKey) { const was = this.keptKey; this.keptKey = keptKey; this.kept = kept;
      if (was !== undefined) cx.timer.after(0, cx => { this.over.set_props({ key: this.pk }); this.lines.set_props({ key: this.pk }); this.refresh({ insp: true }, cx); this.canvas.redraw({ canvas: true }, cx); this.fixedParts(); }); }
    // ((FI) The files Inspector's kept place changed elsewhere (shared comet.files.<form>): read again, drawn where it is.)
    const fk = filesRead(this.form), fkKey = JSON.stringify(fk);
    if (fkKey !== this.fkeptKey) { const was = this.fkeptKey; this.fkeptKey = fkKey; this.fkept = fk; if (was !== undefined) cx.timer.after(0, cx => this.filesSized(cx)); }
    // (A2b) The Inspector shown or hidden (shared comet.insp.<form>, maybe from another copy): the lines with it.
    const io = this.inspShown();
    if (io !== this.inspNow) { const was = this.inspNow; this.inspNow = io; if (was !== undefined) cx.timer.after(0, () => { this.lines.set_props({ key: this.pk }); this.portsMoved(); }); }
    // (The lines aren't drawn while the Inspector is hidden: none to move with the view.)
    if (!io) this.linesDrawn = null;
    // ((CAP-2Cg; REV-CAP-2Ce's probe P2) A pane whose own close is asked draws nothing, its parts with it, until Herdr ends
    // its copy: the closing pane's blank last frame (shutting; (CAP-2Ch) one Herdr never closes draws again SHUT_WAIT_MS on,
    // ((CAP-2Cm) once Herdr shows no "Close space?"), unshut). What's above still runs: it follows to no space, letting its
    // picture go.) ((FIX-2Cb) His click in it brings it back past SHUT_WAIT_MS too, whatever Herdr's status says (shutClick).)
    // ((RELOAD-2C) The handlers of this render are the copy's own (rootOn), which hold its key, never its Monitor.)
    const on = this.rootOn ??= rootOn(this.pk);
    if (this.shutting()) return div().id("comet").size_full().bg(BG).on_mouse_down("left", on.shutDown);
    // ((FIX-2Cz, item 2; REV-FIX-2Co's issue 3) The space it shows dropped and not followed yet (dropped; follow() comes after
    // this frame, from the test above or loopCheck's): nothing of it drawn, its parts with it. Shown in the second before
    // loopCheck's check, a lone pane drew api's tab and rows for a frame.)
    if (this.dropped()) { this.dropBlank = true; return div().id("comet").size_full().bg(BG); }
    // The map's area: the map (part M1's canvas), the nesting's control in its corner, (FP1) the Inspector floating over
    // it in every form; under it the strip "elsewhere" (fixed: it doesn't zoom or move).
    let map = div().id("comet-map").relative().flex_1().min_h(0).w_full().overflow_hidden().on_size_change(on.mapSized).child(this.map).child(this.nest);
    // (A2b) The lines from its list: over the map and (U1) over the Inspector, so they leave it at its rows' sides.
    // ((IG1) Always: it never hides.)
    map = map.child(this.over).child(this.lines);
    // ((U2) The drag over this pane: an amber outline round its map, over everything in it, taking no pointer.)
    if (heap && this.heapOver && !isMac(this.space?.id)) map = map.child(div().id("comet-drop").absolute().left(0).top(0).size_full().rounded(10 * U).border(2 * U).border_color(AMBER));
    // ((C2) Whole Mac: round its process Inspector while the row is over it.)
    const dropIn = heap && this.heapOver ? this.heapOutline() : null;
    if (dropIn) map = map.child(dropIn);
    const col = v_flex().id("comet-mapcol").flex_1().min_w(0).h_full().overflow_hidden().child(map);
    let root = v_flex().id("comet").relative().size_full().bg(BG).text_color(FG)
      .track_focus(this.kb).key_context("Comet").on_key_down(on.key)
      .on_mouse_down("left", on.down)
      .on_size_change(on.sized);
    // (A pane takes the keyboard only when clicked: a pointer passing over it leaves it with the terminal.)
    // ((MOTION, item 4) Every pointer move over comet marked: a chip's words go once there's been none for CHIP_REST_MS.)
    // ((FIXF-2) And any hover's words: hintMoved.)
    root = root.on_mouse_move(on.moved);
    // ((POLISH-2Cc, REV-POLISH-2C's issue 4) comet's whole view told as the part around every part (toldRoot), and while the
    // pointer is over it every pointer move in the window watched for one off it (winMoved): the words a key left behind go
    // once the pointer is on the top bar or the hint bar, or off comet.)
    root = root.on_hover(on.hovered);
    root = heap ? root.on_window_mouse_move(on.heapMove).on_window_mouse_up("left", on.heapUp) : this.rootIn ? root.on_window_mouse_move(on.winMoved) : root;
    const ch = this.chrome(), body = h_flex().id("comet-body").relative().flex_1().min_h(0).w_full().overflow_hidden().px(ch.x).py(ch.y)
      .on_mouse_down("left", on.press).child(col);
    return root.child(this.top).child(body).child(this.hint).child(this.kinds).child(this.menuPart).child(this.lookPart);
  }
}
// (U2) The comet list's scroll at TOP px kept by the row at its top (its id) and how far into it.
function listAnchor(procs, top, space) {
  const i = Math.min(procs.length - 1, Math.floor(top / LIST_STEP));
  return { space, top, id: i >= 0 ? String(procs[i].id) : null, off: i >= 0 ? top - i * LIST_STEP : 0 };
}
// (U2) The least the Inspector's bottom edge leaves: its head, the list's label and three rows (draw.js LIST_TOP).
export const INSP_H_LEAST = LIST_TOP + 3 * LIST_STEP - LIST_GAP + 14 * U + 1.5 * U;
// (U1) How many names a row under the pointer shows at most.
export const ROW_NAMES = 30;
// (F3) How long the pointer rests on an Inspector row naming a place before the map brings that place into view.
export const PLACE_DWELL_MS = 250;
// (FK) How long the Inspector on the grid takes to glide onto its place once a row's place lets it go (main.js placeGo).
export const PLACE_LET_MS = 280;
// (UX1) How long it rests on a comet-list row before the map shows all its process's places; how many it outlines at most.
export const SPREAD_DWELL_MS = 250, SPREAD_MOST = 200;
// (H2) How long a part the pointer left still names what it named (main.js pointed()): a frame or so for the canvas to
// find a box under a pointer moved onto the map, so that box isn't let go meanwhile.
export const LET_GO_MS = 120;
// (F3) How long the hint line says since when a space is recorded again after a pane was off screen.
export const SINCE_MS = 60000;
const hhmm = t => { const d = new Date(t), p = n => String(n).padStart(2, "0"); return `${p(d.getHours())}:${p(d.getMinutes())}`; };
// ((SHOW-M2, part ENG-LAG) A late touch's real time on the hint line: "03:49:00, 30 s ago".)
const hhmmss = t => { const d = new Date(t), p = n => String(n).padStart(2, "0"); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const lateWords = (real, now) => `${hhmmss(real)}, ${agoOf(now - real)}`;
// (U1) The Inspector's lines' widths: a row's, the hovered row's.
export const LINE_W = 1, LINE_HOT_W = 1.6;
// (U1) A pointer event's number, or D when Herdr didn't give one.
const fin = (v, d = 0) => typeof v === "number" && Number.isFinite(v) ? v : d;
// What the top bar shows, to tell whether a picture changed it.
// ((SHOW-M8) The badge's seconds no longer: main.js lagDue compares them with what the bar drew.)
const topKey = p => JSON.stringify([p.space?.name, p.space?.always, p.unseen, p.missed]);
// (LAG) Whether picture P has an alert the shown picture S hasn't (by its file, process and time).
const alertKey = a => `${a?.path}\u0000${a?.proc}\u0000${a?.at}`;
function newAlert(S, P) {
  const list = Array.isArray(P?.alerts) ? P.alerts : [];
  if (!list.length) return false;
  const had = new Set((Array.isArray(S?.alerts) ? S.alerts : []).map(alertKey));
  return list.some(a => !had.has(alertKey(a)));
}
// (U1) Where a line from the Inspector's row (S, its start) to a head out of view (H) ends: on the map's edge nearest the
// head among its top, its bottom and its left, INSET inside ROOM (the map's part on screen). Never on its right, the
// Inspector's side: a line ending there ran up the Inspector's edge (the owner: "lines are not properly coming from the
// inspector"). On the top or the bottom it ends left of the Inspector's side by its rise at least (where the map is that
// wide), so it goes out into the map before it climbs, at 45 degrees or less; its point then shows the way to the head.
export function offEdge(h, s, room, inset, not = "right", side = "l", panel = null) {
  const { x0, y0, x1, y1 } = room, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const ox = Math.max(0, x0 - h.x, h.x - x1), oy = Math.max(0, y0 - h.y, h.y - y1);
  const near = [["top", Math.hypot(ox, h.y - y0)], ["bottom", Math.hypot(ox, h.y - y1)], ["left", Math.hypot(h.x - x0, oy)], ["right", Math.hypot(x1 - h.x, oy)]]
    .filter(([k]) => k !== not).reduce((a, b) => b[1] < a[1] ? b : a);
  if (near[0] === "left") return { x: x0 + inset, y: cl(h.y, y0 + inset, y1 - inset) };
  if (near[0] === "right") return { x: x1 - inset, y: cl(h.y, y0 + inset, y1 - inset) };
  const y = near[0] === "top" ? y0 + inset : y1 - inset, rise = Math.max(inset, Math.abs(s.y - y));
  // ((FP1) Out of the Inspector's side it leaves from: left of its left side, right of its right side, by its rise.)
  if (side === "r") { const least = Math.min(x1 - inset, (panel ? panel.x + panel.w : x0) + rise); return { x: cl(h.x, least, x1 - inset), y }; }
  const most = Math.max(x0 + inset, Math.min(x1, panel ? panel.x : x1) - rise);
  return { x: cl(h.x, x0 + inset, most), y };
}
// (FP1) The kept Inspector of FORM (shared comet.insp.<form>), {} when none.
// (FI) The files Inspector's kept place (shared comet.files.<form>), as keptRead; how long a touch lights its slot; the kinds said.
// ((M3, E6's run id) A picture's run (a number: serve's start in µs, under 2^53), or null (an engine before E6, a replay).)
function runOf(p) { return p?.run == null || !Number.isFinite(Number(p.run)) ? null : Number(p.run); }
// (Monitor.samePic, feedKeep) What picture P says of its space and its alerts beside its lists: one that says something else
// at the same seq is a new picture.
function picEnv(p) { return JSON.stringify([p.space ?? null, p.unseen ?? null, Array.isArray(p.alerts) ? p.alerts.length : 0, p.missed ?? null, p.hidden_reads ?? null]); }
// ((CAP-2Cd) The fields every answer carries of comet-core's lag as it answers (changes-protocol.md: they count no seq of
// their own): feedKeep keeps them beside the picture the Feed keeps (feed.js feedPublish's LAG).)
const LAG_KEYS = ["lag_s", "behind_ms", "backlog"];
// ((FP) A refused track change in the engine's words (an address of another shape, the most it tracks), with its help.)
const macWords = a => shown(`${hostWords(a.message || a.code)}${a.help ? ` \u00b7 ${hostWords(a.help)}` : ""}`);
function filesRead(form) { const v = shared(`comet.files.${form}`); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
export const FILES_LIT_MS = 1000;
const KIND_SAID = { read: "read", write: "written", new: "made", gone: "deleted" };
// ((MOD-2C4e, the review of MOD-2C4d's issue 6) A kind of a files row or a moment row in words: a move's old name "moved
// away"; reads that were all details reads (files.js kindsOf, history.js filesAt: `details`) "details read N\u00d7", as the
// tree's folder words say "its details read"; else "read N\u00d7", "written N\u00d7", ...)
const kindSaid = x => x.moved ? "moved away" : `${x.details ? "details read" : KIND_SAID[x.k]} ${num(x.n)}\u00d7`;
function keptRead(form) { const v = shared(`comet.insp.${form}`); return v && typeof v === "object" ? v : {}; }
// (FP1) How far inside its right side a row's line leaves the Inspector when its comet is to the right: (UX1) just
// outside its port, drawn at the row's right end as far in as a top-level row's is from the left side (listDotX(0)).
export const ROW_OUT = listDotX(0) - 7 * U;
// (UX1) The rows with their port on the right, as one text (rowSides' keys).
const portsKey = m => m ? [...m.keys()].join("\n") : "";
// (IG1) How far right of the space's frame the Inspector starts on the grid (the map's px).
export const GRID_GAP = 24 * U;
// (IG1) Its default height on the grid: this share of Fit's room's (a little room left for its place below the map's top).
export const GRID_H = 0.8;
// (IG1) The kept places on the grid ({<space>: {x, y}}), {} when none; a place rounded as kept.
const gridsOf = st => st?.grid && typeof st.grid === "object" && !Array.isArray(st.grid) ? st.grid : {};
const roundG = g => ({ x: Math.round(g.x * 100) / 100, y: Math.round(g.y * 100) / 100 });

// ((RELOAD-2C) A copy's root handlers (Monitor.render's own elements: the root, the body, the map's area), made out here, in
// no method of the Monitor, so no closure of them can hold it (V8 shares one context among a scope's closures, so one
// that uses `this` keeps it for all; QuickJS captures each variable): each finds the copy's Monitor by its key PK as it's
// called. Herdr keeps a copy's root snapshot, these handlers with it, across a hot reload until that root is drawn twice
// (0.1.21 crates/herdr-shell/src/watch.rs reload(): replace_object and a notify; view.rs replace_object keeps `current` and
// `previous`; snapshot.rs retires a snapshot's callbacks only as it drops; release_application_generation retires the
// copy's nested views and tasks, not its root's snapshot), and a docked pane's tab isn't drawn while comet's layout
// shows: in the smoke rl30-2c the pane of the build before stayed in the VM, its picture, layout, Book and flow with it,
// until the pane was shown again. Looked up in this build's PARTS, which the next build's take-over empties, these hold
// nothing of a copy reloaded or closed, and do nothing when called for one.)
function rootOn(pk) {
  const mine = () => PARTS.get(pk);
  return {
    mapSized: (size, cx) => mine()?.mapSized(size, cx),
    key: (e, cx) => mine()?.onKey(e, cx),
    down: (_e, cx) => { const m = mine(); if (!m) return; if (m.menu && !m.keepMenu) m.closeMenu(cx); if (m.look && !m.keepMenu) m.closeLook(cx); m.keepMenu = false; m.claim(cx); },
    sized: (size, cx) => mine()?.sized(size, cx),
    // (A pane takes the keyboard only when clicked: a pointer passing over it leaves it with the terminal.)
    moved: (_e, cx) => { const m = mine(); if (!m) return; m.hintMoved(cx); if (m.form !== "pane") m.claimMoved(cx); },
    // ((POLISH-2Cc) The root told entered or left (toldRoot); a move anywhere in the window (winMoved), a HEAP drag's too.)
    hovered: (on, cx) => mine()?.toldRoot(on, cx),
    winMoved: (e, cx) => mine()?.winMoved(e, cx),
    heapMove: (e, cx) => { const m = mine(); if (!m) return; m.heapMove(e, cx); m.winMoved(e, cx); },
    heapUp: (e, cx) => mine()?.heapUp(e, cx),
    press: (_e, cx) => mine()?.press(cx),
    // ((FIX-2Cb) A click in the closing pane's blank frame (Comet shutClick).)
    shutDown: (_e, cx) => mine()?.shutClick(cx),
  };
}
export default class Comet extends View {
  init(_p, cx) {
    // ((SHOW-M5) The first constructor of a new build drops what an older build left counted open (settings.js).)
    settingsOpen();
    // ((RENDERCUT-2Cc, REV-RENDERCUT-2C's issue 2) A cut render of the copy's root is asked again through a cx of its own: the
    // one its init's timer gives it (a Task cx belongs to the view that owns the timer, this root, so its bare notify()
    // redraws it wherever it's called from; init's own cx is ambient, so its notify() redrew whichever view was running).
    // A cut before that timer fires is asked again when it fires (cutAsk).)
    this.cx0 = null;
    // ((SHARE-2C) A wake from another copy before it fires (feedWake) asked when it fires, as a cut is.)
    cx?.timer?.after?.(0, c => { this.cx0 = c; if (this.cutEarly || this.feedEarly) { this.cutEarly = false; this.feedEarly = false; try { c.notify(); } catch (_) { /* closed or reloaded */ } } });
    // ((RELOAD-2Cc, REV-RELOAD-2Cb's issue 1) Every build loaded before this one that never took over let go (build.js
    // endBefore) at the reload, not at this build's first draw: each hot reload while no comet copy was drawn kept one more
    // build's views until a copy drew (the stub: that draw freed 10.8, 22.2, 33.5 and 44.8 MB after 1 to 4 such reloads;
    // now only the build that took over last is kept, however many). Herdr drops this timer when the init fails, and after
    // a good init only the object's swap follows, so it fires in a copy whose new object is in. The build that took over
    // last stays the take-overs' own until this build first draws (CRASH3's rule: a copy whose reload failed may be on
    // screen running it).)
    cx?.timer?.after?.(0, () => endBefore());
    const p = props() ?? {};
    if (p.role === "settings") this.window = new SettingsWindow(cx, p);
    // ((RENDERCUT-2Cd) The monitor knows its root: a cut of its copy wakes it (Monitor.renderCut, cutRun).)
    // ((TRACK-2C) The first comet copy of this window's VM (a new Herdr start: after a quit, or the first since it began):
    // what comet watched before the VM began forgotten before the monitor reads it (nav.js freshForget), and the spaces
    // comet-core still records for it let go a turn on ((TRACK-2Cc) with the terminals Init records: closeLeft's MAC).)
    else {
      const left = freshForget();
      this.monitor = new Monitor(cx); this.monitor.root = this;
      // ((TRACK-2Cf) And comet-core's own list asked once when a copy that ended before its close's answer left comet.open
      // so marked (Nav askOpen): only then, so no other start sets a timer.)
      if (left || shared(OPEN)?.ask === true) cx?.timer?.after?.(0, c => { const n = this.monitor?.nav; if (left) n?.closeLeft(left, c, true); n?.askOpen(c); });
    }
  }
  // ((RENDERCUT-2Cc) This root's cut render asked again (Monitor.renderCut): from a 0 ms timer of CX's (a render's cx can't
  // notify), through its own cx; before its init's timer fired, when it fires.) ((RENDERCUT-2Cd) And so woken for a cut part
  // of its copy or the safety limit's step: its render runs them in its own scope (Monitor.cutRun). CX may be another
  // copy's: a bare notify of a Task cx redraws its owner with no copy rule (Herdr mod.rs:10062, :10086-10106).)
  cutAsk(cx) {
    const c0 = this.cx0;
    if (!c0) { this.cutEarly = true; return; }
    cx?.timer?.after?.(0, () => { if (!this.monitor?.closed) { try { c0.notify(); } catch (_) { /* its copy closed or its build reloaded */ } } });
  }
  // ((SHARE-2C) This root drawn again for its monitor's waits, woken from another copy (Monitor.feedWake): through its own
  // Task cx, whose bare notify redraws its owner whichever copy calls it (as cutAsk), never a promise of this copy settled
  // there; before its init's timer fired, when it fires.)
  feedWake() {
    const c0 = this.cx0;
    if (!c0) { this.feedEarly = true; return; }
    try { c0.notify(); } catch (_) { /* its copy closed or its build reloaded */ }
  }
  // ((RENDERCUT-2C) The monitor's render marked as a part's is (the cut guard: renderIn).) ((RENDERCUT-2Cd) Then the cut parts
  // of its copy waiting and the safety limit's step started from it, in this copy's scope (Monitor.cutRun). ((SHARE-2C)
  // And its waits woken from another copy: Monitor.feedRun.)
  render(cx) {
    if (this.window) return this.window.render(cx);
    renderIn(this, this.monitor, cx);
    try { this.monitor.cutRun(cx); this.monitor.feedRun(cx); const out = this.monitor.render(cx); RENDERING = null; return out; } catch (err) { RENDERING = null; throw err; }
  }
  async close(cx) {
    if (this.monitor) await this.monitor.close(cx);
    // ((SHOW-M5) No longer counted open, then the stamp: the monitor takes the keyboard back on it.)
    else if (this.window) { this.window.closed(); setShared(KB_BACK, { at: Date.now() }); }
  }
}
export { PARTS };
