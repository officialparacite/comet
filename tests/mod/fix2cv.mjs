// (Part FIX-2Cv, Dec 17 2026) REV-FIX-2Ck's findings on FIX-2Ck's head (4e1d8bee), each judged by what's drawn and each
// failing there:
//   note   (the review's Medium) A new step of the Safety limit ends the last step's note (main.js safeStep): stepped back
//          to off and on again within the note's 6 s, the hint bar never shows "Safety limit off: …" beside the amber
//          "Safety limit on: …" (nor the reverse), the step's words said once; a note about anything else stays.
//          (4e1d8bee: both on the bar for the rest of the note's 6 s.)
//   memo   (the review's Low 2) The meters' memo of their rows' ends as drawn (main.js litEndsLanded) kept by layout in a
//          WeakMap, as its neighbours are: fix2ck meter's scene (the sixth picture's pulses landing, the meters asking),
//          then 30 s with no light on its way and a relayout: every layout asked for and no longer drawn let go after a
//          collection (a WeakRef to each). (4e1d8bee: the newest asked for still reachable, held by this.landedEnds.)
//   late   (the review's Low 3, FIX-2Ck's point 3) A process the cable cap held back that has ended gets no cable later
//          (flow.js wire: capOut), at a step's recount as a cable drops or at the next take: its touches rippled from `/`
//          with none and its rows lit, so such a cable grew into `/` after them and faded, an effect drawn before its cause.
//          A busy build's look-alike (the cap holding up to ~130 back), staged as on the PC. Every Tails draw: no cable
//          first drawn for an ended process after all its rows lit, nor one with no touch of it waiting for it; a
//          held-back one that ends with a new touch still gets its cable. (4e1d8bee: 24 cables after all their rows lit,
//          27 with nothing waiting for them.) ((FIX-2Cv2, REV-FIX-2Cv's issue 4) And (c) the turn back: narrowed to nvim
//          while zork, held back at its read, ends with nothing new; the search cleared: no cable for zork. (4e1d8bee:
//          zork's cable drawn grown and fading from the turn's frame.))
//   pane   (the review's Low 5) A note that wouldn't show whole beside the Safety limit's words gets the whole hint line
//          while it shows, those words stepping aside as they do for hovered words (main.js drawHint: safeAside); one that
//          fits keeps them beside it. A docked pane at 565, 754 and 900 px with step 2 on ((FIX-2Cv2, REV-FIX-2Cv's issue
//          5) and with step 1), judged by the drawn text at every frame the note shows and after. (4e1d8bee: "A do…" at
//          565 px, "A double-click on a…" at 754; at step 1 23 characters at 565 px.)
//   cut    (the review's Nit 7) A drawn cable the cable cap cuts for a firm one (an alert's) fades its whole 300 ms
//          (flow.js wire's cut, from the take's own clock): 64 cargos fill the cap, two alerts' processes take places,
//          every picture staged. Every Tails draw: each cut cable drawn whole before its cut, then fading from its start,
//          only down, to its end and gone then; none gone from over half bright. (Drawn right on 4e1d8bee too: a scene
//          no suite had, its planted bugs muts-fix2cv-cut.json.)
// (Part FIX-2Cv2, Dec 17 2026) REV-FIX-2Cv's findings on FIX-2Cv's head (659cc6c0), each judged by what's drawn and each
// failing there (or on an older build for an older fault):
//   step   (the review's issue 3; the lead's call) A step of the Safety limit that comes on or changes ends a note that
//          takes the whole hint line beside its words (main.js safeStep, noteTakesLine), so its amber words show from the
//          step's own frame; a note that fits beside them stays. The review's section S in a 565 px docked pane (on from off
//          and 1 to 2 1 s into a double-click's note, 2 back to 1 1 s into the come-back note), and at 754 px a note that
//          fits beside step 1's words kept through the step on and ended at the step to 2. (659cc6c0: no amber words for
//          4.9 s after each step at 565 px.)
//   words  (the review's issue 7, older) Every hint line's words get the whole-line rule (main.js drawHint's line()): words
//          that wouldn't show whole beside the Safety limit's take the whole line, those words stepping aside while they show.
//          A docked pane at 540, 565, 754, 900 and 1512 px: the back-on-screen words (the pane off screen 28 s, then back),
//          the search's typing words and the lag words (comet-core slow) at steps 0, 1 and 2, each by the drawn text; the
//          keys back beside the Safety words once they're gone. (659cc6c0: "Reco…", "Sear…", "come…" at 565 px, step 2.)
//   empty  (the review's issue 6, older; the lead's call) A process the cable cap held back gets a cable only for a touch
//          since, running or ended (flow.js wire's capOut), so the +N counts a running process from a wiring that saw a new
//          touch of it to the next. The review's section R: a running ld held back at its reads, a place freed at 0.95 s,
//          its write at 2.67 s or 4.67 s (and a place freed at 1.95 s), each picture's places those since the one before, as
//          comet-core sends them. Every Tails draw: no new cable whose process's touches all lit before it, every one
//          carrying a touch (one waiting for it to land); the +N counting ld only from the wiring that saw its reads to the
//          next, and only while the cap's places are all taken. (659cc6c0: ld's cable grew into `/` 0.4 s after its reads
//          lit and carried nothing; the +N counted ld for 0.7 s after the next picture.)
//   capwords (the review's issue 8, older) The +N pill's words name what sets the cable cap: the Safety limit's setting by its
//          path as the settings window draws it (Settings › Map › Safety limit), not the step the hint line calls "Safety
//          limit on/off", and fit RAM's pane. After the step back to off, the pointer on the pill in a docked pane at 540, 565
//          and 754 px and in comet's own layout, each by the drawn text. (659cc6c0: "(64 at most while the Safety limit is
//          on)" after "Safety limit off", the 143 characters cut at 565 px.)
// (Part FIX-2Cv3, Dec 17 2026) FIX-2Cv2's what's left, each judged by what's drawn and each failing on its head (d4f4b425):
//   hold   (its what's left 2; the lead's call) A step that comes on or changes takes the hint line at once from any words
//          that would take the whole line beside its words, and its words hold it for SAFE_LINE_MS (main.js safeStep,
//          safeHeld, drawHint's said()): then words still true (the lag, his typing) take it again, words said already (a
//          note, the back-on-screen words) don't come back, and a note said meanwhile waits for it. A docked pane at 540,
//          565, 754 and 900 px, each kind standing on the whole line as the step comes on (0 to 1), changes (1 to 2) and
//          changes back (2 to 1); at 1512 px words that fit beside the new step's stay. (d4f4b425: the lag, back-on-screen
//          and typing words kept the whole line, no amber words for as long as they showed.) The pane and words sections
//          moved with it: what they judge while no step changes is said after a step's hold.
//   about  (its what's left 4) Settings › Map › Safety limit's words say what the code does (settings.js round2Rows): the
//          cable cap that follows the setting (64 cables, an alert's kept; drawn so with no step on), step 1's pace, step
//          2's rows and what steps it in, every number one of the code's, in no more lines than its words before took at
//          the settings window's narrowest. (d4f4b425: "at most every 0.2 s", no cap named.)
// (Part FIX-2Cv4, Dec 17 2026) REV-FIX-2Cv2's findings on FIX-2Cv3's head (3b429241), each judged by what's drawn and each
// failing there (or on an older build for an older fault):
//   answer (the review's Medium) Words said after a Safety step take the hint line at once (main.js drawHint: the note and
//          back-on-screen branches through line()): a double-click's answer said 0.5 s after a step on or back, the
//          back-on-screen words said during a hold, and the answer in a heavy build, each drawn from its say's own frame for
//          as long as it stands, at 540, 565, 754 and 900 px. The hold section's "said during a hold" cases moved with it.
//          (3b429241: at 565 px such an answer came 2.5 s late, or never when the step changed again inside the 3 s.)
//   uncut  (the review's Medium, older: FIX-2Ck's 90157ae2) A cut cable the cap lets be again keeps its fade unless its process
//          touched since its cut (flow.js wire): cv3-uncut's scene under fix2cv cut's judge, no cut cable back up without a
//          touch since, gone by its fade's end; and with a touch the cap held back, no cable back for it. (3b429241: old-1
//          0.30 to 1.00 in one frame at a recount with a place free, lit about 1.3 s; ececf260 lets it fade.)
//   lag    (the review's Low) A step's 3 s hold of the hint line counts from the first frame its amber words are drawn (main.js
//          hintNow; safeStep, safeHeld hold till then): the lag standing and the pointer on a row as a step comes on, then
//          leaving (or resting past HINT_REST_MS): the amber words for 3 s from then, then the lag back. (3b429241: never
//          drawn while the lag lasted.)
//   back   (the review's Low; the lead's call) Back-on-screen words standing at a step that comes on or changes wait out its 3 s
//          and come back while their minute lasts (main.js safeStep no longer ends them; drawHint's said() for words said
//          before the step): a pane back on screen as a build steps the limit in, at 540-900 px. The hold and answer (N3)
//          sections moved with it. (3b429241: drawn 0.3-0.6 s, never again.)
//   capnum (the review's Nit; the lead's e.g.) The cap's numbers true at every frame (flow.js wire's seats): a cut cable fading
//          counts as drawn, not in the +N, and keeps its place till its fade ends; a firm one (an alert's) waits for that
//          place, counted in the +N meanwhile, its cable then growing and its touches waiting for it. The cap full, alerts'
//          processes taking two drawn cables' places 200 ms apart (with pictures going on, and with none after), and in one
//          picture: at every Circles draw at most 64 cables placed, the +N counting no placed cable, a wait only while all
//          64 places are taken. The cut section's cat-b moved with it. (3b429241: 65 placed for each cut's 300 ms, the
//          fading one counted in "N cables not drawn".)
//   empty  (the review's Nit: its RV2-1 and RV2-2 survived every suite; the lead's accepted rule) Pointing at, picking and
//          narrowing to a held-back running process, and a turn bringing one back, grow it no cable until its next touch
//          (a cable then would carry touches already lit), with no +N in the view narrowed to it; its write's cable carries
//          the write. The review's rv2-pick scene, added to the section. (659cc6c0: a cable grew at the point, the pick
//          or the narrowing and carried nothing.)
// (Part FIX-2Cv5, Dec 18 2026) The lead's call on FIX-2Cv4's what's left 1-2 (Dec 17 23:58), judged by what's drawn and
// failing on FIX-2Cv4's head (2e5faef3):
//   capnum (item 1) A firm cable never waits for a fade (flow.js wire: FIX-2Cv4's seats gone): an alert's, the picked and
//          the pointed comet's drawn from the take of its picture, growing, the cable it takes the place of fading beside it
//          (65 drawn for GONE_MS), its touched row lit from its ripple's frame, the alert's red; a newcomer that isn't firm
//          still waits for a fade (first drawn only with a place free), counted while held back; the +N counting only what
//          isn't drawn. The four scenes judged so, and (e) an alert's scene staged as on the PC, (f) a newcomer as a place
//          frees mid-fade, (g) the picked comet, (h) the pointed one. (2e5faef3: each firm one's cable drawn 0.3 s after its
//          picture's take, 0.21 s in (d), its row as late.)
//   about  (item 2) Settings › Map › Safety limit's "at most 64 cables" names in its sentence the firm ones the cap keeps
//          past it (an alert's, the picked, the pointed at), the words still in the row's four lines at the window's
//          narrowest. capwords at 900 px too, and words giving the cap's most name the firm ones. (2e5faef3: "(an alert's
//          always shows)", the picked and pointed-at ones not named.)
// (Part FIX-2Cv6, Dec 18 2026) REV-FIX-2Cv4's findings on FIX-2Cv5's head (55344d63), each judged by what's drawn and each
// failing there (or on an older build for an older fault):
//   capnum (the review's issue 1, older: ececf260 too) Two alerts reading one file 200 ms apart, the second's touch taking the
//          first's ripple on before it starts: the file's row and its red folder drawn red from the first alert's ripple
//          frame, as a lone alert's are (main.js partLooks: the row drawn as the processes of its own ripples lit so far did
//          it; redWaits). (55344d63: both red only with the second's ripple, 216 ms on, while ⚠ and the files Inspector
//          counted it red from the first's.)
//   red    (item 1's guard) A process with no part on its way stands in for nothing: an alert's row lit and dead long since,
//          two alerts on it 200 ms apart, in the tree and the whole-space view; the files Inspector's row and ⚠ from the
//          first new one's ripple frame, never before, ⚠ never falling, the whole-space view's row red from it. (The review's
//          fixR: drawn 792 ms early, ⚠ 1, 0, 1; 55344d63: the whole-space view's row red 192 ms late.)
//   begun  (the review's issue 2, since 14fc60aa) Words begun during a step's hold take the line at once (main.js drawHint's
//          begun(): filter.js typingAt, fail's lagAt), as words said after a step do: the search's typing words, a bad
//          pattern's and the lag's, begun 1 s into a hold at 540, 565, 754 and 900 px, each drawn on the whole line from its
//          own first frame. (55344d63: 1.9-2.0 s late at all four widths.) ((FIX-2Cv7, item 2) And the field taken inside
//          the hold with nothing typed, and words begun before the step that change inside its hold: "(" typed, a further
//          letter, the lag's new words. (9eed961d: 2.0-2.1 s late.))
//   step   (the review's issue 3; the lead's call: it comes back) A note standing when a step comes on or changes that takes
//          the line beside its words waits out the step's 3 s hold and comes back for the rest of its 6 s, as the
//          back-on-screen words do (main.js drawHint's begun(), say()'s `at`; safeStep no longer ends it): the step section
//          at 540, 565 and 754 px by the drawn text, and answer's N1 and R and the hold section's note moved with it.
//          (55344d63: ended at the step, a double-click's answer drawn 0.5-0.9 s of its 6 s at 540 and 565 px.)
//   capnum (the review's issue 4; the lead's call: the rows' cause stays accounted) The +N keeps counting a process the cap
//          held back while a row it lit with no cable drawn still lives (flow.js wire: `carried`, `unwired`), its cable
//          still only for a touch since: (b) by every frame, and (i) the same with Row life 2 s, the drawn pill +1 from the
//          take that held rustc back until the frame its last row goes, then none. empty's ld (+1 until its write's
//          cable, a place free or not; +1 in the view narrowed to aln), fix2ck pill's burst and polish2c's storm over moved
//          with it. (55344d63: the pill gone at the first drop, 1.80 s, rustc's two rows lit from 2.0 s with no cable.)
// (Part FIX-2Cv7, Dec 18 2026) REV-FIX-2Cv6's findings on FIX-2Cv6's head (9eed961d), each judged by what's drawn and each
// failing there (or on an older build for an older fault):
//   rest   (the review's issues 2 and 13; the lead's call) The +N counts a held-back process only while its cable would still
//          be drawn with no cap (its rest or end plus GONE_MS) and step counts again at the first such end (flow.js wire's
//          capTill), so it falls with no drop or take then; and a raise of Row life over its dead rows brings no count back
//          (Row life's floor). empty's ld and narrowed aln, uncut (c) and fix2ck pill (a), (c) moved with it. (9eed961d: +1
//          till the rows died, 10 s on.)
//   fold   (the review's issue 4, older) A folder closed by hand that stands for an alert's file is drawn red from the frame ⚠
//          counts the alert, the project row above it with it (main.js partLooks' FOLD, redWaits' drawnRed), with one alert
//          and two 200 ms apart, ⚠ never falling. (9eed961d: 304 ms after ⚠ and the files Inspector.)
//   ended  (the review's issues 8 and 9; the lead's call) A note that says how something stands ends when that changes (main.js
//          say()'s STILL, noteLook): tracking stopped by another copy (also after a drop that pointed the pane at another
//          space), tracking again, Row life changed from its limit, an alert after "No alerts since you last looked"; "… ›
//          Follow" on a list that fits answered as it stands; a note held by a step comes back after the hold only with about
//          a second left (NOTE_BACK_MS), one that fits beside the step's words stays; its state looked at only while the line
//          and the view draw it. (9eed961d: the tracking note untrue for 2-3.4 s; answers back for 150 and 450 ms.)
// (Part FIX-2Cv7, item 6, Dec 18 2026)
//   carried (the review's Nit 11) The flow's clear() lets go of what the old view's cables carried (flow.js carried), as it
//          does capOut: a process both views list, held back in the new one with no touch since, counted in the +N while
//          its cable would still be drawn with no cap. (b50ea78a: +1 at the take after the let-go, 0 from the next.)
// (Part FIX-2Cv8, Dec 18 2026) REV-FIX-2Cv7's findings on FIX-2Cv7's head (ea40ade5), each judged by what's drawn and each
// failing there:
//   onscreen (the review's issue 1, new in dbd54dbe) A row the last rows render drew keeps its last-drawn record at a take
//          that calls it new (main.js flowTake: rowmove.js `shown`), so one still drawn on its way out that the next layout
//          brings back, waiting for a new touch's light, is drawn in its last look till that light: (back) the engine leaves
//          doc/a.md (lit by cat-a 2 s before) out of one picture and nvim, idle, its cable grown, reads it 40 ms later:
//          every frame from cat-a's light to nvim's, the row drawn and in cat-a's tint, never plain; in nvim's from its
//          light. (gone) The same 1 s later, the row gone from the screen between: drawn as nothing of cat-a's look till
//          nvim's light (FIX-2Cv7 item 4's rule, kept). (ea40ade5: (back) drawn plain for 8 frames, 128 ms, before nvim's
//          light; 17548a60: (gone) drawn in cat-a's tint for 8 frames after it came back.)
//   capoff (the review's Nit 2) The Safety limit turned off takes the cap out of the flow's context at once (main.js capOff:
//          F.ctx.cap), so a step's recount before the relayout's take counts with no cap: uncut (c)'s scene (the cap full,
//          cat-a's alert cutting old-1's cable, old-1 reading again 100 ms into its fade, held back), the limit turned off
//          230 ms into the fade, the relayout staged as on the PC so its take comes after the cut cable's drop:
//          no pill in any frame from the change on. (ea40ade5: "+1" from the drop at 1.80 s to the relayout's take at 2.06 s,
//          17 frames.)
//   followfits (the review's Nit 3) "… › Follow" hovered on a list that fits offers no click (main.js treeFollowHint): its
//          click keeps Follow on there, so the hint bar draws "Follow is on: the whole list is in view" and nothing else, whole,
//          in a docked pane at 540, 565, 754 and 900 px and in the layout at 1512 px; on a list longer than the pane its
//          words still offer "stop following". (ea40ade5: "Follow is on: the list scrolls to keep …" and "click  stop
//          following" at every width.)
//   standing (the review's Nit 4) The notes it named that say how something stands end when that changes, as the others do
//          (main.js clearHistory, rejoin; nav.js moveTo): the 🧹 clicked with nothing in the history ("Nothing in the
//          history to clear"), then nvim ends 1 s on and its rows go gray in the history: the note not drawn from 200 ms
//          after the history holds them, by the drawn text; (comet) a pane's move refused onto api › server, whose comet
//          pane shows web, then that pane pointed at rift: "… has a comet already, showing web …" not drawn from 200 ms
//          after. (ea40ade5: each drawn its whole 6 s.)
//   twoinit (the review's Nit 6: FVY-2's drawn check) A note's state is looked at for as long as the line draws it, also when
//          nothing else draws the line (main.js noteWatch): two views of Init, the layout's click records T4 ("Init records
//          &1 npm now: …"), the pane's ✕ stops it 1 s on; the layout hears of it through comet.mac and its ask, which
//          draws the Inspector alone: its note not drawn from 200 ms after its record lost T4. (FVY-2, the looks stopping
//          after the first: drawn its whole 6 s.)
// Run: node tests/mod/fix2cv.mjs   (FIX2CV_ONLY=note,…: some sections)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, loadMod, text, riftSpace, modFile, herdrDrawsAll, op, opv, picture, RIFT as RIFT_ID } from "./harness.mjs";

// (Every world draws only what Herdr draws: stub.mjs drawnNow.)
herdrDrawsAll();
const mod = await loadMod(), main = mod.main, FLm = mod.flow;
const H = () => globalThis.__cometHost;
const ONLY = process.env.FIX2CV_ONLY ?? null, on = id => ONLY === null || ONLY.split(",").includes(id);
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const count = (s, x) => s.split(x).length - 1;
// ((FIX-2Cv3) How long a step's words hold the hint line (main.js SAFE_LINE_MS; none on a build before it): a section judging
// words said while no step changes says them after it.)
const HOLD_MS = main.SAFE_LINE_MS ?? 0;
const holdOut = async w => { for (let t = 0; t <= HOLD_MS && HOLD_MS > 0; t += 100) await w.frame(100); };

const HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T";
const SPH = { id: "sph1c9a7e5b2d4f6081a3c5e7d9b1f2a40", name: "hl", folder: `${HOME}/work/hl` };
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
const PROC = { tab: "1", agent: null, terminal: "t1", skipped: 0, read_out: 0, written_out: 0, outside: false, count: 1 };
// (A process ID with its touches PL ([path, did, t]) as a picture at AT lists it.)
const procOf = (id, pid, name, parent, started, ended, pl, at) => ({ ...PROC, id, pid, name, argv: [name, "build"], argc: 2, parent, running: ended === null || ended > at, started,
  ended: ended !== null && ended <= at ? ended : null, at: pl.at(-1)?.[0] ?? null, trail: pl.map(([p, , t]) => [p, t]), places: pl.map(([p, did, t]) => [p, did, t]),
  files: pl.map(([p, , t]) => [p, 1, t]), read: pl.filter(p => p[1] === "read").length, written: pl.filter(p => p[1] !== "read").length, last30: Z30() });
// (Picture SEQ at AT of space SPH with processes PROCS: its files by their touches, newest toucher first.)
function picOf(seq, at, procs, o = {}) {
  const touched = new Map();
  for (const pr of procs) for (const [p, did, t] of pr.places) { let L = touched.get(p); if (!L) touched.set(p, L = []); L.push([pr.id, did, 1, t]); }
  const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3), ...(o.sens?.has(path) ? { sensitive: true } : {}) }; });
  return { comet: 1, kind: "picture", seq, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 },
    files, outside: [], procs, alerts: o.alerts ?? [], unseen: (o.alerts ?? []).length, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
}
// (The layout on space SPH at 2016 x 1085, the Safety limit's setting on ((FIX-2Cv6) and O.shared's settings).)
async function layoutOn(o = {}) {
  main.forgetHistories?.();
  const SP = { id: SPH.id, index: 1, name: SPH.name, named: true, folder: SPH.folder, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-1", index: 1, name: "1", active: true }] };
  const w = await world({ spaces: [SP], pics: [], history: 300, size: o.size ?? [2016, 1085], shared: { "comet.safety": true, ...(o.shared ?? {}) } });
  await w.frame(5);
  return w;
}

// ---- note: a new step ends the last step's note (the review's Medium) ----
if (on("note")) {
  const w = await layoutOn(), m = w.monitor(), W = main.SAFE_WORDS, NOTE_MS = main.NOTE_MS;
  // (kiro reading docs/d0..d7.md: the tree has docs' row to point at.)
  const at = H().clock, pl = Array.from({ length: 8 }, (_, i) => [`docs/d${i}.md`, "read", at - 800 + i * 50]);
  // (comet-core's pictures every 500 ms, as while a build runs: each one's stages fit, so the limit's own look steps it
  // back (safeTook, safeLook).)
  let seq = 0, fed = -Infinity;
  const feed = () => { if (H().clock - fed < 500) return; fed = H().clock; seq++; w.core.push(picOf(seq, H().clock, [procOf("k-0@1", 100, "kiro", null, at - 60_000, null, pl, H().clock)])); };
  const frame = async ms => { feed(); await w.frame(ms); };
  for (let i = 0; i < 30; i++) await frame(50);
  noErrors(w);
  const bar = () => text(w.byId("comet-hint")), amber = () => Boolean(w.byId("hint-safety")), hintText = () => text(w.byId("hint-text") ?? w.byId("comet-hint"));
  const rel = t0 => H().clock - t0;
  // (What's true now: the step on (m.safe.step) and its words. Each frame for MS ms, 100 ms apart, the bar judged against it:
  // a step on, its words once in amber at the bar's end and no other Safety words anywhere on it; off, no step's words and
  // "Safety limit off" at most once (its note).)
  const untrue = b => {
    const s = m.safe?.step ?? 0, n = W.map(x => count(b, x));
    if (s > 0 ? n[s] !== 1 || !amber() || n.some((k, i) => i !== s && k > 0) : amber() || n[1] || n[2] || n[0] > 1) return `step ${s}: "${W[0].slice(0, 18)}…" ${n[0]} times, step 1's words ${n[1]}, step 2's ${n[2]}, amber ${amber()}`;
    return null;
  };
  const watch = async (ms, t0) => { const off = []; for (let t = 0; t < ms; t += 100) { await frame(100); const e = untrue(bar()); if (e) off.push(`${rel(t0)} ms on: ${e}`); } return off; };
  // (The limit's own rules: three pictures with a stage over SAFE_STAGE_MS step it on (safeTook); a quiet spell steps it
  // back once SAFE_HOLD_MS fit (safeSoon's look).)
  const slow = () => S.call(w.root, "event", cx => { for (let i = 0; i < main.SAFE_RUNS; i++) m.safeTook(45, cx); });
  const quiet = async () => { let t = 0; while (m.safe?.step !== 0 && t < 10_000) { await frame(100); t += 100; } return t; };
  // (a) On by its rules, back to off, on again 1.5 s later: at every frame for the note's 6 s and 1 s more, what the bar says
  // is true (the step's words once, no "Safety limit off" beside them).
  slow(); await w.frame(0);
  assert(m.safe?.step === 1 && amber(), `(note) (stepped on by three slow pictures: step ${m.safe?.step})`);
  const q1 = await quiet(), tOff = H().clock;
  assert(m.safe.step === 0 && count(bar(), W[0]) === 1 && !amber(), `(note) the step back to off said once, as the line's note, no Safety words at its end (after ${q1} ms quiet: ${JSON.stringify(bar().slice(0, 120))})`);
  for (let i = 0; i < 15; i++) await frame(100);
  slow(); await w.frame(0);
  assert(m.safe.step === 1 && rel(tOff) < NOTE_MS, `(note) (on again ${rel(tOff)} ms after the step off: step ${m.safe.step})`);
  const a = await watch(NOTE_MS + 1000, tOff);
  assert.deepEqual(a.slice(0, 3), [], `(note) stepped back on 1.5 s after a step off: at every frame for ${NOTE_MS + 1000} ms the bar says only what's true, the step's words once in amber, never "${W[0]}" beside them (${a.length} frames off)`);
  // (b) On again, back to off, then the second step 2 s later (straight to it, as a share over the limit steps it): the same.
  if (m.safe.step === 0) { slow(); await w.frame(0); }
  const q2 = await quiet(), tOff2 = H().clock;
  assert(m.safe.step === 0 && q2 > 0 && count(bar(), W[0]) === 1, `(note) (off again after ${q2} ms quiet)`);
  for (let i = 0; i < 20; i++) await frame(100);
  S.call(w.root, "event", cx => m.safeStep(2, cx)); await w.frame(0);
  assert(m.safe.step === 2 && rel(tOff2) < NOTE_MS, `(note) (step 2 ${rel(tOff2)} ms after the step off)`);
  const b2 = await watch(NOTE_MS, tOff2);
  assert.deepEqual(b2.slice(0, 3), [], `(note) stepped to 2 within the note's 6 s: at every frame the bar says only what's true, never "${W[0]}" beside step 2's words (${b2.length} frames off)`);
  // (c) The reverse: step 1, then off within 6 s of it: the off note alone, no step's words, at every frame.
  if (m.safe.step === 0) { slow(); await w.frame(0); }
  else { S.call(w.root, "event", cx => m.safeStep(1, cx)); await w.frame(0); }
  const tOn = H().clock;
  const q3 = await quiet();
  assert(m.safe.step === 0 && rel(tOn) < NOTE_MS, `(note) (off ${rel(tOn)} ms after step 1 came on, ${q3} ms quiet)`);
  const c3 = await watch(NOTE_MS - 500, tOn);
  assert(count(bar(), W[0]) <= 1, "(note) (c)");
  assert.deepEqual(c3.slice(0, 3), [], `(note) stepped back to off within 6 s of a step on: at every frame the off note at most once and no step's words (${c3.length} frames off)`);
  // (d) A note about something else (a double-click with no file picked) stays through a step on, drawn whole beside the
  // step's words (the bar is 2016 px wide).
  for (let i = 0; i < 20; i++) await frame(100);
  S.call(w.root, "event", cx => m.edit(cx)); await w.frame(0);
  const other = m.note?.text ?? "";
  assert(other && other !== W[0] && hintText() === other, `(note) (a note said: ${JSON.stringify(other)}, drawn ${JSON.stringify(hintText())})`);
  slow(); await w.frame(0);
  const d4 = [];
  for (let t = 0; t < 1500; t += 100) { await frame(100); const e = untrue(bar()); if (hintText() !== other || e) d4.push(`${JSON.stringify(hintText())} ${e ?? ""}`); }
  assert(m.safe.step === 1, `(note) (step 1 through (d): ${m.safe.step})`);
  assert.deepEqual(d4.slice(0, 3), [], `(note) a step coming on keeps another note: "${other}" drawn whole beside the step's words (${d4.length} frames off)`);
  // (e) The pointer on docs' row as the step goes back to off (a soft note: the row's words win), on again, then the pointer
  // leaves: no "Safety limit off" left to come back.
  const rb = m.rowBox?.("docs");
  assert(rb, `(note) (docs' row drawn: ${Boolean(rb)})`);
  await w.pointAt({ x: rb.x + 40, y: rb.y + rb.h / 2 }); await frame(50);
  const q5 = await quiet(), tOff5 = H().clock, e1 = hintText();
  assert(m.safe.step === 0 && e1.includes("docs") && !count(bar(), W[0]), `(note) the step back to off with a row under the pointer: its words stay (${q5} ms quiet: ${JSON.stringify(e1.slice(0, 100))})`);
  for (let i = 0; i < 10; i++) await frame(100);
  slow(); await w.frame(0);
  await w.leaveCanvas?.(); await frame(50);
  assert(m.safe.step === 1 && rel(tOff5) < NOTE_MS - 1000, `(note) (on again ${rel(tOff5)} ms after the step off, the pointer gone)`);
  const e2 = await watch(NOTE_MS, tOff5);
  assert.deepEqual(e2.slice(0, 3), [], `(note) on again with the pointer on the row, then the pointer gone: at every frame the bar says only what's true, no "${W[0]}" back beside the step's words (${e2.length} frames off)`);
  noErrors(w);
  pass(`(note) the Safety limit back on 1.5 s after a step off, and straight to step 2 2 s after another: at every frame the step's words once in amber, never "Safety limit off" beside them; off within 6 s of a step on: the off note alone; another note kept through a step on; the off note said under the pointer gone at the next step`);
}

// ---- memo: the meters' memo lets go of its layout (the review's Low 2) ----
if (on("memo")) {
  const v8 = (await import("node:v8")).default, vm = (await import("node:vm")).default;
  v8.setFlagsFromString("--expose-gc");
  const gc = vm.runInNewContext("gc"), collect = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); gc(); gc(); };
  const RIFT = riftSpace().id, FOLDER = riftSpace().folder, NV = "2@1/nvim", T0 = 1_800_000_000_000;
  // (fix2ck meter's pictures: nvim writes src/f0..f(n-1).rs, 500 ms apart, the last LAST (100 ms before the picture).)
  const pic = (T, seq, n, last = T - 100) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, last - (n - 1 - i) * 500]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const m = w.monitor();
  // (Each layout a meter asked its rows' ends as drawn for (main.js litEndsLanded: a light still on its way under its row),
  // held only by a WeakRef.)
  const asked = [], seenL = new WeakSet(), lel = m.litEndsLanded.bind(m);
  m.litEndsLanded = (L, e) => { if (L && typeof L === "object" && !seenL.has(L)) { seenL.add(L); asked.push(new WeakRef(L)); } return lel(L, e); };
  await w.frame(100);
  for (let k = 1; k <= 5; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
  await w.lights(6000);
  for (let i = 0; i < 10; i++) await w.frame(50);
  // (The sixth picture renews src/f0..f5.rs: their pulses travel, the meters ask.)
  const T6 = H().clock + 50;
  w.core.push(pic(T6, 6, 6));
  for (let i = 0; i < 160; i++) await w.frame(16);
  const during = asked.length;
  // (Then 30 s with no new touch (the same touches again in each picture) and a relayout: no light on its way, no ask.)
  for (let k = 7; k <= 12; k++) { w.core.push(pic(H().clock + 50, k, 6, T6 - 100)); for (let i = 0; i < 20; i++) await w.frame(250); }
  S.call(w.root, "event", cx => m.relaySoon(cx));
  for (let i = 0; i < 20; i++) await w.frame(250);
  noErrors(w);
  const drawn = new Set([m.L, m.flow?.L, m.flow?.took].filter(Boolean)), old = asked.filter(r => { const L = r.deref(); return L !== undefined && !drawn.has(L); });
  // (Some may be gone already, by a collection of the engine's own.)
  assert(during >= 1 && !asked.some(r => drawn.has(r.deref())), `(memo) (the scene: ${during} layouts asked for while the sixth picture's pulses landed, none drawn now)`);
  const n = old.length;
  old.length = 0;
  await collect();
  const kept = asked.filter(r => r.deref() !== undefined).length;
  assert.equal(kept, 0, `(memo) 30 s with no light on its way, then a collection: every layout the meters asked their rows' ends for, none drawn now, let go (${kept} of ${asked.length} still reachable, ${n} before the collection: the meters' memo holds its layout)`);
  pass(`(memo) the ${during} layouts the meters asked for while the sixth picture's pulses landed, none drawn after 30 s with no light on its way and a relayout: each let go after a collection (no memo holds a layout)`);
}

// ---- late: no cable for a held-back process after its rows lit (the review's Low 3, FIX-2Ck's point 3) ----
// (fix2ck flow's look-alike, busier: an agent and five cargos touching every picture, and B rustc started each picture for
// LAST pictures, each running 300-700 ms, reading a file as it starts and writing one as it ends, each in a folder of its
// own (so each touch has a row of its own whatever the Safety limit's step: its light is its toucher's), listed LISTED_MS
// after it ended; a picture every 100 ms, every one staged with each gap's turn 50 ms later, then no picture to TO s. The
// cable cap (64, the Safety setting on) holds up to ~130 back.)
if (on("late")) {
  const T0 = 1_800_000_000_000, EVERY = 100, B = Number(process.env.FIX2CV_B ?? 10), LAST = Number(process.env.FIX2CV_LAST ?? 40), TO = Number(process.env.FIX2CV_TO ?? 12), LISTED_MS = 6000;
  const rsStart = i => T0 + Math.floor(i / B) * EVERY + (i % B) * Math.floor(EVERY / B), rsLife = i => 300 + (i * 37) % 400;
  const looks = k => {
    const at = T0 + k * EVERY, kk = Math.min(k, LAST), procs = [];
    const tail = f => [...Array(kk + 1).keys()].slice(-20).map(f);
    procs.push(procOf("k-0@1", 100, "kiro", null, T0 - 60_000, null, tail(j => [`docs/d${j % 8}.md`, "read", T0 + j * EVERY - 40]).filter(x => x[2] <= at), at));
    for (let c = 1; c <= 5; c++) procs.push(procOf(`k-${c}@1`, 100 + c, "cargo", "k-0@1", T0 - 50_000, null, tail(j => [`app/k${c}/a${(j + c) % 8}.rs`, "read", T0 + j * EVERY - 20 * c]).filter(x => x[2] <= at), at));
    for (let i = 0; rsStart(i) <= Math.min(at, T0 + LAST * EVERY); i++) {
      const s0 = rsStart(i), e = s0 + rsLife(i);
      if (e <= at && e < at - LISTED_MS) continue;
      procs.push(procOf(`rustc-${i}@1`, 1000 + i, "rustc", "k-1@1", s0, e, [[`src/r${i}/f.rs`, "read", s0 + 10], [`lib/w${i}/g.rs`, "write", e - 10]].filter(x => x[2] <= at), at));
    }
    return picOf(1000 + k, at, procs);
  };
  const shiftTo = (q, d) => {
    q = JSON.parse(JSON.stringify(q)); q.at += d;
    for (const e of q.files) { e.last += d; for (const x of e.who) x[3] += d; }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] += d; for (const x of pr.trail) x[1] += d; for (const x of pr.places) x[2] += d; for (const x of pr.files) x[2] += d; }
    return q;
  };
  const w = await layoutOn(), m = w.monitor(), base = H().clock + 100, rel = () => (H().clock - base) / 1000;
  const sg = m.stageGap.bind(m), sc = m.stageCommit.bind(m), rc = m.relayCommit.bind(m);
  m.stageGap = async (St, cx, name) => { await cx.sleep(50); return sg(St, cx, name); };
  m.stageCommit = (St, cx) => { const r = sc(St, cx); m.workWas = 50; m.layWas = 50; return r; };
  m.relayCommit = (St, cx) => { const r = rc(St, cx); m.layWas = 50; return r; };
  m.workWas = 50; m.layWas = 50;
  // (Every Tails draw: each cable new since the draw before (its id and birth), its process as the cable has it, and whether
  // each of that process's touches is drawn lit by then: in a picture drawn by then, and no part of its process on its row
  // (the touch's own, or the busy row it's folded in) still to come for it (flow.js touchLit, as main.js draws a row's
  // parts); one still to come no sooner than the new cable lands waits for it (the latest `at` of flow.js partsOf: FIX-2Cs took Flow.partAt away; MERGE-SU).)
  const seenT = new Map(), seenC = new Set(), made = [];
  let most = 0, draws = 0;
  const ft = m.flowTailsNow.bind(m);
  m.flowTailsNow = cx => {
    const el = ft(cx), F = m.flow;
    if (!F) return el;
    draws++;
    most = Math.max(most, F.capped ?? 0);
    for (const pr of m.pic?.procs ?? []) for (const [p, , t] of pr.places ?? []) { const k = `${p}\u0000${t}`; if (!seenT.has(k)) seenT.set(k, F.now); }
    for (const c of F.cables ?? []) {
      const k = `${c.id}|${c.born}`;
      if (seenC.has(k)) continue;
      seenC.add(k);
      if (draws === 1) continue;
      const pr = c.pr ?? {}, land = c.born + FLm.GROW_MS, touches = (pr.places ?? []).map(([p, , t]) => {
        const k = FLm.rowFor(m.L, p)?.key ?? null, seen = seenT.has(`${p}\u0000${t}`), lit = seen && k !== null && F.touchLit(k, c.id, t, F.now);
        return { p, t, k, lit, waits: !lit && k !== null && Math.max(-Infinity, ...(F.partsOf(k, c.id, F.now) ?? []).map(x => x.at)) >= land - 1 };
      });
      made.push({ id: c.id, at: F.now, t: rel(), ended: pr.running === false, ends: pr.ended ?? null, touches, own: touches.every(x => x.k !== null) });
    }
    return el;
  };
  let next = 0;
  const pics = Math.floor(TO * 1000 / EVERY) + 1;
  while (rel() <= TO) {
    while (next < pics && next * EVERY / 1000 <= rel()) { if (next <= LAST + 2) w.core.push(shiftTo(looks(next), base - T0)); next++; }
    await w.frame(16);
  }
  noErrors(w);
  // (Late: a cable first drawn for an ended process every one of whose touches had lit by then, none still to come.)
  const judged = made.filter(x => x.ended && x.own), late = judged.filter(x => x.touches.length && x.touches.every(y => y.lit)), due = judged.filter(x => x.touches.some(y => y.waits));
  const early = judged.filter(x => !x.touches.some(y => y.waits));
  const say = x => `${x.id.split("@")[0]} ended at ${((x.ends - base) / 1000).toFixed(2)} s, its cable first drawn at ${x.t.toFixed(2)} s with its touches ${x.touches.map(y => `${y.p} ${y.lit ? "lit" : y.waits ? "waiting for it" : "lighting from \`/\`"}`).join(", ")}`;
  console.log(`(late) ${draws} Tails draws to ${TO} s; the cap held at most +${most} back; ${made.length} cables new, ${made.filter(x => x.ended).length} of ended processes (${judged.length} judged: ${due.length} with a touch waiting for the cable, ${late.length} after all their rows lit, ${early.length} with none waiting for it)`);
  for (const x of late.slice(0, 3)) console.log(`  e.g. ${say(x)}`);
  // ((FIX-2Cv2) The +N counts a held-back process only from a wiring that saw a new touch of it to the next (flow.js wire's
  // capOut, running or ended): +43 at most here, where it counted +61 before.)
  assert(most >= 30 && made.length >= 100 && draws >= 400 && judged.length === made.filter(x => x.ended).length, `(late) (the scene: the cap held at most +${most} back, ${made.length} cables new, ${draws} draws, ${judged.length} of ${made.filter(x => x.ended).length} for ended processes judged)`);
  assert.deepEqual(late.slice(0, 3).map(say), [], `(late) no cable first drawn for an ended process after all its rows lit (${late.length} of ${made.filter(x => x.ended).length} for ended processes)`);
  // (Nor one whose touches all light without it, from \`/\` on their own (the cap's way for a process it holds back): a cable
  // made for an ended process is the cause of a touch still to come.)
  assert.deepEqual(early.slice(0, 3).map(say), [], `(late) every cable first drawn for an ended process has a touch of it waiting for it to land (${early.length} of ${judged.length} with none)`);
  const DUE_MIN = Number(process.env.FIX2CV_DUE_MIN ?? 10);
  assert(due.length >= DUE_MIN, `(late) a held-back process that ends with a touch still to light gets its cable once a place frees, that touch waiting for it: ${due.length} such cables for ended processes (at least ${DUE_MIN})`);
  pass(`(late) a build the cap held up to +${most} back, then 8 s with no picture: of ${made.length} cables new, none for an ended process after all its rows lit, every one of the ${due.length} for ended processes with a touch waiting for it`);
}

// (late, b) A held-back process that ends with a touch new to the flow, at a take with a place free, gets its cable, that
// touch waiting for it: 64 cargos touching every picture fill the cap; rustc X starts at picture 5 (held back, its read
// lighting from `/` with no cable), ends by picture 7 with a write, and in picture 7 one cargo is gone, its place free.
if (on("late")) {
  const T0 = 1_800_000_000_000, EVERY = 100, X = "rustc-x@1", XS = T0 + 5 * EVERY - 30, XE = T0 + 6 * EVERY + 60;
  const looks = k => {
    const at = T0 + k * EVERY, procs = [];
    for (let c = 0; c < 64; c++) {
      if (c === 0 && k >= 7) continue;
      procs.push(procOf(`k-${c}@1`, 100 + c, "cargo", null, T0 - 50_000, null, [...Array(k + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 20]), at));
    }
    if (k >= 5) procs.push(procOf(X, 900, "rustc", "k-1@1", XS, XE, [[`src/x/f.rs`, "read", XS + 10], [`lib/x/g.rs`, "write", XE - 10]].filter(x => x[2] <= at), at));
    return picOf(3000 + k, at, procs);
  };
  const w = await layoutOn(), m = w.monitor(), base = H().clock + 100;
  const shiftTo = (q, d) => {
    q = JSON.parse(JSON.stringify(q)); q.at += d;
    for (const e of q.files) { e.last += d; for (const x of e.who) x[3] += d; }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] += d; for (const x of pr.trail) x[1] += d; for (const x of pr.places) x[2] += d; for (const x of pr.files) x[2] += d; }
    return q;
  };
  const seen = [], ft = m.flowTailsNow.bind(m);
  let heldAt5 = null;
  m.flowTailsNow = cx => {
    const el = ft(cx), F = m.flow, c = F?.byId?.get(X);
    if (F && m.pic?.seq === 3005 && heldAt5 === null) heldAt5 = { capped: F.capped, cable: Boolean(c) };
    if (F && c && !seen.length) {
      const land = c.born + FLm.GROW_MS, k = FLm.rowFor(m.L, "lib/x/g.rs")?.key ?? null;
      seen.push({ seq: m.pic?.seq, ended: c.pr?.running === false, waits: k !== null && Math.max(-Infinity, ...(F.partsOf(k, X, F.now) ?? []).map(x => x.at)) >= land - 1 });
    }
    return el;
  };
  for (let k = 0; k <= 12; k++) { w.core.push(shiftTo(looks(Math.min(k, 9)), base - T0 + (k - Math.min(k, 9)) * EVERY)); for (let i = 0; i < 6; i++) await w.frame(16); }
  for (let i = 0; i < 60; i++) await w.frame(50);
  noErrors(w);
  assert(heldAt5?.capped >= 1 && heldAt5.cable === false, `(late b) (rustc X held back at its start: ${JSON.stringify(heldAt5)})`);
  assert(seen.length === 1 && seen[0].ended && seen[0].waits, `(late b) rustc X, held back at its start, ended with a write at a take with a place free: its cable drawn then, that write waiting for it to land (${JSON.stringify(seen[0] ?? "no cable ever drawn")})`);
  pass(`(late b) a process held back at its start that ends with a write while a place is free gets its cable, the write waiting for it`);
}

// (late, c) The turn back (REV-FIX-2Cv's issue 4, its probe T2): 63 cargos and nvim fill the cap; zork reads at its start
// (held back: its read lights from `/` with no cable) and runs on; a search for "nvim" narrows the view to nvim; five cargos
// end meanwhile, and zork ends with no touch since; just after the take that shows zork ended, the search is cleared: the
// turn back, zork fresh (the narrowed frames didn't show it) and places free. Each picture's places are those since the one
// before, as comet-core sends them. Every Tails draw from the turn on: no cable for zork, nor any new cable for an ended
// process whose touches had all lit. (4e1d8bee: zork's cable drawn grown and fading from the turn's frame.)
if (on("late")) {
  const T0 = 1_800_000_000_000, EVERY = 100, Z = "zork-1@1", ZS = T0 + 5 * EVERY - 30, ZE = T0 + 15 * EVERY - 40, CE = T0 + 12 * EVERY - 50;
  const since = (pr, prev) => { pr.places = pr.places.filter(x => x[2] > prev); return pr; };
  const looks = k => {
    const at = T0 + k * EVERY, prev = T0 + (k - 1) * EVERY, procs = [];
    for (let c = 0; c < 63; c++) {
      const end = c < 5 ? CE : null;
      procs.push(since(procOf(`k-${c}@1`, 100 + c, "cargo", null, T0 - 50_000, end, [...Array(k + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 20]).filter(x => end === null || x[2] <= end), at), prev));
    }
    const v = procOf("nv-1@1", 99, "nvim", null, T0 - 50_000, null, [...Array(k + 1).keys()].slice(-10).map(j => [`doc/n${j % 3}.md`, "write", T0 + j * EVERY - 25]), at);
    v.argv = ["nvim"]; procs.push(since(v, prev));
    if (k >= 5) { const z = procOf(Z, 900, "zork", null, ZS, ZE, [["src/zz/f.rs", "read", ZS + 10]].filter(x => x[2] <= at), at); z.argv = ["zork"]; procs.push(since(z, prev)); }
    return picOf(6000 + k, at, procs);
  };
  const shiftTo = (q, d) => {
    q = JSON.parse(JSON.stringify(q)); q.at += d;
    for (const e of q.files) { e.last += d; for (const x of e.who) x[3] += d; }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] += d; for (const x of pr.trail) x[1] += d; for (const x of pr.places) x[2] += d; for (const x of pr.files) x[2] += d; }
    return q;
  };
  const w = await layoutOn(), m = w.monitor(), base = H().clock + 100, rel = t => ((t ?? H().clock) - base) / 1000;
  const byProc = new Map(), seenT = new Set(), seenC = new Set(), made = [], zDrawn = [];
  let searched = null, cleared = null, sawEnded = null, heldAt = null, turnAt = null, hooked = null;
  const ft = m.flowTailsNow.bind(m);
  m.flowTailsNow = cx => {
    const F0 = m.flow;
    if (F0 && hooked !== F0) {
      hooked = F0;
      const tk = F0.take.bind(F0);
      F0.take = (L, pic, now, o) => {
        const r = tk(L, pic, now, o), zp = (pic?.procs ?? []).find(p => p.id === Z);
        if (zp && zp.places?.length && heldAt === null && F0.ctx?.procs?.some(p => p.id === Z)) heldAt = { capped: F0.capped, cable: F0.byId.has(Z) };
        if (zp && !zp.running && sawEnded === null && searched !== null) sawEnded = rel(now);
        if (cleared !== null && turnAt === null && F0.turn?.fresh?.has(Z)) turnAt = rel(now);
        return r;
      };
    }
    const el = ft(cx), F = m.flow;
    if (!F) return el;
    for (const pr of m.pic?.procs ?? []) for (const [p, , t] of pr.places ?? []) { const k = `${p}\u0000${t}`; if (!seenT.has(k)) { seenT.add(k); let l = byProc.get(pr.id); if (!l) byProc.set(pr.id, l = []); l.push([p, t]); } }
    const c = F.byId?.get(Z);
    if (c && (F.cables ?? []).includes(c)) zDrawn.push(`${rel().toFixed(2)} s: zork's cable drawn at ${F.level(c, F.now).toFixed(2)}, ${c.grown ? "grown" : "growing"}`);
    for (const x of F.cables ?? []) {
      const k = `${x.id}|${x.born}`;
      if (seenC.has(k)) continue;
      seenC.add(k);
      if (cleared === null || x.pr?.running !== false) continue;
      const touches = (byProc.get(x.id) ?? []).map(([p, t]) => { const rk = FLm.rowFor(m.L, p)?.key ?? null; return { p, lit: rk !== null && F.touchLit(rk, x.id, t, F.now) }; });
      if (touches.length && touches.every(y => y.lit)) made.push(`${x.id.split("@")[0]}'s cable new at ${rel().toFixed(2)} s, every touch of it lit`);
    }
    return el;
  };
  let next = 0;
  while (rel() <= 3.0) {
    while (next * EVERY / 1000 <= rel() && next <= 30) { w.core.push(shiftTo(looks(next), base - T0)); next++; }
    if (searched === null && rel() >= 0.9) { searched = rel(); S.call(w.root, "event", cx => { const F = m.filters; F.focus(cx); F.setText("nvim", cx); F.typeKey({ key: "escape" }, cx); }); }
    if (searched !== null && cleared === null && sawEnded !== null) { cleared = rel(); S.call(w.root, "event", cx => { const F = m.filters; F.focus(cx); F.setText("", cx); F.typeKey({ key: "escape" }, cx); }); }
    await w.frame(16);
  }
  noErrors(w);
  assert(heldAt?.capped >= 1 && heldAt.cable === false && searched !== null && cleared !== null && turnAt !== null, `(late c) (the scene: zork held back at its read ${JSON.stringify(heldAt)}; the search at ${searched?.toFixed(2)} s, zork taken ended at ${sawEnded?.toFixed(2)} s, cleared at ${cleared?.toFixed(2)} s, the turn back with zork fresh at ${turnAt?.toFixed(2)} s)`);
  assert.deepEqual([...zDrawn.slice(0, 3), ...made.slice(0, 3)], [], `(late c) the turn back that brings zork (held back, ended with no touch since) into view draws it no cable, nor any ended process a cable after all its touches lit`);
  pass(`(late c) narrowed to nvim while zork, held back at its read, ended with nothing new; the search cleared at ${cleared.toFixed(2)} s, the turn back: no cable for zork, none for an ended process after its touches lit`);
}

// ---- pane: a note in a narrow pane gets the whole line while it shows (the review's Low 5) ----
// (A pane docked beside its terminal at WIDTHS px (RAM's on his Mac, on his PC, and wider), step 2 of the Safety limit on,
// ((FIX-2Cv2, REV-FIX-2Cv's issue 5) and step 1: its shorter words left a note 23 characters at 565 px on 4e1d8bee).)
if (on("pane")) {
  const RIFT = riftSpace().id, FOLDER = riftSpace().folder, NV = "2@1/nvim", W = main.SAFE_WORDS, NOTE_MS = main.NOTE_MS;
  const D = await import(modFile("draw")), LK = await import(modFile("look"));
  const WIDTHS = (process.env.FIX2CV_WIDTHS ?? "565,754,900").split(",").map(Number), seen = [];
  for (const width of WIDTHS) {
    const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
    const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
    const w = await world({ pics: [], history: "off", size: [width, 800], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.safety": true, "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const at = H().clock, touches = Array.from({ length: 6 }, (_, i) => [`src/f${i}.rs`, at - 600 + i * 50]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: at - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: 6, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    w.core.push({ comet: 1, kind: "picture", seq: 1, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
    for (let i = 0; i < 40; i++) await w.frame(50);
    noErrors(w);
    const bar = () => text(w.byId("comet-hint")), amber = () => Boolean(w.byId("hint-safety")), hintText = () => text(w.byId("hint-text"));
    assert(m.form === "pane" && m.winW === width && m.treeOn(), `(pane) (a ${width} px docked pane in tree mode: form ${m.form}, winW ${m.winW}, tree ${m.treeOn()})`);
    for (const step of [1, 2]) {
      S.call(w.root, "event", cx => m.safeStep(step, cx)); await w.frame(0);
      assert(amber() && count(bar(), W[step]) === 1, `(pane) (${width} px: step ${step}'s words on the bar: ${JSON.stringify(bar())})`);
      // ((FIX-2Cv3) Said once the step's words no longer hold the line: what's judged here is a note while no step changes.)
      await holdOut(w);
      // (A note, as a double-click with no file picked says: where it fits beside the Safety words by hintLine's own room
      // there, both; else the note on the whole line, the Safety words aside while it shows, back once it's gone.)
      S.call(w.root, "event", cx => m.edit(cx)); await w.frame(0);
      const note = m.note?.text ?? "", sw = m.safeWords(), SB = m.safeBox(), room = m.winW - (LK.textW(sw, SB.size) + SB.pl + SB.pr);
      const fits = D.hintWhole({ text: note, click: null }, room, true, m.treeOn());
      assert(note.length > 20 && note !== W[0], `(pane) (a note said: ${JSON.stringify(note)})`);
      const off = [];
      for (let t = 0; t + 200 < NOTE_MS; t += 200) {
        const b = bar(), ht = hintText();
        if (ht !== note) off.push(`${t} ms: the note drawn ${JSON.stringify(ht)}`);
        else if (fits ? !amber() || count(b, W[step]) !== 1 : amber() || count(b, W[step]) !== 0) off.push(`${t} ms: the Safety words ${amber() ? "beside it" : "aside"} (${count(b, W[step])} times) though the note ${fits ? "fits" : "doesn't fit"} beside them`);
        await w.frame(200);
      }
      await w.frame(400);
      const after = bar();
      if (hintText() === note || !amber() || count(after, W[step]) !== 1) off.push(`after its ${NOTE_MS} ms: ${JSON.stringify(after)} (amber ${amber()})`);
      noErrors(w);
      seen.push({ width, step, fits, off, note, drawn: hintText() });
    }
  }
  const bad = seen.filter(x => x.off.length);
  console.log(`(pane) ${seen.map(x => `${x.width} px, step ${x.step}: the note ${x.fits ? "beside" : "on the whole line"}`).join("; ")}`);
  assert(seen.some(x => x.fits) && seen.some(x => !x.fits) && [1, 2].every(s => seen.some(x => x.step === s && !x.fits)), `(pane) (the widths give a note beside the Safety words and one on the whole line, at each step: ${seen.map(x => `${x.width}/${x.step} ${x.fits}`).join(", ")})`);
  assert.deepEqual(bad.map(x => `${x.width} px, step ${x.step}: ${x.off.slice(0, 2).join("; ")}`), [], `(pane) a note in a docked pane with step 1 or 2 on drawn whole at every frame it shows, the Safety words beside it only where it fits there and aside otherwise, back once it's gone (${bad.length} cases off)`);
  pass(`(pane) "${seen[0].note}" in a docked pane with step 1 and with step 2 on at ${WIDTHS.join(", ")} px: whole at every frame it showed (${seen.map(x => `${x.width}/${x.step}: ${x.fits ? "beside the Safety words" : "the whole line, the Safety words aside"}`).join("; ")}), the Safety words back once it was gone`);
}

// ---- step: a step that comes on or changes takes the line from a note on the whole line for its hold (REV-FIX-2Cv's issue 3,
// REV-FIX-2Cv4's issue 3; the lead's calls) ----
// (A pane docked beside its terminal, tree mode, as RAM docks it. At 540 and 565 px (his Mac) every note takes the whole line
// beside either step's words. The review's section S: the step comes on from off and goes from 1 to 2, each 1 s into a
// double-click's note, and from 2 back to 1 1 s into the come-back note. Every frame 100 ms apart from the step's own frame:
// for the step's 3 s hold its words once, in amber, and the note not drawn; then ((FIX-2Cv6, item 3; the lead's call) the
// note back on the whole line for the rest of its 6 s, the Safety words aside, as the back-on-screen words come back; then
// the amber words again. (55344d63: the step ended the note for good, drawn 1 s of its 6 s.)) At 754 px (his PC) a note that
// fits beside step 1's words stays through the step on, whole beside them; at the step to 2, where it doesn't fit, it waits
// out the hold and comes back.)
// (O.off: as b2's F3 world, so that off screen 28 s its space is closed and back on screen opened again: the terminal it's
// beside focused, no space marked.)
async function dockedPane(width, o = {}) {
  const RIFT = riftSpace().id, FOLDER = riftSpace().folder, NV = "2@1/nvim";
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const off = o.off ? { focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, claim: false } : {};
  const w = await world({ pics: [], history: "off", size: [width, 800], props: { dock: "tokR" }, panes: [TERM, PANE_R], ...off, ...(o.spaces ? { spaces: o.spaces } : {}),
    shared: { "comet.safety": true, "comet.panes": { tokR: { pane: "pR", beside: o.off ? "p1" : null, point: RIFT } }, layout: "ram", ...(o.off ? { "comet.mark": null } : {}) } });
  const m = w.monitor();
  await w.frame(100);
  const at = H().clock, touches = Array.from({ length: 6 }, (_, i) => [`src/f${i}.rs`, at - 600 + i * 50]);
  const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: at - 300_000, ended: null,
    count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
    skipped: 0, read: 0, written: 6, read_out: 0, written_out: 0, last30: Z30(), outside: false };
  w.core.push({ comet: 1, kind: "picture", seq: 1, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
    files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
  for (let i = 0; i < 40; i++) await w.frame(50);
  noErrors(w);
  assert(m.form === "pane" && m.winW === width && m.treeOn(), `(a ${width} px docked pane in tree mode: form ${m.form}, winW ${m.winW}, tree ${m.treeOn()})`);
  return { w, m };
}
if (on("step")) {
  // (HOLD: the lead's 3 s, not the build's own constant.)
  // ((FIX-2Cv7, item 6) The lone come-back words as main.js backSaid says them now: whole at 540 px.)
  const W = main.SAFE_WORDS, NOTE_MS = main.NOTE_MS, HOLD = 3000, BACK = "Closing it would close its space \u00b7 Herdr didn't close it";
  const D = await import(modFile("draw"));
  const looks = w => ({ bar: text(w.byId("comet-hint")), ht: text(w.byId("hint-text")), amber: w.byId("hint-safety") ? text(w.byId("hint-safety")) : null });
  const built = n => !n ? "" : typeof n === "string" ? n : (n.kids ?? []).map(built).join("");
  const whole = (m, words) => built(D.hintLine({ text: words, click: null }, [], m.winW, true, 0, m.treeOn()));
  // (The judge from the step at T_STEP to the note's end (said at T0) and 1 s more, step S1 on: KEEP, the note fits beside its
  // words, so drawn whole beside them till its end; else the amber words alone for the hold, then the note on the whole line
  // till its end, then the amber words.)
  const judge = (L, m, note, s1, tStep, t0, keep) => {
    const ms = H().clock - tStep, left = H().clock - t0, amber = L.amber === W[s1] && count(L.bar, W[s1]) === 1;
    if (keep) return left < NOTE_MS - 100 && (!amber || L.ht !== note) ? `${ms} ms: the note that fits beside step ${s1}'s words not drawn whole beside them (${JSON.stringify(L.ht)}, amber ${JSON.stringify(L.amber)})` : left >= NOTE_MS + 100 && !amber ? `${ms} ms: no amber words of step ${s1} after the note's end` : null;
    if (ms < HOLD - 100 || left >= NOTE_MS + 100) return !amber || L.bar.includes(note) ? `${ms} ms: ${!amber ? `no amber words of step ${s1} (${JSON.stringify(L.amber)})` : "the note drawn"} ${ms < HOLD ? "during the step's hold" : "after the note's end"} (the bar ${JSON.stringify(L.bar.slice(0, 70))})` : null;
    if (ms >= HOLD + 100 && left < NOTE_MS - 100) return L.ht !== whole(m, note) || L.amber !== null ? `${ms} ms: the note, said before the step, not back on the whole line after its hold for the rest of its 6 s (drawn ${JSON.stringify(L.ht.slice(0, 50))}, amber ${JSON.stringify(L.amber)})` : null;
    return null;
  };
  const step = (w, m, s) => S.call(w.root, "event", cx => m.safeStep(s, cx));
  const sayIt = (w, m, n) => S.call(w.root, "event", cx => { if (n === null) m.edit(cx); else m.say(n, cx); });
  // (S0 to S1, 1 s into note N (null: a double-click's), in pane W/M: every frame from the step's own on, judged. KEEP: the
  // note fits beside S1's words, so it stays: drawn whole, the amber words beside it, till its end. Else held for the step's
  // hold, then back for the rest of its 6 s.)
  const run = async (w, m, what, s0, s1, n, keep = false) => {
    if ((m.safe?.step ?? 0) !== s0) { step(w, m, s0); await w.frame(0); }
    for (let i = 0; i < 70; i++) await w.frame(100);
    sayIt(w, m, n); await w.frame(0);
    const note = m.note?.text ?? "", t0 = H().clock;
    // (Drawn on the whole line as it holds it: at 540 px the come-back note's end is cut there too.)
    assert(note && looks(w).ht === whole(m, note), `(step) (${what}: the note said and drawn: ${JSON.stringify(note)}, drawn ${JSON.stringify(looks(w).ht)})`);
    for (let i = 0; i < 10; i++) await w.frame(100);
    assert(looks(w).ht === whole(m, note) && (s0 === 0 || !looks(w).amber), `(step) (${what}: the note still on the whole line 1 s on: ${JSON.stringify(looks(w))})`);
    step(w, m, s1); await w.frame(0);
    const tStep = H().clock, off = [];
    let back = 0;
    for (let k = 0; H().clock - t0 <= NOTE_MS + 1000; k++) {
      const L = looks(w), s = m.safe?.step ?? 0, ms = H().clock - tStep;
      if (s !== s1) off.push(`${ms} ms: step ${s}, not ${s1}`);
      else { const e = judge(L, m, note, s1, tStep, t0, keep); if (e) off.push(e); else if (!keep && ms >= HOLD && L.ht === whole(m, note)) back++; }
      await w.frame(100);
    }
    if (!keep && !back) off.push("the note never back after the step's hold");
    return { what, note, off, frames: Math.round((H().clock - tStep) / 100) };
  };
  const seen = [];
  for (const px of [540, 565]) {
    const { w, m } = await dockedPane(px);
    // ((FIX-2Cv7, item 6; REV-FIX-2Cv6's Nit 10) The pane's own lone come-back words (backSaid) are these, and at 540 px the
    // drawn line holds them whole with three characters to spare (9eed961d's 63 were drawn "…this p…" there).)
    if (px === 540) {
      const spare = `${BACK}\u00b7\u00b7\u00b7`;
      assert.deepEqual([m.backSaid(true), whole(m, BACK), whole(m, spare)], [BACK, BACK, spare], `(step) at 540 px the lone come-back words drawn whole with three characters to spare (backSaid ${JSON.stringify(m.backSaid(true))}; drawn ${JSON.stringify(whole(m, BACK))}, ${JSON.stringify(whole(m, spare))})`);
    }
    seen.push(await run(w, m, `${px} px: on from off 1 s into a double-click's note`, 0, 1, null));
    seen.push(await run(w, m, `${px} px: step 1 to 2 1 s into a double-click's note`, 1, 2, null));
    seen.push(await run(w, m, `${px} px: step 2 back to 1 1 s into the come-back note`, 2, 1, BACK));
    noErrors(w);
  }
  {
    const { w, m } = await dockedPane(754);
    const r = await run(w, m, "754 px: on from off 1 s into a note that fits beside step 1's words", 0, 1, "Copied the path: src/f3.rs", true);
    seen.push(r);
    // (The step to 2 within the same note's 6 s: it no longer fits, so it waits out the step's hold, then comes back.)
    const t1 = H().clock, COPIED = "Copied the path: src/f3.rs";
    sayIt(w, m, COPIED); await w.frame(0);
    for (let i = 0; i < 10; i++) await w.frame(100);
    assert(looks(w).ht === COPIED && looks(w).amber === W[1], `(step) (754 px: the note beside step 1's words: ${JSON.stringify(looks(w))})`);
    step(w, m, 2); await w.frame(0);
    const tStep = H().clock, off = [];
    let back = 0;
    while (H().clock - t1 <= NOTE_MS + 1000) { const L = looks(w), e = judge(L, m, COPIED, 2, tStep, t1, false); if (e) off.push(e); else if (H().clock - tStep >= HOLD && L.ht === whole(m, COPIED)) back++; await w.frame(100); }
    if (!back) off.push("the note never back after the step's hold");
    seen.push({ what: "754 px: step 1 to 2 1 s into that note, which doesn't fit beside step 2's", note: COPIED, off });
    noErrors(w);
  }
  const bad = seen.filter(x => x.off.length);
  assert.deepEqual(bad.map(x => `${x.what}: ${x.off.slice(0, 2).join("; ")} (${x.off.length} frames off)`), [], `(step) a step that comes on or changes 1 s into a note that would take the whole line: the new step's words in amber from the step's own frame for its 3 s hold, the note not drawn, then the note back on the whole line for the rest of its 6 s; a note that fits beside them stays whole beside them`);
  pass(`(step) ${seen.map(x => x.what).join("; ")}: the new step's amber words from the step's own frame for its 3 s hold, then the note that would take the whole line back on it for the rest of its 6 s, and one that fits kept whole beside them`);
}

// ---- words: every hint line's words get the whole-line rule (REV-FIX-2Cv's issue 7) ----
// (A pane docked beside its terminal at 540, 565, 754 and 900 px (and 1512 px, a pane as wide as his own layout, where they
// fit beside the Safety words), tree mode. Three standing words drawHint draws after the note: back on screen (the pane off
// screen 28 s, its space closed, then shown again: the since words), typing in the search, and comet-core slow (main.js
// fail: the lag words). At steps 0, 1 and 2 each is judged by the drawn text: words that fit beside the step's words drawn
// whole beside them; else on the whole line as hintLine draws them at the pane's width (whole, or cut only where that line
// can't hold them), the Safety words aside. (659cc6c0: "Reco…", "Sear…" and "come…" at 565 px with step 2.))
if (on("words")) {
  const W = main.SAFE_WORDS, NOTE_MS = main.NOTE_MS, RIFT = riftSpace().id;
  const D = await import(modFile("draw")), LK = await import(modFile("look"));
  const WIDTHS = (process.env.FIX2CV_WORDS_WIDTHS ?? "540,565,754,900,1512").split(",").map(Number), seen = [];
  const looks = w => ({ ht: text(w.byId("hint-text")), amber: w.byId("hint-safety") ? text(w.byId("hint-safety")) : null });
  // (The text of an element built here (never drawn, so its kids as made).)
  const built = n => !n ? "" : typeof n === "string" ? n : (n.kids ?? []).map(built).join("");
  // (What the line must show for WORDS at the step on: whole beside the step's words where they fit there by hintLine's own
  // room, else on the whole line as hintLine draws them at the pane's width.)
  const judge = (w, m, kind, words, off, also = {}) => {
    const s = m.safe?.step ?? 0, sw = s > 0 ? W[s] : null, SB = m.safeBox(), tree = m.treeOn(), pane = m.form === "pane";
    const room = sw ? m.winW - (LK.textW(sw, SB.size) + SB.pl + SB.pr) : m.winW, fits = !sw || D.hintWhole({ text: words, click: null }, room, pane, tree);
    const want = built(D.hintLine({ text: words, click: null }, [], fits ? room : m.winW, pane, 0, tree)), L = looks(w);
    also[`${kind} ${s}`] = sw ? (fits ? "beside" : want === words ? "whole line" : `whole line, cut to ${[...want].length}`) : want === words ? "whole" : `cut to ${[...want].length}`;
    if (L.ht !== want) off.push(`${m.winW} px, step ${s}, ${kind} (${[...words].length}): drawn ${JSON.stringify(L.ht.length > 40 ? `${L.ht.slice(0, 40)}…(${[...L.ht].length})` : L.ht)}, the line holds ${[...want].length} of them`);
    else if (sw ? (L.amber === sw) !== fits : L.amber !== null) off.push(`${m.winW} px, step ${s}, ${kind}: the Safety words ${L.amber ? "beside it" : "aside"}, though the words ${fits ? "fit beside them" : "take the whole line"}`);
  };
  const stepTo = async (w, m, s) => {
    const was = m.safe?.step ?? 0;
    if (was === s) return;
    S.call(w.root, "event", cx => m.safeStep(s, cx)); await w.frame(0);
    // (A step back to off says its soft note, which a note's place draws over these words: its 6 s waited out.)
    if (s === 0) for (let t = 0; t <= NOTE_MS + 200; t += 100) await w.frame(100);
    // ((FIX-2Cv3) A step on: its words' hold of the line waited out, so the rule judged is the one while no step changes.)
    else await holdOut(w);
  };
  // ((FIX-2Cv3) Back on screen: off screen 28 s (its tab not the one shown), then shown again; their words after a step that
  // comes on or changes, since that step ends them where they take the whole line beside its words (main.js safeStep).)
  const backOnScreen = async w => {
    w.h.spaces = [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
    w.core.timeout();
    await S.advance(28000);
    w.h.spaces = [riftSpace()];
    await S.advance(2100);
    await w.frame();
  };
  for (const width of WIDTHS) {
    const { w, m } = await dockedPane(width, { off: true }), off = [], also = {};
    for (const s of [0, 1, 2]) {
      await stepTo(w, m, s);
      await backOnScreen(w);
      const since = m.since?.text ?? "";
      assert(/^Recording rift again since \d\d:\d\d: comet stopped while this pane was off screen$/.test(since) && looks(w).ht.startsWith(since.slice(0, 4)), `(words) (${width} px, step ${s}: back on screen, the since words said and drawn: ${JSON.stringify(since)}, drawn ${JSON.stringify(looks(w).ht)})`);
      judge(w, m, "the back-on-screen words", since, off, also);
    }
    // (Typing in the search bar.)
    await stepTo(w, m, 0);
    S.call(w.root, "event", cx => { const F = m.filters; F.focus(cx); F.setText("rg", cx); }); await w.frame(0);
    const typing = m.filters.typingWords();
    assert(m.filters.typing && typing.startsWith("Searching"), `(words) (${width} px: typing in the search: ${JSON.stringify(typing)})`);
    for (const s of [0, 1, 2]) { await stepTo(w, m, s); judge(w, m, "the search's typing words", m.filters.typingWords(), off, also); }
    S.call(w.root, "event", cx => m.filters.typeKey({ key: "escape" }, cx)); await w.frame(0);
    // (comet-core slow: an ask that timed out (main.js fail), the picture kept.)
    await stepTo(w, m, 0);
    for (const s of [0, 1, 2]) {
      await stepTo(w, m, s);
      S.call(w.root, "event", cx => m.fail({ code: "timeout", secs: 5 }, cx)); await w.frame(0);
      assert(typeof m.lag === "string" && m.lag.startsWith("comet-core took longer"), `(words) (${width} px, step ${s}: the lag words: ${JSON.stringify(m.lag)})`);
      judge(w, m, "the lag words", m.lag, off, also);
    }
    // (Once they're all gone (the since words' minute run out, the lag over), the keys: the Safety words beside them.)
    for (let t = 0; t < 62_000 && (m.since && Date.now() < m.since.until || m.lag); t += 500) await w.frame(500);
    const end = looks(w);
    if (m.lag || (m.since && Date.now() < m.since.until) || end.amber !== W[2] || end.ht) off.push(`${width} px, step 2, the words gone: the Safety words ${JSON.stringify(end.amber)}, the line's words ${JSON.stringify(end.ht)} (lag ${Boolean(m.lag)})`);
    noErrors(w);
    seen.push({ width, off, also });
  }
  const bad = seen.filter(x => x.off.length);
  for (const x of seen) console.log(`(words) ${x.width} px: ${Object.entries(x.also).map(([k, v]) => `${k}: ${v}`).join("; ")}`);
  assert(seen.some(x => Object.values(x.also).includes("beside")) && seen.some(x => Object.values(x.also).some(v => v.startsWith("whole line"))), `(words) (the widths give words beside the Safety words and words on the whole line)`);
  assert.deepEqual(bad.map(x => x.off.slice(0, 3).join("; ")), [], `(words) the back-on-screen, typing and lag words at steps 0, 1 and 2: whole beside the Safety words where they fit there, else on the whole line as it holds them, the Safety words aside (${bad.length} widths off)`);
  pass(`(words) the back-on-screen, typing and lag words in a docked pane at ${WIDTHS.join(", ")} px, steps 0 to 2: drawn whole beside the Safety words where they fit, else on the whole line, the Safety words aside; the keys back beside them once the words are gone`);
}

// ---- hold: a step that comes on or changes takes the line from whole-line words, its words holding it 3 s (FIX-2Cv2's
// what's left 2; the lead's call) ----
// (A pane docked beside its terminal, tree mode, at 540 and 565 px (about his Mac's), 754 (his PC's) and 900 px, and at
// 1512 px, where words that fit beside the new step's are judged kept beside them. Four kinds of words that take the whole
// line beside either step's words at 540-900 px: a note (one comet says when a picture can't be drawn), comet-core slow
// (main.js fail: the lag words), back on screen (the pane off screen 28 s, its space closed, then shown again) and typing in
// the search. Each standing on the line, the Safety limit's step comes on (0 to 1), changes (1 to 2) and changes back (2 to
// 1). By the drawn text at every frame, 100 ms apart, from the step's own: for 3 s (the lead's) the new step's words once,
// in amber, and none of the kind's words; then the lag and the typing words, still true, on the whole
// line again as it holds them, the Safety words aside ((FIX-2Cv4, item 4; the lead's call) and the back-on-screen words
// too, still within their minute: they ended at the step); the note, said already, never again, the amber words beside
// the keys. And a note said 1 s into a step's hold takes the whole line at once for its 6 s, as
// back-on-screen words said during one do ((FIX-2Cv4, item 1) they waited for its end); a row's words under the pointer
// keep the line through a hold, as before. (d4f4b425: the lag, back-on-screen and typing words held the whole line, no
// amber words drawn for as long as they showed.))
if (on("hold")) {
  // (HOLD: the lead's 3 s, not the build's own constant.)
  const W = main.SAFE_WORDS, NOTE_MS = main.NOTE_MS, HOLD = 3000;
  const D = await import(modFile("draw")), LK = await import(modFile("look"));
  const WIDTHS = (process.env.FIX2CV_HOLD_WIDTHS ?? "540,565,754,900,1512").split(",").map(Number);
  const KINDS = (process.env.FIX2CV_HOLD_KINDS ?? "note,lag,since,typing").split(",");
  const CASES = [[0, 1, "comes on"], [1, 2, "changes"], [2, 1, "changes back"]];
  // (A note comet says (main.js holdOn's take: a picture it can't draw), longer than the room beside either step's words.)
  const NOTE = "comet couldn't draw comet-core's newest picture (out of memory): this is the one before it";
  const looks = w => ({ bar: text(w.byId("comet-hint")), ht: text(w.byId("hint-text")), amber: w.byId("hint-safety") ? text(w.byId("hint-safety")) : null });
  const built = n => !n ? "" : typeof n === "string" ? n : (n.kids ?? []).map(built).join("");
  const step = async (w, m, s) => { S.call(w.root, "event", cx => m.safeStep(s, cx)); await w.frame(0); };
  const frames = async (w, ms) => { for (let t = 0; t < ms; t += 100) await w.frame(100); };
  // (Whether WORDS would take the whole line beside step S's words, by hintLine's own room there; and the line as it holds
  // them at the pane's width.)
  const takes = (m, words, s, click = null) => { const SB = m.safeBox(); return !D.hintWhole({ text: words, click }, m.winW - (LK.textW(W[s], SB.size) + SB.pl + SB.pr), true, m.treeOn()); };
  const whole = (m, words) => built(D.hintLine({ text: words, click: null }, [], m.winW, true, 0, m.treeOn()));
  // (The kind's words raised with the step on and its hold over: a reader of their words while they're true, else null.)
  const raise = async (w, m, kind) => {
    if (kind === "note") { S.call(w.root, "event", cx => m.say(NOTE, cx)); await w.frame(0); return () => (m.note && Date.now() < m.note.until ? m.note.text : null); }
    if (kind === "lag") {
      // (The ask waiting answered first, so the next one waits its 20 s: the lag stands through the case.)
      w.core.timeout(); await frames(w, 300);
      S.call(w.root, "event", cx => m.fail({ code: "timeout", secs: 5 }, cx)); await w.frame(0);
      return () => m.lag ?? null;
    }
    if (kind === "typing") { S.call(w.root, "event", cx => { const F = m.filters; F.focus(cx); F.setText("rg", cx); }); await w.frame(0); return () => (m.filters.typing ? m.filters.typingWords() : null); }
    w.h.spaces = [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
    w.core.timeout();
    await S.advance(28000);
    w.h.spaces = [riftSpace()];
    await S.advance(2100);
    await w.frame();
    return () => (m.since && Date.now() < m.since.until ? m.since.text : null);
  };
  const seen = [];
  for (const width of WIDTHS) for (const kind of KINDS) {
    const { w, m } = await dockedPane(width, { off: true });
    // (What he points at keeps the line through a step's hold, as before: src/f3.rs's row under the pointer (its first
    // picture's rows still lit), its words too long for the room beside either step's, as the step comes on and then
    // changes; the pointer gone, the step's words.)
    if (kind === "note") {
      const what = `${width} px, src/f3.rs's row under the pointer as a step comes on and changes`, off = [];
      const rb = m.rowBox?.("src/f3.rs");
      assert(rb, `(hold) (${what}: the row drawn)`);
      await w.pointAt({ x: rb.x + 40, y: rb.y + rb.h / 2 }); await w.frame(100);
      const L0 = looks(w), words = m.H?.text ?? "";
      assert(words.endsWith("src/f3.rs") && L0.ht && words.startsWith(L0.ht.replace(/\u2026$/, "")) && L0.amber === null, `(hold) (${what}: the row's words drawn: ${JSON.stringify(m.H)}, ${JSON.stringify(L0)})`);
      for (const s of [1, 2]) if (takes(m, words, s, m.H?.click ?? null)) {
        await step(w, m, s);
        for (let t = 0; t < 1500; t += 100) { const L = looks(w); if (L.ht !== L0.ht || L.amber !== null) off.push(`step ${s}, ${t} ms: the row's words ${L.ht === L0.ht ? "drawn" : `not drawn (${JSON.stringify(L.ht.slice(0, 40))})`}, amber ${JSON.stringify(L.amber)}`); await w.frame(100); }
      }
      await w.leaveCanvas(); await w.frame(100);
      const L1 = looks(w), sNow = m.safe?.step ?? 0;
      if (L1.amber !== (sNow ? W[sNow] : null) || L1.bar.includes("f3.rs")) off.push(`the pointer gone: amber ${JSON.stringify(L1.amber)}, the bar ${JSON.stringify(L1.bar.slice(0, 60))}`);
      seen.push({ what, off });
    }
    for (const [s0, s1, how] of CASES) {
      const what = `${width} px, the ${kind} words, a step that ${how} (${s0} to ${s1})`, off = [];
      if ((m.safe?.step ?? 0) !== s0) await step(w, m, s0);
      await frames(w, (s0 === 0 ? NOTE_MS : HOLD) + 500);
      const words = await raise(w, m, kind);
      await frames(w, 1000);
      const said = words(), L0 = looks(w);
      assert(said && L0.ht && said.startsWith(L0.ht.replace(/\u2026$/, "")), `(hold) (${what}: the words standing on the line before the step: ${JSON.stringify(said)}, drawn ${JSON.stringify(L0)})`);
      // (FITS: they fit beside step S1's words (1512 px), so they aren't whole-line words: kept whole beside them throughout,
      // till their own end (a note's 6 s, the back-on-screen words' minute).)
      const mark = said.slice(0, 24), fits = !takes(m, said, s1), ends = kind === "note" ? m.note.until : kind === "since" ? m.since.until : Infinity;
      await step(w, m, s1);
      const t0 = H().clock;
      while (H().clock - t0 <= HOLD + 2000) {
        const ms = H().clock - t0, L = looks(w), now = words();
        if ((m.safe?.step ?? 0) !== s1) off.push(`${ms} ms: step ${m.safe?.step ?? 0}, not ${s1} (the scene)`);
        else if (fits) { if (Date.now() < ends - 100 && (now === null || L.ht !== now || L.amber !== W[s1])) off.push(`${ms} ms: the ${kind} words, which fit beside step ${s1}'s, not drawn whole beside them (drawn ${JSON.stringify(L.ht.slice(0, 50))}, amber ${JSON.stringify(L.amber)})`); }
        else if (ms < HOLD) {
          if (L.amber !== W[s1] || count(L.bar, W[s1]) !== 1) off.push(`${ms} ms: step ${s1}'s words not drawn in amber (${JSON.stringify(L.amber)}; the bar ${JSON.stringify(L.bar.slice(0, 60))})`);
          else if (L.bar.includes(mark)) off.push(`${ms} ms: the ${kind} words drawn during the step's hold (${JSON.stringify(L.ht.slice(0, 50))})`);
        } else if (ms >= HOLD + 100) {
          // ((FIX-2Cv6, item 3; the lead's call) The note too, while its 6 s last (before, the step ended it for good); then the
          // step's amber words.)
          if (kind === "note" && !(Date.now() < ends - 100)) { if (Date.now() >= ends + 100 && (L.bar.includes(mark) || L.amber !== W[s1])) off.push(`${ms} ms: after the note's 6 s, ${L.bar.includes(mark) ? "the note still drawn" : `step ${s1}'s words not drawn in amber (${JSON.stringify(L.amber)})`}`); }
          else {
            const want = now === null ? null : whole(m, now);
            if (want === null) off.push((kind === "since" || kind === "note") && Date.now() < ends ? `${ms} ms: the ${kind === "note" ? "note" : "back-on-screen words"}, still within ${kind === "note" ? "its 6 s" : "their minute"}, ended at the step, not back after its hold` : `${ms} ms: the ${kind} words no longer true (the scene)`);
            else if (L.ht !== want || L.amber !== null) off.push(`${ms} ms: the ${kind} words, still true, not back on the whole line (drawn ${JSON.stringify(L.ht.slice(0, 50))}, amber ${JSON.stringify(L.amber)})`);
          }
        }
        await w.frame(100);
      }
      if (kind === "typing") { S.call(w.root, "event", cx => m.filters.typeKey({ key: "escape" }, cx)); await w.frame(0); }
      seen.push({ what, off, fits });
    }
    // (Back on screen during a step's hold: the back-on-screen words, said meanwhile, take the whole line at once ((FIX-2Cv4,
    // item 1) they waited for the hold's end, then took it).)
    if (kind === "since" && takes(m, "Recording rift again since 00:00: comet stopped while this pane was off screen", 1)) {
      const what = `${width} px, back on screen during a step's hold`, off = [];
      if ((m.safe?.step ?? 0) !== 0) { await step(w, m, 0); await frames(w, NOTE_MS + 500); }
      w.h.spaces = [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
      w.core.timeout();
      await S.advance(28000);
      await step(w, m, 1);
      const t0 = H().clock;
      w.h.spaces = [riftSpace()];
      await S.advance(2100);
      await w.frame(0);
      const since = m.since && Date.now() < m.since.until ? m.since.text : null, tSay = H().clock - t0;
      assert(since && tSay < HOLD - 300, `(hold) (${what}: the since words said ${tSay} ms into the hold: ${JSON.stringify(since)})`);
      while (H().clock - t0 <= HOLD + 1500) {
        const ms = H().clock - t0, L = looks(w);
        if (L.ht !== whole(m, since) || L.amber !== null) off.push(`${ms} ms: ${ms < HOLD ? "during" : "after"} the hold, the since words said ${tSay} ms into it not on the whole line (drawn ${JSON.stringify(L.ht.slice(0, 50))}, amber ${JSON.stringify(L.amber)})`);
        await w.frame(100);
      }
      seen.push({ what, off });
    }
    // (A note said 1 s into a step's hold takes the whole line at once for its 6 s ((FIX-2Cv4, item 1) it waited for the
    // hold's end, then took the line for the rest of its 6 s).)
    if (kind === "note") {
      const s1 = (m.safe?.step ?? 0) === 1 ? 2 : 1, what = `${width} px, a note said 1 s into the hold of a step to ${s1}`, off = [];
      await frames(w, NOTE_MS + 500);
      await step(w, m, s1);
      const t0 = H().clock;
      await frames(w, 1000);
      S.call(w.root, "event", cx => m.say(NOTE, cx)); await w.frame(0);
      const tSay = H().clock;
      while (takes(m, NOTE, s1) && H().clock - tSay < NOTE_MS - 100) {
        const ms = H().clock - t0, L = looks(w);
        if (L.ht !== whole(m, NOTE) || L.amber !== null) off.push(`${ms} ms: ${ms < HOLD ? "during" : "after"} the hold, the note said 1 s into it not on the whole line (drawn ${JSON.stringify(L.ht.slice(0, 50))}, amber ${JSON.stringify(L.amber)})`);
        await w.frame(100);
      }
      seen.push({ what, off });
    }
    noErrors(w);
  }
  const bad = seen.filter(x => x.off.length);
  console.log(`(hold) ${seen.length} cases (${seen.filter(x => x.fits).length} with words that fit beside the new step's): ${seen.filter(x => !x.off.length).length} as they should be`);
  assert(WIDTHS.filter(x => x <= 900).every(x => seen.filter(y => y.what.startsWith(`${x} px, the `)).every(y => !y.fits)), `(hold) (at 540 to 900 px every kind's words take the whole line beside the new step's)`);
  assert.deepEqual(bad.map(x => `${x.what}: ${x.off.slice(0, 2).join("; ")} (${x.off.length} frames off)`), [], `(hold) a step that comes on or changes takes the line from whole-line words: its words in amber from its own frame for ${HOLD} ms, those words not drawn; then the lag, typing and back-on-screen words, still true, and the note, within its 6 s, back on the whole line; a note or back-on-screen words said during the hold drawn at once`);
  pass(`(hold) at ${WIDTHS.join(", ")} px, the ${KINDS.join(", ")} words standing on the whole line as a step came on, changed and changed back: the step's amber words from its own frame for ${HOLD} ms with none of them, then the lag, typing and back-on-screen words back on the whole line while true and the note for the rest of its 6 s; a note or back-on-screen words said during a hold drawn at once; a row's words under the pointer kept through one`);
}

// ---- cut: a drawn cable the cap cuts fades its whole 300 ms (the review's Nit 7) ----
// (64 cargos touching every picture fill the cap (64, the Safety setting on), their cables drawn; then cat-a and, a second
// later, cat-b read cfg/.env (sensitive: an alert's), each one firm (flow.js wire: an alert's cable kept first), so each
// takes the place of a drawn cable: the cap cuts that one, its fade from the take on. Every picture staged, each gap's turn
// 50 ms later, as on the PC. Every Tails draw: each cut cable drawn whole before its cut, then fading from its start (its
// first fading draw at 0.9 or more), only down, drawn to its fade's end GONE_MS after its cut, gone only then.)
if (on("cut")) {
  // ((FIX-2Cv4, item 5) cat-b's read in picture 35, not 25: cat-a's cable now waits for the place its cut frees (300 ms),
  // so its own fade ended just before picture 25 and cat-b took that free place with no cut.) ((FIX-2Cv5, item 1) cat-a
  // is drawn at once again (no firm one waits); 35 kept, two cuts on every build since.)
  const T0 = 1_800_000_000_000, EVERY = 100, ENV = "cfg/.env", N = 64, CATS = [["cat-a@1", 15], ["cat-b@1", 35]];
  const looks = k => {
    const at = T0 + k * EVERY, procs = [], alerts = [];
    for (let c = 0; c < N; c++) procs.push(procOf(`k-${c}@1`, 100 + c, "cargo", null, T0 - 50_000, null, [...Array(k + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 30 + (c % 20)]), at));
    for (const [id, k0] of CATS) {
      if (k < k0) continue;
      const t = T0 + k0 * EVERY - 20;
      procs.push(procOf(id, 900 + k0, "cat", null, t - 10, t + 30, [[ENV, "read", t]], at));
      alerts.push({ path: ENV, proc: id, at: t });
    }
    return picOf(4000 + k, at, procs, { sens: new Set([ENV]), alerts });
  };
  const shiftTo = (q, d) => {
    q = JSON.parse(JSON.stringify(q)); q.at += d;
    for (const e of q.files) { e.last += d; for (const x of e.who) x[3] += d; }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] += d; for (const x of pr.trail) x[1] += d; for (const x of pr.places) x[2] += d; for (const x of pr.files) x[2] += d; }
    for (const a of q.alerts) a.at += d;
    return q;
  };
  const w = await layoutOn(), m = w.monitor(), base = H().clock + 100, rel = () => (H().clock - base) / 1000;
  const sg = m.stageGap.bind(m), sc = m.stageCommit.bind(m), rc = m.relayCommit.bind(m);
  m.stageGap = async (St, cx, name) => { await cx.sleep(50); return sg(St, cx, name); };
  m.stageCommit = (St, cx) => { const r = sc(St, cx); m.workWas = 50; m.layWas = 50; return r; };
  m.relayCommit = (St, cx) => { const r = rc(St, cx); m.layWas = 50; return r; };
  m.workWas = 50; m.layWas = 50;
  const draws = [], ft = m.flowTailsNow.bind(m);
  m.flowTailsNow = cx => { const el = ft(cx), F = m.flow; if (F) draws.push({ t: rel(), now: F.now, cables: (F.cables ?? []).map(c => ({ id: c.id, cut: c.cut ?? null, l: F.level(c, F.now) })) }); return el; };
  const TO = 5.0;
  let next = 0;
  while (rel() <= TO) {
    while (next * EVERY / 1000 <= rel() && next <= TO * 1000 / EVERY) { w.core.push(shiftTo(looks(next), base - T0)); next++; }
    await w.frame(16);
  }
  noErrors(w);
  const GONE = FLm.GONE_MS, cuts = new Map(), off = [], say = (id, x) => `${id.split("@")[0]} ${x}`;
  for (let i = 0; i < draws.length; i++) for (const c of draws[i].cables) if (c.cut != null) { const k = `${c.id}|${c.cut}`; if (!cuts.has(k)) cuts.set(k, { id: c.id, cut: c.cut, first: i }); }
  for (const x of cuts.values()) {
    const i0 = x.first, before = draws[i0 - 1]?.cables.find(c => c.id === x.id);
    if (!before || before.cut != null || before.l < 0.98) off.push(say(x.id, `not drawn whole the draw before its cut (${before ? before.l.toFixed(2) : "not drawn"})`));
    let last = null, was = Infinity;
    for (let i = i0; i < draws.length; i++) {
      const c = draws[i].cables.find(y => y.id === x.id);
      if (!c) break;
      if (i === i0 && c.l < 0.9) off.push(say(x.id, `first drawn fading at ${c.l.toFixed(2)}, ${Math.round(draws[i].now - x.cut)} ms into its fade`));
      if (c.l > was + 0.01) off.push(say(x.id, `back up ${was.toFixed(2)} -> ${c.l.toFixed(2)} at ${draws[i].t.toFixed(2)} s`));
      was = c.l; last = { i, now: draws[i].now, l: c.l };
    }
    if (last && last.now < x.cut + GONE - 2 * 16 && last.l > 0.05) off.push(say(x.id, `gone ${Math.round(last.now - x.cut)} ms into its ${GONE} ms fade, last drawn at ${last.l.toFixed(2)}`));
    // (Its fade done by its end: nothing of it drawn a frame past GONE_MS.)
    const after = draws.find(D => D.now >= x.cut + GONE + 16), still = after?.cables.find(y => y.id === x.id && y.cut === x.cut);
    if (still && still.l > 0.05) off.push(say(x.id, `still drawn at ${still.l.toFixed(2)} ${Math.round(after.now - x.cut)} ms after its cut`));
    x.ran = last ? Math.round(last.now - x.cut) : 0;
  }
  // (And no cable gone between two draws while drawn over half bright: a cut one goes by its fade.)
  for (let i = 1; i < draws.length; i++) { const here = new Set(draws[i].cables.map(c => c.id)); for (const c of draws[i - 1].cables) if (!here.has(c.id) && c.l > 0.5) off.push(say(c.id, `gone between two draws from level ${c.l.toFixed(2)} at ${draws[i].t.toFixed(2)} s`)); }
  console.log(`(cut) ${draws.length} Tails draws; ${cuts.size} drawn cables cut: ${[...cuts.values()].map(x => `${x.id.split("@")[0]} drawn fading ${x.ran} ms`).join(", ")}`);
  const full = Math.max(...draws.map(D => D.cables.length)), cats = CATS.filter(([id]) => draws.some(D => D.cables.some(c => c.id === id))).length;
  assert(draws.length >= 200 && full >= N && cats === CATS.length, `(cut) (the scene: ${draws.length} draws, at most ${full} cables drawn (the cap's ${N} and those fading), ${cats} of the alerts' processes drawn)`);
  assert.deepEqual(off.slice(0, 4), [], `(cut) each drawn cable the cap cuts for a firm one drawn whole before, then fading its whole ${GONE} ms from its cut, only down, done by its end; none gone from over half bright (${off.length} off)`);
  assert(cuts.size >= CATS.length, `(cut) each alert's process took a drawn cable's place by its cut (${cuts.size} cuts for ${CATS.length})`);
  pass(`(cut) the cap full of drawn cables, two alerts' processes taking places: ${cuts.size} drawn cables cut, each drawn whole before and fading its whole ${GONE} ms from its cut, only down`);
}

// ---- empty: a held-back process gets a cable only for a touch since (REV-FIX-2Cv's issue 6; the lead's call) ----
// (The review's section R, as a person sees it: 64 cargos touching every picture fill the cap (64, the Safety setting on);
// ld starts at 0.47 s and reads obj/a.o and obj/b.o (held back: they ripple from `/` with no cable and light), runs quiet,
// and writes bin/app at LW (2.67 s, or 4.67 s: more than REST_MS after its reads) just before it ends; cargo k-0 ends at KE
// (0.95 s, or 1.95 s: after ld's reads lit), its place free once its cable has faded. Every Tails draw judges each new cable (after the first picture's, which
// nothing waits for): drawn while a touch of its process is still to light (no cable whose touches all lit before it), and
// carrying one (a touch of it waiting for it to land); the +N pill only while the cap's places are all taken. (659cc6c0:
// ld's cable grew into `/` at 1.31 s, 0.4 s after its reads lit, and with the write at 4.77 s faded by 3.80 s having
// carried nothing.))
if (on("empty")) {
  const T0 = 1_800_000_000_000, EVERY = 100, LD = "ld-1@1", CAP = FLm.CABLES_MOST, seen = [];
  for (const [KEk, LWk] of [[10, 27], [10, 47], [20, 27]]) {
    const LS = T0 + 5 * EVERY - 30, LW = T0 + LWk * EVERY - 30, LE = LW + 20, KE = T0 + KEk * EVERY - 50;
    // (Each process's places are its touches since the picture before, as comet-core sends them (changes.rs line: each
    // circle's places since the caller's picture); its trail and files all it touched.)
    const since = (pr, prev) => { pr.places = pr.places.filter(x => x[2] > prev); return pr; };
    const looks = k => {
      const at = T0 + k * EVERY, prev = T0 + (k - 1) * EVERY, procs = [];
      for (let c = 0; c < CAP; c++) {
        const end = c === 0 ? KE : null;
        procs.push(since(procOf(`k-${c}@1`, 100 + c, "cargo", null, T0 - 50_000, end, [...Array(k + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 20]).filter(x => end === null || x[2] <= end), at), prev));
      }
      if (k >= 5) procs.push(since(procOf(LD, 900, "ld", null, LS, LE, [["obj/a.o", "read", LS + 10], ["obj/b.o", "read", LS + 20], ["bin/app", "write", LW]].filter(x => x[2] <= at), at), prev));
      return picOf(5000 + k, at, procs);
    };
    const shiftTo = (q, d) => {
      q = JSON.parse(JSON.stringify(q)); q.at += d;
      for (const e of q.files) { e.last += d; for (const x of e.who) x[3] += d; }
      for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] += d; for (const x of pr.trail) x[1] += d; for (const x of pr.places) x[2] += d; for (const x of pr.files) x[2] += d; }
      return q;
    };
    const w = await layoutOn(), m = w.monitor(), base = H().clock + 100, rel = t => ((t ?? H().clock) - base) / 1000;
    const seenT = new Map(), byProc = new Map(), seenC = new Set(), made = [], pills = [], took = new Set(), firstDrawn = new Map(), every = [];
    const ft = m.flowTailsNow.bind(m);
    m.flowTailsNow = cx => {
      const el = ft(cx), F = m.flow;
      if (!F) return el;
      took.add(Number(F.pic?.seq));
      if (!firstDrawn.has(Number(m.pic?.seq))) firstDrawn.set(Number(m.pic?.seq), { now: F.now, t: rel() });
      const second = firstDrawn.get(5001)?.now ?? null;
      // (Each process's touches as the pictures brought them: a picture's places are only those since the one before.)
      for (const pr of m.pic?.procs ?? []) for (const [p, , t] of pr.places ?? []) { const k = `${p}\u0000${t}`; if (!seenT.has(k)) { seenT.set(k, F.now); let l = byProc.get(pr.id); if (!l) byProc.set(pr.id, l = []); l.push([p, t]); } }
      if ((F.capped ?? 0) > 0) pills.push({ t: rel(), n: F.capped, placed: (F.cables ?? []).length });
      // ((FIX-2Cv6, item 4) Every draw: the +N and whether ld's cable is placed.)
      every.push({ t: rel(), n: F.capped > 0 ? F.capped : 0, ld: F.byId?.has(LD) === true, placed: (F.cables ?? []).length });
      for (const c of F.cables ?? []) {
        const k = `${c.id}|${c.born}`;
        if (seenC.has(k)) continue;
        seenC.add(k);
        if (second === null || c.born < second) continue;
        const land = c.born + FLm.GROW_MS, touches = (byProc.get(c.id) ?? []).map(([p, t]) => {
          const rk = FLm.rowFor(m.L, p)?.key ?? null, lit = rk !== null && F.touchLit(rk, c.id, t, F.now);
          return { p, t, lit, waits: !lit && rk !== null && Math.max(-Infinity, ...(F.partsOf(rk, c.id, F.now) ?? []).map(x => x.at)) >= land - 1 };
        });
        made.push({ id: c.id, t: rel(c.born), touches });
      }
      return el;
    };
    let next = 0;
    while (rel() <= (LWk + 15) / 10) {
      while (next * EVERY / 1000 <= rel() && next <= LWk + 12) { w.core.push(shiftTo(looks(next), base - T0)); next++; }
      await w.frame(16);
    }
    noErrors(w);
    const say = x => `${x.id.split("@")[0]}'s cable born at ${x.t.toFixed(2)} s, its touches ${x.touches.map(y => `${y.p} ${y.lit ? "lit" : y.waits ? "waiting for it" : "lighting from `/`"}`).join(", ")}`;
    const late = made.filter(x => x.touches.length && x.touches.every(y => y.lit)), bare = made.filter(x => !x.touches.some(y => y.waits)), free = pills.filter(d => d.placed < CAP);
    const ld = made.filter(x => x.id === LD);
    const lost = [...Array(LWk + 13).keys()].filter(k => !took.has(5000 + k));
    assert.deepEqual(lost, [], `(empty) (every picture taken, so no touch is lost between two asks: ${lost.length} not)`);
    // (The cargos take all 64 places, so whatever the +N counts is ld: from the wiring that saw its reads (picture 5's) to
    // the next, which comes no later than picture 6's take; its write comes with a place free.) ((FIX-2Cv6, item 4; the lead's
    // call) And on, its reads' rows lit with no cable drawn and living (Row life 10 s) all through: +1 at every draw from
    // picture 5's take until its write's cable is placed, a place free or not, and none after. 55344d63 let it go at the next
    // wiring, its two rows lit 1.5 s on with neither a cable nor a +N.) ((FIX-2Cv7, item 1; the lead's call) Till its rest
    // plus GONE_MS at most (BOUND: its cable's end with no cap, 3.79 s), a frame's slack there: with the write at 4.67 s,
    // none from then till its cable. 9eed961d counted it on to its write.)
    const p5 = firstDrawn.get(5005)?.t ?? Infinity, p6 = firstDrawn.get(5006)?.t ?? Infinity, BOUND = (LS + 20 + 3000 + FLm.GONE_MS - T0) / 1000;
    const ldAt = every.find(d => d.ld)?.t ?? Infinity, odd = every.filter(d => d.t > p5 + 0.02 && d.n !== (d.t >= ldAt || d.t > BOUND ? 0 : 1) && !(Math.abs(d.t - BOUND) <= 0.017));
    seen.push({ LW: rel(LW + base - T0), KE: rel(KE + base - T0), made: made.length, held: pills.some(d => d.t >= p5 && d.t <= p6 && d.n >= 1), ld: ld.map(x => x.t.toFixed(2)), late: late.map(say), bare: bare.map(say),
      free: free.length, odd: odd.slice(0, 3).map(d => `+${d.n} with ${d.placed} cables${d.t >= ldAt ? `, ld's drawn from ${ldAt.toFixed(2)} s` : ", ld's never drawn yet"}${d.t > BOUND ? `, past its rest plus GONE_MS (${BOUND.toFixed(2)} s)` : ""} at ${d.t.toFixed(2)} s`) });
  }
  for (const x of seen) console.log(`(empty) a place freed at ${x.KE.toFixed(2)} s, the write at ${x.LW.toFixed(2)} s: ${x.made} cables new after the first picture's; ld's born at ${x.ld.join(", ") || "none"}; ${x.free} draws with the +N and a place free`);
  assert(seen.every(x => x.ld.length >= 1 && x.held), `(empty) (the cap held ld back at its reads and ld got a cable in each scene: ${seen.map(x => `${x.held ? "held" : "not held"}, ${x.ld.length} cables`).join("; ")})`);
  const bad = [...seen.flatMap(x => x.late.slice(0, 2).map(y => `drawn after all its touches lit: ${y}`)), ...seen.flatMap(x => x.bare.slice(0, 2).map(y => `carrying no touch: ${y}`)),
    ...seen.flatMap(x => x.odd.map(y => `the +N not ld's alone while it has no cable and would have one with no cap (and none after): ${y}`))];
  assert.deepEqual(bad, [], `(empty) no cable drawn whose touches all lit before it, every cable carrying a touch (one waiting for it to land), the +N counting ld, held back with its rows lit and no cable drawn, from the wiring that saw its reads until its write's cable or its rest plus GONE_MS, and nothing else`);
  pass(`(empty) a running ld held back at its reads, a place freed and its write at ${seen.map(x => `${x.KE.toFixed(2)} and ${x.LW.toFixed(2)} s`).join(", ")}: its cable only with the write, which waits for it; no cable after all its touches lit, every cable carrying a touch; the +N counting ld from the wiring that saw its reads until its write's cable or its rest plus GONE_MS, a place free or not`);
  // ((FIX-2Cv4, item 6; REV-FIX-2Cv2's Nit: its RV2-1 and RV2-2 survived every suite) Pointing at, picking and narrowing to a
  // held-back running process, and the turn that brings one back, by the lead's accepted rule (no cable and no +N until its
  // next touch: a cable then would carry touches already lit; its row's words and lit rows stay; (FIX-2Cv6, item 4) the +N
  // counting it while those rows live, in the view narrowed to it too). The review's rv2-pick: 64
  // cargos touching every picture fill the cap; aln starts at 0.47 s and reads obj/a.o and obj/b.o (held back: they ripple
  // from `/` with no cable and light), runs on, and writes bin/app at 4.67 s; each picture's places are those since the one
  // before, its files every touch so far, as comet-core sends them. At 1.3 s, its reads lit: (point) the pointer on its
  // process Inspector row, (pick) a pick of its circle, (narrow) a search for "aln"; (turn) a search for "cargo" at 0.9 s,
  // five cargos ending at 1.45 s meanwhile, cleared at 2.0 s: aln fresh at the turn back, places free. Every Tails draw from
  // then: no cable for aln before its write, its row's words on the hint line while it's pointed at, +1 in the view narrowed
  // to it ((FIX-2Cv6, item 4) none before); with its write a cable that carries it (bin/app not lit before the cable lands). (659cc6c0: a cable
  // grew 1.31-1.92 s at the point, pick or narrowing and carried nothing.))
  {
    const LN = "aln-1@1", LS = T0 + 5 * EVERY - 30, LW = T0 + 47 * EVERY - 30, LE = LW + 20, seen2 = [];
    const since2 = (pr, prev) => { pr._all = pr.places.slice(); pr.places = pr.places.filter(x => x[2] > prev); return pr; };
    const picAll = (seq, at, procs) => {
      const touched = new Map();
      for (const pr of procs) { for (const [p, did, t] of pr._all ?? pr.places) { let L = touched.get(p); if (!L) touched.set(p, L = []); L.push([pr.id, did, 1, t]); } delete pr._all; }
      const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3) }; });
      return { comet: 1, kind: "picture", seq, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 }, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
    };
    // (GONE: how many cargos end at 1.45 s, while the view is narrowed in (turn), so the turn back finds places free.)
    const looks2 = (k, gone = 0) => {
      const at = T0 + k * EVERY, prev = T0 + (k - 1) * EVERY, procs = [], CE = T0 + 15 * EVERY - 50;
      for (let c = 0; c < CAP; c++) { const end = c < gone ? CE : null; procs.push(since2(procOf(`k-${c}@1`, 100 + c, "cargo", null, T0 - 50_000, end, [...Array(k + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 20]).filter(x => end === null || x[2] <= end), at), prev)); }
      if (k >= 5) { const l = since2(procOf(LN, 900, "aln", null, T0 - 60_000, LE, [["obj/a.o", "read", LS + 10], ["obj/b.o", "read", LS + 20], ["bin/app", "write", LW]].filter(x => x[2] <= at), at), prev); l.argv = ["aln"]; l.argc = 1; procs.push(l); }
      return picAll(7000 + k, at, procs);
    };
    const shift2 = (q, d) => {
      q = JSON.parse(JSON.stringify(q)); q.at += d;
      for (const e of q.files) { e.last += d; for (const x of e.who) x[3] += d; }
      for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] += d; for (const x of pr.trail) x[1] += d; for (const x of pr.places) x[2] += d; for (const x of pr.files) x[2] += d; }
      return q;
    };
    for (const how of ["point", "pick", "narrow", "turn"]) {
      const w = await layoutOn(), m = w.monitor(), base = H().clock + 100, rel = t => ((t ?? H().clock) - base) / 1000, wrote = (LW - T0) / 1000, ACT = how === "turn" ? 0.9 : 1.3;
      const rec = [], ft = m.flowTailsNow.bind(m);
      let acted = null, cleared = null, rowWords = null, heldAt = null, turnAt = null, hooked = null;
      m.flowTailsNow = cx => {
        const F0 = m.flow;
        if (F0 && hooked !== F0) {
          hooked = F0;
          const tk = F0.take.bind(F0);
          F0.take = (L, pic, now, o) => {
            const r = tk(L, pic, now, o), lp = (pic?.procs ?? []).find(p => p.id === LN);
            if (lp && lp.places?.length && heldAt === null) heldAt = { capped: F0.capped, cable: F0.byId.has(LN) };
            if (cleared !== null && turnAt === null && F0.turn?.fresh?.has(LN)) turnAt = rel(now);
            return r;
          };
        }
        const el = ft(cx), F = m.flow;
        if (F && acted !== null) {
          const c = (F.cables ?? []).find(x => x.id === LN), kb = FLm.rowFor(m.L, "bin/app")?.key ?? null;
          rec.push({ t: rel(), cable: c ? `born at ${rel(c.born).toFixed(2)} s, ${c.grown ? "grown" : "growing"}` : null, capped: F.capped ?? 0, ht: text(w.byId("hint-text")),
            early: Boolean(c) && kb !== null && F.now < c.born + FLm.GROW_MS - 1 && F.touchLit(kb, LN, LW + base - T0, F.now) });
        }
        return el;
      };
      let next = 0;
      while (rel() <= wrote + 1.1) {
        while (next * EVERY / 1000 <= rel() && next <= 58) { w.core.push(shift2(looks2(next, how === "turn" ? 5 : 0), base - T0)); next++; }
        if (acted === null && rel() >= ACT) {
          acted = rel();
          if (how === "point") { const r = w.byId(`insp-proc:${LN}`); rowWords = r ? text(r) : null; if (r) { await w.hover(`insp-proc:${LN}`); await w.frame((mod.point?.POINT_DWELL_MS ?? 80) + 20); } }
          else if (how === "pick") S.call(w.root, "event", cx => m.select(`circle:${LN}`, cx));
          else S.call(w.root, "event", cx => { const F = m.filters; F.focus(cx); F.setText(how === "narrow" ? "aln" : "cargo", cx); F.typeKey({ key: "escape" }, cx); });
        }
        if (how === "turn" && acted !== null && cleared === null && rel() >= 2.0) { cleared = rel(); S.call(w.root, "event", cx => { const F = m.filters; F.focus(cx); F.setText("", cx); F.typeKey({ key: "escape" }, cx); }); }
        await w.frame(16);
      }
      noErrors(w);
      assert(heldAt?.capped >= 1 && heldAt.cable === false && rec.length >= 100 && (how !== "point" || rowWords !== null) && (how !== "pick" || m.sel === `circle:${LN}`) && (how !== "turn" || turnAt !== null),
        `(empty, ${how}) (the scene: aln held back at its reads ${JSON.stringify(heldAt)}; ${rec.length} Tails draws from ${acted?.toFixed(2)} s${how === "point" ? `; its Inspector row ${rowWords === null ? "not drawn" : "drawn"}` : ""}${how === "turn" ? `; the turn back with aln fresh at ${turnAt?.toFixed(2)} s` : ""})`);
      const before = rec.filter(r => r.t < wrote + 0.02), after = rec.filter(r => r.t >= wrote + 0.02), off = [];
      for (const r of before) if (r.cable) off.push(`a cable for aln at ${r.t.toFixed(2)} s with no touch since its hold-back (${r.cable})`);
      if (how === "point") for (const r of before) if (r.t > acted + 0.2 && !r.ht.startsWith("aln")) off.push(`its row's words not on the hint line at ${r.t.toFixed(2)} s (${JSON.stringify(r.ht.slice(0, 40))})`);
      // ((FIX-2Cv6, item 4; the lead's call) The view narrowed to it counts it while its reads' rows, lit with no cable drawn,
      // live: +1 till its write's cable, nothing else (before, no +N there: counted only from a wiring that saw a new touch).)
      // ((FIX-2Cv7, item 1; the lead's call) Till its rest plus GONE_MS at most (BOUND2, 3.79 s; a frame's slack there), its
      // write at 4.67 s: none in between.)
      const BOUND2 = (LS + 20 + 3000 + FLm.GONE_MS - T0) / 1000;
      if (how === "narrow") for (const r of before) if (r.t > acted + 0.1 && r.capped !== (r.cable || r.t > BOUND2 ? 0 : 1) && !(Math.abs(r.t - BOUND2) <= 0.017)) off.push(`+${r.capped} in the view narrowed to aln at ${r.t.toFixed(2)} s, aln ${r.cable ? "drawn" : r.t > BOUND2 ? `with no cable, past its rest plus GONE_MS (${BOUND2.toFixed(2)} s)` : "with no cable, its rows lit"}`);
      if (!after.some(r => r.cable)) off.push(`no cable for its write by ${(wrote + 1.1).toFixed(2)} s`);
      for (const r of rec) if (r.early) off.push(`bin/app lit before aln's cable landed at ${r.t.toFixed(2)} s`);
      seen2.push({ how, off: [...new Set(off)], first: after.find(r => r.cable)?.t ?? null });
    }
    for (const x of seen2) console.log(`(empty, ${x.how}) ${x.off.length ? `off: ${x.off.slice(0, 2).join("; ")} (${x.off.length})` : `no cable before its write; its write's cable drawn at ${x.first.toFixed(2)} s`}`);
    assert.deepEqual(seen2.filter(x => x.off.length).map(x => `${x.how}: ${x.off.slice(0, 3).join("; ")} (${x.off.length} off)`), [], `(empty) pointing at, picking or narrowing to a held-back running process, or a turn bringing it back, grows it no cable until its next touch (none carrying touches already lit), +1 for it in the view narrowed to it while its rows lit with no cable live; its write's cable carries the write`);
    pass(`(empty) aln held back at its reads: pointed at, picked, narrowed to (+1 there, its rows lit with no cable) or brought back by a turn with places free, no cable until its write; its write's cable carries it (${seen2.map(x => `${x.how} ${x.first.toFixed(2)} s`).join(", ")})`);
  }
}

// ---- capwords: the +N pill's words name what sets the cap (REV-FIX-2Cv's issue 8) ----
// (The cable cap follows the Safety limit's setting (main.js flowTake: comet.safety, on unless false), not its step, so the
// pill shows after the hint line's "Safety limit off: …" too. polish2c cap's storm (kiro and 100 runs of rustc touching,
// the setting on) in a docked pane at 540, 565 and 754 px and in comet's own layout at 2016 px: the limit stepped on and
// back to off (its off note said), then a second picture whose runs touch again, and the pointer on the pill. Judged by
// the drawn text: the pill's words whole on the hint line, beginning with the pill's own count, and naming the setting by
// its path as the settings window draws it (its heading, the section and the row: Settings › Map › Safety limit), with
// the setting on. (659cc6c0: "(64 at most while the Safety limit is on)" after "Safety limit off", the words 143
// characters, cut at 565 px after "their cables aren't d…".)) ((FIX-2Cv5, item 2; the lead's call, Dec 17 23:58) And at
// 900 px, and words that give the cap's most ("at most N", "N at most") name the firm ones it never holds back (an alert's,
// the picked, the pointed at), as Settings' words do: the pill's words give no most, so they say nothing untrue of those.)
if (on("capwords")) {
  const RIFT = riftSpace().id, FOLDER = riftSpace().folder, T0 = 1_800_000_000_000, W = main.SAFE_WORDS, NOTE_MS = main.NOTE_MS;
  let pn = 0;
  const proc = (id, name, A, o = {}) => ({ id, pid: o.pid ?? 100 + (++pn), name, argv: [name], argc: 1, terminal: "w1:p1", tab: 1, agent: "kiro", parent: o.parent ?? null, running: true,
    started: o.started ?? T0, ended: null, count: 1, at: o.path, trail: [[o.path, A]], files: [[o.path, 1, A]], places: [[o.path, "read", A]], skipped: 0, read: 1, written: 0, read_out: 0,
    written_out: 0, last30: Z30(), outside: false });
  const entry = (path, by, t) => ({ path, did: "read", last: t, score: 1, who: [[by, "read", 1, t]] });
  // (The storm as picture SEQ at A: kiro and 100 runs, each touching just before it.)
  const storm = (seq, A) => {
    const kiro = proc("1@1/kiro", "kiro", A - 500, { path: "src/k.rs", started: T0 - 10_000 });
    const runs = Array.from({ length: 100 }, (_, i) => proc(`1@1/kiro/cargo/rustc@${2000 + i}@${T0 + i}`, "rustc", A - 100 + i, { pid: 2000 + i, parent: kiro.id, started: T0 + i, path: `src/r${i}.rs` }));
    return { comet: 1, kind: "picture", seq, at: A, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [kiro, ...runs], files: [entry("src/k.rs", kiro.id, A - 500), ...runs.map(r => entry(r.at, r.id, r.trail[0][1]))],
      outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0, show: { library: false, devices: false, busy: false, backups: false, repeats: true, shells: false, wrappers: false, others: false } };
  };
  const pane = size => ({ props: { dock: "tokR" }, size, panes: [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }],
    shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const views = [["a 540 px pane", pane([540, 800])], ["a 565 px pane (his Mac)", pane([565, 800])], ["a 754 px pane (his PC)", pane([754, 800])], ["a 900 px pane", pane([900, 800])], ["comet's own layout", { size: [2016, 1085] }]];
  const seen = [];
  let path = null;
  for (const [name, o] of views) {
    const w = await world({ pics: [storm(1, T0 + 900)], history: "off", ...o, shared: { "comet.safety": true, ...(o.shared ?? {}) } }), m = w.monitor();
    await w.frame(); await w.frame(700); await w.frame();
    // (The limit stepped on and back to off: its off note on the line.)
    S.call(w.root, "event", cx => m.safeStep(1, cx)); await w.frame(0);
    S.call(w.root, "event", cx => m.safeStep(0, cx)); await w.frame(0);
    assert(m.note?.text === W[0] && text(w.byId("comet-hint")).includes(W[0].slice(0, 20)), `(capwords) (${name}: the step back to off said: ${JSON.stringify(text(w.byId("comet-hint")).slice(0, 80))})`);
    // (A second picture whose runs touch again, within the note's 6 s, and the pointer on the pill.)
    w.core.push(storm(2, m.now()));
    for (let i = 0; i < 40 && m.pic?.seq !== 2; i++) await w.frame(16);
    await w.frame(); await w.frame();
    const n = m.flow?.capped ?? 0, pill = w.byId("flow-capped");
    assert(n >= 30 && pill && text(pill) === `+${n}` && Date.now() < m.note.until, `(capwords) (${name}: the pill +${n} drawn (${pill ? text(pill) : "none"}) while the off note stands)`);
    await w.point("flow-capped"); await w.frame();
    const said = m.hintOf?.({ id: "flow-capped", kind: "flow-capped" })?.text ?? "", drawn = text(w.byId("hint-text"));
    // (And with a count of 1 to 9,999 (its words as the hint says them for that count): whole on this hint line by comet's
    // own measure (draw.js hintWhole at the line's width: they take the whole line beside any step's words).)
    const D = await import(modFile("draw")), wide = [];
    for (const k of [1, 99, 999, 9999]) {
      const was = m.flow.capped;
      m.flow.capped = k;
      const t = m.hintOf?.({ id: "flow-capped", kind: "flow-capped" })?.text ?? "";
      m.flow.capped = was;
      if (!D.hintWhole({ text: t, click: null }, m.winW, m.form === "pane", m.treeOn())) wide.push(`+${k}: ${JSON.stringify(t)} (${[...t].length})`);
    }
    seen.push({ name, n, said, drawn, winW: m.winW, wide });
    noErrors(w);
    // (The setting's path as the settings window draws it, from comet's own layout's "…" › Settings.)
    if (o.props === undefined) {
      await w.click(await w.viaMore("top-gear"));
      const spec = w.h.overlays.at(-1), win = S.open(mod.main.default, spec.props);
      w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
      let t = null;
      const draw = async () => { await S.settle(); S.draw(win); t = S.tree(win); };
      const sid = id => t.all.find(n => S.idOf(n) === id);
      await draw(); await draw();
      w.bubble(sid("settings-section-map"), "on_click", { click_count: 1, modifiers: {} }, t); await draw(); await draw(); await w.frame(); await draw();
      const nav = sid("settings-sections"), head = nav ? text(nav).split(/\b/)[0] : "", sec = text(sid("settings-section-map")), row = text(sid("settings-row-safety"));
      assert(text(nav).startsWith("Settings") && sec === "Map" && row.startsWith("Safety limit") && w.h.shared.get("comet.safety") === true, `(capwords) (the settings window: its heading ${JSON.stringify(head)}, the section ${JSON.stringify(sec)}, the row ${JSON.stringify(row.slice(0, 30))}, the setting ${w.h.shared.get("comet.safety")})`);
      path = `Settings \u203a ${sec} \u203a ${row.slice(0, "Safety limit".length)}`;
    }
  }
  const off = [];
  for (const x of seen) {
    if (x.drawn !== x.said) off.push(`${x.name}: drawn ${JSON.stringify(x.drawn.slice(0, 70))}${x.drawn.length > 70 ? "…" : ""} (${[...x.drawn].length} of its ${[...x.said].length} characters)`);
    if (!x.said.startsWith(`${x.n} `)) off.push(`${x.name}: the words don't begin with the pill's count ${x.n} (${JSON.stringify(x.said.slice(0, 30))})`);
    if (!x.said.includes(path)) off.push(`${x.name}: the words don't name the setting that sets the cap, ${path} (${JSON.stringify(x.said)})`);
    for (const y of x.wide) off.push(`${x.name}: too long for its hint line with ${y}`);
    const most = x.said.match(/at most \d+|\d+ at most/);
    if (most && !(/\balert/.test(x.said) && /\bpick/.test(x.said) && /\bpoint/.test(x.said))) off.push(`${x.name}: "${most[0]}" leaves out the firm ones the cap keeps past it (an alert's, the picked, the pointed at) (${JSON.stringify(x.said)})`);
  }
  console.log(`(capwords) ${seen.map(x => `${x.name}: +${x.n} "${x.said}" (${[...x.said].length} characters), drawn ${x.drawn === x.said ? "whole" : `as ${[...x.drawn].length}`}`).join("; ")}`);
  assert.deepEqual(off, [], `(capwords) after "Safety limit off", the pointer on the +N pill: its words whole at every width, beginning with its count and naming what sets the cap, ${path}, as the settings window draws it`);
  pass(`(capwords) after "Safety limit off", the +N pill's words "${seen[0].said}" drawn whole at ${seen.map(x => `${x.winW}`).join(", ")} px, naming ${path} as the settings window draws it`);
}

// ---- about: Settings › Map › Safety limit's words say what the code does (FIX-2Cv2's what's left 4) ----
// (Comet's own layout, the setting on and no step on: 70 cargos and a cat whose read of cfg/.env is an alert, the cat's the
// oldest touch, all running: the cap draws 64 cables, the cat's among them, +7 counted. Then its settings window ("…" › Settings, the Map
// section): the Safety limit row's words as drawn, judged against the code's own values: step 1's pace (stage.js
// PACE_SAFE_MS), step 2's rows (main.js SAFE_NEWEST), what steps it in (stage.js SAFE_STAGE_MS, SAFE_SHARE) and the cable
// cap that follows the setting (flow.js CABLES_MOST: on with no step, as just drawn), every number in them one of the
// code's; the row still named Safety limit; and in its row's room: wrapped by comet's own measure (look.js textW) at the
// row's own column in the window at its narrowest (Herdr's dialog, its width's share of his Mac's 1,512 px window), no
// more lines than its words before took there (d4f4b425's, BEFORE). (d4f4b425: "updates the tree at most every 0.2 s",
// no cable cap.)) ((FIX-2Cv5, item 2; the lead's call, Dec 17 23:58) And the cap's most, "at most 64 cables", names in its
// sentence the firm ones the cap never holds back, drawn even past 64 (flow.js wire: an alert's process, the comet picked
// and the one pointed at; capnum draws each). (2e5faef3: "(an alert's always shows)", the picked and pointed-at ones not
// named.))
if (on("about")) {
  const ST = await import(modFile("stage")), LK = await import(modFile("look"));
  const ENV = "cfg/.env", N = 70, MAC_W = 1512;
  const BEFORE = "When comet's own work for a picture takes over about 30 ms, it first updates the tree at most every 0.2 s, then shows each folder's newest rows with +N more; it steps back when the work fits. The hint line says when it's on.";
  const w = await layoutOn(), m = w.monitor(), T0 = H().clock;
  const procs = [procOf("cat-1@1", 900, "cat", null, T0 - 2000, null, [[ENV, "read", T0 - 400]], T0),
    ...Array.from({ length: N }, (_, c) => procOf(`k-${c}@1`, 100 + c, "cargo", null, T0 - 50_000, null, [[`app/c${c}/a.rs`, "read", T0 - 300 + c]], T0))];
  w.core.push(picOf(7001, T0, procs, { sens: new Set([ENV]), alerts: [{ path: ENV, proc: "cat-1@1", at: T0 - 400 }] }));
  // (The +N counts the held-back ones from the wiring that saw their touches to the next: its most over the frames.)
  let most = 0;
  for (let i = 0; i < 20; i++) { await w.frame(50); most = Math.max(most, m.flow?.capped ?? 0); }
  noErrors(w);
  const F = m.flow, live = (F?.cables ?? []).filter(c => c.cut == null);
  const cap = { step: m.safe?.step ?? 0, drawn: live.length, cat: live.some(c => c.id === "cat-1@1"), capped: most };
  assert(cap.step === 0 && cap.drawn === FLm.CABLES_MOST && cap.cat && cap.capped === N + 1 - FLm.CABLES_MOST, `(about) (the setting on, no step: ${cap.drawn} cables drawn of ${N + 1}, the alert's ${cap.cat ? "among them" : "not drawn"}, +${cap.capped}; step ${cap.step})`);
  // (The settings window, its Map section.)
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1), win = S.open(mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  let t = null;
  const draw = async () => { await S.settle(); S.draw(win); t = S.tree(win); };
  const sid = id => t.all.find(n => S.idOf(n) === id);
  await draw(); await draw();
  w.bubble(sid("settings-section-map"), "on_click", { click_count: 1, modifiers: {} }, t); await draw(); await draw(); await w.frame(); await draw();
  const kids = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
  // (A part's width as drawn: its own w or size, else its words (look.js textW at their size) or its parts, with its padding,
  // gap and border.)
  const widthOf = n => {
    const own = opv(n, "w") ?? opv(n, "size");
    if (Number.isFinite(own)) return own;
    const K = kids(n), px = opv(n, "px") ?? 0, b = op(n, "border") ? 2 * (opv(n, "border") ?? 1) : 0;
    if (!K.length) return LK.textW(text(n), opv(n, "text_size") ?? 0) + 2 * px + b;
    return K.reduce((a, k) => a + widthOf(k), 0) + (opv(n, "gap") ?? 0) * (K.length - 1) + 2 * px + b;
  };
  // (The window at its narrowest: Herdr's dialog at its width's share of his Mac's window; each row's words' column there.)
  const D = spec.width <= 1 ? spec.width * MAC_W : spec.width, nav = sid("settings-sections"), page = sid("settings-page");
  const colOf = r => Math.min(D - opv(nav, "w") - 1, opv(page, "max_w")) - 2 * opv(page, "px") - 2 * opv(r, "px") - opv(r, "gap") - widthOf(kids(r)[1]);
  const linesOf = (s, px, size) => { let n = 0, cur = ""; for (const word of s.split(" ")) { const tr = cur ? `${cur} ${word}` : word; if (LK.textW(tr, size) <= px || !cur) cur = tr; else { n++; cur = word; } } return n + (cur ? 1 : 0); };
  const rows = t.all.filter(n => /^settings-row-/.test(S.idOf(n) ?? "")).map(r => {
    const col = kids(r)[0], [title, about] = kids(col);
    return { id: S.idOf(r).slice(13), title: text(title), about: text(about), lines: linesOf(text(about), colOf(r), opv(about, "text_size")), col: colOf(r), size: opv(about, "text_size") };
  });
  const R = rows.find(r => r.id === "safety"), others = rows.filter(r => r !== R), longest = Math.max(...others.map(r => r.lines));
  const room = R ? linesOf(BEFORE, R.col, R.size) : 0;
  assert(R && others.length >= 8, `(about) (Settings › Map drawn with its Safety limit row: ${rows.map(r => r.id).join(", ")})`);
  const words = R.about, off = [];
  if (R.title !== "Safety limit") off.push(`the row is named ${JSON.stringify(R.title)}, not Safety limit`);
  const pace = `${ST.PACE_SAFE_MS / 1000} s`, newest = `newest ${main.SAFE_NEWEST} rows`, cables = `${FLm.CABLES_MOST} cables`, stage = `${ST.SAFE_STAGE_MS} ms`;
  for (const [what, x] of [["step 1's pace (stage.js PACE_SAFE_MS)", pace], ["step 2's rows (main.js SAFE_NEWEST)", newest], ["the cable cap (flow.js CABLES_MOST)", cables], ["what steps it in (stage.js SAFE_STAGE_MS)", stage]]) if (!words.includes(x)) off.push(`no ${x}: ${what}`);
  if (ST.SAFE_SHARE === 0.5 && !/\bhalf\b/.test(words)) off.push("no half: the share of the time that steps it in (stage.js SAFE_SHARE)");
  // (The cap's most and its exception, in one sentence: the firm ones (flow.js wire's firm) named.)
  const atMost = words.match(new RegExp(`at most ${FLm.CABLES_MOST} cables([^.]*)\\.`));
  if (!atMost) off.push(`no "at most ${FLm.CABLES_MOST} cables": the cap's most`);
  else for (const [who, re] of [["an alert's process", /\balert/], ["the comet picked", /\bpick/], ["the one pointed at", /\bpoint/]]) if (!re.test(atMost[1])) off.push(`"${atMost[0]}" leaves out ${who}, whose cable the cap keeps past ${FLm.CABLES_MOST} (flow.js wire)`);
  // (Every number they give, one the code has.)
  const times = new Set([`${ST.SAFE_STAGE_MS} ms`, `${ST.PACE_SAFE_MS / 1000} s`, `${ST.SAFE_WINDOW_MS / 1000} s`, `${main.SAFE_HOLD_MS / 1000} s`]);
  for (const x of words.matchAll(/(\d+(?:\.\d+)?)\s*(ms|s)\b/g)) if (!times.has(`${x[1]} ${x[2]}`)) off.push(`${x[0]}: no time of the code's (${[...times].join(", ")})`);
  for (const x of words.matchAll(/(\d+) cables/g)) if (Number(x[1]) !== FLm.CABLES_MOST) off.push(`${x[0]}: the cap is ${FLm.CABLES_MOST}`);
  for (const x of words.matchAll(/newest (\d+) rows/g)) if (Number(x[1]) !== main.SAFE_NEWEST) off.push(`${x[0]}: step 2 shows ${main.SAFE_NEWEST}`);
  if (R.lines > room) off.push(`${R.lines} lines in the window at its narrowest (${Math.round(D)} px, its words' column ${Math.round(R.col)} px), where its words before took ${room}`);
  if (process.env.FIX2CV_ABOUT_ROWS) for (const r of rows) console.log(`(about) ${r.id}: ${r.lines} lines at ${Math.round(r.col)} px`);
  console.log(`(about) the cap with no step: ${cap.drawn} cables of ${N + 1}, the alert's drawn, +${cap.capped}; the Safety limit's words (${[...words].length} characters, ${R.lines} lines at ${Math.round(D)} px, its words before ${room}, the section's longest ${longest}): ${JSON.stringify(words)}`);
  assert.deepEqual(off, [], `(about) Settings › Map › Safety limit's words say what the code does, in the row's room at the window's narrowest`);
  pass(`(about) Settings › Map › Safety limit's words name ${pace}, the ${newest}, ${stage} or half the time and the ${cables} the setting caps (drawn so with no step on, the alert's kept) with the firm ones past them (${JSON.stringify(atMost?.[0] ?? "")}), every number the code's, in ${R.lines} lines at ${Math.round(D)} px (its words before ${room}), the row still Safety limit`);
}

// ---- answer: words said after a Safety step take the line at once (REV-FIX-2Cv2's Medium) ----
// (A pane docked beside its terminal, tree mode, at 540 and 565 px (about his Mac's), 754 (his PC's) and 900 px. The
// review's rv2-note and rv2-real, judged by the drawn text at every frame, 100 ms apart:
//   N1  the step comes on; 0.5 s on, a double-click on no file (its answer, main.js edit: "A double-click on a file opens
//       it"); the step to 2 at 1.5 s, as a heavy build's steps come;
//   N2  the same with no second step;
//   N3  off screen 28 s, the step on meanwhile, back on screen 2.1 s later (the back-on-screen words said during its hold),
//       the step to 2 0.4 s after that;
//   N4  the step back from 2 to 1; the double-click 0.5 s on; the step back to off at 2 s, as safeLook steps back;
//   R   s2a's heavy build in a 565 px pane (each picture's tree stage measured 35 ms, one every 100 ms): the limit steps in
//       by its own clock, the double-click 0.5 s after step 1.
// Each answer is drawn from its say's own frame (whole beside the step's words where it fits there, else on the whole line
// as it holds it, the Safety words aside) for as long as it stands: a note its 6 s, back-on-screen words their minute; a
// step that comes on or changes where it takes the line beside the new step's words holds it back for its 3 s, then it
// comes back ((FIX-2Cv4, item 4) back-on-screen words; (FIX-2Cv6, item 3; the lead's call) a note too: before, the step
// ended it for good), and the step back to off says its own, ending it. (3b429241: at 540
// and 565 px N1, N4 and R's answers never drawn, N2's from 3.0 s; N3's never at any width: the hold kept them back, and
// the next step ended them. 55344d63: N1's and R's ended at the step to 2 at 540 and 565 px, drawn 0.9 s and 0.8 s.))
if (on("answer")) {
  const W = main.SAFE_WORDS, NOTE_MS = main.NOTE_MS;
  const D = await import(modFile("draw")), LK = await import(modFile("look"));
  const WIDTHS = (process.env.FIX2CV_ANSWER_WIDTHS ?? "540,565,754,900").split(",").map(Number);
  const CASES = (process.env.FIX2CV_ANSWER_CASES ?? "N1,N2,N3,N4,R").split(",");
  const built = n => !n ? "" : typeof n === "string" ? n : (n.kids ?? []).map(built).join("");
  const looks = w => ({ ht: text(w.byId("hint-text")), amber: w.byId("hint-safety") ? text(w.byId("hint-safety")) : null });
  // (WORDS as the line draws them with step S on: whole beside its words where they fit there by hintLine's own room, else
  // on the whole line as it holds them, the Safety words aside.)
  const want = (m, words, s) => {
    const sw = s > 0 ? W[s] : null, SB = m.safeBox(), tree = m.treeOn(), room = sw ? m.winW - (LK.textW(sw, SB.size) + SB.pl + SB.pr) : m.winW;
    const fits = !sw || D.hintWhole({ text: words, click: null }, room, true, tree);
    return { ht: built(D.hintLine({ text: words, click: null }, [], fits ? room : m.winW, true, 0, tree)), amber: fits ? sw : null, fits };
  };
  const step = async (w, m, s) => { S.call(w.root, "event", cx => m.safeStep(s, cx)); await w.frame(0); };
  // (A frame looked at: its time, the step on, the drawn words.)
  const look = (w, m, t0) => ({ ms: H().clock - t0, s: m.safe?.step ?? 0, ...looks(w) });
  // (Frames 100 ms apart for MS, each looked at into REC.)
  const watch = async (w, m, t0, ms, rec) => { const end = H().clock + ms; while (H().clock < end) { rec.push(look(w, m, t0)); await w.frame(100); } };
  // (The judge: the answer WORDS said at SAY (ms from t0) and lasting LAST ms: from its say every frame draws it as want()
  // says, until it ends: its LAST run out, or the step back to off (never drawn again after it). ((FIX-2Cv4, item 4; FIX-2Cv6,
  // item 3; the lead's calls) A step after the say that comes on or changes where it takes the line beside the new step's
  // words holds it back for its 3 s (the step's amber words, none of it), then it's drawn again while it lasts. WAITS false:
  // such a step ends it instead, as 55344d63 did a note (no case asks for that now).)
  const judge = (m, what, words, say, last, rec, waits = false) => {
    const off = [], mark = words.slice(0, 24);
    let end = say + last, why = "its own end", was = rec.find(f => f.ms >= say)?.s ?? 0, drawn = 0, held = null;
    for (const f of rec) {
      if (f.ms < say) { was = f.s; continue; }
      if (f.s !== was && f.ms < end) {
        if (f.s === 0) { end = f.ms; why = "the step back to off"; }
        else if (!want(m, words, f.s).fits) { if (waits) held = { from: f.ms, to: f.ms + 3000, s: f.s }; else { end = f.ms; why = `the step to ${f.s}`; } }
      }
      was = f.s;
      if (held && f.ms >= held.from && f.ms < held.to + 100) {
        if (f.ms < held.to - 100 && (f.amber !== W[held.s] || f.ht.includes(mark))) off.push(`${f.ms} ms: during the hold of the step to ${held.s} from ${held.from} ms, ${f.ht.includes(mark) ? "the words drawn" : `amber ${JSON.stringify(f.amber)}`}`);
        continue;
      }
      if (f.ms < end - 100) {
        const x = want(m, words, f.s);
        if (f.ht !== x.ht || f.amber !== x.amber) off.push(`${f.ms} ms (said at ${say}): not drawn ${x.fits && x.amber ? "whole beside the Safety words" : "on the whole line"} (drawn ${JSON.stringify(f.ht.slice(0, 44))}, amber ${JSON.stringify(f.amber)}, step ${f.s})`);
        else drawn++;
      } else if (f.ms >= end && f.ht.includes(mark) && why !== "its own end") off.push(`${f.ms} ms: drawn again after ${why} ended it at ${end} ms`);
    }
    return { what, off, drawn, end, why };
  };
  const seen = [];
  for (const width of WIDTHS) {
    if (CASES.includes("N1") || CASES.includes("N2")) for (const id of ["N1", "N2"]) {
      if (!CASES.includes(id)) continue;
      const { w, m } = await dockedPane(width);
      for (let i = 0; i < 30; i++) await w.frame(100);
      const t0 = H().clock, rec = [];
      await step(w, m, 1);
      await watch(w, m, t0, 500, rec);
      S.call(w.root, "event", cx => m.edit(cx)); await w.frame(0);
      const note = m.note?.text ?? "", say = H().clock - t0;
      assert(note === "A double-click on a file opens it", `(answer) (${width} px ${id}: the double-click's answer said: ${JSON.stringify(note)})`);
      if (id === "N1") { await watch(w, m, t0, 1000, rec); await step(w, m, 2); await watch(w, m, t0, 6000, rec); }
      else await watch(w, m, t0, 7000, rec);
      noErrors(w);
      seen.push(judge(m, `${width} px ${id}: the double-click's answer 0.5 s after the step on${id === "N1" ? ", the step to 2 1 s later" : ""}`, note, say, NOTE_MS, rec, true));
    }
    if (CASES.includes("N3")) {
      const { w, m } = await dockedPane(width, { off: true });
      for (let i = 0; i < 30; i++) await w.frame(100);
      w.h.spaces = [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
      w.core.timeout();
      await S.advance(28000);
      const t0 = H().clock, rec = [];
      await step(w, m, 1);
      w.h.spaces = [riftSpace()];
      await S.advance(2100);
      await w.frame(0);
      const since = m.since && Date.now() < m.since.until ? m.since.text : "", say = H().clock - t0;
      assert(/^Recording rift again since \d\d:\d\d: comet stopped while this pane was off screen$/.test(since), `(answer) (${width} px N3: back on screen during the step's hold, the since words said: ${JSON.stringify(since)})`);
      await watch(w, m, t0, 400, rec);
      await step(w, m, 2);
      // ((FIX-2Cv4, item 4) The step to 2's hold, then the words back.)
      await watch(w, m, t0, 4500, rec);
      noErrors(w);
      seen.push(judge(m, `${width} px N3: back on screen 2.1 s into the step's hold, the step to 2 0.4 s later`, since, say, main.SINCE_MS, rec, true));
    }
    if (CASES.includes("N4")) {
      const { w, m } = await dockedPane(width);
      await step(w, m, 1); await step(w, m, 2);
      for (let i = 0; i < 40; i++) await w.frame(100);
      const t0 = H().clock, rec = [];
      await step(w, m, 1);
      await watch(w, m, t0, 500, rec);
      S.call(w.root, "event", cx => m.edit(cx)); await w.frame(0);
      const note = m.note?.text ?? "", say = H().clock - t0;
      assert(note === "A double-click on a file opens it", `(answer) (${width} px N4: the double-click's answer said: ${JSON.stringify(note)})`);
      await watch(w, m, t0, 1500, rec);
      await step(w, m, 0);
      await watch(w, m, t0, 7000, rec);
      noErrors(w);
      const r = judge(m, `${width} px N4: the double-click's answer 0.5 s after the step back to 1, the step back to off 1.5 s later`, note, say, NOTE_MS, rec, true);
      // (The step back to off's own words from its frame, as ever.)
      const offAt = rec.find(f => f.s === 0)?.ms ?? null, offNote = rec.filter(f => f.ms >= offAt && f.ms < offAt + NOTE_MS - 200);
      if (offAt === null || offNote.some(f => !f.ht.startsWith(W[0].slice(0, 20)))) r.off.push(`the step back to off's words not drawn from its frame (${JSON.stringify(offNote.find(f => !f.ht.startsWith(W[0].slice(0, 20)))?.ht?.slice(0, 40))})`);
      seen.push(r);
    }
  }
  if (CASES.includes("R")) {
    // (s2a's heavy(): each picture's tree stage measured TREE_MS long, by moving comet's clock on while it runs.)
    const TREE_MS = 35, CLICK_MS = 500, RIFT = riftSpace().id, FOLDER = riftSpace().folder, NV = "2@1/nvim";
    const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
    const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
    const w = await world({ pics: [], history: "off", size: [565, 800], props: { dock: "tokR" }, panes: [TERM, PANE_R],
      shared: { "comet.safety": true, "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    let extra = 0, cur = null, seq = 0;
    Date.now = () => w.h.clock + extra;
    const m = w.monitor(), run = m.stageRun, commit = m.stageCommit, tl = m.treeLay;
    m.stageRun = function (St, name, cx) { cur = name; try { return run.call(this, St, name, cx); } finally { cur = null; } };
    m.stageCommit = function (St, cx) { cur = "commit"; try { return commit.call(this, St, cx); } finally { cur = null; } };
    m.treeLay = function (...a) { if (cur === "tree") extra += TREE_MS; return tl.apply(this, a); };
    const pic = () => {
      const at = Date.now(), touches = Array.from({ length: 12 }, (_, i) => [`src/m${String(i).padStart(2, "0")}.rs`, at - 10 - i]);
      const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: at - 300_000, ended: null,
        count: 1, at: touches[0][0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
        skipped: 0, read: 0, written: 12, read_out: 0, written_out: 0, last30: Z30(), outside: false };
      return { comet: 1, kind: "picture", seq: ++seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
        files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    };
    const rec = [];
    let t0 = null, say = null, note = null;
    for (let i = 0; i < 160; i++) {
      w.core.push(pic());
      await w.frame(100);
      const s = m.safe?.step ?? 0;
      if (s >= 1 && t0 === null) t0 = Date.now();
      if (t0 !== null && say === null && Date.now() - t0 >= CLICK_MS) { S.call(w.root, "event", cx => m.edit(cx)); await w.frame(0); say = Date.now() - t0; note = m.note?.text ?? null; }
      if (t0 !== null) { const L = looks(w); rec.push({ ms: Date.now() - t0, s: m.safe?.step ?? 0, ...L }); }
      if (t0 !== null && Date.now() - t0 > 8000) break;
    }
    noErrors(w);
    const steps = rec.filter((f, i) => i === 0 || f.s !== rec[i - 1].s).map(f => `${f.s} at ${(f.ms / 1000).toFixed(2)} s`);
    assert(t0 !== null && note === "A double-click on a file opens it" && rec.some(f => f.s === 2), `(answer) (R: the limit stepped in by its own clock (${steps.join(", ")}), the double-click's answer said: ${JSON.stringify(note)})`);
    seen.push(judge(m, `565 px R: a heavy build (steps ${steps.join(", ")} from step 1), the double-click's answer ${(say / 1000).toFixed(2)} s after step 1`, note, say, NOTE_MS, rec, true));
  }
  const bad = seen.filter(x => x.off.length || !x.drawn);
  for (const x of seen) console.log(`(answer) ${x.what}: drawn ${x.drawn} frames from its say, ended by ${x.why}${x.off.length ? ` (${x.off.length} frames off)` : ""}`);
  assert.deepEqual(bad.map(x => `${x.what}: ${x.off.slice(0, 2).join("; ") || "never drawn"} (${x.off.length} frames off)`), [], `(answer) each answer said after a step drawn from its say's own frame for as long as it stands, a later step that takes the line from it holding it back for its 3 s, then drawn again, until its end or the step back to off`);
  pass(`(answer) at ${WIDTHS.join(", ")} px a double-click's answer said 0.5 s after a step on or back (N1, N2, N4) and the back-on-screen words said during a hold (N3), and in a heavy build at 565 px (R): each drawn from its say's own frame for as long as it stood, a later step that took the line holding it back for its 3 s, then drawn again`);
}

// ---- uncut: a cut cable never comes back without a touch since its cut (REV-FIX-2Cv2's Medium, older) ----
// (FIX-2Cv3's cv3-uncut scene, the review's rv2-uncut: the Safety setting on, 62 cargos touching every picture and old-1 and
// old-2 (running, touched once at the start: the oldest touches) fill the cap's 64; cargo k-61 ends at picture 14 (its
// cable fades from its end); cat-a's read of cfg/.env (an alert's: firm) at picture 15 takes old-1's place, so the cap cuts
// old-1; no picture after. k-61's fade ends during old-1's, and step's recount (flow.js step: wire) then has a place free.
// (b) old-1 reads again 100 ms into its fade (a touch since its cut), in a picture the cap holds it back at again. Every
// Tails draw judged as fix2cv cut judges: each cut cable, from its first fading draw, never back up without a touch since
// its cut, and drawn no longer than GONE_MS after its cut with none; in (b) its touch since, taken while the cap held it
// back (its ripple from `/` with no cable), brings no cable back either. (3b429241: old-1 0.30 to 1.00 in one frame at
// 1.708 s with no touch, lit to 3.05 s; ececf260 lets it fade, with no recount at a drop.)) ((FIX-2Cv5, item 1) And rustc,
// a newcomer that isn't firm, reading in picture 15 too (and in (b) again in old-1's picture): the cap holds it back there
// (the +N counting it), so step still counts again at k-61's drop, during old-1's fade. With cat-a no longer waiting for the
// place, nothing else is held back then, and with nothing held back step only places the cables.) ((FIX-2Cv7, item 1) And
// (c), (b) with no rustc: nothing else held back, so the +N is 0 when old-1's cut cable's fade ends; its touch since, its
// cable gone, is counted from that drop (flow.js step counts again at a cut cable's drop: CUT), not from the next take, while
// its cable would be drawn with no cap. (9eed961d: +0 from the drop at 1.82 s to the next take, comet's once a second.))
if (on("uncut")) {
  const T0 = 1_800_000_000_000, EVERY = 100, ENV = "cfg/.env", A = 15, END = 14, N = 62, seen = [];
  const shift = (q0, d) => { const q = JSON.parse(JSON.stringify(q0)), mv = x => typeof x === "number" ? x + d : x; q.at = mv(q.at);
    for (const e of q.files) { e.last = mv(e.last); for (const x of e.who) x[3] = mv(x[3]); }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] = mv(pr[k]); for (const x of pr.trail) x[1] = mv(x[1]); for (const x of pr.places) x[2] = mv(x[2]); for (const x of pr.files) x[2] = mv(x[2]); }
    for (const a of q.alerts) a.at = mv(a.at); return q; };
  // (Picture K at T0 + K * EVERY, or at EXTRA with old-1's read of old/o3.o 5 ms before it.)
  const scene = (k, extra = null, rsOn = true) => {
    const at = extra ?? T0 + k * EVERY, procs = [], touched = new Map(), alerts = [];
    const touch = (path, id, did, t) => { let L = touched.get(path); if (!L) touched.set(path, L = []); L.push([id, did, 1, t]); };
    const one = (id, pid, name, started, ended, places) => {
      const pl = places.filter(x => x[2] <= at);
      for (const [p, did, t] of pl) touch(p, id, did, t);
      procs.push({ ...PROC, id, pid, name, argv: [name], argc: 1, parent: null, running: ended === null || ended > at, started, ended: ended !== null && ended <= at ? ended : null, at: pl.at(-1)?.[0] ?? null,
        trail: pl.map(([p, , t]) => [p, t]), places: pl.map(([p, did, t]) => [p, did, t]), files: pl.map(([p, , t]) => [p, 1, t]), read: pl.length, written: 0, last30: Z30() });
    };
    for (let c = 0; c < N; c++) { const end = c === N - 1 ? T0 + END * EVERY - 10 : null; one(`k-${c}@1`, 100 + c, "cargo", T0 - 50_000, end, [...Array(Math.min(k, A) + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 30 + (c % 20)]).filter(x => end === null || x[2] <= end)); }
    one("old-1@1", 801, "ld", T0 - 1000, null, [["old/o1.o", "read", T0 + EVERY - 50], ...(extra !== null ? [["old/o3.o", "read", extra - 5]] : [])]);
    one("old-2@1", 802, "ld", T0 - 1000, null, [["old/o2.o", "read", T0 + 2 * EVERY - 50]]);
    if (k >= A) { const t = T0 + A * EVERY - 20; one("cat-a@1", 915, "cat", t - 10, null, [[ENV, "read", t]]); alerts.push({ path: ENV, proc: "cat-a@1", at: t }); }
    if (k >= A && rsOn) one("rs-1@1", 700, "rustc", T0 + A * EVERY - 60, null, [["app/r/r0.rs", "read", T0 + A * EVERY - 25], ...(extra !== null ? [["app/r/r1.rs", "read", extra - 5]] : [])]);
    const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3), ...(path === ENV ? { sensitive: true } : {}) }; });
    return { comet: 1, kind: "picture", seq: 3000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 }, files, outside: [], procs, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
  };
  const HU = await import(modFile("hues"));
  const walkU = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walkU(k, out); return out; };
  const inColorU = (el, c) => Boolean(el && c) && walkU(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && v.toLowerCase().startsWith(String(c).toLowerCase()))));
  for (const [touchAgain, rsOn] of [[false, true], [true, true], [true, false]]) {
    const w = await layoutOn(), m = w.monitor(), base = H().clock + 100, rel = () => (H().clock - base) / 1000, draws = [], ft = m.flowTailsNow.bind(m), held = [];
    const rowEl = (t, path) => { const k = m.L?.rowOf?.get(path), r = k === undefined ? null : m.L.row?.get(k); return r ? t.all.find(n => S.idOf(n) === r.id) ?? null : null; };
    m.flowTailsNow = cx => { const el = ft(cx), F = m.flow; if (F) draws.push({ t: rel(), now: F.now, capped: F.capped, cables: (F.cables ?? []).map(c => ({ id: c.id, cut: c.cut ?? null, l: F.level(c, F.now), at: c.at })), ripples: (F.ripples ?? []).filter(r => r.by === "old-1@1").map(r => r.start) }); return el; };
    let k = 0, cutAt = null, touched = null;
    while (rel() <= A * EVERY / 1000 + 2.4) {
      while (k <= A && k * EVERY / 1000 <= rel()) { w.core.push(shift(scene(k, null, rsOn), base - T0)); k++; }
      const o1 = m.flow?.cables?.find(c => c.id === "old-1@1");
      if (cutAt === null && o1?.cut != null) cutAt = o1.cut;
      // ((b) old-1's read 100 ms into its fade, in a picture of its own.)
      if (touchAgain && touched === null && cutAt !== null && m.flow.now >= cutAt + 100) { touched = m.flow.now; w.core.push(shift(scene(A + 1, m.flow.now - (base - T0) + 1, rsOn), base - T0)); }
      const t = await w.frame(16);
      // ((FIX-2Cv6, item 4) (b): old-1's and rustc's rows lit with no cable of theirs drawn, and the drawn +N, every frame.)
      if (touchAgain && m.flow) {
        const F = m.flow, col = id => { const pr = (m.pic?.procs ?? []).find(p => p.id === id); return pr ? HU.procColor(pr) : null; }, pe = w.byId("flow-capped", t);
        const o1 = !F.byId?.has("old-1@1") && inColorU(rowEl(t, "old/o3.o"), col("old-1@1")), rs = !F.byId?.has("rs-1@1") && ["app/r/r0.rs", "app/r/r1.rs"].some(p => inColorU(rowEl(t, p), col("rs-1@1")));
        held.push({ t: rel(), o1, rs, n: pe ? Number(String(text(pe)).replace(/[^0-9]/g, "")) || 0 : 0, gone1: cutAt !== null && touched !== null && !F.byId?.has("old-1@1") });
      }
    }
    noErrors(w);
    const GONE = FLm.GONE_MS, cuts = new Map(), off = [], say = x => `old-1 ${x}`;
    for (let i = 0; i < draws.length; i++) for (const c of draws[i].cables) if (c.cut != null) { const key = `${c.id}|${c.cut}`; if (!cuts.has(key)) cuts.set(key, { id: c.id, cut: c.cut, first: i, at0: c.at }); }
    for (const x of cuts.values()) {
      let was = Infinity;
      for (let i = x.first; i < draws.length; i++) {
        const D = draws[i], c = D.cables.find(y => y.id === x.id);
        if (!c) break;
        // (A touch since its cut; in (b) one the cable carries: its ripple not started from `/` before the cable came back.)
        const since = Number.isFinite(c.at) && c.at > x.at0, carried = since && !D.ripples.some(st => st <= D.now);
        if (c.l > was + 0.01 && !(since && (!touchAgain || carried))) off.push(`${x.id.split("@")[0]} back up ${was.toFixed(2)} -> ${c.l.toFixed(2)} at ${D.t.toFixed(3)} s, ${since ? "its touch since its cut rippling from `/` with no cable" : "no touch since its cut"}`);
        if (D.now >= x.cut + GONE + 16 && c.l > 0.05 && !(since && (!touchAgain || carried))) off.push(`${x.id.split("@")[0]} still drawn at ${c.l.toFixed(2)} ${Math.round(D.now - x.cut)} ms after its cut, ${since ? "its touch since rippling with no cable" : "no touch since"}`);
        was = c.l;
      }
    }
    const old1 = [...cuts.values()].filter(x => x.id === "old-1@1"), o1Lit = draws.filter(D => D.cables.some(c => c.id === "old-1@1" && c.cut == null && c.l > 0.5 && D.t > (old1[0]?.cut - base) / 1000 + 0.05));
    assert(old1.length >= 1 && draws.length >= 150 && (!touchAgain || touched !== null), `(uncut) (${!touchAgain ? "(a)" : rsOn ? "(b)" : "(c)"} the scene: ${draws.length} draws, old-1 cut ${old1.length} times${touchAgain ? `, its touch since ${touched === null ? "not made" : "made"}` : ""})`);
    // ((FIX-2Cv6, item 4; the lead's call) (b): old-1's touch since its cut, the cap holding it back while the cut cable fades,
    // lights old/o3.o with no cable to carry it; once that cable has gone the +N counts old-1 while the row lives, with rustc
    // while its rows, lit with no cable, live: every row lit with no cable drawn has its process counted (a frame's slack).)
    for (let i = 1; i < held.length; i++) { const h = held[i], need = Number(h.o1) + Number(h.rs); if (h.n < need && held[i - 1].n < Number(held[i - 1].o1) + Number(held[i - 1].rs)) off.push(`+${h.n} at ${h.t.toFixed(3)} s with ${[h.o1 ? "old-1's old/o3.o" : null, h.rs ? "rustc's rows" : null].filter(Boolean).join(" and ")} lit and no cable of theirs drawn`); }
    if (touchAgain && !held.some(h => h.o1)) off.push("old-1's old/o3.o never drawn lit with its cable gone (the scene)");
    // ((FIX-2Cv7, item 1) (c) Nothing else held back: old-1, its touch since its cut not carried and its cable gone, counted
    // from the frame after its cut cable's drop (its cable would still be drawn with no cap till its rest), not from the next
    // take; its row lights later, its ripple from `/`.)
    if (touchAgain && !rsOn) for (let i = 1; i < held.length; i++) if (held[i].gone1 && held[i - 1].gone1 && held[i].n < 1) off.push(`+${held[i].n} at ${held[i].t.toFixed(3)} s, old-1's cut cable gone with its touch since uncarried${held[i].o1 ? ", its row lit" : ""}`);
    if (touchAgain && !rsOn && !held.some(h => h.gone1)) off.push("old-1's cut cable never gone (the scene)");
    seen.push({ what: !touchAgain ? "(a) no touch since its cut" : rsOn ? "(b) old-1 reading again 100 ms into its fade, held back at that take" : "(c) as (b) with no rustc, nothing else held back", off: [...new Set(off)], lit: o1Lit.length, cuts: cuts.size });
  }
  for (const x of seen) console.log(`(uncut) ${x.what}: ${x.cuts} cut cables; old-1 drawn whole again after its cut in ${x.lit} draws${x.off.length ? `; off: ${x.off.slice(0, 2).join("; ")}` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.what}: ${x.off.slice(0, 3).join("; ")}`), [], `(uncut) a cut cable, a recount giving it a place mid-fade, never back up without a touch since its cut that it carries, gone by its fade's end`);
  pass(`(uncut) the cap full, cat-a's alert cutting old-1 and a place freed mid-fade (k-61's fade ending): old-1 never back up with no touch since, nor for a touch the cap held back, its fade run out by ${FLm.GONE_MS} ms after its cut; in (b) its touch since, lit with no cable, and rustc's rows counted in the +N while they live; in (c), nothing else held back, old-1 counted from its cut cable's drop`);
}

// ---- lag: a step's 3 s counted from the first frame its words are drawn (REV-FIX-2Cv2's Low) ----
// (The review's H1: a pane docked beside its terminal, tree mode, at 540, 565, 754 and 900 px; comet-core slow (main.js
// fail: the lag words standing, its next ask waiting 20 s), the pointer on src/f3.rs's row (its words too long for the room
// beside step 1's) as step 1 comes on; the pointer leaves 4 s later. And at 565 px the pointer resting on the row past
// HINT_REST_MS instead (the bar back to its idle words then, main.js hintWatch). By the drawn text at every frame, 100 ms
// apart: his pointing keeps the line while it lasts (no amber words); from the frame it ends, step 1's amber words for
// 3 s (the lead's figure) and no lag words; then the lag words, still true, on the whole line again. (3b429241: the hold
// counted from the step ran out under his pointing, and the lag took the line: the amber words never drawn, 16 s on.))
if (on("lag")) {
  const W = main.SAFE_WORDS, HOLD = 3000, REST = main.HINT_REST_MS;
  const D = await import(modFile("draw"));
  const WIDTHS = (process.env.FIX2CV_LAG_WIDTHS ?? "540,565,754,900").split(",").map(Number);
  const built = n => !n ? "" : typeof n === "string" ? n : (n.kids ?? []).map(built).join("");
  const looks = w => ({ ht: text(w.byId("hint-text")), amber: w.byId("hint-safety") ? text(w.byId("hint-safety")) : null });
  const whole = (m, words) => built(D.hintLine({ text: words, click: null }, [], m.winW, true, 0, m.treeOn()));
  const seen = [];
  for (const [width, rest] of [...WIDTHS.map(x => [x, false]), [565, true]]) {
    const what = `${width} px, the lag standing, the pointer on src/f3.rs's row as step 1 comes on, ${rest ? `resting there past ${REST} ms` : "leaving 4 s later"}`, off = [];
    const { w, m } = await dockedPane(width);
    for (let i = 0; i < 30; i++) await w.frame(100);
    // (The ask waiting answered first, so the next one waits its 20 s: the lag stands through the case.)
    w.core.timeout(); for (let i = 0; i < 3; i++) await w.frame(100);
    S.call(w.root, "event", cx => m.fail({ code: "timeout", secs: 5 }, cx)); await w.frame(0);
    const lag = m.lag ?? "";
    assert(lag.startsWith("comet-core took longer"), `(lag) (${what}: the lag words: ${JSON.stringify(lag)})`);
    const rb = m.rowBox?.("src/f3.rs");
    assert(rb, `(lag) (${what}: src/f3.rs's row drawn)`);
    await w.pointAt({ x: rb.x + 40, y: rb.y + rb.h / 2 }); await w.frame(100);
    const L0 = looks(w), words = m.H?.text ?? "";
    assert(words.endsWith("src/f3.rs") && L0.ht && L0.amber === null, `(lag) (${what}: the row's words on the line before the step: ${JSON.stringify(L0)})`);
    const t0 = H().clock, rec = [];
    S.call(w.root, "event", cx => m.safeStep(1, cx)); await w.frame(0);
    let left = null;
    while (H().clock - t0 <= (rest ? REST + 1000 : 4000) + HOLD + 2500) {
      const ms = H().clock - t0;
      if (!rest && left === null && ms >= 4000) { await w.leaveCanvas(); left = H().clock - t0; continue; }
      if (rest && left === null && !m.H) left = ms;
      rec.push({ ms, s: m.safe?.step ?? 0, lag: m.lag ?? null, ...looks(w) });
      await w.frame(100);
    }
    noErrors(w);
    // (His pointing: the row's words on the line, no amber words, until it ends.)
    const end = left ?? Infinity, first = rec.find(f => f.amber !== null)?.ms ?? null;
    for (const f of rec) {
      if (f.s !== 1) { off.push(`${f.ms} ms: step ${f.s}, not 1 (the scene)`); break; }
      if (f.ms < end) { if (f.ht !== L0.ht || f.amber !== null) off.push(`${f.ms} ms: his pointing not on the line (drawn ${JSON.stringify(f.ht.slice(0, 40))}, amber ${JSON.stringify(f.amber)})`); continue; }
      if (first === null || first > end + 100) { off.push(`${f.ms} ms: step 1's amber words not drawn as his pointing ended at ${end} ms (first drawn ${first === null ? "never" : `at ${first} ms`}; drawn ${JSON.stringify(f.ht.slice(0, 40))})`); break; }
      if (f.ms < first + HOLD - 100) { if (f.amber !== W[1] || f.ht.includes(lag.slice(0, 20))) off.push(`${f.ms} ms: during the step's ${HOLD} ms from its first frame (${first} ms), ${f.amber !== W[1] ? `amber ${JSON.stringify(f.amber)}` : "the lag words drawn"}`); }
      else if (f.ms >= first + HOLD + 100 && f.lag !== null && (f.ht !== whole(m, f.lag) || f.amber !== null)) off.push(`${f.ms} ms: after the step's ${HOLD} ms, the lag words, still true, not on the whole line (drawn ${JSON.stringify(f.ht.slice(0, 40))}, amber ${JSON.stringify(f.amber)})`);
    }
    if (rest && left === null) off.push(`the pointer resting past ${REST} ms: the bar never back to its idle words (the scene)`);
    if (first !== null && !rec.some(f => f.ms >= first + HOLD + 100 && f.lag !== null)) off.push(`the lag no longer standing after the hold (the scene)`);
    seen.push({ what, off: [...new Set(off)], first, end });
  }
  for (const x of seen) console.log(`(lag) ${x.what}: his pointing until ${x.end} ms, the amber words first drawn at ${x.first ?? "never"} ms${x.off.length ? ` (${x.off.length} off)` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.what}: ${x.off.slice(0, 2).join("; ")}`), [], `(lag) a step that came on while he pointed: his pointing kept the line, then the step's amber words from its first frame for ${HOLD} ms, then the lag words back`);
  pass(`(lag) at ${WIDTHS.join(", ")} px a step that came on under his pointing with the lag standing (and at 565 px resting past ${REST} ms): his pointing kept the line, then step 1's amber words from the frame it ended for ${HOLD} ms, then the lag words back on the whole line`);
}

// ---- back: back-on-screen words wait out a step's hold, then come back (REV-FIX-2Cv2's Low; the lead's call) ----
// (The review's rv2-back: a pane docked beside its terminal, tree mode, at 540, 565, 754 and 900 px, as b2's F3 world (off
// screen 28 s its space is closed, back on screen opened again), pictures every 100 ms whose tree stage is measured 35 ms
// once it's back (s2a's heavy()): the catch-up steps the Safety limit in by its own clock as the pane comes back, then on
// to 2. By the drawn text at every frame, 100 ms apart, for 10 s from the come-back: the back-on-screen words ("Recording …
// again since …: comet stopped while this pane was off screen", true for their minute) drawn from their say, as the line
// holds them; each step that comes on or changes takes the line from them for 3 s (its amber words, none of theirs); then
// they're drawn again while their minute lasts. (3b429241: drawn 0.3-0.6 s, then never again; d4f4b425: on the line through
// the steps, the amber words never drawn.))
if (on("back")) {
  const W = main.SAFE_WORDS, HOLD = 3000, TREE_MS = 35;
  const D = await import(modFile("draw")), LK = await import(modFile("look"));
  const WIDTHS = (process.env.FIX2CV_BACK_WIDTHS ?? "540,565,754,900").split(",").map(Number);
  const built = n => !n ? "" : typeof n === "string" ? n : (n.kids ?? []).map(built).join("");
  const want = (m, words, st) => {
    const sw = st > 0 ? W[st] : null, SB = m.safeBox(), tree = m.treeOn(), room = sw ? m.winW - (LK.textW(sw, SB.size) + SB.pl + SB.pr) : m.winW;
    const fits = !sw || D.hintWhole({ text: words, click: null }, room, true, tree);
    return { ht: built(D.hintLine({ text: words, click: null }, [], fits ? room : m.winW, true, 0, tree)), amber: fits ? sw : null, fits };
  };
  const seen = [];
  for (const width of WIDTHS) {
    const RIFT = riftSpace().id, FOLDER = riftSpace().folder, NV = "2@1/nvim";
    const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
    const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
    const w = await world({ pics: [], history: "off", size: [width, 800], props: { dock: "tokR" }, panes: [TERM, PANE_R],
      focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, claim: false,
      shared: { "comet.safety": true, "comet.panes": { tokR: { pane: "pR", beside: "p1", point: RIFT } }, layout: "ram", "comet.mark": null } });
    let extra = 0, heavy = false, cur = null, seq = 0;
    Date.now = () => w.h.clock + extra;
    const m = w.monitor(), run = m.stageRun, commit = m.stageCommit, tl = m.treeLay;
    m.stageRun = function (St, name, cx) { cur = name; try { return run.call(this, St, name, cx); } finally { cur = null; } };
    m.stageCommit = function (St, cx) { cur = "commit"; try { return commit.call(this, St, cx); } finally { cur = null; } };
    m.treeLay = function (...a) { if (cur === "tree" && heavy) extra += TREE_MS; return tl.apply(this, a); };
    const pic = () => {
      const at = Date.now(), touches = Array.from({ length: 12 }, (_, i) => [`src/m${String(i).padStart(2, "0")}.rs`, at - 10 - i]);
      const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: at - 300_000, ended: null,
        count: 1, at: touches[0][0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
        skipped: 0, read: 0, written: 12, read_out: 0, written_out: 0, last30: Z30(), outside: false };
      return { comet: 1, kind: "picture", seq: ++seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
        files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    };
    for (let i = 0; i < 30; i++) { w.core.push(pic()); await w.frame(100); }
    // (Off screen 28 s: its tab not the one shown.)
    w.h.spaces = [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
    w.core.timeout();
    await S.advance(28000);
    w.h.spaces = [riftSpace()];
    heavy = true;
    const t0 = Date.now(), rec = [];
    let say = null, words = null;
    for (let i = 0; i < 100; i++) {
      w.core.push(pic());
      await w.frame(100);
      if (say === null && m.since && Date.now() < m.since.until) { say = Date.now() - t0; words = m.since.text; }
      rec.push({ ms: Date.now() - t0, s: m.safe?.step ?? 0, ht: text(w.byId("hint-text")), amber: w.byId("hint-safety") ? text(w.byId("hint-safety")) : null, stands: Boolean(m.since && Date.now() < m.since.until) });
    }
    noErrors(w);
    const steps = rec.filter((f, i) => i > 0 && f.s !== rec[i - 1].s).map(f => ({ ms: f.ms, s: f.s }));
    assert(say !== null && /^Recording rift again since \d\d:\d\d: comet stopped while this pane was off screen$/.test(words) && steps.some(x => x.s === 1) && steps.some(x => x.s === 2) && say < steps[0].ms,
      `(back) (${width} px: back on screen, the since words said ${say} ms on (${JSON.stringify(words)}), the steps by their own clock: ${steps.map(x => `${x.s} at ${x.ms} ms`).join(", ")})`);
    const off = [], mark = words.slice(0, 24);
    let held = null, drawn = 0, back = 0;
    for (const f of rec) {
      if (f.ms < say) continue;
      const st = steps.find(x => x.ms === f.ms);
      if (st && st.s > 0 && !want(m, words, st.s).fits) held = { from: f.ms, to: f.ms + HOLD, s: st.s };
      if (held && f.ms < held.to + 100) {
        if (f.ms < held.to - 100 && (f.amber !== W[held.s] || f.ht.includes(mark))) off.push(`${f.ms} ms: during the hold of the step to ${held.s} from ${held.from} ms, ${f.ht.includes(mark) ? "the back-on-screen words drawn" : `amber ${JSON.stringify(f.amber)}`}`);
        continue;
      }
      if (!f.stands) { off.push(`${f.ms} ms: the back-on-screen words no longer standing within their minute (said at ${say} ms)`); continue; }
      const x = want(m, words, f.s);
      if (f.ht !== x.ht || f.amber !== x.amber) off.push(`${f.ms} ms: the back-on-screen words not drawn ${x.amber ? "whole beside the Safety words" : "on the whole line"} (drawn ${JSON.stringify(f.ht.slice(0, 44))}, amber ${JSON.stringify(f.amber)}, step ${f.s})`);
      else { drawn++; if (held) back++; }
    }
    if (!back) off.push(`never drawn again after a step's hold (drawn ${drawn} frames)`);
    seen.push({ what: `${width} px, back on screen as a build runs (steps ${steps.map(x => `${x.s} at ${(x.ms / 1000).toFixed(2)} s`).join(", ")})`, off: [...new Set(off)], drawn, back });
  }
  for (const x of seen) console.log(`(back) ${x.what}: the back-on-screen words drawn ${x.drawn} frames, ${x.back} of them after a step's hold${x.off.length ? ` (${x.off.length} frames off)` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.what}: ${x.off.slice(0, 2).join("; ")} (${x.off.length} frames off)`), [], `(back) back on screen as a build steps the Safety limit in: the back-on-screen words from their say, each step's ${HOLD} ms its amber words alone, then the words again within their minute`);
  pass(`(back) at ${WIDTHS.join(", ")} px a pane back on screen as a build steps the Safety limit in: the back-on-screen words drawn from their say, each step's ${HOLD} ms taking the line from them, then drawn again within their minute`);
}

// ---- capnum: the cap's numbers true at every frame (REV-FIX-2Cv2's Nit; the lead's e.g.) ----
// (62 cargos touching every picture and old-1 and old-2, running, touched once at the start (the oldest touches), fill the
// cap's 64 places (the Safety setting on); cat-a's read of cfg/.env (an alert, so its process keeps a cable) takes old-1's
// place and cat-b's old-2's: (a) 200 ms apart, the pictures going on; (b) the same with no picture after cat-b's, so the
// recount as a cut cable goes gives the place; (c) both in one picture; (d) cat-a alone, k-61 having ended, so its fade
// frees a place during old-1's (FIX-2Cv3's cv3-uncut scene: the cut one let be, still fading). Every Circles draw (the
// pill: flowdraw.js capBox, flow.capped) with the cables placed then: the +N counting no process whose cable is placed ("N
// cables not drawn": no more than the shown processes touching within REST_MS that have none); every cable first drawn
// growing from its exit, and an alert's cfg/.env row lit no sooner than its cable lands; a cut one fading only down.
// (3b429241: 65 placed for each cut's 300 ms, the fading one counted in the +N.)) ((FIX-2Cv5, item 1; the lead's call,
// Dec 17 23:58, on FIX-2Cv4's what's left 1-2) A firm one never waits for a fade: an alert's cable, and the picked and the
// pointed comet's, drawn from its first touch's frame (the first Circles draw after the take of its picture), growing,
// the drawn one it takes the place of fading beside it (65 placed for GONE_MS: at most 64 placed besides the cut ones
// fading); the alert's cfg/.env row drawn red from the frame its ripple arrives (its cable landed, GROW_MS and RIPPLE_MS
// after that take), the touched row of the picked or pointed one drawn from its ripple's frame too; a newcomer that isn't
// firm (rustc, reading every picture) still waits for a fade, first drawn only with a place free (at most 64 placed with
// it), counted in the +N from the take that saw its touch to the next wiring; the +N counting only what isn't drawn.
// (a)-(c) with rustc reading from picture 16, (d) as before, and (e) an alert's scene: cat-a alone, the pictures going
// on, every one staged as on the PC (each gap's turn 50 ms later); (f) k-61 ended by picture 13, so its place is free
// during old-1's fade when rustc first reads (picture 17): it waits for that fade; (g) the picked comet: pk, held back at
// its read in picture 3, its Inspector row clicked at 1.2 s, reading again in picture 15; (h) the pointed comet: the
// same with the pointer on that row from 1.2 s. (2e5faef3: each firm one's cable drawn 0.3 s after its picture's take,
// 0.21 s in (d), and the alert's red row and pk's row as much later.))
if (on("capnum")) {
  const LK = await import(modFile("look"));
  const T0 = 1_800_000_000_000, EVERY = 100, ENV = "cfg/.env", N = 62, CAP = FLm.CABLES_MOST, REST = 3000, GROW = FLm.GROW_MS, RIP = FLm.RIPPLE_MS, seen = [];
  const RS = "rs-1@1", PK = "pk-1@1", PQ = "obj/q.o", FRAME = 16;
  const RED = LK.RED.toLowerCase(), SBG = LK.SENS_BG.toLowerCase();
  const walk = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };
  const anyRed = el => Boolean(el) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && (v.toLowerCase().startsWith(RED) || v.toLowerCase() === SBG))));
  const shift = (q0, d) => { const q = JSON.parse(JSON.stringify(q0)), mv = x => typeof x === "number" ? x + d : x; q.at = mv(q.at);
    for (const e of q.files) { e.last = mv(e.last); for (const x of e.who) x[3] = mv(x[3]); }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] = mv(pr[k]); for (const x of pr.trail) x[1] = mv(x[1]); for (const x of pr.places) x[2] = mv(x[2]); for (const x of pr.files) x[2] = mv(x[2]); }
    for (const a of q.alerts) a.at = mv(a.at); return q; };
  // (Picture K at T0 + K * EVERY, each process's places its touches since the picture before, as comet-core sends them;
  // CATS: each alert's process and the picture its read comes in, ending 30 ms after it; END: the picture by which the last
  // cargo, k-61, has ended (its cable's fade then frees a place), or none; RUSTC: the picture rustc's reads start in (one a
  // picture), or none; PK: pk (its read of obj/p.o in picture 3, of obj/q.o in picture PK.read), or none.)
  const scene = (k, { cats, end = null, rustc = null, pk = null }) => {
    const at = T0 + k * EVERY, procs = [], touched = new Map(), alerts = [];
    const touch = (path, id, did, t) => { let L = touched.get(path); if (!L) touched.set(path, L = []); L.push([id, did, 1, t]); };
    const one = (id, pid, name, started, ended, places) => {
      const pl = places.filter(x => x[2] <= at);
      for (const [p, did, t] of pl) touch(p, id, did, t);
      procs.push({ ...PROC, id, pid, name, argv: [name], argc: 1, parent: null, running: ended === null || ended > at, started, ended: ended !== null && ended <= at ? ended : null, at: pl.at(-1)?.[0] ?? null,
        trail: pl.map(([p, , t]) => [p, t]), places: pl.filter(x => x[2] > at - EVERY).map(([p, did, t]) => [p, did, t]), files: pl.map(([p, , t]) => [p, 1, t]), read: pl.length, written: 0, last30: Z30() });
    };
    for (let c = 0; c < N; c++) { const ends = c === N - 1 && end !== null ? T0 + end * EVERY - 10 : null; one(`k-${c}@1`, 100 + c, "cargo", T0 - 50_000, ends, [...Array(k + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 30 + (c % 20)]).filter(x => ends === null || x[2] <= ends)); }
    one("old-1@1", 801, "ld", T0 - 1000, null, [["old/o1.o", "read", T0 + EVERY - 50]]);
    one("old-2@1", 802, "ld", T0 - 1000, null, [["old/o2.o", "read", T0 + 2 * EVERY - 50]]);
    if (rustc !== null && k >= rustc) one(RS, 700, "rustc", T0 + rustc * EVERY - 60, null, [...Array(k - rustc + 1).keys()].map(j => [`app/r/r${(rustc + j) % 4}.rs`, "read", T0 + (rustc + j) * EVERY - 25]));
    // (pk started before the cargos, so the process Inspector lists it first, in view: words.js order.)
    if (pk) one(PK, 750, "pk", T0 - 60_000, null, [["obj/p.o", "read", T0 + 3 * EVERY - 40], [PQ, "read", T0 + pk.read * EVERY - 20]]);
    for (const [id, k0] of cats) {
      if (k < k0) continue;
      const t = T0 + k0 * EVERY - 20;
      one(id, 900 + k0 + (id === "cat-b@1" ? 1 : 0), "cat", t - 10, t + 30, [[ENV, "read", t]]);
      alerts.push({ path: ENV, proc: id, at: t });
    }
    const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3), ...(path === ENV ? { sensitive: true } : {}) }; });
    return { comet: 1, kind: "picture", seq: 3000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 }, files, outside: [], procs, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
  };
  const CATS2 = [["cat-a@1", 15], ["cat-b@1", 17]];
  for (const [what, sc] of [["(a) cat-a and cat-b 200 ms apart, the pictures going on, rustc reading from picture 16", { cats: CATS2, last: 40, rustc: 16 }],
    ["(b) cat-a and cat-b 200 ms apart, no picture after cat-b's, rustc reading in pictures 16 and 17", { cats: CATS2, last: 17, rustc: 16, gap: true }],
    ["(c) cat-a and cat-b in one picture, rustc reading from picture 16", { cats: [["cat-a@1", 15], ["cat-b@1", 15]], last: 40, rustc: 16 }],
    ["(d) cat-a alone, k-61 ended by picture 14, so a place frees during old-1's fade (no picture after cat-a's)", { cats: [["cat-a@1", 15]], last: 15, end: 14 }],
    ["(e) an alert's scene: cat-a alone, the pictures going on, every one staged as on the PC", { cats: [["cat-a@1", 15]], last: 40, staged: true }],
    ["(f) cat-a alone, k-61 ended by picture 13, so its place is free during old-1's fade when rustc first reads (picture 17)", { cats: [["cat-a@1", 15]], last: 40, end: 13, rustc: 17 }],
    ["(g) the picked comet: pk held back at its read in picture 3, its Inspector row clicked at 1.2 s, reading again in picture 15", { cats: [], last: 40, pk: { how: "pick", read: 15 } }],
    ["(h) the pointed comet: pk held back at its read in picture 3, the pointer on its Inspector row from 1.2 s, reading again in picture 15", { cats: [], last: 40, pk: { how: "point", read: 15 } }],
    ["(i) as (b), Row life 2 s: rustc's two rows die about 4.1 s in", { cats: CATS2, last: 17, rustc: 16, gap: true, life: 2 }]]) {
    const w = await layoutOn(sc.life ? { shared: { "comet.rowlife": sc.life } } : {}), m = w.monitor(), base = H().clock + 100, rel = (t = H().clock) => (t - base) / 1000;
    if (sc.staged) {
      const sg = m.stageGap.bind(m), sco = m.stageCommit.bind(m), rc = m.relayCommit.bind(m);
      m.stageGap = async (St, cx, name) => { await cx.sleep(50); return sg(St, cx, name); };
      m.stageCommit = (St, cx) => { const r = sco(St, cx); m.workWas = 50; m.layWas = 50; return r; };
      m.relayCommit = (St, cx) => { const r = rc(St, cx); m.layWas = 50; return r; };
      m.workWas = 50; m.layWas = 50;
    }
    // (The firm ones: each alert's process from its picture, pk from its read in PK.read (picked or pointed at before it).)
    const firm = [...sc.cats.map(([id, k0]) => ({ id, k0, row: ENV })), ...(sc.pk ? [{ id: PK, k0: sc.pk.read, row: PQ }] : [])];
    const D = [], fc = m.flowCirclesNow.bind(m), once = new Set(), firstAt = new Map(), takes = new Map();
    const newest = pr => Math.max(-Infinity, ...(pr.trail ?? []).map(x => x[1]));
    let hooked = null, inTake = false, rsWin = false, color = null;
    const wired = new Set();
    m.flowCirclesNow = cx => {
      const F0 = m.flow;
      // (Each picture's take (its clock: when its cables are born and its touches' ripples planned from), and each wiring:
      // a take's, or step's recount as a cable drops.)
      if (F0 && hooked !== F0) {
        hooked = F0;
        const tk = F0.take.bind(F0), wr = F0.wire.bind(F0), st = F0.step.bind(F0);
        F0.take = (L, pic, now, o) => { inTake = true; try { return tk(L, pic, now, o); } finally { inTake = false; if (!takes.has(Number(pic?.seq))) takes.set(Number(pic?.seq), now); } };
        // (RSWIN: rustc counted from the wiring of a picture's first take that saw its touch (a take's wiring comes before the
        // flow keeps its picture: its own is the take's, ctx) to the next take, or the next drop of a cable (step: the cap
        // may count again then, with no touch new); a relayout's take of a picture again holds back what has no touch since,
        // uncounted.)
        F0.wire = now => { const r = wr(now), P = F0.ctx?.pic, sq = Number(P?.seq); if (inTake) { const first = !wired.has(sq); wired.add(sq); rsWin = first && (P?.procs ?? []).find(p => p.id === RS)?.places?.length > 0; } return r; };
        F0.step = now => { const n = F0.cables?.length ?? 0, ids0 = new Set((F0.cables ?? []).map(c => c.id)), r = st(now); if ((F0.cables ?? []).length < n || [...ids0].some(id => !F0.byId?.has(id))) rsWin = false; return r; };
      }
      const el = fc(cx), F = m.flow;
      if (!F) return el;
      const placed = F.cables ?? [], ids = new Set(placed.map(c => c.id)), seq = Number(F.pic?.seq);
      // (The shown processes touching within REST_MS that have no cable placed, but those whose cable was drawn and went as
      // they ended: the most "N cables not drawn" can be.)
      const none = (F.pic?.procs ?? []).filter(pr => F.now - newest(pr) <= REST && !ids.has(pr.id) && !(pr.running === false && once.has(pr.id))).map(pr => pr.id);
      const cut = placed.filter(c => c.cut != null).length, fresh = placed.filter(c => !once.has(c.id)).map(c => ({ id: c.id, g: Number(c.g) || 0 }));
      // (Each firm one whose picture is taken: placed from the first draw after that take on, till its cable has been drawn.)
      const missing = firm.filter(x => seq >= 3000 + x.k0 && !ids.has(x.id) && !once.has(x.id)).map(x => x.id);
      for (const c of placed) if (!once.has(c.id)) { once.add(c.id); firstAt.set(c.id, rel()); }
      color ??= F.byId?.get(PK)?.color ?? null;
      // (Its touched row lit before its cable landed.)
      const early = firm.filter(x => { const c = F.byId?.get(x.id), rk = FLm.rowFor(m.L, x.row)?.key ?? null; return c && rk !== null && F.now < c.born + GROW - 1 && F.touchLit(rk, x.id, base + x.k0 * EVERY - 20, F.now); }).map(x => x.id);
      D.push({ t: rel(), seq, pill: F.capped > 0 ? F.capped : 0, placed: placed.length, cut, none: none.length, fresh, missing, early,
        rsHeld: rsWin && !ids.has(RS), cuts: placed.filter(c => c.cut != null).map(c => [c.id, F.level(c, F.now)]) });
      return el;
    };
    // (Every frame: each firm one's touched row as drawn: red (an alert's cfg/.env), or in pk's colour (obj/q.o: drawn at its
    // ripple's way to obj/, lit as the ripple arrives).) ((FIX-2Cv6, item 1) And the red folder above cfg/.env, cfg/ (DIR).)
    const rowEl = (t, path) => { const k = m.L?.rowOf?.get(path), r = k === undefined ? null : m.L.row?.get(k); return r ? t.all.find(n => S.idOf(n) === r.id) ?? null : null; };
    const DIR = "cfg/", dirEl = (t, path) => { const k = m.L?.rowOf?.get(path), r = k === undefined ? null : m.L.row?.get(k), p = r?.parent == null ? null : m.L.row.get(r.parent); return p ? t.all.find(n => S.idOf(n) === p.id) ?? null : null; };
    const inColor = (el, c) => Boolean(el && c) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && v.toLowerCase().startsWith(String(c).toLowerCase()))));
    const lit = new Map(), gap = [], HU = await import(modFile("hues"));
    let k = 0, acted = null, rsColor = null;
    while (rel() <= sc.last * EVERY / 1000 + 2.6) {
      while (k <= sc.last && k * EVERY / 1000 <= rel()) { w.core.push(shift(scene(k, sc), base - T0)); k++; }
      if (sc.pk && acted === null && rel() >= 1.2) {
        acted = rel();
        if (sc.pk.how === "pick") await w.click(`insp-proc:${PK}`); else await w.hover(`insp-proc:${PK}`);
      }
      const t = await w.frame(FRAME);
      for (const x of firm) if (!lit.has(x.row)) { const e = rowEl(t, x.row); if (x.row === ENV ? anyRed(e) : inColor(e, color)) lit.set(x.row, rel()); }
      if (sc.cats.length && !lit.has(DIR) && anyRed(dirEl(t, ENV))) lit.set(DIR, rel());
      // ((FIX-2Cv6, item 4) (b), (i): the drawn +N pill, rustc's cable and its two rows as drawn, every frame.)
      if (sc.gap && m.flow) {
        const pr = (m.pic?.procs ?? []).find(p => p.id === RS) ?? null;
        rsColor ??= pr ? HU.procColor(pr) : null;
        const pe = w.byId("flow-capped", t), n = pe ? Number(String(text(pe)).replace(/[^0-9]/g, "")) || 0 : 0;
        gap.push({ t: rel(), n, cable: m.flow.byId?.has(RS) === true, rows: ["app/r/r0.rs", "app/r/r1.rs"].filter(p => inColor(rowEl(t, p), rsColor)).length, seq: Number(m.flow.pic?.seq) });
      }
    }
    noErrors(w);
    const off = [], at = d => `at ${d.t.toFixed(3)} s`;
    if (sc.pk) {
      if (sc.pk.how === "pick" && m.sel !== `circle:${PK}`) off.push(`pk not picked by its Inspector row's click (${m.sel})`);
      if (sc.pk.how === "point" && m.listHot?.() !== PK) off.push(`pk not pointed at by the pointer on its Inspector row (${m.listHot?.()})`);
    }
    for (const d of D) {
      if (d.placed - d.cut > CAP) off.push(`${d.placed} cables placed, ${d.cut} of them cut and fading: ${d.placed - d.cut} besides them ${at(d)}`);
      if (d.pill > d.none) off.push(`+${d.pill} with ${d.none} shown processes touching without a cable (a cable placed counted as not drawn) ${at(d)}`);
      for (const id of d.missing) off.push(`${id.split("@")[0]}'s cable not drawn though its picture was taken (it waits) ${at(d)}`);
      for (const c of d.fresh) if (c.g >= 0.1 && d.t > 0.2) off.push(`${c.id.split("@")[0]}'s cable first drawn ${Math.round(c.g * 100)}% grown ${at(d)}`);
      for (const c of d.fresh) if (!firm.some(x => x.id === c.id) && d.placed > CAP && d.t > 0.2) off.push(`${c.id.split("@")[0]}, not firm, first drawn with ${d.placed} cables placed (it took no free place: a fade's) ${at(d)}`);
      if (d.rsHeld && d.pill < 1) off.push(`rustc held back, not drawn, and no +N for it ${at(d)}`);
      for (const id of d.early) off.push(`${id.split("@")[0]}'s row lit before its cable landed ${at(d)}`);
    }
    // (A cut one fades only down: old-1 and old-2 never touch again, so nothing brings them back up.)
    for (let i = 1; i < D.length; i++) for (const [id, l] of D[i].cuts) { const was = D[i - 1].cuts.find(x => x[0] === id); if (was && l > was[1] + 0.01) off.push(`${id.split("@")[0]} cut and back up ${was[1].toFixed(2)} -> ${l.toFixed(2)} ${at(D[i])}`); }
    // (Each firm one's touched row: lit from its ripple's frame, GROW_MS and RIPPLE_MS after its picture's take (its cable
    // born there, landed GROW_MS on, the ripple RIPPLE_MS from `/`), a frame or two's slack.) ((FIX-2Cv6, item 1; REV-FIX-2Cv4's
    // issue 1) The red row of two alerts, the second's touch coming before the first's ripple arrives ((a), (b)), from the
    // first's ripple's frame, as a lone alert's is, and its red folder cfg/ with it: before, both came with the second's
    // ripple, 216 ms on (main.js partLooks, redWaits).)
    const told = [];
    for (const row of [...new Set(firm.map(x => x.row)), ...(sc.cats.length ? [DIR] : [])]) {
      const arr = firm.filter(x => x.row === (row === DIR ? ENV : row)).map(x => { const tk = takes.get(3000 + x.k0); return tk === undefined ? NaN : rel(tk) + (GROW + RIP) / 1000; }).sort((a, b) => a - b);
      const lo = arr[0], hi = lo, got = lit.get(row) ?? null;
      const name = row === ENV ? `${ENV}'s red row` : row === DIR ? `${DIR}'s red row (the folder above ${ENV})` : `${row}'s row`, how = row === ENV || row === DIR ? "drawn red" : "lit";
      if (got === null) off.push(`${name} never ${how}`);
      else if (!(got <= hi + (2 * FRAME + 1) / 1000)) off.push(`${name} ${how} at ${got.toFixed(3)} s, its ripple's frame ${hi.toFixed(3)} s (${Math.round((got - hi) * 1000)} ms late)`);
      else if (!(got >= lo - (FRAME + 1) / 1000)) off.push(`${name} ${how} at ${got.toFixed(3)} s, before its ripple's frame ${lo.toFixed(3)} s`);
      told.push(`${name} ${how} ${got === null ? "never" : `${Math.round((got - lo) * 1000)} ms after its ripple's frame`}`);
    }
    // ((FIX-2Cv6, item 4; REV-FIX-2Cv4's issue 4, the lead's call) (b), (i) by every frame: rustc, the only one held back once
    // the cats' cables are drawn, gets no cable (no touch after picture 17's), and the drawn pill counts it, +1, from the
    // first frame after the take that held it back until the frame its last row is drawn gone, and nothing after; its rows
    // lit with neither a cable nor a +N never. (55344d63: the pill gone at the first drop, 1.80 s, with rustc's two rows lit
    // from 2.0 s, a place free.)
    if (sc.gap) {
      const t16 = rel(takes.get(3016) ?? Infinity), litAt = gap.find(g => g.rows)?.t ?? null, goneAt = litAt === null ? null : gap.find(g => g.t > litAt && !g.rows)?.t ?? null;
      for (const g of gap) {
        if (g.cable) off.push(`rustc's cable drawn with no touch since it was held back at ${g.t.toFixed(3)} s`);
        if (g.t <= t16 + (FRAME + 1) / 1000) continue;
        // (A frame's slack where its last row goes.)
        const want = goneAt !== null && g.t >= goneAt ? 0 : 1, near = goneAt !== null && Math.abs(g.t - goneAt) <= (FRAME + 1) / 1000;
        if (g.n !== want && !near) off.push(`the pill +${g.n}, not +${want}, at ${g.t.toFixed(3)} s (rustc's rows lit: ${g.rows}, ${goneAt === null ? "none gone yet" : `the last gone at ${goneAt.toFixed(3)} s`})`);
        if (g.rows && !g.cable && g.n < 1) off.push(`rustc's ${g.rows} rows lit with no cable and no +N at ${g.t.toFixed(3)} s`);
      }
      if (litAt === null) off.push("rustc's rows never drawn lit (the scene)");
      if (sc.life && goneAt === null) off.push("rustc's rows never drawn gone in (i) (the scene)");
      told.push(`rustc's rows lit from ${litAt?.toFixed(2)} s${goneAt === null ? "" : `, gone at ${goneAt.toFixed(2)} s`}, the pill +1 from ${(gap.find(g => g.t > t16 && g.n === 1)?.t ?? NaN).toFixed(2)} s${goneAt === null ? " to the end" : ` to ${(gap.filter(g => g.n === 1).at(-1)?.t ?? NaN).toFixed(2)} s`}`);
    }
    const cuts = Math.max(0, ...D.map(d => d.cut)), lost = firm.filter(x => !firstAt.has(x.id)).map(x => x.id);
    const waited = firm.map(x => `${x.id.split("@")[0]} drawn ${(((firstAt.get(x.id) ?? NaN) - rel(takes.get(3000 + x.k0) ?? NaN)) * 1000).toFixed(0)} ms after its picture's take`);
    const rs = sc.rustc !== null && sc.rustc !== undefined ? `rustc first drawn ${firstAt.has(RS) ? `at ${firstAt.get(RS).toFixed(2)} s` : "never"}` : null;
    assert(D.length >= 100 && Math.max(...D.map(d => d.placed)) >= CAP - 1 && D.some(d => d.cut > 0) && !lost.length, `(capnum) (${what}: ${D.length} Circles draws, at most ${Math.max(...D.map(d => d.placed))} placed, cut ones ${cuts}; ${lost.length ? `${lost.join(", ")} never drawn` : waited.join(", ")})`);
    seen.push({ what, off: [...new Set(off)], waited: [...waited, ...told, ...(rs ? [rs] : [])], most: Math.max(...D.map(d => d.placed)) });
  }
  for (const x of seen) console.log(`(capnum) ${x.what}: ${x.waited.join(", ")}; at most ${x.most} placed${x.off.length ? `; off: ${x.off.slice(0, 2).join("; ")} (${x.off.length})` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.what}: ${x.off.slice(0, 3).join("; ")} (${x.off.length} draws off)`), [], `(capnum) at every Circles draw each firm one (an alert's, the picked, the pointed) drawn from its picture's take, growing, its touched row lit from its ripple's frame (the alert's red, from the first alert's, its folder's with it); at most ${CAP} placed besides the cut ones fading; a non-firm newcomer first drawn only with a place free, counted while held back; the +N counting no placed cable; every cable first drawn growing; a cut one fading only down`);
  pass(`(capnum) the cap full: each alert's process (200 ms apart, with no picture after, in one picture, staged as on the PC), the picked comet and the pointed one drawn from its picture's take, growing, the cable it takes the place of fading beside it (at most ${CAP} placed besides the cut ones fading), the alert's row and its folder red from its ripple's frame (two alerts 200 ms apart: the first's) and the picked or pointed one's row lit from its own; rustc, not firm, waiting for a fade (first drawn only with a place free, counted meanwhile); the +N counting no placed cable; each cut one fading only down`);
}

// ---- red: two alerts on a row whose last alert lit and died long since (FIX-2Cv6, item 1's guard) ----
// (Row life 1 s: cat-a's alert on cfg/.env lit in picture 5 and gone; cat-b and cat-c read it again 200 ms apart, cat-c's
// touch taking cat-b's ripple on before it starts. cat-a's read is still in the file's `who` and its alert in the picture's
// alerts (comet-core keeps 200), but nothing of it is on its way: its part stands in for nothing (main.js partLooks' TOLD).
// (tree) The row left the tree with its life; (whole) the whole-space view (Settings › Show › Dead rows gray: comet.dead),
// the row staying, gray. Every frame from picture 38: the files Inspector lists .env, and ⚠ counts it, from cat-b's ripple
// frame, never before, and ⚠ never falls while the alerts' rows live; in (whole) the row itself red from that frame, as a
// lone alert's (55344d63: with cat-c's ripple, 192 ms on). (REV-FIX-2Cv4's fixR, a stand-in from any process with nothing
// pending: the files Inspector's red .env row and ⚠ from cat-c's take, 792 ms early, then ⚠ 1, 0, 1.) ((FIX-2Cv7, item 4) The
// tree's row itself judged too, and (tree1) cat-b alone, a lone re-touch: red from cat-b's ripple frame, never before (it came
// back drawn red from its last look 120 ms before its ripple arrived, on 9eed961d and 55344d63, an older fault).)
if (on("red")) {
  const LK = await import(modFile("look"));
  const T0 = 1_800_000_000_000, EVERY = 100, ENV = "cfg/.env", GROW = FLm.GROW_MS, RIP = FLm.RIPPLE_MS, FRAME = 16, CATS = [["cat-a@1", 5], ["cat-b@1", 40], ["cat-c@1", 42]], LAST = 70;
  const RED = LK.RED.toLowerCase(), SBG = LK.SENS_BG.toLowerCase();
  const walk = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };
  const anyRed = el => Boolean(el) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && (v.toLowerCase().startsWith(RED) || v.toLowerCase() === SBG))));
  const shift = (q0, d) => { const q = JSON.parse(JSON.stringify(q0)), mv = x => typeof x === "number" ? x + d : x; q.at = mv(q.at);
    for (const e of q.files) { e.last = mv(e.last); for (const x of e.who) x[3] = mv(x[3]); }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] = mv(pr[k]); for (const x of pr.trail) x[1] = mv(x[1]); for (const x of pr.places) x[2] = mv(x[2]); for (const x of pr.files) x[2] = mv(x[2]); }
    for (const a of q.alerts) a.at = mv(a.at); return q; };
  // (Picture K: nvim reading src/m0..m3.rs one a picture, each cat its read of .env in its picture, ending 30 ms after it.)
  const scene = (k, cats = CATS) => {
    const at = T0 + k * EVERY, procs = [], touched = new Map(), alerts = [];
    const touch = (path, id, did, t) => { let L = touched.get(path); if (!L) touched.set(path, L = []); L.push([id, did, 1, t]); };
    const one = (id, pid, name, started, ended, places) => {
      const pl = places.filter(x => x[2] <= at);
      for (const [p, did, t] of pl) touch(p, id, did, t);
      procs.push({ ...PROC, id, pid, name, argv: [name], argc: 1, parent: null, running: ended === null || ended > at, started, ended: ended !== null && ended <= at ? ended : null, at: pl.at(-1)?.[0] ?? null,
        trail: pl.map(([p, , t]) => [p, t]), places: pl.filter(x => x[2] > at - EVERY).map(([p, did, t]) => [p, did, t]), files: pl.map(([p, , t]) => [p, 1, t]), read: pl.length, written: 0, last30: Z30() });
    };
    one("ed-1@1", 801, "nvim", T0 - 1000, null, [...Array(k + 1).keys()].slice(-10).map(j => [`src/m${j % 4}.rs`, "read", T0 + j * EVERY - 30]));
    for (const [id, k0] of cats) {
      if (k < k0) continue;
      const t = T0 + k0 * EVERY - 20;
      one(id, 900 + k0, "cat", t - 10, t + 30, [[ENV, "read", t]]);
      alerts.push({ path: ENV, proc: id, at: t });
    }
    const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 5), ...(path === ENV ? { sensitive: true } : {}) }; });
    return { comet: 1, kind: "picture", seq: 3000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 }, files, outside: [], procs, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
  };
  const SP = { id: SPH.id, index: 1, name: SPH.name, named: true, folder: SPH.folder, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-1", index: 1, name: "1", active: true }] };
  const seen = [];
  // ((FIX-2Cv7, item 4) (tree1): the tree with cat-b alone, a lone re-touch of the row.)
  for (const view of ["tree", "whole", "tree1"]) {
    const cats = view === "tree1" ? CATS.slice(0, 2) : CATS;
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [], history: 300, size: [2016, 1085], shared: { "comet.safety": true, "comet.rowlife": 1, ...(view === "whole" ? { "comet.dead": "gray" } : {}) } });
    await w.frame(5);
    const m = w.monitor(), base = H().clock + 100, rel = (t = H().clock) => (t - base) / 1000, takes = new Map();
    const rowEl = (t, path) => { const k = m.L?.rowOf?.get(path), r = k === undefined ? null : m.L.row?.get(k); return r ? t.all.find(n => S.idOf(n) === r.id) ?? null : null; };
    let hooked = null, k = 0, listed = null, red = null, wasN = null, at38 = null;
    const fell = [];
    while (rel() <= LAST * EVERY / 1000 + 1.5) {
      while (k <= LAST && k * EVERY / 1000 <= rel()) { w.core.push(shift(scene(k, cats), base - T0)); k++; }
      const t = await w.frame(FRAME), F = m.flow;
      if (F && hooked !== F) { hooked = F; const tk = F.take.bind(F); F.take = (L, pic, now, o) => { const r = tk(L, pic, now, o); if (!takes.has(Number(pic?.seq))) takes.set(Number(pic?.seq), now); return r; }; }
      // (cat-a's alert lit and gone by picture 38: ⚠ 0, no files row and the row not red then, or the scene says nothing.)
      if (k < 38) continue;
      // (The files Inspector's row as an alert's: red or with its ⚠. In the whole-space view it lists the row plain from
      // cat-b's take, as 55344d63 does: not an alert drawn, and not judged here.)
      const n = Number(text(w.byId("top-kind:alert", t) ?? null).trim() || 0), fr = w.byId(`files-row:${ENV}`, t), row = Boolean(fr) && (anyRed(fr) || Boolean(w.byId(`files-alert:${ENV}`, t))), r = anyRed(rowEl(t, ENV));
      at38 ??= { n, row, red: r };
      if ((row || n >= 1) && listed === null) listed = rel();
      if (r && red === null) red = rel();
      // (Till 0.6 s after cat-c's ripple frame: the rows live their Row life, 1 s from their light.)
      if (wasN !== null && n < wasN && !(rel() > rel(takes.get(view === "tree1" ? 3040 : 3042) ?? Infinity) + (GROW + RIP) / 1000 + 0.6)) fell.push(`⚠ ${wasN} -> ${n} at ${rel().toFixed(3)} s`);
      wasN = n;
    }
    noErrors(w);
    const tb = takes.get(3040), frameB = tb === undefined ? NaN : rel(tb) + (GROW + RIP) / 1000, off = [];
    assert(Number.isFinite(frameB) && (view === "tree1" || takes.has(3042)) && at38 && at38.n === 0 && !at38.row && !at38.red, `(red) (${view}: cat-b's picture taken: ${tb !== undefined}, cat-c's: ${takes.has(3042)}; at picture 38 ${JSON.stringify(at38)}: cat-a's alert gone by then)`);
    if (!(listed !== null && listed >= frameB - (FRAME + 1) / 1000)) off.push(`the files Inspector's .env row red or ⚠ counting it first at ${listed?.toFixed(3)} s, before cat-b's ripple frame ${frameB.toFixed(3)} s`);
    off.push(...fell);
    // ((FIX-2Cv7, item 4; REV-FIX-2Cv6's issue 6, older) The tree's row too, back from the life it lost: drawn plain till cat-b's
    // ripple frame (as nothing of its last look, from cat-a's era: main.js rowsWas pruned per layout), red with ⚠ from it.
    // (9eed961d and 55344d63: red at 4.892 s, 120 ms before cat-b's ripple reached it and 128 ms before ⚠.))
    {
      if (red === null) off.push(`${ENV}'s row never drawn red`);
      else if (!(red >= frameB - (FRAME + 1) / 1000)) off.push(`${ENV}'s row drawn red at ${red.toFixed(3)} s, before cat-b's ripple frame ${frameB.toFixed(3)} s`);
      else if (!(red <= frameB + (2 * FRAME + 1) / 1000)) off.push(`${ENV}'s row drawn red at ${red.toFixed(3)} s, cat-b's ripple frame ${frameB.toFixed(3)} s (${Math.round((red - frameB) * 1000)} ms late)`);
    }
    seen.push({ view, off, listed: Math.round((listed - frameB) * 1000), red: red === null ? null : Math.round((red - frameB) * 1000) });
  }
  for (const x of seen) console.log(`(red) ${x.view}: the files Inspector's row and ⚠ ${x.listed} ms after cat-b's ripple frame, the row red ${x.red} ms after it${x.off.length ? `; off: ${x.off.join("; ")}` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.view}: ${x.off.slice(0, 3).join("; ")}`), [], `(red) cat-a's alert lit and gone, cat-b and cat-c reading ${ENV} 200 ms apart: the files Inspector's row and ⚠ from cat-b's ripple frame, never before (no stand-in from cat-a's long-dead read), ⚠ never falling, and in the whole-space view the row red from that frame`);
  pass(`(red) cat-a's alert on ${ENV} lit and gone, cat-b and cat-c reading it 200 ms apart, in the tree and in the whole-space view: the files Inspector's row and ⚠ from cat-b's ripple frame, never before, ⚠ never falling, and the whole-space view's row red from that frame: a process with nothing on its way stands in for nothing`);
}

// ---- begun: words begun during a Safety step's hold take the line at once (REV-FIX-2Cv4's issue 2) ----
// (A pane docked beside its terminal, tree mode, at 540 and 565 px (about his Mac's), 754 (his PC's) and 900 px. The
// review's rv4-hint T1-T3: the step comes on; 1 s into its 3 s hold, (typing) he presses / and types "rg", (bad) he types
// "(" (the field red at once: "Not a pattern yet: …"), (lag) comet-core's ask times out ("comet-core took longer than 5 s
// to answer …"). Every frame 100 ms apart for 3 s from there: the words drawn from their own first frame on the whole line
// as it holds them (the Safety words aside), as words said after the step are (FIX-2Cv4's rule), not after the hold's end.
// Words standing when the step comes still wait out its hold (the hold section). (55344d63: each first drawn 1.9-2.0 s
// after it began, at all four widths.))
if (on("begun")) {
  const W = main.SAFE_WORDS;
  const D = await import(modFile("draw"));
  const WIDTHS = (process.env.FIX2CV_BEGUN_WIDTHS ?? "540,565,754,900").split(",").map(Number);
  const looks = w => ({ ht: text(w.byId("hint-text")), amber: w.byId("hint-safety") ? text(w.byId("hint-safety")) : null });
  const built = n => !n ? "" : typeof n === "string" ? n : (n.kids ?? []).map(built).join("");
  const whole = (m, words) => built(D.hintLine({ text: words, click: null }, [], m.winW, true, 0, m.treeOn()));
  const step = async (w, m, s) => { S.call(w.root, "event", cx => m.safeStep(s, cx)); await w.frame(0); };
  const frames = async (w, ms) => { for (let t = 0; t < ms; t += 100) await w.frame(100); };
  // (Each kind's words begun: a reader of them while they stand, else null.)
  const begin = async (w, m, kind) => {
    if (kind === "lag") {
      w.core.timeout(); await w.frame(100);
      S.call(w.root, "event", cx => m.fail({ code: "timeout", secs: 5 }, cx)); await w.frame(0);
      return () => m.lag ?? null;
    }
    // ((FIX-2Cv7, item 2) (focus) The field taken with nothing typed yet: its words begun with his click.)
    S.call(w.root, "event", cx => { const F = m.filters; F.focus(cx); if (kind !== "focus") F.setText(kind === "bad" ? "(" : "rg", cx); }); await w.frame(0);
    return () => (m.filters.typing ? m.filters.typingWords() : null);
  };
  const seen = [];
  for (const width of WIDTHS) for (const kind of ["typing", "bad", "lag", "focus"]) {
    const { w, m } = await dockedPane(width, { off: true });
    await step(w, m, 1);
    await frames(w, 1000);
    const words = await begin(w, m, kind), t0 = H().clock, said = words(), off = [];
    assert(said && (kind !== "bad" || said.startsWith("Not a pattern yet: (")) && m.safeHeld(), `(begun) (${width} px ${kind}: the words begun 1 s into the hold: ${JSON.stringify(said)}, held ${m.safeHeld()})`);
    let first = null;
    while (H().clock - t0 < 3000) {
      const ms = H().clock - t0, L = looks(w), now = words();
      if (now === null) off.push(`${ms} ms: the ${kind} words no longer standing (the scene)`);
      else if (L.ht !== whole(m, now) || L.amber !== null) off.push(`${ms} ms: the ${kind} words begun at 0 ms not on the whole line (drawn ${JSON.stringify(L.ht.slice(0, 44))}, amber ${JSON.stringify(L.amber)})`);
      else first ??= ms;
      await w.frame(100);
    }
    if (kind !== "lag") { S.call(w.root, "event", cx => m.filters.typeKey({ key: "escape" }, cx)); await w.frame(0); }
    noErrors(w);
    seen.push({ what: `${width} px ${kind}`, off, first, chars: [...said].length });
  }
  // ((FIX-2Cv7, item 2; REV-FIX-2Cv6's issue 3) And words that change inside the hold, begun 1 s before the step (filter.js
  // typingAt at each keystroke, fail's lagAt at each change of its words): (badin) "rg" typed, then "(" 1 s into the hold;
  // (morein) "r", then "g" (a further letter's match count); (lagin) comet-core's ask timed out (5 s), then another at 8 s;
  // (lagio) the timeout, then "comet-core isn't ready yet". Each from the change: the new words on the whole line from their
  // own first frame. (9eed961d: 2.0 s late for the typing ones, 2.1 s for the lag's, at all four widths.))
  const typed = async (w, m, t) => { S.call(w.root, "event", cx => { const F = m.filters; if (!F.typing) F.focus(cx); F.setText(t, cx); }); await w.frame(0); };
  const lagged = async (w, m, a, first) => { if (first) { w.core.timeout(); for (let i = 0; i < 3; i++) await w.frame(100); } S.call(w.root, "event", cx => m.fail(a, cx)); await w.frame(0); };
  for (const width of WIDTHS) for (const kind of ["badin", "morein", "lagin", "lagio"]) {
    const { w, m } = await dockedPane(width, { off: true });
    if (kind === "badin") await typed(w, m, "rg"); else if (kind === "morein") await typed(w, m, "r"); else await lagged(w, m, { code: "timeout", secs: 5 }, true);
    await frames(w, 1000);
    await step(w, m, 1);
    await frames(w, 1000);
    const words = kind.startsWith("lag") ? () => m.lag ?? null : () => (m.filters.typing ? m.filters.typingWords() : null), was = words();
    if (kind === "badin") await typed(w, m, "rg("); else if (kind === "morein") await typed(w, m, "rg");
    else if (kind === "lagin") await lagged(w, m, { code: "timeout", secs: 8 }, false); else await lagged(w, m, { code: "io", message: "comet-core isn't ready yet" }, false);
    const t0 = H().clock, said = words(), off = [];
    assert(said && said !== (kind === "morein" ? null : was) && (kind !== "badin" || said.startsWith("Not a pattern yet: rg(")) && m.safeHeld(), `(begun) (${width} px ${kind}: the words 1 s into the hold ${JSON.stringify(said)}, before ${JSON.stringify(was)}, held ${m.safeHeld()})`);
    let first = null;
    while (H().clock - t0 < 3000) {
      const ms = H().clock - t0, L = looks(w), now = words();
      if (now === null) off.push(`${ms} ms: the ${kind} words no longer standing (the scene)`);
      else if (L.ht !== whole(m, now) || L.amber !== null) off.push(`${ms} ms: the ${kind} words changed at 0 ms not on the whole line (drawn ${JSON.stringify(L.ht.slice(0, 44))}, amber ${JSON.stringify(L.amber)})`);
      else first ??= ms;
      await w.frame(100);
    }
    if (!kind.startsWith("lag")) { S.call(w.root, "event", cx => m.filters.typeKey({ key: "escape" }, cx)); await w.frame(0); }
    noErrors(w);
    seen.push({ what: `${width} px ${kind}`, off, first, chars: [...said].length });
  }
  for (const x of seen) console.log(`(begun) ${x.what} (${x.chars} characters): first drawn ${x.first === null ? "never" : `${x.first} ms after it began`}${x.off.length ? `; ${x.off.length} frames off` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.what}: ${x.off.slice(0, 2).join("; ")} (${x.off.length} frames off)`), [], `(begun) the typing words, a bad pattern's and the lag's, begun 1 s into a step's hold or changed then, drawn on the whole line from their own first frame, not after the hold`);
  pass(`(begun) at ${WIDTHS.join(", ")} px the search's typing words, a bad pattern's words and the lag words begun 1 s into a step's hold, or begun before it and changed then ("(" typed, a further letter, the lag's new words): each drawn on the whole line from its own first frame, the Safety words aside, as words said after a step are`);
}

// ---- rest: the +N falls at a counted process's rest, with no drop or take then (FIX-2Cv7, item 1) ----
// ((FIX-2Cv7, item 1; REV-FIX-2Cv6's issues 2 and 13, the lead's call, Dec 18 05:05) The +N counts a held-back process only
// while its cable would still be drawn with no cap (flow.js wire: its rest or end plus GONE_MS), and step counts again at
// the first such end (capTill), so the pill doesn't wait for a cable's drop or a take. 64 cargos touch every picture till
// 2.0 s, filling the cap; ld starts in picture 5 and reads obj/a.o and obj/b.o (held back, its rows lit with no cable),
// then nothing more; no picture after 2.0 s (comet takes the last one again once a second). Every frame, the drawn pill:
// (rest) Row life 10 s: +1 from the frame after picture 5's take until ld's rest plus GONE_MS (3.79 s; a frame's slack), none
// after, its rows still lit, every cargo's cable drawn and no take or drop near it (the next take at 4.01 s, the first drop
// at 5.29 s). (9eed961d: +1 to the scene's end; without the count at capTill, to the take at 4.01 s.)
// (floor) Row life 1 s, raised to 3 s by four clicks of its stepper at 2.4 s, after ld's rows have died: the pill +1 till
// they die, then none, the raise bringing nothing back, ld's touches at or below Row life's floor (rowlife.js: a change never
// brings a dead row back; flow.js wire's `last.t > floor`). (That test dropped: +1 again from the raise to 3.79 s, its rows
// dead.)
// (last) The cargos touch till 1.0 s and ld reads at 1.05 s, the newest touch: the cargos' cables rest and fade by 4.29 s,
// and nothing moves after, but ld's cable would still be drawn with no cap till 4.36 s: +1 till then (frames go on for it:
// flow.js moving), none after. (Without those frames, +1 to the next take.)
// (ended) No ld: sh, first listed already ended in the last picture (1.2 s), the cap full, is held back at that take: +1 till
// the take plus GONE_MS (its end as comet first drew it, plus its cable's fade), none after. (9eed961d: +1 till its row died,
// 10 s on; with no end for step's next count at that take, +1 to the next take, comet's once a second.)
if (on("rest")) {
  const T0 = 1_800_000_000_000, EVERY = 100, CAP = FLm.CABLES_MOST, LD = "ld-1@1", LS = T0 + 5 * EVERY - 30, LAST = 20, FRAME = 16;
  const HU = await import(modFile("hues"));
  const walk = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };
  const inColor = (el, c) => Boolean(el && c) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && v.toLowerCase().startsWith(String(c).toLowerCase()))));
  // (Each process's places are its touches since the picture before, its files and the picture's every touch so far.)
  const since = (pr, prev) => { pr._all = pr.places.slice(); pr.places = pr.places.filter(x => x[2] > prev); return pr; };
  const picAll = (seq, at, procs) => {
    const touched = new Map();
    for (const pr of procs) { for (const [p, did, t] of pr._all ?? pr.places) { let L = touched.get(p); if (!L) touched.set(p, L = []); L.push([pr.id, did, 1, t]); } delete pr._all; }
    const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3) }; });
    return { comet: 1, kind: "picture", seq, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 }, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
  };
  // (CK: the last picture the cargos touch in; LR: ld's first read, its start 10 ms before (none: no ld); SH: sh's start, read
  // and end ms after T0, or none.)
  const looks = (k, CK = LAST, LR = LS + 10, SH = null) => {
    const at = T0 + k * EVERY, prev = T0 + (k - 1) * EVERY, procs = [];
    for (let c = 0; c < CAP; c++) procs.push(since(procOf(`k-${c}@1`, 100 + c, "cargo", null, T0 - 50_000, null, [...Array(Math.min(k, CK) + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 20]), at), prev));
    if (at >= LR) { const l = since(procOf(LD, 900, "ld", null, LR - 10, null, [["obj/a.o", "read", LR], ["obj/b.o", "read", LR + 10]].filter(x => x[2] <= at), at), prev); l.argv = ["ld"]; l.argc = 1; procs.push(l); }
    if (SH && at >= T0 + SH.start) { const l = since(procOf(SHID, 901, "sh", null, T0 + SH.start, T0 + SH.end, [["tmp/x.o", "read", T0 + SH.read]].filter(x => x[2] <= at), at), prev); l.argv = ["sh"]; l.argc = 1; procs.push(l); }
    return picAll(6000 + k, at, procs);
  };
  const shiftTo = (q, d) => {
    q = JSON.parse(JSON.stringify(q)); q.at += d;
    for (const e of q.files) { e.last += d; for (const x of e.who) x[3] += d; }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] += d; for (const x of pr.trail) x[1] += d; for (const x of pr.places) x[2] += d; for (const x of pr.files) x[2] += d; }
    return q;
  };
  const seen = [], SHID = "sh-1@1";
  for (const how of ["rest", "floor", "last", "ended"]) {
    // ((ended) No ld: sh starts at 1.12 s, reads tmp/x.o and ends by 1.15 s, first listed, ended, in picture 12, the last; the
    // cargos touch till then. Held back at that take, it's counted till the take plus GONE_MS: its end as comet first drew it,
    // plus the fade its cable would have had with no cap.)
    const CK = how === "last" ? 10 : how === "ended" ? 12 : LAST, LR = how === "last" ? T0 + 1050 : how === "ended" ? Infinity : LS + 10, PICS = how === "last" ? 11 : how === "ended" ? 12 : LAST;
    const SH = how === "ended" ? { start: 1120, read: 1130, end: 1150 } : null, ID = how === "ended" ? SHID : LD, ROWS = how === "ended" ? ["tmp/x.o"] : ["obj/a.o", "obj/b.o"], who = ID.split("-")[0];
    const w = await layoutOn(how === "floor" ? { shared: { "comet.rowlife": 1 } } : {}), m = w.monitor(), base = H().clock + 100, rel = (t = H().clock) => (t - base) / 1000;
    const rowEl = (t, path) => { const k = m.L?.rowOf?.get(path), r = k === undefined ? null : m.L.row?.get(k); return r ? t.all.find(n => S.idOf(n) === r.id) ?? null : null; };
    const ev = [], D = [];
    let hooked = null, next = 0, raised = null, p5 = null;
    while (rel() <= 6.0) {
      while (next <= PICS && next * EVERY / 1000 <= rel()) { w.core.push(shiftTo(looks(next, CK, LR, SH), base - T0)); next++; }
      if (how === "floor" && raised === null && rel() >= 2.4) { raised = rel(); S.call(w.root, "event", cx => { for (let i = 0; i < 4; i++) m.rowLifeStep(1, cx); }); }
      const F0 = m.flow;
      if (F0 && hooked !== F0) {
        hooked = F0;
        const tk = F0.take.bind(F0), st = F0.step.bind(F0);
        // (Each take, and each step that dropped a cable; P5: the first take whose picture lists the one held back.)
        F0.take = (L, pic, now, o) => { const r = tk(L, pic, now, o); ev.push({ t: rel(now), what: "take", seq: Number(pic?.seq) }); if ((pic?.procs ?? []).some(p => p.id === ID) && p5 === null) p5 = rel(now); return r; };
        F0.step = now => { const n = new Set((F0.cables ?? []).map(c => c.id)), r = st(now); if ([...n].some(id => !F0.byId?.has(id))) ev.push({ t: rel(now), what: "drop" }); return r; };
      }
      const t = await w.frame(FRAME), F = m.flow;
      if (!F) continue;
      const pr = (m.pic?.procs ?? []).find(p => p.id === ID) ?? null, col = pr ? HU.procColor(pr) : null, pe = w.byId("flow-capped", t);
      D.push({ t: rel(), n: pe ? Number(String(text(pe)).replace(/[^0-9]/g, "")) || 0 : 0, cable: F.byId?.has(ID) === true, lit: ROWS.filter(p => inColor(rowEl(t, p), col)).length, placed: (F.cables ?? []).length });
    }
    noErrors(w);
    const BOUND = how === "ended" ? (p5 ?? NaN) + FLm.GONE_MS / 1000 : (LR + 10 + 3000 + FLm.GONE_MS - T0) / 1000;
    const off = [], slack = (FRAME + 1) / 1000;
    const diedAt = how === "floor" ? D.find(d => d.t > 1.0 && d.lit === 0)?.t ?? null : null;
    for (const d of D) {
      if (p5 === null || d.t <= p5 + slack) continue;
      if (d.cable) off.push(`${who}'s cable drawn at ${d.t.toFixed(3)} s with no touch since it was held back`);
      const end = how === "floor" ? diedAt ?? Infinity : BOUND;
      const want = d.t > end ? 0 : 1;
      if (d.n !== want && !(Math.abs(d.t - end) <= slack)) off.push(`+${d.n}, not +${want}, at ${d.t.toFixed(3)} s (${how === "floor" ? `ld's rows lit ${d.lit}${diedAt === null ? "" : `, dead from ${diedAt.toFixed(3)} s`}${raised !== null && d.t >= raised ? `, Row life raised at ${raised.toFixed(2)} s` : ""}` : `${who}'s ${how === "ended" ? "end" : "rest"} plus GONE_MS ${BOUND.toFixed(3)} s, its rows lit ${d.lit}, ${d.placed} cables placed`})`);
      if (how === "floor" && raised !== null && d.t >= raised && d.lit) off.push(`ld's rows drawn lit again at ${d.t.toFixed(3)} s after Row life was raised (the scene)`);
    }
    // (The scene: in (rest) ld's rows lit and every cable drawn through its rest, in (last) its rows lit and no cable placed,
    // in (ended) every cargo's cable drawn, no take or drop near the end; in (floor) its rows died before the raise.)
    const near = ev.filter(e => e.t > BOUND - 0.05 && e.t < BOUND + 0.15).map(e => `${e.what} at ${e.t.toFixed(3)} s`);
    if (how !== "floor") {
      const at = D.filter(d => Math.abs(d.t - BOUND) <= 0.05);
      if (near.length) off.push(`(the scene) ${near.join(", ")} near ${who}'s ${how === "ended" ? "end" : "rest"} plus GONE_MS`);
      if (!at.length || at.some(d => (how !== "ended" && d.lit < 2) || (how === "last" ? d.placed > 0 : d.placed < CAP))) off.push(`(the scene) ${how === "last" ? "ld's rows not drawn, or a cable still placed," : how === "ended" ? "the cargos' cables not drawn" : "ld's rows or the cargos' cables not drawn"} through its ${how === "ended" ? "end" : "rest"}: ${JSON.stringify(at[0] ?? null)}`);
    } else if (diedAt === null || !(diedAt < raised)) off.push(`(the scene) ld's rows died at ${diedAt}, Row life raised at ${raised}`);
    const ones = D.filter(d => d.n === 1);
    seen.push({ how, off: [...new Set(off)], from: ones[0]?.t ?? null, to: ones.at(-1)?.t ?? null, diedAt, raised, BOUND });
  }
  for (const x of seen) console.log(`(rest) (${x.how}) the pill +1 from ${x.from?.toFixed(3)} s to ${x.to?.toFixed(3)} s${x.how === "floor" ? `, ld's rows dead from ${x.diedAt?.toFixed(3)} s, Row life raised at ${x.raised?.toFixed(2)} s` : `, its ${x.how === "ended" ? "end" : "rest"} plus GONE_MS at ${x.BOUND.toFixed(3)} s`}${x.off.length ? `; off: ${x.off.slice(0, 2).join("; ")} (${x.off.length})` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `(${x.how}) ${x.off.slice(0, 3).join("; ")} (${x.off.length} frames off)`), [], `(rest) the +N counting a held-back process only while its cable would still be drawn with no cap and its rows lit with no cable live: gone in the frame after its rest or end plus GONE_MS with no drop or take then, and never back when Row life is raised over its dead rows`);
  pass(`(rest) ld held back at its reads, the cap full of drawn cables: the pill gone with its rest plus GONE_MS (${seen[0].BOUND.toFixed(2)} s), no drop or take then, its rows still lit; with Row life 1 s, gone as its rows died and not back when Row life was raised to 3 s over them; its read the newest touch, gone with its rest plus GONE_MS (${seen[2].BOUND.toFixed(2)} s) after every cable had faded; sh first drawn ended and held back, gone with its end plus GONE_MS (${seen[3].BOUND.toFixed(2)} s)`);
}

// ---- fold: a folder closed by hand that stands for a sensitive file red from ⚠'s frame (FIX-2Cv7, item 3) ----
// ((FIX-2Cv7, item 3; REV-FIX-2Cv6's issue 4, older) nvim, typed in the terminal's shell, reads cfg/app.toml every picture;
// cfg/ is closed by hand at picture 8 (it gives way only to another run's touch, so it keeps standing for what's in it);
// the cats run from nvim (:!cat) and read cfg/.env, an alert: (one) cat-a alone in picture 15, (two) cat-a and cat-b 200 ms
// apart; (dead) cat-a's alert at picture 5 lit and dead with Row life 1 s, cat-b reading .env at picture 40. Every frame from
// picture 15 (38 in (dead)): the closed cfg/ and the project row above it drawn red from the frame ⚠ first counts the alert
// (a frame's slack), never before it, and ⚠ never falling back while the alerts live (1, 0, 1). (9eed961d and 55344d63: cfg/
// and the project row plain 304 ms after ⚠ and the files Inspector showed it, till nvim's part lit.))
if (on("fold")) {
  const LK = await import(modFile("look"));
  const T0 = 1_800_000_000_000, EVERY = 100, ENV = "cfg/.env", FRAME = 16, RED = LK.RED.toLowerCase(), SBG = LK.SENS_BG.toLowerCase();
  const walk = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };
  const anyRed = el => Boolean(el) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && (v.toLowerCase().startsWith(RED) || v.toLowerCase() === SBG))));
  const shiftF = (q0, d) => { const q = JSON.parse(JSON.stringify(q0)), mv = x => typeof x === "number" ? x + d : x; q.at = mv(q.at);
    for (const e of q.files) { e.last = mv(e.last); for (const x of e.who) x[3] = mv(x[3]); }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] = mv(pr[k]); for (const x of pr.trail) x[1] = mv(x[1]); for (const x of pr.places) x[2] = mv(x[2]); for (const x of pr.files) x[2] = mv(x[2]); }
    for (const a of q.alerts) a.at = mv(a.at); return q; };
  const scene = (k, cats) => {
    const at = T0 + k * EVERY, procs = [], touched = new Map(), alerts = [];
    const touch = (path, id, did, t) => { let L = touched.get(path); if (!L) touched.set(path, L = []); L.push([id, did, 1, t]); };
    const one = (id, pid, name, started, ended, places, parent = null) => {
      const pl = places.filter(x => x[2] <= at);
      for (const [p, did, t] of pl) touch(p, id, did, t);
      procs.push({ ...PROC, id, pid, name, argv: [name], argc: 1, parent, running: ended === null || ended > at, started, ended: ended !== null && ended <= at ? ended : null, at: pl.at(-1)?.[0] ?? null,
        trail: pl.map(([p, , t]) => [p, t]), places: pl.filter(x => x[2] > at - EVERY).map(([p, did, t]) => [p, did, t]), files: pl.map(([p, , t]) => [p, 1, t]), read: pl.length, written: 0, last30: Z30() });
    };
    procs.push({ ...PROC, id: "sh-1@1", pid: 800, name: "zsh", argv: ["zsh"], argc: 1, parent: null, running: true, started: T0 - 5000, ended: null, at: null, trail: [], places: [], files: [], read: 0, written: 0, last30: Z30() });
    one("ed-1@1", 801, "nvim", T0 - 1000, null, [...Array(k + 1).keys()].slice(-10).flatMap(j => [[`src/m${j % 4}.rs`, "read", T0 + j * EVERY - 30], ["cfg/app.toml", "read", T0 + j * EVERY - 28]]), "sh-1@1");
    for (const [id, k0] of cats) {
      if (k < k0) continue;
      const t = T0 + k0 * EVERY - 20;
      one(id, 900 + k0 + Number(id.slice(4, 5).charCodeAt(0)), "cat", t - 10, t + 30, [[ENV, "read", t]], "ed-1@1");
      alerts.push({ path: ENV, proc: id, at: t });
    }
    const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 5), ...(path === ENV ? { sensitive: true } : {}) }; });
    return { comet: 1, kind: "picture", seq: 3000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 }, files, outside: [], procs, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
  };
  const seen = [];
  // ((dead) Row life 1 s: cat-a's alert at picture 5 lit and dead, cat-b reading .env at picture 40; judged from picture 38:
  // cat-a's dead read, its alert still in the picture's alerts (comet-core keeps 200), stands in for nothing.)
  for (const [what, cats, from, life] of [["(one) cat-a alone", [["cat-a@1", 15]], 15, null], ["(two) cat-a and cat-b 200 ms apart", [["cat-a@1", 15], ["cat-b@1", 17]], 15, null],
    ["(dead) cat-a's alert lit and dead (Row life 1 s), cat-b reading .env at picture 40", [["cat-a@1", 5], ["cat-b@1", 40]], 38, 1]]) {
    const w = await layoutOn(life ? { shared: { "comet.rowlife": life } } : {}), m = w.monitor(), base = H().clock + 100, rel = (t = H().clock) => (t - base) / 1000;
    const D = [], LASTF = from + 25;
    let k = 0, folded = null;
    // ((dead) Till 5.6 s: cat-b's alert row lives 1 s from its light, about 5.0 s.)
    while (rel() <= (life ? 5.6 : LASTF * EVERY / 1000 + 1.0)) {
      while (k <= LASTF && k * EVERY / 1000 <= rel()) { w.core.push(shiftF(scene(k, cats), base - T0)); k++; }
      const t = await w.frame(FRAME);
      if (!m.L || !m.flow) continue;
      if (folded === null && k >= 3) {
        const ck = m.L.rowOf?.get("cfg/app.toml"), cr = ck === undefined ? null : m.L.row.get(ck), dk = cr?.parent ?? null, d = dk == null ? null : m.L.row.get(dk);
        if (d && d.kind === "dir") { S.call(w.root, "event", cx => m.toggleRow(d, cx)); await w.frame(0); folded = d.key; }
        continue;
      }
      if (folded === null || k < from) continue;
      const own = m.L.row.get(folded) ?? null, par = own?.parent == null ? null : m.L.row.get(own.parent);
      const el = r => r ? t.all.find(n => S.idOf(n) === r.id) ?? null : null;
      const chip = Number(String(text(w.byId("top-kind:alert", t) ?? null)).replace(/[^0-9]/g, "")) || 0;
      D.push({ t: rel(), closed: own?.closed === true, cfg: anyRed(el(own)), top: anyRed(el(par)), chip, env: FLm.rowFor(m.L, ENV)?.key === folded });
    }
    noErrors(w);
    const off = [], slack = (FRAME + 1) / 1000, chipAt = D.find(d => d.chip >= 1)?.t ?? null;
    if (folded === null || !D.length || !D.every(d => d.closed)) off.push(`(the scene) cfg/ closed by hand ${folded ?? "never"}, still closed ${D.every(d => d.closed)}`);
    if (!D.some(d => d.env)) off.push("(the scene) cfg/.env never folded in the closed cfg/");
    if (life && (D[0]?.chip !== 0 || D[0]?.cfg)) off.push(`(the scene) cat-a's alert not gone by picture ${from}: ⚠ ${D[0]?.chip}, cfg/ ${D[0]?.cfg ? "red" : "plain"}`);
    if (chipAt === null) off.push("(the scene) ⚠ never counted the alert");
    for (let i = 0; i < D.length; i++) {
      const d = D[i];
      if (chipAt !== null && d.t >= chipAt + slack && (!d.cfg || !d.top)) off.push(`${!d.cfg ? "the closed cfg/" : "the project row"} plain at ${d.t.toFixed(3)} s, ⚠ ${d.chip} from ${chipAt.toFixed(3)} s`);
      if ((d.cfg || d.top) && (chipAt === null || d.t < chipAt - slack)) off.push(`${d.cfg ? "the closed cfg/" : "the project row"} red at ${d.t.toFixed(3)} s before ⚠ counts the alert`);
      if (i > 0 && d.chip < D[i - 1].chip) off.push(`⚠ ${D[i - 1].chip} -> ${d.chip} at ${d.t.toFixed(3)} s`);
    }
    const cfgAt = D.find(d => d.cfg)?.t ?? null;
    seen.push({ what, off: [...new Set(off)], chipAt, cfgAt });
  }
  for (const x of seen) console.log(`(fold) ${x.what}: ⚠ from ${x.chipAt?.toFixed(3)} s, the closed cfg/ red from ${x.cfgAt?.toFixed(3)} s${x.off.length ? `; off: ${x.off.slice(0, 2).join("; ")} (${x.off.length})` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.what}: ${x.off.slice(0, 3).join("; ")} (${x.off.length} frames off)`), [], `(fold) a folder closed by hand that stands for an alert's file, and the project row above it, drawn red from the frame ⚠ counts the alert, never before, ⚠ never falling`);
  pass(`(fold) cfg/ closed by hand, nvim reading inside it, :!cat .env from nvim (one alert, two 200 ms apart, and one after an alert lit and dead): the closed cfg/ and the project row red from ⚠'s frame (${seen.map(x => `${x.cfgAt?.toFixed(2)} s`).join(", ")}), ⚠ never falling`);
}

// ---- ended: notes about a state end when it changes; one held by a step comes back only with a second left (FIX-2Cv7, item 5) ----
// ((FIX-2Cv7, item 5; REV-FIX-2Cv6's issues 8 and 9, the lead's call) A docked pane at 565 px (his Mac's RAM pane), by the
// drawn text at every 100 ms frame:
// (track) a HEAP row dropped on the pane: "Tracking zsh in comet: only its comets show …"; another copy stops the tracking
//   (comet.track written null, as its ✕ does) 2.5 s on, with a step coming on 1 s after the note and with none: the note not
//   drawn from the frame after the stop. (9eed961d: back 4.0-5.9 s after the hold, or on to 5.9 s with no step.)
// (track2) the HEAP row of a terminal of another space: the pane pointed there first, then tracking it, the note's state
//   true as it's said (its first test read this.tracked(), null until the view takes the new space, so it was left off and
//   the note stood its 6 s: the canary copy's finding); the stop 2.5 s on, no picture of that space yet, so nothing draws
//   the line again but the looks at the note's state: gone from the frame after.
// (untrack) the chip's ✕ here: "Stopped tracking zsh: every comet shows again …"; another copy tracks it again 1 s on: gone
//   from the next frame.
// (life) Row life's › at its longest: "Row life: 10 s, the longest"; another copy (Settings) sets it to 5 s 1 s on: gone
//   from the next frame.
// (alerts) the ⚠ chip's click with no alert: "No alerts since you last looked"; a picture with an alert 1 s on: gone from the
//   frame that draws it.
// (fits) "… › Follow" on a list that fits (it can't wait: its next layout follows again, screen.js fit): the answer says so,
//   "Follow stays on: the whole list is in view", drawn its 6 s, the list following. (The first build said "Follow waits: …",
//   untrue, and ended it at the next layout 1 s on, at once after a resize: the canary copy's b2 run.)
// (late) a double-click's answer said, a step on 2.8 s, 2.5 s and 1.5 s later: after the hold it comes back only with a second
//   or more of its 6 s left (the last), else it ends with the hold. (9eed961d: back for 150 and 450 ms.) (fit) At 754 px (his
//   PC) a note that fits beside step 1's words, the step 2.8 s in: drawn whole beside them to its 6 s end (never held).
// (looks) the looks at a note's state every 100 ms (main.js noteLook) run only while the line draws the note and the view is
//   drawn: (hold) none from 150 ms after a step's frame to its hold's end (the note waits out the hold), again once it's back,
//   none after its 6 s; (away) none while the pane's tab isn't shown (1.5 s), again once back; (away2) the tracking stopped
//   by another copy while away: no note from the first frame back.)
if (on("ended")) {
  const W0 = 565, NOTE_MS = main.NOTE_MS, HOLD = 3000;
  const D = await import(modFile("draw")), LK = await import(modFile("look"));
  const looks = w => ({ ht: text(w.byId("hint-text")) ?? "", amber: w.byId("hint-safety") ? text(w.byId("hint-safety")) : null });
  // (A pointer event over the pane: its local place and bounds, as Herdr hands them (main.js inside).)
  const ev = (x, y, o = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: { x: 0, y: 0, width: W0, height: 800 }, modifiers: {}, ...o });
  const SOLO = { ...riftSpace(), id: "sp5010e0000000000000000000000000aa", index: 2, name: "solo", active: false, tabs: [{ id: "tb9", index: 1, name: "1", active: true }] };
  // (A HEAP row of SPACE's terminal T let go on the pane, as RAM's side column drags it.)
  const drop = async (w, space, t) => {
    S.setShared("ram.track.drag", { at: Date.now(), space, terminal: t, label: "zsh" });
    await w.frame(10);
    w.fire(w.tree().root, "on_window_mouse_move", ev(200, 200, { pressed_button: "left" }));
    await w.frame(10);
    w.fire(w.tree().root, "on_window_mouse_up:left", ev(200, 200, { button: "left", click_count: 1 }));
    await w.frame(10);
    S.setShared("ram.track.drag", null);
    await w.frame(10);
  };
  const seen = [];
  // (Frames 100 ms apart for MS from now: whether WORDS are drawn on the line, at each frame's time from T0.)
  const frames = async (w, t0, ms, words, act = null) => { const out = []; const end = H().clock + ms; while (H().clock < end) { if (act) await act(H().clock - t0); out.push({ ms: H().clock - t0, on: looks(w).ht.startsWith(words.slice(0, 30)) }); await w.frame(100); } return out; };
  for (const how of ["track", "track0", "track2", "untrack", "life", "alerts", "fits"]) {
    const { w, m } = await dockedPane(W0, { off: true, ...(how === "track2" ? { spaces: [riftSpace(), SOLO] } : {}) });
    const RIFT = riftSpace().id;
    let words = null, t0 = null, at = null;
    if (how.startsWith("track") || how === "untrack") {
      await drop(w, how === "track2" ? SOLO.id : RIFT, how === "track2" ? "t9" : "t1");
      if (how === "untrack") { S.call(w.root, "event", cx => m.untrack(cx)); await w.frame(0); }
    } else if (how === "life") {
      S.call(w.root, "event", cx => m.rowLifeStep(1, cx)); await w.frame(0);
    } else if (how === "fits") {
      S.call(w.root, "event", cx => m.treeFollow(cx)); await w.frame(0);
    } else {
      S.call(w.root, "event", cx => m.treeAlert(cx)); await w.frame(0);
    }
    words = m.note?.text ?? null; t0 = H().clock;
    const off = [];
    if (!words) { noErrors(w); seen.push({ what: how, off: ["(the scene) no note said"], words }); continue; }
    if ((how.startsWith("track") && !words.startsWith("Tracking zsh in comet")) || (how === "untrack" && !words.startsWith("Stopped tracking zsh")) || (how === "life" && !/the longest$/.test(words)) || (how === "alerts" && words !== "No alerts since you last looked")) off.push(`(the scene) the note ${JSON.stringify(words)}`);
    if (how === "fits") {
      // ((fits) Its answer drawn at every frame for its 6 s, the list following; no change made.)
      const FITS = "Follow stays on: the whole list is in view", miss = [];
      if (words !== FITS) off.push(`the answer ${JSON.stringify(words)}, not ${JSON.stringify(FITS)}`);
      while (H().clock - t0 < NOTE_MS - 100) { const L = looks(w); if (L.ht !== FITS && miss.length < 3) miss.push(`${H().clock - t0} ms: ${JSON.stringify(L.ht)}`); await w.frame(100); }
      if (!(m.list.scroll.max <= 0) || !m.followOn()) off.push(`(the scene) the list ${m.list.scroll.max <= 0 ? "fits" : "doesn't fit"}, follow ${m.followOn() ? "on" : "waiting"}`);
      noErrors(w);
      seen.push({ what: how, off: [...off, ...miss.map(x => `the answer not drawn at ${x}`)], words });
      continue;
    }
    const change = how.startsWith("track") ? 2500 : 1000;
    const runs = await frames(w, t0, 5000, words ?? "", async ms => {
      if (how === "track" && ms >= 1000 && !m.safe?.step) { S.call(w.root, "event", cx => m.safeStep(1, cx)); await w.frame(0); }
      if (at === null && ms >= change) {
        at = H().clock - t0;
        if (how.startsWith("track")) S.call(w.root, "event", () => S.setShared("comet.track", null));
        else if (how === "untrack") S.call(w.root, "event", () => S.setShared("comet.track", { space: RIFT, terminal: "t1", label: "zsh", at: Date.now() }));
        else if (how === "life") S.call(w.root, "event", () => S.setShared("comet.rowlife", 5));
        else {
          const T = H().clock, cat = { id: "cat-z@1", pid: 990, name: "cat", argv: ["cat"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: false, started: T - 50, ended: T - 10, count: 1, at: ".env",
            trail: [[".env", T - 30]], files: [[".env", 1, T - 30]], places: [[".env", "read", T - 30]], skipped: 0, read: 1, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false };
          const prev = m.pic;
          w.core.push({ ...JSON.parse(JSON.stringify(prev)), seq: Number(prev.seq) + 1, at: T, procs: [...prev.procs, cat], files: [...prev.files, { path: ".env", did: "read", last: T - 30, score: 1, who: [["cat-z@1", "read", 1, T - 30]], sensitive: true }], alerts: [{ path: ".env", proc: "cat-z@1", at: T - 30 }], unseen: 1 });
        }
      }
    });
    noErrors(w);
    const stillOn = runs.filter(r => at !== null && r.ms >= at + 200 && r.on);
    if (at === null) off.push("(the scene) no change made");
    if (how === "alerts" && !((m.pic?.unseen ?? 0) > 0)) off.push(`(the scene) no alert came (unseen ${m.pic?.unseen})`);
    if (how === "track2" && m.space?.id !== SOLO.id) off.push(`(the scene) the pane shows ${m.space?.id}, not solo`);
    if (!runs.some(r => r.ms < (at ?? 0) && r.on) && how !== "track") off.push("(the scene) the note never drawn before the change");
    for (const r of stillOn.slice(0, 3)) off.push(`the note drawn at ${r.ms} ms, its state changed at ${at} ms`);
    seen.push({ what: how, off, words, at });
  }
  // (late) The answer's come-back after a hold: back only with NOTE_BACK_MS (about a second) left.
  for (const gap of [2800, 2500, 1500]) {
    const { w, m } = await dockedPane(W0, { off: true });
    S.call(w.root, "event", cx => m.edit(cx)); await w.frame(0);
    const said = m.note?.text ?? "", t0 = H().clock, off = [];
    let stepped = false, after = 0;
    while (H().clock - t0 <= NOTE_MS + 1000) {
      const ms = H().clock - t0;
      if (!stepped && ms >= gap) { S.call(w.root, "event", cx => m.safeStep(1, cx)); stepped = true; await w.frame(0); }
      if (stepped && ms > gap + HOLD + 100 && looks(w).ht === said) after++;
      await w.frame(50);
    }
    noErrors(w);
    const left = NOTE_MS - gap - HOLD, want = left >= 1000;
    if (!said) off.push("(the scene) no answer said");
    if (want && after < 10) off.push(`the answer back ${after} frames after the hold with ${left} ms left`);
    if (!want && after > 0) off.push(`the answer back ${after * 50} ms after the hold with ${left} ms left`);
    seen.push({ what: `late ${gap}`, off, words: said });
  }
  // (fit) A note that fits beside step 1's words at 754 px, the step 2.8 s in: beside them, whole, to its 6 s end.
  {
    const { w, m } = await dockedPane(754, { off: true });
    const NOTE = "Copied the path: src/f3.rs";
    S.call(w.root, "event", cx => m.say(NOTE, cx)); await w.frame(0);
    const t0 = H().clock, off = [];
    let stepped = false, fits = null, n = 0;
    while (H().clock - t0 < NOTE_MS - 100) {
      if (!stepped && H().clock - t0 >= 2800) {
        S.call(w.root, "event", cx => m.safeStep(1, cx)); stepped = true; await w.frame(0);
        const sw = m.safeWords(), SB = m.safeBox(), room = m.winW - (LK.textW(sw, SB.size) + SB.pl + SB.pr);
        fits = D.hintWhole({ text: NOTE, click: null }, room, true, m.treeOn());
      }
      if (stepped) { n++; const L = looks(w); if ((L.ht !== NOTE || !L.amber) && off.length < 3) off.push(`${H().clock - t0} ms: the note not drawn beside the amber words (${JSON.stringify(L)})`); }
      await w.frame(50);
    }
    noErrors(w);
    if (!fits) off.unshift("(the scene) the note doesn't fit beside step 1's words at 754 px");
    if (n < 50) off.unshift(`(the scene) ${n} frames after the step`);
    seen.push({ what: "fit 754", off, words: NOTE });
  }
  // (looks) The looks (main.js noteLook) counted at each call, by their time from the note.
  for (const how of ["hold", "away", "away2"]) {
    const { w, m } = await dockedPane(W0, { off: true });
    const RIFT = riftSpace().id;
    await drop(w, RIFT, "t1");
    const words = m.note?.text ?? "", t0 = H().clock, off = [], at = [], look0 = m.noteLook;
    if (!words.startsWith("Tracking zsh in comet")) off.push(`(the scene) the note ${JSON.stringify(words)}`);
    m.noteLook = n => { at.push(H().clock - t0); return look0.call(m, n); };
    let t1 = null, t2 = null, held = null, back = null;
    while (H().clock - t0 < NOTE_MS + 1000) {
      const ms = H().clock - t0;
      if (t1 === null && ms >= 1000) {
        if (how === "hold") { S.call(w.root, "event", cx => m.safeStep(1, cx)); await w.frame(0); }
        else { H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })]; S.call(w.root, "event", cx => cx.notify()); }
        t1 = H().clock - t0;
      }
      if (how === "hold" && held === null && t1 !== null && ms >= t1 + 500) held = looks(w).ht.startsWith(words.slice(0, 30));
      if (how === "away2" && t1 !== null && t2 === null && ms >= 1500 && m.tracked()) S.call(w.root, "event", () => S.setShared("comet.track", null));
      if (how !== "hold" && t2 === null && ms >= 2500) { H().spaces = [riftSpace()]; S.call(w.root, "event", cx => cx.notify()); await w.frame(0); t2 = H().clock - t0; back = looks(w).ht.startsWith(words.slice(0, 30)); }
      await w.frame(50);
    }
    noErrors(w);
    const n = (a, b) => at.filter(t => t > a && t < b).length, end = NOTE_MS;
    if (how === "hold") {
      if (held !== false) off.push(`(the scene) the note drawn in the step's hold (${held})`);
      if (n(t1 + 150, t1 + HOLD - 100)) off.push(`${n(t1 + 150, t1 + HOLD - 100)} looks in the step's hold, the note not drawn`);
      if (n(t1 + HOLD + 300, end - 200) < 5) off.push(`${n(t1 + HOLD + 300, end - 200)} looks once it's back after the hold`);
    } else {
      if (n(t1 + 150, t2)) off.push(`${n(t1 + 150, t2)} looks while the pane's tab isn't shown`);
      if (how === "away" && !back) off.push("(the scene) the note not drawn in the first frame back");
      if (how === "away" && n(t2 + 200, end - 200) < 5) off.push(`${n(t2 + 200, end - 200)} looks once back`);
      if (how === "away2" && back) off.push("the note drawn in the first frame back, the tracking stopped while away");
      if (how === "away2" && n(t2 + 150, end + 1000)) off.push(`${n(t2 + 150, end + 1000)} looks after the first frame back, the note ended`);
    }
    if (n(end + 150, end + 1000)) off.push(`${n(end + 150, end + 1000)} looks after the note's ${end} ms`);
    // (One look a NOTE_CHECK_MS at most: a single chain of them.)
    const most = Math.max(0, ...at.map(t => n(t - 1, t + 1000)));
    if (most > 11) off.push(`${most} looks within a second`);
    seen.push({ what: `looks ${how}`, off, words: `${at.length} looks` });
  }
  for (const x of seen) console.log(`(ended) ${x.what}: ${JSON.stringify(String(x.words).slice(0, 50))}${x.at != null ? ` (changed at ${x.at} ms)` : ""}${x.off.length ? `; off: ${x.off.slice(0, 2).join("; ")} (${x.off.length})` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.what}: ${x.off.slice(0, 3).join("; ")}`), [], `(ended) a note that says how something stands gone from the frame after it changes, a note held by a step back after it only with a second or more left, and its state looked at only while it's drawn`);
  pass(`(ended) at ${W0} px the tracking note gone once another copy stopped the tracking (with a step and without, and after a drop that pointed the pane at another space), the untrack note once another copy tracked again, Row life's "the longest" once another copy set it shorter, "No alerts since you last looked" once an alert came; "… › Follow" on a list that fits answered as it stands; a double-click's answer back after a step's hold only with a second left, one that fits beside the step's words kept to its end; the looks at its state only while the line and the view draw it`);
}

// ---- carried: clear() lets the old view's carried touches go (FIX-2Cv7, item 6) ----
// ((FIX-2Cv7, item 6; REV-FIX-2Cv6's Nit 11) ld reads obj/a.o alone at 0.09 s, its cable drawn (what it carries recorded:
// flow.js carried); 64 cargos join at 0.5 s reading every picture, ld keeping its seat; at 1.0 s the flow lets its picture go
// (flow.letGo, as main.js follow and fail do) and takes it again, every cable a newcomer: the cargos' newer touches take the
// 64 places and ld is held back, with no touch since. Every frame from that take: the pill +1 till ld's rest plus GONE_MS
// (3.39 s: its cable would still be drawn with no cap), +0 after; ld's cable drawn before the let-go and not after, its row
// lit in its colour, 64 cables drawn. (b50ea78a: +1 at that take, 0 from the next, 100 ms on: the old view's carried touch
// was kept, so ld counted as carried.))
if (on("carried")) {
  const CAP = FLm.CABLES_MOST, EVERY = 100, LD = "ld-1@1", FRAME = 16;
  const HU = await import(modFile("hues"));
  const walk = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };
  const inColor = (el, c) => Boolean(el && c) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && v.toLowerCase().startsWith(String(c).toLowerCase()))));
  const since = (pr, prev) => { pr._all = pr.places.slice(); pr.places = pr.places.filter(x => x[2] > prev); return pr; };
  const picAll = (seq, at, procs) => {
    const touched = new Map();
    for (const pr of procs) { for (const [p, did, t] of pr._all ?? pr.places) { let L = touched.get(p); if (!L) touched.set(p, L = []); L.push([pr.id, did, 1, t]); } delete pr._all; }
    const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3) }; });
    return { comet: 1, kind: "picture", seq, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 }, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
  };
  const w = await layoutOn(), m = w.monitor(), base = H().clock + 100, rel = (t = H().clock) => (t - base) / 1000;
  const LR = base + 90, CARGO = 0.5, LETGO = 1.0, j0 = Math.round(CARGO * 1000 / EVERY);
  // (Picture K at base + K * EVERY: ld, its one read at LR; from CARGO the 64 cargos, each reading at every picture.)
  const look = k => {
    const at = base + k * EVERY, prev = base + (k - 1) * EVERY, procs = [];
    if (rel(at) >= CARGO) for (let c = 0; c < CAP; c++) procs.push(since(procOf(`k-${c}@1`, 100 + c, "cargo", null, base + CARGO * 1000 - 50, null, [...Array(k - j0 + 1).keys()].map(j => [`app/c${c}/a${(j0 + j) % 4}.rs`, "read", base + (j0 + j) * EVERY - 20]).slice(-10), at), prev));
    const l = since(procOf(LD, 900, "ld", null, LR - 10, null, [["obj/a.o", "read", LR]], at), prev); l.argv = ["ld"]; l.argc = 1; procs.push(l);
    return picAll(7000 + k, at, procs);
  };
  const rowEl = (t, path) => { const k = m.L?.rowOf?.get(path), r = k === undefined ? null : m.L.row?.get(k); return r ? t.all.find(n => S.idOf(n) === r.id) ?? null : null; };
  const D = [], takes = [];
  let next = 1, hooked = null, went = null;
  while (rel() <= 4.5) {
    while (next * EVERY / 1000 <= rel() && next <= 45) w.core.push(look(next++));
    if (went === null && rel() >= LETGO) { S.call(w.root, "event", () => m.flow.letGo()); went = rel(); }
    const F0 = m.flow;
    if (F0 && hooked !== F0) { hooked = F0; const tk = F0.take.bind(F0); F0.take = (L, pic, now, o) => { const r = tk(L, pic, now, o); takes.push(rel(now)); return r; }; }
    const t = await w.frame(FRAME), F = m.flow;
    if (!F) continue;
    const pr = (m.pic?.procs ?? []).find(p => p.id === LD) ?? null, pe = w.byId("flow-capped", t);
    D.push({ t: rel(), n: pe ? Number(String(text(pe)).replace(/[^0-9]/g, "")) || 0 : 0, cable: F.byId?.has(LD) === true, lit: inColor(rowEl(t, "obj/a.o"), pr ? HU.procColor(pr) : null), placed: (F.cables ?? []).length });
  }
  noErrors(w);
  const first = takes.find(x => went !== null && x >= went) ?? null, BOUND = (LR + 3000 + FLm.GONE_MS - base) / 1000, slack = (FRAME + 1) / 1000, off = [];
  if (first === null) off.push("(the scene) no take after the let-go");
  if (!D.some(d => d.t < (went ?? 0) && d.cable)) off.push("(the scene) ld's cable never drawn before the let-go");
  for (const d of D) {
    if (first === null || d.t <= first + slack) continue;
    if (d.cable) { off.push(`(the scene) ld's cable drawn at ${d.t.toFixed(3)} s, after the let-go`); continue; }
    if (d.t < BOUND - 0.05 && (!d.lit || d.placed < CAP)) off.push(`(the scene) at ${d.t.toFixed(3)} s ld's row ${d.lit ? "lit" : "not lit"}, ${d.placed} cables drawn`);
    const want = d.t > BOUND ? 0 : 1;
    if (d.n !== want && !(Math.abs(d.t - BOUND) <= slack)) off.push(`+${d.n}, not +${want}, at ${d.t.toFixed(3)} s`);
  }
  const ones = D.filter(d => first !== null && d.t > first && d.n === 1);
  console.log(`(carried) the let-go at ${went?.toFixed(3)} s, its take at ${first?.toFixed(3)} s; the pill +1 from ${ones[0]?.t.toFixed(3)} s to ${ones.at(-1)?.t.toFixed(3)} s (ld's rest plus GONE_MS ${BOUND.toFixed(3)} s)`);
  assert.deepEqual([...new Set(off)].slice(0, 6), [], `(carried) ld held back after the flow let its picture go and took it again: the pill +1 till ld's rest plus GONE_MS, its rows lit, then +0 (${off.length} frames off)`);
  pass(`(carried) ld's cable drawn, the flow's picture let go and taken again with 64 cargos: ld held back with no touch since, the pill +1 from that take (${first?.toFixed(2)} s) to its rest plus GONE_MS (${BOUND.toFixed(2)} s), then gone: the old view's carried touch let go with clear()`);
}

// ---- onscreen: a row still drawn on its way out keeps its look when the next layout brings it back (REV-FIX-2Cv7's issue 1) ----
// (fix2cv red's rhythm: a picture every 100 ms; nvim reads src/m0..m3.rs one every 500 ms till 1.5 s (its ripples never pile
// up, so its next one starts at once), cat-a reads doc/a.md at 0.48 s; the engine leaves doc/a.md out of the picture at
// 2.5 s (files_left 1); nvim reads it again in a picture (back) 40 ms later, while the row is still drawn going, or (gone)
// 1 s later, the row gone from the screen. Each frame 16 ms apart: the row's life div (its frame and fill: the toucher's
// tint, or plain).)
if (on("onscreen")) {
  const T0 = 1_800_000_000_000, EVERY = 100, DOC = "doc/a.md", A0 = 5, OUT0 = 25, FRAME = 16, PLAIN = "#111c16";
  const seen = [];
  for (const [label, GAP, RET] of [["(back)", 1, 40], ["(gone)", 10, 1000]]) {
    const B0 = OUT0 + GAP, LAST = B0 + 20, atOf = k => T0 + (k === B0 ? OUT0 * EVERY + RET : k * EVERY), tB = atOf(B0) - 10;
    const scene = k => {
      const at = atOf(k), prev = k > 0 ? atOf(k - 1) : -Infinity, out = k >= OUT0 && k < B0, procs = [], touched = new Map();
      const one = (id, pid, name, started, ended, places) => {
        const pl = places.filter(x => x[2] <= at);
        for (const [p, did, t] of pl) if (!(p === DOC && out)) { let L = touched.get(p); if (!L) touched.set(p, L = []); L.push([id, did, 1, t]); }
        procs.push({ ...PROC, id, pid, name, argv: [name], argc: 1, parent: null, running: ended === null || ended > at, started, ended: ended !== null && ended <= at ? ended : null, at: pl.at(-1)?.[0] ?? null,
          trail: pl.map(([p, , t]) => [p, t]), places: pl.filter(x => x[2] > prev).map(([p, did, t]) => [p, did, t]), files: pl.map(([p, , t]) => [p, 1, t]), read: pl.length, written: 0, last30: Z30() });
      };
      const reads = [];
      for (let j = 0; j <= Math.min(k, 15); j += 5) reads.push([`src/m${(j / 5) % 4}.rs`, "read", T0 + j * EVERY - 30]);
      if (k >= B0) reads.push([DOC, "read", tB]);
      one("ed-1@1", 801, "nvim", T0 - 1000, null, reads);
      if (k >= A0) one("cat-a@1", 905, "cat", T0 + A0 * EVERY - 30, T0 + A0 * EVERY + 10, [[DOC, "read", T0 + A0 * EVERY - 20]]);
      const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 5) }; });
      return { comet: 1, kind: "picture", seq: 3000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 }, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: out ? 1 : 0, outside_left: 0 };
    };
    const w = await layoutOn(), m = w.monitor(), base = H().clock + 100, rel = (t = H().clock) => (t - base) / 1000, takes = new Map();
    const shift = q => { const d = base - T0, mv = x => typeof x === "number" ? x + d : x; q.at = mv(q.at); for (const e of q.files) { e.last = mv(e.last); for (const x of e.who) x[3] = mv(x[3]); }
      for (const pr of q.procs) { for (const kk of ["started", "ended"]) if (typeof pr[kk] === "number") pr[kk] = mv(pr[kk]); for (const x of pr.trail) x[1] = mv(x[1]); for (const x of pr.places) x[2] = mv(x[2]); for (const x of pr.files) x[2] = mv(x[2]); } return q; };
    const D = [];
    let k = 0, hooked = null, key = null;
    while (rel() <= (atOf(LAST) - T0) / 1000 + 0.5) {
      while (k <= LAST && atOf(k) - T0 <= rel() * 1000) { w.core.push(shift(scene(k))); k++; }
      const t = await w.frame(FRAME), F = m.flow;
      if (F && hooked !== F) { hooked = F; const tk = F.take.bind(F); F.take = (L, pic, now, o) => { const r = tk(L, pic, now, o); if (!takes.has(Number(pic?.seq))) takes.set(Number(pic?.seq), now); return r; }; }
      const kk = m.L?.rowOf?.get(DOC);
      if (kk !== undefined) key = kk;
      if (key === null || !F) continue;
      const life = w.byId(`life:${key}`, t), mv = m.list?.rowMove;
      D.push({ t: rel(), bg: life ? op(life, "bg")?.[1] ?? null : null, drawn: Boolean(life), going: mv?.leave?.has(key) === true, waits: F.lightAt(key, F.now) !== null });
    }
    noErrors(w);
    const tOut = takes.get(3000 + OUT0), tBack = takes.get(3000 + B0), off = [];
    const before = D.filter(d => tOut !== undefined && d.t < rel(tOut)), tintA = before.at(-1)?.bg ?? null, tintB = D.at(-1)?.bg ?? null;
    const litA = D.findIndex(d => d.bg === tintA), back = tBack === undefined ? -1 : D.findIndex(d => d.t >= rel(tBack)), litB = back < 0 ? -1 : D.findIndex((d, i) => i >= back && d.bg === tintB);
    const waited = back < 0 ? 0 : D.slice(back, litB < 0 ? undefined : litB).filter(d => d.drawn && d.waits).length;
    if (!(tintA && tintB && tintA !== PLAIN && tintB !== PLAIN && tintA !== tintB && litA >= 0 && back > litA && litB > back)) off.push(`(the scene) cat-a's tint ${tintA}, nvim's ${tintB}, cat-a's light at ${D[litA]?.t}, the take bringing it back at ${tBack === undefined ? "none" : rel(tBack).toFixed(3)}, nvim's light at ${D[litB]?.t}`);
    else {
      const gone = D.slice(back > 0 ? D.findIndex(d => d.t >= rel(tOut)) : 0, back).filter(d => !d.drawn).length;
      if (label === "(back)") {
        // (The scene: drawn going when the take brings it back, and waiting there for nvim's light for some frames.)
        if (!D[back - 1]?.going || gone > 0 || waited < 3) off.push(`(the scene) the row ${D[back - 1]?.going ? "" : "not "}drawn going as the take brought it back, absent ${gone} frames before it, ${waited} frames drawn waiting for nvim's light`);
        for (const d of D.slice(litA, litB)) if (d.bg !== tintA) off.push(`${d.drawn ? `drawn ${d.bg === PLAIN ? "plain" : d.bg}` : "not drawn"} at ${d.t.toFixed(3)} s, between cat-a's light and nvim's (${D[litB].t.toFixed(3)} s)`);
      } else {
        // (The scene: gone from the screen before the take brings it back.)
        if (gone < 3 || D[back - 1]?.going) off.push(`(the scene) the row absent ${gone} frames before the take brought it back`);
        for (const d of D.slice(back, litB)) if (d.bg === tintA) off.push(`drawn in cat-a's tint at ${d.t.toFixed(3)} s, after it left the screen and before nvim's light (${D[litB].t.toFixed(3)} s)`);
      }
      for (const d of D.slice(litB)) if (d.bg !== tintB) off.push(`${d.drawn ? `drawn ${d.bg}` : "not drawn"} at ${d.t.toFixed(3)} s, after nvim's light`);
    }
    seen.push({ label, off, waited, back: tBack === undefined ? null : rel(tBack), litB: D[litB]?.t ?? null });
  }
  for (const x of seen) console.log(`(onscreen) ${x.label} the take bringing doc/a.md back at ${x.back?.toFixed(3)} s, nvim's light drawn at ${x.litB?.toFixed(3)} s (${x.waited} frames waiting for it)${x.off.length ? `; off: ${x.off.slice(0, 4).join("; ")}${x.off.length > 4 ? ` and ${x.off.length - 4} more` : ""}` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.label}: ${x.off.slice(0, 3).join("; ")}`), [], `(onscreen) a row still drawn on its way out that the next layout brings back keeps cat-a's look till nvim's light, never plain; one that left the screen comes back as nothing of it`);
  pass(`(onscreen) doc/a.md left out of a picture and read again by nvim: (back) 40 ms later, still drawn going, it stays in cat-a's tint every frame till nvim's light and in nvim's from it, never plain; (gone) 1 s later, gone from the screen between, it comes back as nothing of cat-a's look`);
}

// ---- capoff: the Safety limit turned off takes the cap out of the flow at once (REV-FIX-2Cv7's Nit 2) ----
// (uncut (c)'s scene: 62 cargos touching every picture and old-1 and old-2 (touched once at the start) fill the cap's 64;
// cat-a's read of cfg/.env (an alert's: firm) at picture 15 takes old-1's place, so the cap cuts old-1; old-1 reads again
// 100 ms into its fade, in a picture of its own, and the cap holds it back there. The Safety limit turned off (comet.safety
// false, as Settings writes it) 230 ms into the fade, the relayout it asks for staged as on the PC (each stage a turn 50 ms
// on), so it takes the flow after old-1's cut cable has dropped: step counts again at that drop (CUT).
// From the change on, no pill in any frame: with the limit off nothing is held back. (ea40ade5 counted that drop against
// the take's cap, 64, and drew "+1" until the relayout's take.))
if (on("capoff")) {
  const T0 = 1_800_000_000_000, EVERY = 100, ENV = "cfg/.env", A = 15, N = 62, OFF_MS = 230, STAGE = 50;
  const scene = (k, extra = null) => {
    const at = extra ?? T0 + k * EVERY, procs = [], touched = new Map(), alerts = [];
    const one = (id, pid, name, started, places) => {
      const pl = places.filter(x => x[2] <= at);
      for (const [p, did, t] of pl) { let L = touched.get(p); if (!L) touched.set(p, L = []); L.push([id, did, 1, t]); }
      procs.push({ ...PROC, id, pid, name, argv: [name], argc: 1, parent: null, running: true, started, ended: null, at: pl.at(-1)?.[0] ?? null,
        trail: pl.map(([p, , t]) => [p, t]), places: pl.map(([p, did, t]) => [p, did, t]), files: pl.map(([p, , t]) => [p, 1, t]), read: pl.length, written: 0, last30: Z30() });
    };
    for (let c = 0; c < N; c++) one(`k-${c}@1`, 100 + c, "cargo", T0 - 50_000, [...Array(Math.min(k, A) + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 30 + (c % 20)]));
    one("old-1@1", 801, "ld", T0 - 1000, [["old/o1.o", "read", T0 + EVERY - 50], ...(extra !== null ? [["old/o3.o", "read", extra - 5]] : [])]);
    one("old-2@1", 802, "ld", T0 - 1000, [["old/o2.o", "read", T0 + 2 * EVERY - 50]]);
    if (k >= A) { const t = T0 + A * EVERY - 20; one("cat-a@1", 915, "cat", t - 10, [[ENV, "read", t]]); alerts.push({ path: ENV, proc: "cat-a@1", at: t }); }
    const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3), ...(path === ENV ? { sensitive: true } : {}) }; });
    return { comet: 1, kind: "picture", seq: 3000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 }, files, outside: [], procs, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
  };
  const shift = (q0, d) => { const q = JSON.parse(JSON.stringify(q0)), mv = x => typeof x === "number" ? x + d : x; q.at = mv(q.at);
    for (const e of q.files) { e.last = mv(e.last); for (const x of e.who) x[3] = mv(x[3]); }
    for (const pr of q.procs) { for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] = mv(pr[k]); for (const x of pr.trail) x[1] = mv(x[1]); for (const x of pr.places) x[2] = mv(x[2]); for (const x of pr.files) x[2] = mv(x[2]); }
    for (const a of q.alerts) a.at = mv(a.at); return q; };
  const w = await layoutOn(), m = w.monitor(), base = H().clock + 100, rel = (t = H().clock) => (t - base) / 1000;
  // (The relayout the change asks for taken in stages as on the PC (each gap a turn STAGE ms on; the layout's last work held
  // at 50 ms: relaySoon), the pictures at once, so old-1's touch since its cut is taken before the change.)
  const sg = m.stageGap.bind(m);
  m.stageGap = async (St, cx, name) => { if (St.relay) await cx.sleep(STAGE); return sg(St, cx, name); };
  let k = 0, cutAt = null, touched = null, offAt = null, dropAt = null, hooked = null, takeAfter = null;
  const D = [];
  while (rel() <= A * EVERY / 1000 + 2.4) {
    while (k <= A && k * EVERY / 1000 <= rel()) { w.core.push(shift(scene(k), base - T0)); k++; }
    const F = m.flow;
    if (F && hooked !== F) { hooked = F; const tk = F.take.bind(F); F.take = (L, pic, now, o) => { const r = tk(L, pic, now, o); if (offAt !== null && takeAfter === null && now >= offAt) takeAfter = now; return r; }; }
    const o1 = F?.cables?.find(c => c.id === "old-1@1");
    if (cutAt === null && o1?.cut != null) cutAt = o1.cut;
    if (cutAt !== null && dropAt === null && touched !== null && !o1) dropAt = F.now;
    if (touched === null && cutAt !== null && F.now >= cutAt + 100) { touched = F.now; w.core.push(shift(scene(A + 1, F.now - (base - T0) + 1), base - T0)); }
    if (offAt === null && cutAt !== null && F.now >= cutAt + OFF_MS) { S.call(w.root, "event", () => { m.layWas = 50; S.setShared("comet.safety", false); }); offAt = H().clock; }
    const t = await w.frame(16), pe = w.byId("flow-capped", t);
    if (offAt !== null) D.push({ t: rel(), pill: pe ? text(pe) : null, capped: m.flow?.capped ?? 0 });
  }
  noErrors(w);
  // (The scene: old-1 cut, its touch since taken while the cap held it back, the limit off during its fade, its cut cable
  // dropped after the change and before the relayout's take: the window this judges.)
  assert(cutAt !== null && touched !== null && offAt !== null && dropAt !== null && dropAt > offAt && (takeAfter === null || takeAfter > dropAt) && D.length >= 60,
    `(capoff) (the scene: old-1 cut at ${cutAt === null ? "never" : rel(cutAt).toFixed(3)}, its touch since at ${touched === null ? "none" : rel(touched).toFixed(3)}, the limit off at ${offAt === null ? "never" : rel(offAt).toFixed(3)}, the cut cable dropped at ${dropAt === null ? "never" : rel(dropAt).toFixed(3)}, the relayout's take at ${takeAfter === null ? "none" : rel(takeAfter).toFixed(3)}; ${D.length} frames after the change)`);
  const bad = D.slice(1).filter(d => d.pill !== null);
  console.log(`(capoff) old-1 cut at ${rel(cutAt).toFixed(3)} s, the limit off at ${rel(offAt).toFixed(3)} s, its cut cable dropped at ${rel(dropAt).toFixed(3)} s, the relayout's take at ${takeAfter === null ? "none" : rel(takeAfter).toFixed(3)} s: ${bad.length} of ${D.length - 1} frames after the change with a pill${bad.length ? ` (${bad[0].pill} at ${bad[0].t.toFixed(3)} s, the last at ${bad.at(-1).t.toFixed(3)} s)` : ""}`);
  assert.deepEqual(bad.slice(0, 3).map(d => `${d.pill} at ${d.t.toFixed(3)} s`), [], `(capoff) the Safety limit turned off during a cut cable's fade, its drop before the relayout's take: no pill in any frame from the change on (${bad.length} frames)`);
  pass(`(capoff) the Safety limit turned off ${OFF_MS} ms into old-1's cut cable's fade, the relayout staged, its drop (${rel(dropAt).toFixed(2)} s) before the relayout's take: no pill in any frame from the change on`);
}

// ---- followfits: "… › Follow" on a list that fits offers no click (REV-FIX-2Cv7's Nit 3) ----
// (A pane docked beside its terminal with nvim's six rows (the whole list in view) at 540, 565, 754 and 900 px, and comet's
// own layout at 1512 px wide with the same rows: Follow hovered (the top bar's button, or the "…" menu's row where the bar
// has no room for it). By the drawn hint bar: exactly the words, whole, and no click words. Then the click: Follow still on.)
if (on("followfits")) {
  const WORDS = "Follow is on: the whole list is in view", seen = [];
  for (const px of [540, 565, 754, 900, 1512]) {
    let w, m;
    if (px < 1512) ({ w, m } = await dockedPane(px));
    else {
      w = await layoutOn({ size: [1512, 945] }); m = w.monitor();
      const at = H().clock, pl = Array.from({ length: 6 }, (_, i) => [`src/f${i}.rs`, "write", at - 600 + i * 50]);
      w.core.push(picOf(1, at, [procOf("2@1/nvim", 400, "nvim", null, at - 300_000, null, pl, at)]));
      for (let i = 0; i < 40; i++) await w.frame(50);
      noErrors(w);
    }
    const off = [], fits = !(m.list?.scroll?.max > 0), follows = m.list?.on?.() === true && !m.list.scroll.waits;
    if (!m.treeOn() || !fits || !follows) off.push(`(the scene) tree ${m.treeOn()}, the list fitting ${fits}, following ${follows}`);
    // (Follow is the top bar's own button where there's room for it, else the "…" menu's row.)
    let i = -1;
    const btn = Boolean(w.byId("top-follow"));
    if (!btn) {
      S.call(w.root, "event", cx => m.openMenu("overflow", cx)); await w.frame(0);
      i = (m.menu?.items ?? []).findIndex(x => x.id === "top-follow");
      if (i < 0) off.push(`(the scene) no Follow button nor a Follow row in the "\u2026" menu`); else await w.hover(`menu-${i}`);
    } else await w.hover("top-follow");
    const t = await w.frame(0), bar = text(w.byId("comet-hint", t)) ?? "";
    if (bar !== WORDS) off.push(`the hint bar ${JSON.stringify(bar)}`);
    // (Its click keeps Follow on: the words stay true.)
    if (btn) await w.click("top-follow"); else if (i >= 0) S.call(w.root, "event", cx => m.menuPick(i, cx));
    await w.frame(100);
    if (m.list?.scroll?.waits) off.push("Follow waiting after its click");
    noErrors(w);
    seen.push({ px, bar, off });
  }
  // ((long) And a list longer than the pane, at 565 px: Follow there scrolls the list and its click makes it wait, so its words
  // say so and offer that click.)
  {
    const { w, m } = await dockedPane(565), off = [], at = H().clock, NV = "2@1/nvim";
    // (Fifteen folders of six files, every name its own: no folder folds, no names group.)
    const DIRS = ["app", "core", "cli", "db", "net", "ui", "api", "doc", "lib", "log", "sql", "web", "cfg", "bin", "etc"], FILES = ["main", "util", "parse", "model", "view", "store"];
    const touches = Array.from({ length: 90 }, (_, i) => [`${DIRS[i % 15]}/${FILES[Math.floor(i / 15)]}.rs`, at - 900 + i * 5]);
    const nvim = { ...m.pic.procs[0], at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]), written: 90 };
    w.core.push({ ...m.pic, seq: Number(m.pic.seq) + 1, at, procs: [nvim], files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })) });
    for (let i = 0; i < 40; i++) await w.frame(50);
    if (!(m.list?.scroll?.max > 0) || m.list.scroll.waits) off.push(`(the scene) the list ${m.list?.scroll?.max > 0 ? "longer than the pane" : "fitting"}, ${m.list?.scroll?.waits ? "waiting" : "following"}`);
    S.call(w.root, "event", cx => m.openMenu("overflow", cx)); await w.frame(0);
    const i = (m.menu?.items ?? []).findIndex(x => x.id === "top-follow");
    if (i >= 0) await w.hover(`menu-${i}`);
    const bar = text(w.byId("comet-hint")) ?? "";
    if (bar.startsWith(WORDS) || !bar.endsWith("click  stop following")) off.push(`the hint bar ${JSON.stringify(bar)}`);
    noErrors(w);
    seen.push({ px: "565 (long)", bar, off });
  }
  for (const x of seen) console.log(`(followfits) ${x.px} px: ${JSON.stringify(x.bar)}${x.off.length ? `; off: ${x.off.join("; ")}` : ""}`);
  assert.deepEqual(seen.filter(x => x.off.length).map(x => `${x.px} px: ${x.off.join("; ")}`), [], `(followfits) "\u2026 \u203a Follow" hovered on a list that fits: the hint bar draws ${JSON.stringify(WORDS)} whole and nothing else (no click words), and its click keeps Follow on`);
  pass(`(followfits) "\u2026 \u203a Follow" hovered on a list that fits, at 540, 565, 754 and 900 px docked and 1512 px in the layout: "${WORDS}" whole and no click words; its click keeps Follow on; on a list longer than the pane its words offer "stop following"`);
}

// ---- standing: a note about how something stands ends when it changes (REV-FIX-2Cv7's Nit 4) ----
// (Comet's layout, History on: nvim running with a write of src/a.rs; the 🧹 clicked with nothing in the history; nvim ends
// in a picture 1 s on. Every frame 100 ms apart for the note's 6 s and more: whether "Nothing in the history to clear" is
// drawn, and from when the history holds something (main.js histAny: its gray rows, the 🧹 lit).)
if (on("standing")) {
  const NOTE = "Nothing in the history to clear", NOTE_MS = main.NOTE_MS, off = [];
  const w = await layoutOn(), m = w.monitor(), T = H().clock, pl = [["src/a.rs", "write", T - 400]];
  w.core.push(picOf(1, T, [procOf("nv-1@1", 400, "nvim", null, T - 60_000, null, pl, T)]));
  for (let i = 0; i < 30; i++) await w.frame(50);
  noErrors(w);
  if (m.histAny()) off.push("(the scene) the history not empty before the click");
  S.call(w.root, "event", cx => m.clearHistory(cx)); await w.frame(0);
  const said = m.note?.text ?? null, t0 = H().clock;
  if (said !== NOTE) off.push(`(the scene) the note ${JSON.stringify(said)}`);
  let change = null, ended = false;
  const F = [];
  while (H().clock - t0 < NOTE_MS + 500) {
    if (!ended && H().clock - t0 >= 1000) { const E = H().clock; w.core.push(picOf(2, E, [procOf("nv-1@1", 400, "nvim", null, T - 60_000, E - 20, pl, E)])); ended = true; }
    const t = await w.frame(100);
    if (change === null && m.histAny()) change = H().clock - t0;
    F.push({ ms: H().clock - t0, on: (text(w.byId("hint-text", t)) ?? "") === NOTE });
  }
  noErrors(w);
  if (change === null || change >= NOTE_MS - 1000) off.push(`(the scene) the history holding something at ${change} ms after the note`);
  if (!F.some(f => change !== null && f.ms < change && f.on)) off.push("(the scene) the note never drawn before the history held something");
  const late = F.filter(f => change !== null && f.ms >= change + 200 && f.on);
  for (const f of late.slice(0, 3)) off.push(`"${NOTE}" drawn at ${f.ms} ms, the history holding something from ${change} ms`);
  console.log(`(standing) (history) the 🧹 with nothing in the history: "${said}" said; nvim's rows in the history from ${change} ms; the note drawn ${F.filter(f => f.on).length} frames, ${late.length} of them from 200 ms after that`);
  // ((comet) dock2c2's refused move: a pane showing api moved onto api › server, whose comet pane shows web: "api › server has
  // a comet already, showing web: this pane stays here (one comet a tab)"; 1 s on that pane is pointed at rift (its own pick,
  // comet.panes): the note not drawn from 200 ms after, by the drawn text.)
  {
    const TABS = [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }];
    const API = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
    const WEB = riftSpace({ id: "sp3", name: "web", active: false, folder: "/Users/owner/web", tabs: [{ id: "tb8", index: 1, name: "1", active: true }] });
    const term = (pane, tab) => ({ pane, terminal: `t${pane.slice(1)}`, tab, title: "zsh", name: null, focused: true, zoomed: false });
    const cpane = (pane, tab) => ({ pane, terminal: null, mod: "comet", tab, title: "comet", name: null, focused: false, zoomed: false });
    const rec = { tok1: { pane: "p50", beside: "p1", point: "sp2" }, tok2: { pane: "p71", beside: "p70", point: "sp3" } };
    const w = await world({ spaces: [riftSpace({ tabs: TABS }), API, WEB], pics: [picture("families")], props: { dock: "tok1" }, panes: [term("p1", "tb1"), cpane("p50", "tb1"), term("p70", "tb7"), cpane("p71", "tb7")],
      focused: { space: RIFT_ID, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, claim: false, size: [900, 700], opened: ["sp2"], shared: { "comet.panes": rec } });
    await w.frame(600);
    const m2 = w.monitor(), NOTE2 = "api \u203a server has a comet already, showing web: this pane stays here (one comet a tab)";
    if (m2.space?.id !== "sp2") off.push(`(the scene) (comet) the pane shows ${m2.space?.id}, not api`);
    S.call(w.root, "event", cx => m2.nav.moveTo({ kind: "tab", tab: "tb7", space: "sp2", spaceName: "api", label: "server" }, cx)); await w.frame(0);
    const said2 = m2.note?.text ?? null, s0 = H().clock, G = [];
    if (said2 !== NOTE2) off.push(`(the scene) (comet) the note ${JSON.stringify(said2)}`);
    let moved = null;
    while (H().clock - s0 < NOTE_MS + 500) {
      if (moved === null && H().clock - s0 >= 1000) { S.call(w.root, "event", () => S.setShared("comet.panes", { ...rec, tok2: { ...rec.tok2, point: RIFT_ID } })); moved = H().clock - s0; }
      const t = await w.frame(100);
      G.push({ ms: H().clock - s0, on: (text(w.byId("hint-text", t)) ?? "") === NOTE2 });
    }
    noErrors(w);
    if (!G.some(g => g.ms < moved && g.on)) off.push("(the scene) (comet) the note never drawn before that pane's pick");
    const late2 = G.filter(g => g.ms >= moved + 200 && g.on);
    for (const g of late2.slice(0, 3)) off.push(`(comet) "${NOTE2}" drawn at ${g.ms} ms, that pane pointed at rift at ${moved} ms`);
    console.log(`(standing) (comet) "${said2}" said; that pane pointed at rift at ${moved} ms; the note drawn ${G.filter(g => g.on).length} frames, ${late2.length} of them from 200 ms after that`);
  }
  assert.deepEqual(off, [], `(standing) a note about how something stands ends when that changes: "${NOTE}" when something comes into the history, "api \u203a server has a comet already, showing web …" when that pane shows another space`);
  pass(`(standing) (history) "${NOTE}" said at the 🧹, nvim ending 1 s on: not drawn from 200 ms after its rows came into the history; (comet) "api \u203a server has a comet already, showing web …" not drawn from 200 ms after that pane showed rift`);
}

// ---- twoinit: a note's state looked at while nothing else draws the line (REV-FIX-2Cv7's Nit 6: FVY-2's drawn check) ----
// (fix2ch's two views of Init: the layout and a pane docked on Init (p50), rift's picture, T4 running npm. The layout's click
// on T4's row under Init's empty Inspector records it: "Init records &1 npm now: …"; 1 s on, the pane stops it (macStop, as
// its ✕ does). The layout hears of it through comet.mac's stamp and its ask (main.js macAsk), which draws the Inspector
// alone, so only the note's looks (noteWatch, every NOTE_CHECK_MS while the line draws it) can end it. Every frame of both
// views 100 ms apart: the layout's drawn hint, and when its record lost T4.)
if (on("twoinit")) {
  const T1 = "w1:p1", T3 = "w1:p3", T4 = "w1:p4", MACID = "mac", START = 1796731733998, FOLDER = riftSpace().folder, NOTE_MS = main.NOTE_MS, off = [];
  const pr = (id, name, o = {}) => ({ id, pid: o.pid ?? 100, name, argv: [name], argc: 1, terminal: o.terminal ?? null, tab: 1, agent: null, parent: null, running: true, started: o.started, ended: null, count: 1, at: o.at ?? null,
    trail: [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false });
  const rift = { comet: 1, kind: "picture", seq: 0, at: START, space: { id: RIFT_ID, name: "rift", folder: FOLDER },
    procs: [pr("1@1/ssh", "ssh", { terminal: T1, started: START - 60_000, at: "src/t1.rs", files: [["src/t1.rs", 1, START - 50]], places: [["src/t1.rs", "read", START - 50]] })],
    files: [{ path: "src/t1.rs", did: "read", last: START - 50, score: 1, who: [["1@1/ssh", "read", 1, START - 50, { read: START - 50 }]] }, { path: "src", folder: true, score: 1 }], outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const term = (n, t) => ({ pane: `p${n}`, terminal: t, tab: "tb1", title: "zsh", name: null, focused: n === 1, zoomed: false });
  const w = await world({ pics: [rift], size: [2400, 1100], claim: false, panes: [term(1, T1), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }, term(3, T3), term(4, T4)],
    focused: { space: RIFT_ID, tab: "tb1", pane: "p1", terminal: T1, shown: null, agent: null, cwd: "/" }, shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
  const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
  const all = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const x of [w.root, v]) if (!H().dead.has(x)) S.draw(x); await S.settle(); };
  await all(10); await all(10);
  w.h.terminals = [{ address: T4, state: "running", status: null, parent: null, labels: {}, program: { key: "npm", name: "npm", shell: false, agent: false }, foreground: { pid: 100, argv: ["npm", "install"] } }];
  S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
  await all(10);
  await w.click(`insp-mac:${T4}`); await all(); await all(10);
  const said = m.note?.text ?? null, t0 = H().clock, hint = () => text(S.tree(w.root).all.find(n => S.idOf(n) === "hint-text") ?? null) ?? "";
  if (!said?.startsWith("Init records &1 npm now") || !w.core.tracks.includes(T4)) off.push(`(the scene) the note ${JSON.stringify(said)}, comet-core records ${JSON.stringify(w.core.tracks)}`);
  let stop = null, change = null;
  const F = [];
  while (H().clock - t0 < NOTE_MS + 500) {
    if (stop === null && H().clock - t0 >= 1000) { S.call(v, "event", cx => v.monitor.macStop(T4, null, cx)); stop = H().clock - t0; }
    await all(100);
    const ms = H().clock - t0;
    if (stop !== null && change === null && !(m.macTerms ?? []).includes(T4)) change = ms;
    F.push({ ms, on: said !== null && hint() === said });
  }
  noErrors(w);
  if (stop === null || change === null || change > stop + 1000 || w.core.tracks.includes(T4)) off.push(`(the scene) the pane's stop at ${stop} ms, the layout's record without T4 from ${change} ms, comet-core records ${JSON.stringify(w.core.tracks)}`);
  if (!F.some(f => f.ms < (stop ?? 0) && f.on)) off.push("(the scene) the note never drawn before the stop");
  const late = F.filter(f => change !== null && f.ms >= change + 200 && f.on);
  for (const f of late.slice(0, 3)) off.push(`"${said}" drawn at ${f.ms} ms, the layout's record without T4 from ${change} ms`);
  console.log(`(twoinit) the layout's note "${said}"; the pane's stop at ${stop} ms, the layout's record without T4 from ${change} ms; the note drawn ${F.filter(f => f.on).length} frames, ${late.length} of them from 200 ms after that`);
  assert.deepEqual(off, [], `(twoinit) "Init records &1 npm now: …" ends once the layout's record lost T4, another view having stopped it, with nothing else drawing the line (${late.length} frames drawn after)`);
  pass(`(twoinit) two views of Init: the layout's note that Init records npm, the pane's ✕ stopping it 1 s on: not drawn from 200 ms after the layout's record lost T4, its looks going on while only the Inspector was drawn`);
}

console.log(`ALL ${passed} PASS`);
process.exit(0);
