#!/usr/bin/env python3
"""Planted bugs for comet's mod checks (tests/mod/verify.mjs): each mutation is
applied to a fresh copy of the mod's folder (never the original), then the
checks run against the copy (COMET_MOD). A mutation the checks don't notice
("SURVIVED") is a check missing.

    python3 tests/mod/mutate.py tests/mod/muts.json
    COMET_MUT_DIR=/tmp/comet-mut-2 python3 tests/mod/mutate.py part2.json   its own copy, so runs can go side by side
    COMET_SUITE=insp.mjs python3 tests/mod/mutate.py tests/mod/muts-fi.json   against another file of checks
    (unset, muts-ft, muts-ff, muts-fi, muts-merge-f1, muts-fk, muts-fs, muts-ftop, muts-merge-f2 and the later parts'
    lists (muts-cur, muts-fw, muts-fp, muts-fp2, muts-merge-final and muts-b2 among them) run against their own: LIST_SUITES)

muts.json is a list of [name, file, old, new]: in the copy of mod/mods/comet/FILE,
OLD (which must occur exactly once) becomes NEW. A FILE starting "comet-open/" is the
opener mod's (mod/mods/comet-open, copied beside the other: COMET_OPEN). One entry should change
only a comment: it must SURVIVE (else the runner itself is broken). ((FINAL) It's the one whose name says "comment
only" or "must survive", wherever it sits in the list (merge-f2's MF2-16 and merge-f3's MF3-19 aren't first); a list
with none takes its first.)

Each kill says why: the checks' first AssertionError line, else the first line
naming an Error. The output goes to files, not pipes (macOS cuts a pipe at 64 KiB).
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "..", "mod", "mods", "comet")
SRC_OPEN = os.path.join(HERE, "..", "..", "mod", "mods", "comet-open")
COPY = os.environ.get("COMET_MUT_DIR", os.path.join(tempfile.gettempdir(), "comet-mut"))
COPY_OPEN = COPY + "-open"
# (Parts FT, FI) The checks a list runs against: verify.mjs, or COMET_SUITE (another file of tests/mod, e.g. tree.mjs
# for part FT's list, insp.mjs for part FI's). ((M1) Unset, the flow redesign's lists run against their own checks
# (LIST_SUITES, by the list's file name), so a run that sets nothing, the Cloud Desktop's cloud-muts.sh included, still
# runs them where they're caught.)
LIST_SUITES = {"muts-cap2c.json": "cap2c.mjs", "muts-cap2cd.json": "cap2c.mjs", "muts-cap2ce.json": "cap2c.mjs", "muts-cap2cf.json": "cap2c.mjs", "muts-cap2cg.json": "cap2c.mjs", "muts-cap2ch.json": "cap2c.mjs", "muts-cap2ci.json": "cap2c.mjs", "muts-cap2cj.json": "cap2c.mjs", "muts-cap2ck.json": "cap2c.mjs", "muts-cap2cm.json": "cap2c.mjs", "muts-fix2cb.json": "cap2c.mjs", "muts-fix2cf.json": "cap2c.mjs", "muts-fix2cg.json": "cap2c.mjs", "muts-cap2cd-feed.json": "share2c.mjs", "muts-cap2cd-leave.json": "share2c.mjs", "muts-cap2cd-ends.json": "show5.mjs", "muts-final2c.json": "share2c.mjs", "muts-final2c-counts.json": "truth2c.mjs", "muts-crash.json": "soak.mjs", "muts-crash2.json": "soak.mjs", "muts-crash3.json": "soak.mjs", "muts-crash4.json": "soak.mjs", "muts-crash5.json": "soak.mjs", "muts-ft.json": "tree.mjs", "muts-ff.json": "f2.mjs", "muts-fi.json": "insp.mjs", "muts-merge-f1.json": "merge-f1.mjs",
               "muts-fk.json": "keys-gone.mjs", "muts-fs.json": "fs.mjs",
               "muts-ftop.json": "ftop.mjs",
               "muts-merge-f2.json": "merge-f2.mjs",
               "muts-lf.json": "lf.mjs", "muts-pt.json": "pt.mjs", "muts-fxj.json": "fxj.mjs",
               "muts-merge-f3.json": "merge-f3.mjs",
               "muts-cur.json": "cur.mjs",
               "muts-r2fd.json": "r2fd.mjs",
               "muts-life2c.json": "life2c.mjs",
               "muts-fw.json": "fw.mjs",
               "muts-c2.json": "c2.mjs",
               # ((B2-X) The seams boxes mode's deletion left: tests/mod/b2x.mjs. muts-fx and muts-tp went with fx.mjs and tp.mjs.)
               "muts-b2.json": "b2x.mjs",
               "muts-fp.json": "fp.mjs",
               "muts-fp2.json": "fp2.mjs",
               "muts-merge-final.json": "merge-final.mjs",
               "muts-p1.json": "p1.mjs",
               "muts-t2.json": "t2.mjs",
               "muts-l2.json": "l2.mjs",
               # ((F2, round 2) FF's flow list's live entries now run against round 2's flow checks (flow.mjs's are obsolete).)
               "muts-f2.json": "f2.mjs",
               "muts-h2.json": "h2.mjs",
               # ((M5) The merge's joins: tests/mod/merge-r2.mjs.)
               "muts-merge-r2.json": "merge-r2.mjs",
               # ((R2F-c) E9's mod side and the flow's leftovers: tests/mod/r2fc.mjs.)
               "muts-r2fc.json": "r2fc.mjs",
               # ((R2F-a) Round 2's finish, hovering and history: tests/mod/r2fa.mjs.)
               "muts-r2fa.json": "r2fa.mjs",
               # ((R2F-b) Round 2's finish, the list: tests/mod/r2fb.mjs.)
               "muts-r2fb.json": "r2fb.mjs",
               # ((M6) The finish parts' merge and joins: tests/mod/merge-r2b.mjs.)
               "muts-merge-r2b.json": "merge-r2b.mjs",
               # ((B2-Y) verify.mjs's checks of kept behaviour moved onto the tree: tests/mod/b2.mjs.)
               "muts-b2y.json": "b2.mjs",
               # ((DOCK-2C) Docking anywhere, opening empty: tests/mod/dock2c.mjs; its checks rewritten in b2.mjs.)
               "muts-dock2c.json": "dock2c.mjs", "muts-dock2c-b2.json": "b2.mjs",
               # ((DOCK-2C2) The review of DOCK-2C: tests/mod/dock2c2.mjs.)
               "muts-dock2c2.json": "dock2c2.mjs",
               # ((DOCK-2C3) The review of DOCK-2C2: tests/mod/dock2c3.mjs; b2.mjs's real no-pane state.)
               "muts-dock2c3.json": "dock2c3.mjs", "muts-dock2c3-b2.json": "b2.mjs"}
LIST_SUITES["muts-ff.json"] = "f2.mjs"
# ((MERGE-2M2d2) Lists verify.mjs ran by default whose checks B2-Y moved: muts-mark.json's are b2.mjs's (DOCK-2C4's report:
# verify.mjs killed 8 of 27 there, b2.mjs 22; the 4 left now killed by b2.mjs sections 6 and 7).)
LIST_SUITES["muts-mark.json"] = "b2.mjs"
# ((MERGE-2M2d2) The other lists verify.mjs ran by default, aimed at the suites that kill their entries now (B2-X and
# B2-Y moved verify.mjs's checks; each entry run on the PC against the suites whose run executes its line, b2.mjs first):
# whole lists, then the parts split off into muts-<list>-<suite>.json.)
LIST_SUITES["muts-a2b.json"] = "b2.mjs"
LIST_SUITES["muts-canvas.json"] = "b2.mjs"
LIST_SUITES["muts-canvas2.json"] = "b2.mjs"
LIST_SUITES["muts-catalyst.json"] = "b2.mjs"
LIST_SUITES["muts-comets.json"] = "b2.mjs"
LIST_SUITES["muts-f3.json"] = "b2.mjs"
LIST_SUITES["muts-fix2.json"] = "b2.mjs"
LIST_SUITES["muts-fix6.json"] = "b2.mjs"
LIST_SUITES["muts-glowthick.json"] = "b2.mjs"
LIST_SUITES["muts-gray.json"] = "b2.mjs"
LIST_SUITES["muts-hold.json"] = "b2.mjs"
LIST_SUITES["muts-lag.json"] = "s2a.mjs"
LIST_SUITES["muts-lookmenu.json"] = "b2.mjs"
LIST_SUITES["muts-merge.json"] = "b2.mjs"
LIST_SUITES["muts-merge4.json"] = "b2.mjs"
LIST_SUITES["muts-merge6.json"] = "b2.mjs"
LIST_SUITES["muts-merge7.json"] = "b2.mjs"
LIST_SUITES["muts-mergeg1.json"] = "cur.mjs"
LIST_SUITES["muts-nav.json"] = "b2.mjs"
LIST_SUITES["muts-next.json"] = "b2.mjs"
LIST_SUITES["muts-pathop.json"] = "b2.mjs"
LIST_SUITES["muts-presets.json"] = "b2.mjs"
LIST_SUITES["muts-seethrough.json"] = "b2.mjs"
LIST_SUITES["muts-spaces.json"] = "b2.mjs"
LIST_SUITES["muts-stars.json"] = "b2.mjs"
LIST_SUITES["muts-ui.json"] = "b2.mjs"
LIST_SUITES["muts-ui2.json"] = "b2.mjs"
LIST_SUITES["muts-ux1.json"] = "b2.mjs"
LIST_SUITES["muts.json"] = "b2.mjs"
LIST_SUITES["muts-a2b-p3.json"] = "p3.mjs"
LIST_SUITES["muts-f3-s2a.json"] = "s2a.mjs"
LIST_SUITES["muts-filter-r2fe.json"] = "r2fe.mjs"
LIST_SUITES["muts-filter-b2.json"] = "b2.mjs"
LIST_SUITES["muts-gray-motion.json"] = "motion.mjs"
LIST_SUITES["muts-gray-r2fe.json"] = "r2fe.mjs"
LIST_SUITES["muts-gray-s2a.json"] = "s2a.mjs"
LIST_SUITES["muts-health-rowlife.json"] = "rowlife.mjs"
LIST_SUITES["muts-look-b2.json"] = "b2.mjs"
LIST_SUITES["muts-lookmenu-cur.json"] = "cur.mjs"
LIST_SUITES["muts-merge-b2x.json"] = "b2x.mjs"
LIST_SUITES["muts-merge5-b2.json"] = "b2.mjs"
LIST_SUITES["muts-nav-b2x.json"] = "b2x.mjs"
LIST_SUITES["muts-rx-b2.json"] = "b2.mjs"
LIST_SUITES["muts-seethrough-cur.json"] = "cur.mjs"
LIST_SUITES["muts-muts-fixf2.json"] = "fixf2.mjs"
LIST_SUITES["muts-muts-rowlife.json"] = "rowlife.mjs"
# ((R2F-e) The tree-mode bugs B2-Y's moved checks found: tests/mod/r2fe.mjs.)
LIST_SUITES["muts-r2fe.json"] = "r2fe.mjs"
# ((SHOW-M) Settings › Show and each switch's mod half, the held-back counts, processes as changes: tests/mod/show.mjs.)
LIST_SUITES["muts-show.json"] = "show.mjs"
# ((SHOW-M2) The review of SHOW-M's mod half, its findings fixed: tests/mod/show2.mjs.)
LIST_SUITES["muts-show2.json"] = "show2.mjs"
# ((SHOW-M3) Busy folders open without the cost: show3.mjs (its sections 1-3 need COMET_SHOW_REAL).)
LIST_SUITES["muts-show3.json"] = "show3.mjs"
# ((SHOW-M4) The review of SHOW-M2's mod half, its findings fixed, and BASH-T's mod bugs 3, 4 and 9: tests/mod/show4.mjs.)
LIST_SUITES["muts-show4.json"] = "show4.mjs"
LIST_SUITES["muts-show5.json"] = "show5.mjs"
# ((SHOW-M6) The chip flash with none on, a ripple in flight when its kind is turned on, Busy folders open's steady frames:
# tests/mod/show6.mjs.)
LIST_SUITES["muts-show6.json"] = "show6.mjs"
# ((SHOW-M7) ⚠'s count (the files it would show), a click's fades in the next frame, Busy folders open's steady frames:
# tests/mod/show7.mjs.)
LIST_SUITES["muts-show7.json"] = "show7.mjs"
# ((LAYOUT-2C) The deaths' layout from the layout before's rows and the rows written only when they change.)
LIST_SUITES["muts-layout2c.json"] = "layout2c.mjs"
# ((SHOW-M8) The review of SHOW-M7, and the badge's seconds from the engine (lag_s, --lag-drawn): tests/mod/show8.mjs.)
LIST_SUITES["muts-show8.json"] = "show8.mjs"
# ((MERGE-2M) Round 2c's mod merge where its branches meet: a background space's held keys through its SpaceIndex, the
# Book's apply in slices from the loop, a restart mid-apply: tests/mod/merge-2c.mjs.)
LIST_SUITES["muts-merge-2c.json"] = "merge-2c.mjs"
# ((MOD-2C1) REV-CRASH5's Lows 3-6 on the merged mod: memos that kept a layout after a cut (soak 16 parts p-r), a whole
# picture's sweep of a series table (soak 19), the run named again after a blank (soak 18 e-f); REV-MOD-2C's findings 1
# (soak 16 b2-b4) and 2 (soak 10). Run with SOAK_ONLY=10,16,18,19.)
LIST_SUITES["muts-mod2c1.json"] = "soak.mjs"
# ((MOD-2C2) REV-MOD-2C1's findings 1-3 in the Book (soak 16 b4's variants). Run with SOAK_ONLY=16 SOAK16_PART=b4.)
LIST_SUITES["muts-mod2c2.json"] = "soak.mjs"
# ((ROWLIFE-2C, ROWLIFE-2C2; joined by MERGE-2M2a) Row life never brings dead rows back: its floor and its kept changes in
# every reader: tests/mod/rowlife.mjs.)
LIST_SUITES["muts-rowlife.json"] = "rowlife.mjs"
# ((MOD-2C3) The late rule (changes.js above lateStore: seen, the records kept, first by the store, the floor's way's
# missing half) and a new view on its space's clock: tests/mod/rowlife.mjs q and r.)
LIST_SUITES["muts-mod2c3.json"] = "rowlife.mjs"
# ((MEM-2C) The files rows' warm let go of the layout it began on once rows are made (soak 16 part w), the flow parts' drawn
# memo of a layout drawn before (part x). ((MEM-2C2) The rows' life, the rows' records and lensDim's closure kept by a view
# that draws nothing after a cut (part u); alertsMoved at a staged picture's and a staged relayout's commit (parts x2, x3).)
# Run with SOAK_ONLY=16 (every part), or SOAK16_PART set to each part.)
LIST_SUITES["muts-mem2c.json"] = "soak.mjs"
# ((FIX-2Cy5, item 1) The counts a staged counts stage leaves to its commit, cut there: SOAK_ONLY=16.)
LIST_SUITES["muts-fix2cy5-soak.json"] = "soak.mjs"
# ((FIX-2Cy5, the continuation's step 2) A chip's click after a stage's counts stage: show8 7 and 19.)
LIST_SUITES["muts-fix2cy5-show8.json"] = "show8.mjs"
# ((FIX-2Cy6, item 1) A second chip click after the first click's one turn in a stage: show8 20.)
LIST_SUITES["muts-fix2cy6-show8.json"] = "show8.mjs"
# ((MOD-2C4) The truth check's mod findings: folder rows, a removed folder's ✕, the ripples' order, the binary's words, the
# chips per kind, Watch's closing line, a folder closed by hand giving way: tests/mod/truth2c.mjs.)
LIST_SUITES["muts-mod2c4.json"] = "truth2c.mjs"
# ((CLOSE-RUNS) The close rule by run key: truth2c.mjs (T2C_ONLY=9,12,25: its sections 9, 12 and 25 hold every check).)
LIST_SUITES["muts-closeruns.json"] = "truth2c.mjs"
# (Part MOD-2C4, the Cloud Desktop's s2b failure: History's and the tree's folder rows along the log against afresh.)
LIST_SUITES["muts-mod2c4-s2b.json"] = "s2b.mjs"
# ((MERGE-2M2b2) The truth merge's rule: a row lit by its own touch alone (`/`, a space's row) never kept by mod-2c-speed's
# light-keeping shortcuts (the death's layout, LIGHTKEEP): tests/mod/truth2c.mjs 18.)
LIST_SUITES["muts-merge2m2b.json"] = "truth2c.mjs"
# ((MERGE-2M2c2) The merge's step 2, second half (its items' checks in tests/mod/truth2c.mjs).)
LIST_SUITES["muts-merge2m2c2.json"] = "truth2c.mjs"
# ((S2A) The loop's pace, a picture's stages, the safety limit's clock, a scroll as a gesture: tests/mod/s2a.mjs.)
LIST_SUITES["muts-s2a.json"] = "s2a.mjs"
# ((SPEED-2b) History from what changed, the chips counting live files, the tree's and the files rows' work cut: s2b.mjs.)
LIST_SUITES["muts-s2b.json"] = "s2b.mjs"
# ((MD) Pictures of what changed: the Book, the loop, the visible set by the delta, the pace (md.mjs); the history's who
# index (s2b.mjs: History against its reference, which counts afresh).)
LIST_SUITES["muts-md.json"] = "md.mjs"
LIST_SUITES["muts-md-h.json"] = "s2b.mjs"
# ((SPEED-3) The delta's files rows, the tree's busy rows, the loop's asks, History.rows' journal: s3.mjs; the order of
# History's own maps: s2b.mjs (merge-r2b's History as the reference).)
LIST_SUITES["muts-s3.json"] = "s3.mjs"
LIST_SUITES["muts-s3-h.json"] = "s2b.mjs"
# ((P4) Rows over each other, the tree collapsing, late ends, the hint bar, meters gliding: tests/mod/p4.mjs.)
LIST_SUITES["muts-p4.json"] = "p4.mjs"
# ((P2) The tree's rows as the 2b videos draw them: tests/mod/p2.mjs.)
LIST_SUITES["muts-p2.json"] = "p2.mjs"
# ((P3) The Inspectors as the videos draw them: tests/mod/p3.mjs.)
LIST_SUITES["muts-p3.json"] = "p3.mjs"
# ((M7) The joins of round 2's speed and polish parts: tests/mod/merge-r2c.mjs.)
LIST_SUITES["muts-merge-r2c.json"] = "merge-r2c.mjs"
# ((M8) The joins of merge-r2d (E10c, SPEED-3 with MD, FIX, MOTION): tests/mod/merge-r2d.mjs.)
LIST_SUITES["muts-merge-r2d.json"] = "merge-r2d.mjs"
# ((FIX) Round 2's last fix pass: the fixed middle, step 2's kept rows, the hole, deleted names, rings, the hover list's
# edges, the wheels as gestures, Whole Mac's name, M6b's missing checks: tests/mod/fix.mjs.)
LIST_SUITES["muts-fix.json"] = "fix.mjs"
# ((MOTION) Rows that fold and open as the videos draw them, the PC's last small bugs: tests/mod/motion.mjs.)
LIST_SUITES["muts-motion.json"] = "motion.mjs"
# ((FRAMES-B1) Busy frames cheaper: the grid band, the flow's keys, the chips' part: tests/mod/fb1.mjs.)
LIST_SUITES["muts-fb1.json"] = "fb1.mjs"
# ((FRAMES-B2) Busy frames cheaper in the tree's rows (rows that can't show drawn bare, the rows' work kept): tests/mod/fb2.mjs.)
LIST_SUITES["muts-fb2.json"] = "fb2.mjs"
LIST_SUITES["muts-fixf1.json"] = "fixf1.mjs"
# ((FIXF-2) Round 2's last fixes: hover words, strips, heads at `/`, process rows, the idle hint, gray rows: fixf2.mjs.)
LIST_SUITES["muts-fixf2.json"] = "fixf2.mjs"
# ((FINAL) The deploy commit's checks of RERUN's test gaps a person would see: tests/mod/final.mjs.)
LIST_SUITES["muts-final.json"] = "final.mjs"
# ((MERGE-2M2c1) Round 2c's merge, step 2's first half: History off by default, no masking, the engine's new shapes
# (not_watched, held.details, rows' runs), the eye-off mark: tests/mod/merge2m2c1.mjs.)
LIST_SUITES["muts-merge2m2c1.json"] = "merge2m2c1.mjs"
# ((MOD-2C5) The death that takes the index's last live place (`/` off with it) laid out whole: tests/mod/truth2c.mjs 22.)
LIST_SUITES["muts-mod2c5.json"] = "truth2c.mjs"
# ((MERGE-2M2d3) The battery's survivors on 97ff15e3: those other suites kill (its cross runs, the sub-parts' tries),
# muts-<list>-<suite>.json with the list's control first; those the new suites m2d3a-h.mjs kill (round 2c's code, the
# review REV-MERGE-2C-A's four planted faults in muts-m2d3h.json).)
LIST_SUITES["muts-fw-b2.json"] = "b2.mjs"
LIST_SUITES["muts-nodes-b2.json"] = "b2.mjs"
LIST_SUITES["muts-p3-b2.json"] = "b2.mjs"
LIST_SUITES["muts-p3-rowlife.json"] = "rowlife.mjs"
LIST_SUITES["muts-p4-merge-r2.json"] = "merge-r2.mjs"
LIST_SUITES["muts-fb2-r2fb.json"] = "r2fb.mjs"
LIST_SUITES["muts-fb2-fb1.json"] = "fb1.mjs"
LIST_SUITES["muts-filter-show5.json"] = "show5.mjs"
LIST_SUITES["muts-s3-s2b.json"] = "s2b.mjs"
LIST_SUITES["muts-md-b2.json"] = "b2.mjs"
# (CR4-26 names s3.mjs as its suite (an unmarked wait read as a cut): soak.mjs's sections never ran it there; s3.mjs kills it.)
LIST_SUITES["muts-crash4-s3.json"] = "s3.mjs"
# ((MERGE-2M2f) MOD2C1-27 (the chips' counts' memo keeping its layout) moved from muts-mod2c1.json: since RENDERCUT's
# countsReady soak's sections no more kill it; truth2c.mjs §26 (c) does (a switch with the window hidden).)
LIST_SUITES["muts-mod2c1-truth2c.json"] = "truth2c.mjs"
for _x in "abcdefh":
    LIST_SUITES[f"muts-m2d3{_x}.json"] = f"m2d3{_x}.mjs"
# ((MOD-2C6) REV-MERGE-2C-B's findings checked in tests/mod/truth2c.mjs: 19(b), the red parents wait with their alert's row;
# 20, the draw asked for marked at the picture's commit; 23, Row life from the light.)
LIST_SUITES["muts-mod2c6.json"] = "truth2c.mjs"
# ((MOD-2C6) Its one History parser: tests/mod/merge2m2c1.mjs 1.)
LIST_SUITES["muts-mod2c6b.json"] = "merge2m2c1.mjs"
# ((RENDERCUT-2Cc) A hot reload's let-go of the pump's timer and the render mark (soak.mjs 6). Run with SOAK_ONLY=6.)
LIST_SUITES["muts-rendercut-soak.json"] = "soak.mjs"
# ((ALERT-2C) ⚠ a kind like the others, no sign for an alert not seen: tests/mod/alert2c.mjs; the visible set's alert boxes
# against merge-r2's set asked with nothing unseen: r2fd.mjs.)
LIST_SUITES["muts-alert2c.json"] = "alert2c.mjs"
LIST_SUITES["muts-alert2c-r2fd.json"] = "r2fd.mjs"
# ((COUNTS-2C) REV-MERGE-2M2e's finding 3: a space switch, or an answer with no picture, lets go of the layout (truth2c 26; 25 at ff7515d9, renumbered at the join: CLOSE-RUNS' close rule is 25).)
LIST_SUITES["muts-counts2c.json"] = "truth2c.mjs"
# ((ALERT-2Cc) A details read of a file that alerted earlier drawn as one, the words naming "…" › Marked space: alert2c.mjs
# sections 8 and 9; truth2c.mjs section 11e (the busy fold's hover list, pointing).)
LIST_SUITES["muts-alert2cc.json"] = "alert2c.mjs"
LIST_SUITES["muts-alert2cc-truth2c.json"] = "truth2c.mjs"
# ((ALERT-2Cd) ALERT-2Cc's gaps and History's triangle on the alert touch: alert2c.mjs section 10 (ALERT2C_ONLY=10 runs it
# alone); truth2c.mjs section 11e.)
LIST_SUITES["muts-alert2cd.json"] = "alert2c.mjs"
# ((ALERT-2Ce) REV-ALERT-2Cc's findings: the search's alert processes and the held ⚠ count by the kept light (alert2c.mjs
# sections 10b, 10c); History's triangle with no own who row (s2b.mjs's re-aimed reference).)
LIST_SUITES["muts-alert2ce.json"] = "alert2c.mjs"
LIST_SUITES["muts-alert2ce-s2b.json"] = "s2b.mjs"
# ((BUSY-2Cb, REV-SHARE-BUSY's Low 6) The at-once rule for big row moves (treedraw.js wayCount, AT_ONCE_ROWS, AT_ONCE_MOVING;
# rowmove.js atOnce, takenAtOnce; main.js warmRows): show5.mjs §8 (SHOW5_ONLY=8 runs it alone). BZ-14 (the kept rows not
# counted) is killed only by busy2c.mjs on the owner's reel (COMET_SUITE=busy2c.mjs COMET_REEL=<his reel>, never in the repo).)
LIST_SUITES["muts-busy2c.json"] = "show5.mjs"
# ((BUSY-2Cb) A cut job's undo letting go of the chips' counts' memo with the live counts (main.js cutOff): busy2c.mjs 3.)
LIST_SUITES["muts-busy2cb.json"] = "busy2c.mjs"
# ((BUSY-2Cd) A docked pane back on screen under Busy folders open: its takes at once, its flow stepped and its rows warmed
# while no frames come (main.js unseenMark, hidSpell's setter, seenAgain, warmRows, flowRowsShow; rowmove.js take): busy2c.mjs 4.
# BD-14 and BD-15 are killed only on the owner's reel (COMET_REEL=<his reel>, never in the repo).)
LIST_SUITES["muts-busy2cd.json"] = "busy2c.mjs"
# ((MERGE-2M2h) REV-BUSY-2Cb's Low 1 (rowsNear's marks merged, show5 8m) and the lead's call on its "cost left" (Busy folders
# open's bound, AT_ONCE_ROWS_BUSY: show5 8l). SHOW5_ONLY=8 runs that section alone.)
LIST_SUITES["muts-merge2m2h.json"] = "show5.mjs"
# ((MERGE-2M2h, REV-CAP-2Cb's issue 1) A pending dock under ADOPT_WAIT_MS old left to its docking copy, one more adoption at a
# copy's first loop check: cap2c.mjs 23; M2HC-2 dies at share2c.mjs 22c too.)
LIST_SUITES["muts-merge2m2h-cap.json"] = "cap2c.mjs"
# ((SHARE-2C) The space's one Book and picture (feed.js), the polls shared as data, comet.panes pruned: share2c.mjs.)
LIST_SUITES["muts-share2c.json"] = "share2c.mjs"
# ((SHARE-2Cb) A copy of a build taken over not woken by its Feed (main.js Monitor.feedWake): the build before's Monitor
# collected after a hot reload, soak.mjs 6. Run with SOAK_ONLY=6.)
LIST_SUITES["muts-share2c-soak.json"] = "soak.mjs"
# ((SHARE-2Cc) A view taking the space's Feed's picture drawing a row fewer than a lone view: soak.mjs 15. Run with
# SOAK_ONLY=15 (and COMET_REEL=<his reel> on the PC), COMET_MUT_TIMEOUT=600.)
LIST_SUITES["muts-share2cc-s15.json"] = "soak.mjs"
# ((SHARE-2Ce) REV-SHARE-BUSY issue 2: a view leaving the space lets its change logs of the shared pictures go: share2c 20.)
LIST_SUITES["muts-share2ce.json"] = "share2c.mjs"
# ((SHARE-2Cd) REV-SHARE-2C issues 1 and 2: a view closing mid-apply, a change log per view: share2c 15-17.)
LIST_SUITES["muts-share2cd.json"] = "share2c.mjs"
# ((MERGE-2M2g) The layout and a docked pane of one space draw an alert's red, and its end, at the same picture: share2c 19.
# Run with SHARE2C_ONLY=19.)
LIST_SUITES["muts-merge2m2g.json"] = "share2c.mjs"
# ((RELOAD-2C) A hot reload with comet's layout shown and a docked pane not drawn: Herdr keeps each root's last handlers,
# and the build before's Monitors are collected all the same (main.js rootOn): soak.mjs 20. Run with SOAK_ONLY=20.)
LIST_SUITES["muts-reload2c.json"] = "soak.mjs"
# ((RELOAD-2Cb) And the part objects of the nested views a kept root snapshot names (spec.rs ChildViewSpec): none holds
# its Monitor or its List (list.js watchWorld's count in a box of its own): soak.mjs 20, SOAK_ONLY=20; the count itself
# still told apart from other asks: fb2.mjs.)
LIST_SUITES["muts-reload2cb.json"] = "soak.mjs"
LIST_SUITES["muts-reload2cb-fb2.json"] = "fb2.mjs"
# ((RELOAD-2Cc) REV-RELOAD-2Cb's follow-ups: a reload's own sweep (Comet.init's 0 ms timer), the never-drawn build's state
# let go, the let-go's order: soak.mjs 20 (c), SOAK_ONLY=20.)
LIST_SUITES["muts-reload2cc.json"] = "soak.mjs"
# ((MERGE-2M2i) The files strip's count told as the rows change (main.js filesShown, list.js stripEl's drawn count), the
# open "…" menu's Look row after a Look change made elsewhere, and a render's shared write failing the world (harness.mjs):
# told2c.mjs. The strip's entries are caught by layout2c 10f too (COMET_SUITE=layout2c.mjs LAYOUT2C_ONLY=10).)
LIST_SUITES["muts-merge2m2i.json"] = "told2c.mjs"
# ((MERGE-2M2i, REGRESS-2C's lists, registered at their merge) The owner's bugs checked the way he found them:
# regress2c.mjs (REGRESS_ONLY=C1,C2,... for sections); muts-regress2c-life.json is C1's, on LIFE-2C's code.)
LIST_SUITES["muts-regress2c.json"] = "regress2c.mjs"
LIST_SUITES["muts-regress2c-life.json"] = "regress2c.mjs"
# ((MEM-2C3) His old engine's procs whole: its pictures held for changes (md.mjs sections 1 and 3). Run as it is: md.mjs
# runs every section (~11 s).)
LIST_SUITES["muts-mem2c3.json"] = "md.mjs"
# ((MEM-2C3b) A view's loop keeps no picture past its take (mem2c3b.mjs 1).)
LIST_SUITES["muts-mem2c3b.json"] = "mem2c3b.mjs"
# ((MEM-2C3c) A closing view runs nothing past Herdr's 250 ms (mem2c3c.mjs).)
LIST_SUITES["muts-mem2c3c.json"] = "mem2c3c.mjs"
# ((MEM-2C3e) No collection inside a staged stage: each gap within the next stage's own room (mem2c3e.mjs). collectNow's
# chunks let go after its collection (its reckoning of what that left) are Herdr's engine's alone: mem2c3e/thprobe.)
LIST_SUITES["muts-mem2c3e.json"] = "mem2c3e.mjs"
# ((MEM-2C3f) A stage's room grows with its picture: its last run's scaled by the entries now over then, the estimate run
# or not (mem2c3f.mjs).)
LIST_SUITES["muts-mem2c3f.json"] = "mem2c3f.mjs"
# ((TRACK-2C, TRACK-2Cb) A narrowed view shows only its target, closing ends what comet watched (the track, the mark, what
# narrowed the view), the whole space's counts hidden while narrowed: tests/mod/track2c.mjs (TRACK2C_ONLY, TRACK2C_PART).
# muts-track2c-retired.json records the entries aimed at the code TRACK-2C removed (alone, alertLit, ALERT-2Ce's alarm
# rule), each with why: not a list mutate.py runs.)
LIST_SUITES["muts-track2c.json"] = "track2c.mjs"
# ((MERGE-2M2j) The joins: a pane's end forgets only a tracking from before its close was asked (nav.js closingAsked,
# forgetShown; cap2c 43 (c)); close() awaits only Init's forgetting, its close and seen sent unread, comet.open by Nav
# openWithout (track2c 10g, 14).) ((FIX-2Cx7, item 1) muts-merge2m2j-cap.json's against track2c.mjs since: a pane's end keeps the track
# while another comet pane shows its space (nav.js forgetEnded), so cap2c 43 (c), where the pane the row is let go on shows api, no
# longer tells a track begun after the close's ask; track2c 38tsn does (RAM's icon takes the row in the ask's millisecond).)
LIST_SUITES["muts-merge2m2j-cap.json"] = "track2c.mjs"
LIST_SUITES["muts-merge2m2j-track.json"] = "track2c.mjs"
# ((FIX-2Ca) Herdr closing a docked pane on any space lets it go in comet-core (track2c 19); untracking or clearing a search
# brings everything back in the frame of the ✕ (track2c 20); a change of target draws no row in the old target's look
# (track2c 21).)
LIST_SUITES["muts-fix2ca.json"] = "track2c.mjs"
# ((FIX-2Ce) The turn only for what the narrowing hid (track2c 22; 20, 21 for its looks), an ended command's slot, Row life
# at a turn.)
LIST_SUITES["muts-fix2ce.json"] = "track2c.mjs"
# ((FIX-2Ci) A docked pane's ✕ on a pinned Init in Init's words alone (track2c 25p); a staying process's touch that a leaving
# or fresh one's ripple stands for holds its row (26); at the ✕, a row the staying process reads first drawn at once in the
# returning one's look, listed and counted by the parts drawn (27); a picture taken under a narrowing no frame drew (22f);
# the turn's parts no check saw before (22f's sparks, 22g's counts, meter and folder, 28).)
LIST_SUITES["muts-fix2ci.json"] = "track2c.mjs"
# ((FIX-2Cm) A handed light's Row life (track2c 29); the touches parked while no frame draws (30); each process's part of a
# row at its own cause, in a view never narrowed too (31; 20, 22g, 26, 27 for the narrowed views); at the ✕, the returning
# process's own earlier read (27b); REV-FIX-2Ci's planted bugs that change what's drawn (22f, 26c, 26w, 27c, 28q, 29, 31k); a
# docked pane's ✕ words with room to spare (25p); a row re-touched in every picture, at the caps too (32).)
LIST_SUITES["muts-fix2cm.json"] = "track2c.mjs"
# ((FIX-2Cp) A folder row's folded files each counted and listed by its own last toucher's part (track2c 33; busy2c 5 on his
# reel); the narrowing's start, a staying process's own earlier touch drawn from the turn's frame; a search typed and cleared
# after a frame (Row life from each touch's own light); REV-FIX-2Cm's planted bugs that change what's drawn.)
LIST_SUITES["muts-fix2cp.json"] = "track2c.mjs"
# ((FIX-2Cs) Each process's touch of a file counted and listed from its own part, the touches lit before kept (track2c 38); a
# touch a picture ahead of its place held to its cable (39); the put-back guard (35s); each part of a row its own Row life
# from its own light, the row as long as its longest part (40; alert2c 8a for FXS-39: COMET_SUITE=alert2c.mjs).)
LIST_SUITES["muts-fix2cs.json"] = "track2c.mjs"
# ((FIX-2Cw) A part whose life ends while its row waits for a re-touch's ripple leaves the tree's row, the chips and the files
# Inspector together, the row dark when none is left (track2c 41).)
LIST_SUITES["muts-fix2cw.json"] = "track2c.mjs"
# ((FIX-2Cw2) A late place whose touch has no light of its own makes no ripple, and a process with no part on a waiting file row
# that isn't apart is counted and listed with the row (track2c 43h, 43s).)
LIST_SUITES["muts-fix2cw2.json"] = "track2c.mjs"
# ((FIX-2Cw3) INV-2D's tree-turn fixes: planOf's groups in one pass (inv2d 1a; 1b on his reel, COMET_REEL=<his reel>).)
LIST_SUITES["muts-fix2cw3.json"] = "inv2d.mjs"
# ((FIX-2Cw4) REV-FIX-2Cw2's findings: after a jump's commit the counts hold no file that left the picture counted neither before
# nor after (inv2d 3a; 3b on his reel, COMET_REEL=<his reel>).)
LIST_SUITES["muts-fix2cw4.json"] = "inv2d.mjs"
# ((FIX-2Cw5) REV-FIX-2Cw4's findings: a folder row whose newest light came after its layout (a light at the take among them)
# drawn in that light's toucher's colour, its level, meter and still bar by it (inv2d 2a at picture 22, 2e).)
LIST_SUITES["muts-fix2cw5.json"] = "inv2d.mjs"
# ((FIX-2Cw6) REV-FIX-2Cw5's findings: a folder whose colour's light is still on its way (its ripple in flight, or re-lit at the
# take after its layout read it) drawn by the newest light come under it till then (inv2d 2g, 2h).)
LIST_SUITES["muts-fix2cw6.json"] = "inv2d.mjs"
# ((FIX-2Cw7) REV-FIX-2Cw6's findings: a folder above a busy fold held for a process's part never takes that process's read in it
# before that part comes (inv2d 2k; busy2c 5 on his reel drawn every 16 ms, COMET_SUITE=busy2c.mjs COMET_REEL=<his reel>
# BUSY2C_FRAME=16).)
LIST_SUITES["muts-fix2cw7.json"] = "inv2d.mjs"
# ((POLISH-2C) The hint bar's words in GPUI's real order (the part first; a key's next move tells the whole chain again), the
# eye-off mark through a picture's redraw, the text size control, every hovered part, the settings window: polish2c.mjs
# (POLISH_ONLY=held,text,sweep,settings).)
LIST_SUITES["muts-polish2c-hover.json"] = "polish2c.mjs"
# ((POLISH-2C) The cable cap's pill inside the visible layer and over the heads: polish2c.mjs (POLISH_ONLY=cap).)
LIST_SUITES["muts-polish2c-cap.json"] = "polish2c.mjs"
# ((POLISH-2C) An alert's rows coming in drawn in the frame ⚠ and the files Inspector change: polish2c.mjs (POLISH_ONLY=alert).)
LIST_SUITES["muts-polish2c-alert.json"] = "polish2c.mjs"
# ((POLISH-2Cb, REV-FINALBUSY-2C's Nit 1) Busy folders open turned off mid-spell with no frame drawn: the busy mark let go at
# a take's start, at once and in stages (main.js stageBegin): polish2c.mjs (POLISH_ONLY=busyoff).)
LIST_SUITES["muts-polish2c-busy.json"] = "polish2c.mjs"
# ((POLISH-2Cc, REV-POLISH-2C's issues 1 and 5) The settings window told as a part around every part (settings.js windowSaid):
# a key, then a first move onto another row or onto no part: polish2c.mjs (POLISH_ONLY=settings).)
LIST_SUITES["muts-polish2cc-settings.json"] = "polish2c.mjs"
# ((POLISH-2Cc, REV-POLISH-2C's issue 2) A docked pane's meters on its first frame back after a spell drawn from their true
# age (main.js seenAgain marks the run records back; treedraw.js listMeters): polish2c.mjs (POLISH_ONLY=meters).)
LIST_SUITES["muts-polish2cc-meters.json"] = "polish2c.mjs"
# ((FIX-2Cc, the lead's calls on MEM-2C3f's what's left) A stage's room: 5 KiB an entry, a run scaled only from 500 entries or
# more, a table a copy (fix2cc.mjs 1-4).)
LIST_SUITES["muts-fix2cc-room.json"] = "fix2cc.mjs"
# ((FIX-2Cc, the lead's call on REV-MERGE-2M2j's issue 1) close() awaits nothing, Init's forgetting included: every terminal
# this view and comet.mac know asked off unread, comet.mac stamped then; comet.mac lists Init's terminals (track2c 10u-10y).
# muts-fix2cc-retired.json records MJT-2, whose await site is gone, with why: not a list mutate.py runs.)
LIST_SUITES["muts-fix2cc-close.json"] = "track2c.mjs"
# ((MERGE-2M2l, the lead's call on FIX-2Cq's what's left 8) FXC-6 (a drop's or a stop's answer stamped without its list) is
# seen by fix2ch 22q alone, so it's judged there, in a list of its own; track2c still judges FXC-1..5, which fix2ch doesn't
# all kill (it misses FXC-2, 4 and 5).)
LIST_SUITES["muts-fix2cc-close-fix2ch.json"] = "fix2ch.mjs"
# ((FIX-2Cc, REV-MERGE-2M2j's issue 2) A move's close Herdr refused ends its moving stamp as the pane comes back (cap2c 46; 48 since MERGE-2M2l).)
LIST_SUITES["muts-fix2cc-move.json"] = "cap2c.mjs"
# ((FIX-2Cc, REV-MERGE-2M2j's Nit 4) comet.open's `ask` mark asked by a copy living on (track2c 14o).)
LIST_SUITES["muts-fix2cc-open.json"] = "track2c.mjs"
# ((FIX-2Cc, found measuring the stage room on the Cloud Desktop) No gap collection right after another: the heap grown
# NEAR_GROWN or less since the last (fix2cc.mjs 5; 2-4 keep the needed ones).)
LIST_SUITES["muts-fix2cc-guard.json"] = "fix2cc.mjs"
# ((FIX-2Cc, REV-MEM-2C3's Medium) nearNow on a stage gap's first pass only (fix2cc.mjs 6; 2-5 the collections it takes).)
LIST_SUITES["muts-fix2cc-gap.json"] = "fix2cc.mjs"
# ((FIX-2Cc, REV-MEM-2C3's Low 3) A collection comet didn't take, seen late: the reckoning stale, the next gap collects (fix2cc.mjs 7).)
LIST_SUITES["muts-fix2cc-late.json"] = "fix2cc.mjs"
# ((FIX-2Cc, REV-MEM-2C3's Low 4) vmUsed's search, collectNow's release and the sentinels' paths in a played VM (pump.js's TEST-ONLY
# PUMP.AB, PUMP.WR: fix2cc.mjs 8).)
LIST_SUITES["muts-fix2cc-vm.json"] = "fix2cc.mjs"
# ((FIX-2Cc, REV-MEM-2C3's Nit) coreEnd's limit core's 30 s: a slow comet-core's last calls land (mem2c3c.mjs 6).)
LIST_SUITES["muts-fix2cc-end.json"] = "mem2c3c.mjs"
# ((FIX-2Ch, REV-FIX-2Cc's Nit 3) A stale reckoning collectNow can't reach is tried once (fix2cc.mjs 9; 7 the collection it takes).)
LIST_SUITES["muts-fix2ch-stale.json"] = "fix2cc.mjs"
# ((FIX-2Ch, REV-FIX-2Cc's issues 1 and 2) Init's round: a view of Init that ends marks comet.mac, a copy living on runs it
# about OPEN_ASK_MS on, Init's next view runs it before it opens, asks or draws (fix2ch.mjs 1-10).)
LIST_SUITES["muts-fix2ch-init.json"] = "fix2ch.mjs"
# ((FIX-2Ch, REV-FIX-2Cc's Nit 4) The three lines no check saw: askOpenLive's OPEN_ASK_MS wait and its newer-write guard
# (track2c 14o2, 14o3), macForget's comet.mac offs (fix2ch.mjs 11).)
LIST_SUITES["muts-fix2ch-open.json"] = "track2c.mjs"
LIST_SUITES["muts-fix2ch-forget.json"] = "fix2ch.mjs"
# ((FIX-2Cj, REV-FIX-2Ch's issue 1) A terminal let go on Init during a round drawn recorded only as comet-core says (macAsk the
# round's KNOWN, comet.mac its TERMS: fix2ch.mjs 12).)
LIST_SUITES["muts-fix2cj-draw.json"] = "fix2ch.mjs"
# ((FIX-2Cj, REV-FIX-2Ch's issue 2) A round after a failed try closes Init in comet-core when no view shows its record (nav.js
# macRound, Nav macUnshown: fix2ch.mjs 13).)
LIST_SUITES["muts-fix2cj-close.json"] = "fix2ch.mjs"
# ((FIX-2Cj, REV-FIX-2Ch's last point) The round's closing stamp: a view whose list came from comet-core before the round asks
# again at it (fix2ch.mjs 15).)
LIST_SUITES["muts-fix2cj-stamp.json"] = "fix2ch.mjs"
# ((FIX-2Cl, REV-FIX-2Cj's issue 1) A layout left on Init by a switch keeps Init: the round counts the mark kept through the end
# for the layout's own copy (nav.js macOff's and macForget's MARK, Nav macUnshown: fix2ch.mjs 16).)
LIST_SUITES["muts-fix2cl-kept.json"] = "fix2ch.mjs"
# ((FIX-2Cl, REV-FIX-2Cj's issue 2) The round's race: a view on Init whose round failed owes Init's close and opens nothing until
# a round closes Init or it closes it itself (main.js loop: Nav macOwe; fix2ch.mjs 17).)
LIST_SUITES["muts-fix2cl-race.json"] = "fix2ch.mjs"
# ((FIX-2Cl, REV-FIX-2Cj's issue 3) comet.mac's stamps: every write strictly after the last one it read (nav.js macStamp: fix2ch.mjs 15).)
LIST_SUITES["muts-fix2cl-stamp.json"] = "fix2ch.mjs"
# ((FIX-2Cl, REV-FIX-2Cj's Nits 4 and 5) The round's close asked just before it (fix2ch.mjs 18) and ROUND_STALE_MS for its five
# calls (fix2ch.mjs 19).)
LIST_SUITES["muts-fix2cl-guard.json"] = "fix2ch.mjs"
# ((FIX-2Cn; the lead's rule: "Of Init's terminals, the round turns off only those no live or kept view of Init records") What
# a view of Init records: a pane on Init every terminal, the layout's view its list (nav.js layoutTerms), kept through a switch;
# a view's end and the round spare them (fix2ch.mjs 2, 14, 15, 16).)
LIST_SUITES["muts-fix2cn-kept.json"] = "fix2ch.mjs"
# ((FIX-2Cn, the lead's item 2) A mark moved onto Init after a view's end, and a pane on Init that hasn't opened it, are Init's
# next view in every copy; a view that opened Init says so (nav.js macShown, macOpened: fix2ch.mjs 20).)
LIST_SUITES["muts-fix2cn-moved.json"] = "fix2ch.mjs"
# ((FIX-2Cq, REV-FIX-2Cl's Low 1) A click or a drop on Init's running commands before the first picture lights its dot with the
# answer (main.js macTrack: fix2ch.mjs 21).)
LIST_SUITES["muts-fix2cq-click.json"] = "fix2ch.mjs"
# ((FIX-2Cq, REV-FIX-2Cl's Low 2; the lead's call: the same rule as Init's terminals) A pane's end keeps the track while the layout's
# view of its space, live or kept through a switch, shows it, and puts the kept layout's narrowing back (nav.js comet.layout,
# forgetEnded, calmEnded: track2c.mjs 5f, 19).)
LIST_SUITES["muts-fix2cq-track.json"] = "track2c.mjs"
# ((FIX-2Cq, REV-FIX-2Cl's Nits 5 and 6) The kept layout true from its first frame back (main.js macStart: fix2ch.mjs 22), FXC-6 among
# them (its own list's track2c.mjs can't see it).)
LIST_SUITES["muts-fix2cq-first.json"] = "fix2ch.mjs"
# ((FIX-2Cq, REV-FIX-2Cl's Nit 4) The layout come to Init live: its view's record before its first comet-core call on Init (main.js loop:
# fix2ch.mjs 23).)
LIST_SUITES["muts-fix2cq-live.json"] = "fix2ch.mjs"
# ((FIX-2Cr, item 1; REV-FIX-2Cq's issue 1) A drop on Init whose answer failed taken back out of comet.mac's list, the round's KEEP
# and the layout's record, each that didn't name it before the ask (main.js macTrack; nav.js macKeeps, macUnkeep: fix2ch.mjs 24).)
LIST_SUITES["muts-fix2cr-drop.json"] = "fix2ch.mjs"
# ((FIX-2Cr, item 2; REV-FIX-2Cq's issue 2) While Init's round is to run, a click's answer, a stop's and the view's own list taken
# without what the round will turn off: the clicked terminal and what the view draws already (main.js macTrack, macStop, macAsk:
# fix2ch.mjs 15, 25).)
LIST_SUITES["muts-fix2cr-click.json"] = "fix2ch.mjs"
# ((FIX-2Cr, item 4; the lead's call) The tracked terminal let go on a pane again keeps its track's stamp (main.js heapUp: track2c.mjs
# 37h), and its own time for MERGE-2M2j's rule (comet.track's `again`, nav.js trackSince: cap2c.mjs 43 (c2)).)
LIST_SUITES["muts-fix2cr-redrop.json"] = "track2c.mjs"
LIST_SUITES["muts-fix2cr-redrop-cap.json"] = "cap2c.mjs"
# ((FIX-2Cr, item 5; the lead's call) A space Herdr closes ends its tracks (main.js tracked, render: track2c.mjs 39).)
LIST_SUITES["muts-fix2cr-gone.json"] = "track2c.mjs"
# ((FIX-2Cr, item 6; the lead's call) A quit forgets comet.layout (nav.js freshForget: track2c.mjs 40).)
LIST_SUITES["muts-fix2cr-quit.json"] = "track2c.mjs"
# ((FIX-2Cr, item 7; REV-FIX-2Cq's issue 5) The two guards no suite checked: macStart's for a layout come to Init live (main.js:
# fix2ch.mjs 26) and layoutLeft keeping the chips and the comet count (nav.js: track2c.mjs 37).)
LIST_SUITES["muts-fix2cr-guards.json"] = "fix2ch.mjs"
LIST_SUITES["muts-fix2cr-guards-track.json"] = "track2c.mjs"
# ((FIX-2Cx, item 1; REV-FIX-2Cr's issue 1) Ons of one terminal whose answers overlap are one run: a failure takes it back only as
# the run's last answer, by what was named before the run's first ask, and not once one recorded it (nav.js macOnAsked,
# macOnAnswered; main.js macTrack: fix2ch.mjs 27, 24).)
LIST_SUITES["muts-fix2cx-run.json"] = "fix2ch.mjs"
# ((FIX-2Cx, item 2; REV-FIX-2Cr's issue 4) An answer to a view of Init's ask made while a round was to run, or answered after a
# round marked since, is stale: only its own change taken, Init's list asked again (nav.js macAskNote, macStale; main.js macTrack,
# macStop, macAsk: fix2ch.mjs 28).)
LIST_SUITES["muts-fix2cx-stale.json"] = "fix2ch.mjs"
# ((FIX-2Cx, item 4; REV-FIX-2Cr's issue 6) muts-fix2cx-retired.json records FXT-2 (muts-fix2cl-stamp.json) and FXS-10
# (muts-fix2cn-kept.json) with why: nothing drawn changes since every list a view of Init takes while a round is to run is cut to
# the clicked terminal and what the view draws. Not a list mutate.py runs.)
# ((FIX-2Cx, item 5 (b); the lead's call) A pane's end puts the layout's kept narrowing back across RAM's moves of the mark, not across
# RAM's Clear (nav.js layoutKept, layoutVoid; main.js: track2c.mjs 38 b, clr, mv, gc).)
LIST_SUITES["muts-fix2cx-kept.json"] = "track2c.mjs"
# ((FIX-2Cx, item 5 (c); the lead's call) The layout's kept narrowing of each space it followed the mark away from (comet.left: nav.js
# layoutWent, leftVoid, leftBack, leftUntrack, leftClosed; main.js follow, the render's trackRaw, untrack, prune: track2c.mjs 38 c,
# live, lt, ut, lc, ls, lv, lp).)
LIST_SUITES["muts-fix2cx-left.json"] = "track2c.mjs"
# ((FIX-2Cx, item 6; REV-FIX-2Cr's issue 3) A drop on Init writes comet.mac's list, the round's KEEP and the layout's record as its on
# is sent, after the view's own round (main.js macTrack: fix2ch.mjs 29; 12 re-aimed, 12e, 12f, 19 and 30 for what it changed). FXG-2
# (muts-fix2cl-guard.json) and FXI-6 (muts-fix2ch-init.json) retired with why (muts-fix2cx-retired.json): a round asks a terminal on
# again only when a view with no round of its own running asks it on during the offs.)
LIST_SUITES["muts-fix2cx-sent.json"] = "fix2ch.mjs"
# ((FIX-2Cx3, item 1; REV-FIX-2Cx's issue 1) His untrack (the chip's ✕) ends the layout's kept track of the space whatever terminal
# it names (nav.js leftUntrack: track2c.mjs 38 ut2; RAM's half, its comet.js leftUntrack, is RAM's RX-8 and track2c 38 ru2).)
LIST_SUITES["muts-fix2cx3-untrack.json"] = "track2c.mjs"
# ((FIX-2Cx3, item 2; REV-FIX-2Cx's issue 2) An answer asked before a round's end and handed back after it is stale, two rounds of one
# mark included (nav.js forgetDone's serial, macAskNote, macStale: fix2ch.mjs 31). FXY-1 and FXY-2 (muts-fix2cx-stale.json) retired
# with why (muts-fix2cx-retired.json): within one VM the serial covers both terms they drop.)
LIST_SUITES["muts-fix2cx3-round.json"] = "fix2ch.mjs"
# ((FIX-2Cx3, item 3; the lead's call: the layout comes back as he left it; REV-FIX-2Cx's issue 3) The layout's kept narrowing voided
# only by a calmed place, a Clear's or a close's (nav.js layoutVoid, leftVoid: track2c.mjs 38 sw1, sw2, lv1; clr, mv, gc, lv guard it).)
LIST_SUITES["muts-fix2cx3-calm.json"] = "track2c.mjs"
# ((FIX-2Cx3, item 4; REV-FIX-2Cx's issue 4) The tracks the layout's copy kept for the spaces it followed the mark away from end with the
# copy at its switch (main.js close: leftClosed: track2c.mjs 38 rn, rc; RAM's Clear and Close every comet dropping them too, RAM's
# comet.js leftCleared, are RAM's RX-9..12 and track2c 38 rq).)
LIST_SUITES["muts-fix2cx3-closed.json"] = "track2c.mjs"
# ((FIX-2Cx3, item 5; REV-FIX-2Cx's Nit 5) An ask whose copy ended holds no run of ons open (nav.js macOnAsked, macOnAnswered;
# main.js macTrack: fix2ch.mjs 32).)
LIST_SUITES["muts-fix2cx3-dead.json"] = "fix2ch.mjs"
# ((FIX-2Cx3, item 6; REV-FIX-2Cx's Nit 6) A quit forgets comet.left, the layout's kept narrowing and track of the spaces it followed
# the mark away from (nav.js freshForget: track2c.mjs 40b). RAM keeping comet.left's own stamp as it edits it is RAM's RX-13.)
LIST_SUITES["muts-fix2cx3-quit.json"] = "track2c.mjs"
# ((FIX-2Cx3, item 7; REV-FIX-2Cx's issues 9 and 10) muts-fix2cx-retired.json: FXG-2's words corrected; FXI-15 (muts-fix2ch-init.json)
# retired as equivalent, and FXQ-13 (muts-fix2cq-track.json) with why: the stamp check it drops decides nothing a person reaches
# but a pane's end inside two of comet's own moves made with no frame between. Not a list mutate.py runs.)
# ((FIX-2Cx4, item 1; REV-FIX-2Cx3's Low 1) The run of ons notes the asking copy's token, not the copy: an ask whose copy ended keeps no
# Monitor (main.js Monitor.alive, close, macTrack: fix2ch.mjs 33, 32). FX3E-3 (muts-fix2cx3-dead.json) re-aimed: its line changed.)
LIST_SUITES["muts-fix2cx4-token.json"] = "fix2ch.mjs"
# ((FIX-2Cx4, item 2; the lead's call: make it consistent; REV-FIX-2Cx3's Low 2) The voids act only on a place RAM's Clear or Close every
# comet stamped calmed (nav.js CALMED; layoutVoid, leftVoid: track2c.mjs 38 x1..x6, xr, w1; xr and w1 need RAM_DIR). FX3C-0..4
# (muts-fix2cx3-calm.json) and FXW-7 (muts-fix2cx-left.json) re-aimed: their lines changed. RAM's stamp (its comet.js calmPlaces) is
# RAM's RX-14 and RX-15.)
LIST_SUITES["muts-fix2cx4-calm.json"] = "track2c.mjs"
# ((FIX-2Cx4, item 3; REV-FIX-2Cx3's Nit 3) The tracks the layout kept for the spaces it left end at every end of its copy, one that
# ends as a close too (SWITCH_KEEPS false: main.js close's leftClosed: track2c.mjs 38z). FX3D-1 and FX3D-2 (muts-fix2cx3-closed.json)
# re-aimed: their line changed.)
LIST_SUITES["muts-fix2cx4-switch.json"] = "track2c.mjs"
# ((FIX-2Cx4, item 4; REV-FIX-2Cx3's Nit 5) The layout's view counts under any stamp of the mark (nav.js layoutView: track2c.mjs 38q2),
# and a pane's end reads the narrowing the layout kept by the space alone (calmEnded: 38q3). FXQ-13 (muts-fix2cq-track.json) un-retired
# and re-aimed (out of muts-fix2cx-retired.json): the stamp check it dropped is gone, so it puts it back. FXZ-1 (muts-fix2cx-kept.json)
# and FXW-2 (muts-fix2cx-left.json) re-aimed: their line changed.)
LIST_SUITES["muts-fix2cx4-stamp.json"] = "track2c.mjs"
# ((FIX-2Cx5, item 1; FIX-2Cx4's edge (a)) The layout's follow to another space writes its own place as it was drawn, as its end at a
# switch does, unless RAM's Clear calmed the place since the copy took it (main.js follow; nav.js Nav clearedUnder, calmSeen:
# track2c.mjs 38 y1, y3, y4; w1 guards it; y3 and w1 need RAM_DIR). TK-59 (muts-track2c.json) and DOCK-2C3's "a move forgets to
# write the old space's place" (muts-dock2c-b2.json) re-aimed: their line changed.)
LIST_SUITES["muts-fix2cx5-save.json"] = "track2c.mjs"
# ((FIX-2Cx5, item 2; FIX-2Cx4's edge (b)) The late follow keeps nothing for a space RAM's Clear calmed under it (main.js follow's
# layoutWent: track2c.mjs 38y5, 38w1; y6 guards it; all three need RAM_DIR). RAM making the cleared space's place, stamped, when comet
# wrote none (its comet.js calmPlaces' MAKE) is RAM's RX-16 and RX-17. FX4B-3 (muts-fix2cx4-calm.json) retired as equivalent, with why
# (muts-fix2cx-retired.json): no record is written beside a stamp newer than its take now, so its age test decides nothing.)
LIST_SUITES["muts-fix2cx5-kept.json"] = "track2c.mjs"
# ((FIX-2Cx5, item 3; FIX-2Cx4's edge (c)) A pane's end puts nothing back into a place RAM's Clear or Close every comet stamped (nav.js
# calmEnded: track2c.mjs 38y7, RAM_DIR's code).)
LIST_SUITES["muts-fix2cx5-ended.json"] = "track2c.mjs"
# ((FIX-2Cx6, item 1; REV-FIX-2Cx4's Lows 1 and 2) The layout's follow forces its save only on a bare place, as a pane's end leaves it
# (nav.js placeBare; main.js follow: track2c.mjs 38w2a, and 38w2c with RAM_DIR; w2b guards it). FX5A-1, FX5A-3, FX5A-6
# (muts-fix2cx5-save.json) and DOCK-2C3's "a move forgets to write the old space's place" (muts-dock2c-b2.json) re-aimed: their line
# changed. FX5A-6 (the force while a pane shows the space) is 38pc's since: 38f's place, P's "sleep", isn't bare.)
LIST_SUITES["muts-fix2cx6-bare.json"] = "track2c.mjs"
# ((FIX-2Cx6, item 2; REV-FIX-2Cx4's Low 3, edge (d)) The layout's end at a switch writes nothing over a Clear that came under it
# (main.js close: nav.js clearedUnder; track2c.mjs 38d1, d2, d3, RAM_DIR's code; de guards it).)
LIST_SUITES["muts-fix2cx6-end.json"] = "track2c.mjs"
# ((FIX-2Cx6, item 3; the lead's calls: while a comet pane is open on a space every view of it shows the one shared narrowing, the
# pane's, and nothing a view does as it leaves changes what an open pane shows) A pane's end leaves the place alone while another pane
# shows the space (nav.js calmEnded's TOKEN: track2c.mjs 38a2m); the layout's end at a switch writes nothing while a pane shows the
# space (main.js close: 38fr, 38frp), nor does its follow (38fmp, this part's reading; FX5A-6, re-aimed, is that one's and 38pc's).
# FXQ-19 (muts-fix2cq-track.json), TK-31, TK-54, TK-56..59 (muts-track2c.json), DOCK-2C3's "a move forgets to write the old space's
# place" (muts-dock2c-b2.json), FX5A-1, FX5A-3, FX5A-6 (muts-fix2cx5-save.json) and FX6A-3 (muts-fix2cx6-bare.json) re-aimed: their
# lines changed.)
LIST_SUITES["muts-fix2cx6-pane.json"] = "track2c.mjs"
# ((FIX-2Cx6, item 4; REV-FIX-2Cx4's Nit 5) FXW-4 (muts-fix2cx-left.json: the kept track taken back at a copy's start too) is 38w4's
# (two windows: a copy started in the second while the first is hidden starts plain; RAM_DIR's code), not retired.)
# ((FIX-2Cx6, item 5; REV-FIX-2Cx4's Nit 6) The last Clear's stamp a view's write carries on (nav.js LAST_CLEAR, clearOf; Nav save,
# restore, clearedUnder: track2c.mjs 38w2d with RAM_DIR, 38y8). FX5A-5 (muts-fix2cx5-save.json) re-aimed: its line changed. FX6A-1
# (muts-fix2cx6-bare.json, placeBare's stamp test) retired as equivalent since, with why (muts-fix2cx-retired.json): forced over a
# stamped plain place, the save now drops CALMED alone, and lastClear keeps the Clear's trace.)
LIST_SUITES["muts-fix2cx6-clear.json"] = "track2c.mjs"
# ((FIX-2Cx7, item 1; REV-FIX-2Cx6's Lows 1, 4 and 8) A pane whose copy's close() has begun counts as gone (nav.js ENDING, paneEnding:
# panesOn, macPanes, othersShow), so two comet panes ended in one pass end as one would (track2c.mjs 38tc, tct, tcl, tci); a pane's end
# keeps the track while another comet pane shows its space (nav.js forgetEnded: 38qt, qt2); a pane counts as ending only for a moment
# (38tcr; since 477aeb33 a guard. (FIX-2Cx8, item 1; REV-FIX-2Cx7's Nit 1) FX7A-7 is 38hr3's: another pane's ✕ 1.5 s after a copy
# restarted in a pane). S11, S12 (muts-spaces.json, muts-b2y.json), D2C-26 (muts-dock2c.json), FXQ-11 (muts-fix2cq-track.json) and TK-33
# (muts-track2c.json) re-aimed: their lines changed. FX6C-2 (muts-fix2cx6-pane.json) retired as equivalent, with why
# (muts-fix2cx-retired.json): a pane's end marks its own pane as ending first, so calmEnded skips its record without the token too.
# muts-merge2m2j-cap.json runs against track2c.mjs since (its MJ-1, MJ-2 and MJ-4: 38tsn; its note above).)
LIST_SUITES["muts-fix2cx7-one.json"] = "track2c.mjs"
# ((FIX-2Cx7, item 2; REV-FIX-2Cx6's Low 2) A pane's end marks the place it calms (nav.js ENDED, endMark in calmEnded), a view's write
# and a put-back drop the mark, and the layout's follow forces its save only on a place so marked (placeBare: track2c.mjs 38w2e, w2ea,
# w2ep; y1 pins the mark's need). FXQ-15, FXQ-16 (muts-fix2cq-track.json) and FX5C-1 (muts-fix2cx5-ended.json) re-aimed: their lines
# changed. FX6A-2 (muts-fix2cx6-bare.json, placeBare's narrowing test) retired as equivalent, with why (muts-fix2cx-retired.json): a
# marked place never holds a narrowing.)
LIST_SUITES["muts-fix2cx7-bare.json"] = "track2c.mjs"
# ((FIX-2Cx7, item 3; REV-FIX-2Cx6's Low 3) The layout's end at a switch forces its save only on a bare place, as its follow does
# (main.js close: track2c.mjs 38wr). FXQ-19 (muts-fix2cq-track.json), FX6C-4, FX6C-5 (muts-fix2cx6-pane.json) and TK-58
# (muts-track2c.json, the force gone: y2's and 6b's) re-aimed: their line changed.)
LIST_SUITES["muts-fix2cx7-ram.json"] = "track2c.mjs"
# ((FIX-2Cx7, item 4; REV-FIX-2Cx6's Low 5) A pane's follow writes nothing either while another comet pane shows the space it leaves
# (main.js follow: track2c.mjs 38pf). DOCK-2C3's "a move forgets to write the old space's place" (muts-dock2c-b2.json), FX5A-3,
# FX5A-6 (muts-fix2cx5-save.json) and TK-59 (muts-track2c.json) re-aimed: their line changed.)
LIST_SUITES["muts-fix2cx7-pf.json"] = "track2c.mjs"
# ((FIX-2Cx7, item 5; REV-FIX-2Cx6's Low 6) The layout's copy on its marked space with RAM's Clear under it takes its place again
# (main.js render: nav.js clearedUnder, follow(cx, true); track2c.mjs 38w2x, RAM_DIR's code).)
LIST_SUITES["muts-fix2cx7-retake.json"] = "track2c.mjs"
# ((FIX-2Cx7, item 6; REV-FIX-2Cx6's Nits 9-11) Mechanisms no check pinned: ← RAM with a pane open keeps the layout's narrowing for after
# the pane's end (main.js close's layoutLeft: track2c.mjs 38re); a view's write carries an older lastClear on (Nav save: 38w2h); CALMED
# before an older lastClear (nav.js clearOf: 38w2g). w2h and w2g need RAM_DIR.)
LIST_SUITES["muts-fix2cx7-nits.json"] = "track2c.mjs"
# ((FIX-2Cx8, item 2; REV-FIX-2Cx7's Nit 2) A copy starting in a pane takes it off ENDING (nav.js Nav which(), the review's trial
# vstart: track2c.mjs 38hr, hri). FX7A-7 (muts-fix2cx7-one.json; 38hr3's at item 1) retired as equivalent since, with why
# (muts-fix2cx-retired.json): a pane is on ENDING past its copy's close() only until a copy starts in it or Herdr's next list.)
LIST_SUITES["muts-fix2cx8-start.json"] = "track2c.mjs"
# ((FIX-2Cx8, item 3; REV-FIX-2Cx7's issues 4 and 5; the lead's call: the newest write wins, the whole place) With his layout in two
# windows and no pane open, ← RAM in window B: both windows and B's next copy draw one window's whole place (track2c.mjs 38wr, wrp;
# FX8C-3 by wr's frames of B's next copy).)
LIST_SUITES["muts-fix2cx8-whole.json"] = "track2c.mjs"
# ((FIX-2Cx8, item 4; REV-FIX-2Cx7's issue 6) FXS-15 (muts-fix2cn-kept.json, Init held by a bare mark), a survivor since FIX-2Cn,
# is fix2ch.mjs 34's: the last pane on Init ended under a mark RAM wrote, with no other comet copy, closes Init in comet-core.)
# ((POLISH-2Cc, REV-POLISH-2C's issue 3) The cable cap's pill's words let go once it isn't drawn (main.js prune): polish2c.mjs
# (POLISH_ONLY=cap).)
LIST_SUITES["muts-polish2cc-pill.json"] = "polish2c.mjs"
# ((POLISH-2Cc, REV-POLISH-2C's issues 4 and 5) After a key, a first move onto another part or off comet (main.js toldRoot,
# winMoved, leftUnseen; settings.js windowMoved): polish2c.mjs (POLISH_ONLY=sweep,own,settings).)
LIST_SUITES["muts-polish2cc-keys.json"] = "polish2c.mjs"
# ((POLISH-2Cd, REV-POLISH-2Cb's issue 1) A docked pane's meters on its first frame back after a spell no loop's turn marked
# (an agent gone quiet, a zoomed neighbour, a spell under a second: main.js loopCheck, awayDraw, drawnAgain, sized; nav.js
# onScreen): polish2c.mjs (POLISH_ONLY=meters).)
LIST_SUITES["muts-polish2cd-spell.json"] = "polish2c.mjs"
# ((POLISH-2Cd, REV-POLISH-2Cb's issue 2) A cut first meters render back: its records marked back, not let go (main.js
# renderCut): polish2c.mjs (POLISH_ONLY=meters).)
LIST_SUITES["muts-polish2cd-cut.json"] = "polish2c.mjs"
# ((POLISH-2Cd, REV-POLISH-2Cb's issue 3) A meter out of the tree and back (a folder closed and opened, a scroll past what's
# built and back) drawn from its true age (treedraw.js listMeters' AGAIN): polish2c.mjs (POLISH_ONLY=meters).)
LIST_SUITES["muts-polish2cd-tree.json"] = "polish2c.mjs"
# ((POLISH-2Cd, REV-POLISH-2Cb's issue 4) A dying row's bulb on a docked pane's first frame back (life.js lifeOf's BACK; main.js
# drawnAgain, awayDraw, lifeDraw): polish2c.mjs (POLISH_ONLY=bulb,meters).)
LIST_SUITES["muts-polish2cd-bulb.json"] = "polish2c.mjs"
# ((POLISH-2Cd, REV-POLISH-2Cb's issue 6) The settings window drawn once as the pointer leaves it (settings.js windowMoved):
# polish2c.mjs (POLISH_ONLY=winexit,settings).)
LIST_SUITES["muts-polish2cd-winexit.json"] = "polish2c.mjs"
# ((POLISH-2Ce, REV-POLISH-2Cc's issue 1) The rows' brightness after a return, as Herdr shows it (tests/mod/shown.mjs): the
# once-a-second layouts started again (main.js drawnAgain's keepFading), the layout drawn back read as of now (BACK_LAYOUTS,
# lifeUi's aged, life.js rowLevel), comet's own layout's hidden window marked (loopCheck): polish2c.mjs (POLISH_ONLY=bright,bulb).)
LIST_SUITES["muts-polish2ce-bright.json"] = "polish2c.mjs"
# ((POLISH-2Ce, REV-POLISH-2Cc's issue 2) A running meter drawn for the first time at the life its row has left by its id's
# end (treedraw.js listMeters' backAt), as Herdr shows it: polish2c.mjs (POLISH_ONLY=first,meters).)
LIST_SUITES["muts-polish2ce-first.json"] = "polish2c.mjs"
# ((POLISH-2Ce, the lead's call on REV-POLISH-2Cc's issue 3) Behind a zoomed neighbour alone the space stays recorded, nothing
# asked or drawn (nav.js zoomAlone, offScreen; main.js the loop's off-screen turn and its hint): polish2c.mjs (POLISH_ONLY=zoomrec).)
LIST_SUITES["muts-polish2ce-zoom.json"] = "polish2c.mjs"
# ((POLISH-2Cf, REV-POLISH-2Cd's issue 1) The rows after a return with pulses in flight, as Herdr shows it: the flow stepped to
# now on the way back (main.js drawnAgain's flowCatch, its 0 ms timer's frames), a waiting row by its life as before its touch
# (life.js lifeOf's END), the files layer's waits, a record drawn by another row counted as none (K): polish2c.mjs
# (POLISH_ONLY=bright,unfold,meters,bulb; PG-11 busy2c.mjs with his reel).)
LIST_SUITES["muts-polish2cf-bright.json"] = "polish2c.mjs"
# ((POLISH-2Cf, REV-POLISH-2Cd's issue 2) A running meter after a resize drawn again from its new width (treedraw.js listMeters'
# MW): polish2c.mjs (POLISH_ONLY=first,meters).)
LIST_SUITES["muts-polish2cf-resize.json"] = "polish2c.mjs"
# ((POLISH-2Cf, REV-POLISH-2Cd's issue 3) A row whose life ran out while comet was away draws no bar: its still meter at its dot
# (treedraw.js listMeters): polish2c.mjs (POLISH_ONLY=first,meters).)
LIST_SUITES["muts-polish2cf-dead.json"] = "polish2c.mjs"
# ((POLISH-2Cf, REV-POLISH-2Cd's issue 5) The first render back at the level as of now, the level a second on a render later
# (life.js lifeOf's FRESH; main.js lifeUi's first): polish2c.mjs (POLISH_ONLY=bright,bulb,meters).)
LIST_SUITES["muts-polish2cf-now.json"] = "polish2c.mjs"
# ((POLISH-2Cf, the lead's item 6) What a docked pane counts drawn with its rows from the first frame back (main.js flowCatch's
# counts, alertCount and files rows; awayDraw's parts): polish2c.mjs (POLISH_ONLY=counts,bright).)
LIST_SUITES["muts-polish2cf-counts.json"] = "polish2c.mjs"
# ((POLISH-2Cf, REV-POLISH-2Cd's issue 7) Behind a zoomed neighbour alone, acted on as the copy is rendered at the change: the 25 s
# rule's clock let go, a stopped space opened again at once (main.js zoomSeen): polish2c.mjs (POLISH_ONLY=zoomrec).)
LIST_SUITES["muts-polish2cf-zoom.json"] = "polish2c.mjs"
# ((POLISH-2Cg, REV-POLISH-2Ce's issue 1) A look away no check saw: the copy's own timers mark the spell (main.js offSeen), and
# an unmarked one's step back draws the counting parts (drawnAgain): polish2c.mjs (POLISH_ONLY=counts).)
LIST_SUITES["muts-polish2cg-counts.json"] = "polish2c.mjs"
# ((POLISH-2Cg, REV-POLISH-2Ce's issue 3) After a spell longer than Row life: dead rows drawn dead and counted out on a back
# layout (life.js lifeOf, main.js counts, alertCount, filesDescribe, deadDraw): polish2c.mjs (POLISH_ONLY=long).)
LIST_SUITES["muts-polish2cg-long.json"] = "polish2c.mjs"
# ((POLISH-2Cg, REV-POLISH-2Ce's Nit 5) A resting cable after a return: its fade from its rest's own time (flow.js step), the
# flow's parts drawn for the first frame back (main.js awayDraw): polish2c.mjs (POLISH_ONLY=rest).)
LIST_SUITES["muts-polish2cg-rest.json"] = "polish2c.mjs"
# ((POLISH-2Ch, REV-POLISH-2Ce's Nit 6) A meter stepped with its row while a resize glides (treedraw.js listMeters' steps,
# main.js listMetersNow's boxAt, list.js glideStep): polish2c.mjs (POLISH_ONLY=first).
LIST_SUITES["muts-polish2cg-glide.json"] = "polish2c.mjs"
# ((POLISH-2Ch, the lead's item 7) A row lit by its pulse after its layout drawn by its light's end (life.js lifeOf's `lit`,
# main.js lifeUi's ends0): polish2c.mjs (POLISH_ONLY=lit).
LIST_SUITES["muts-polish2cg-lit.json"] = "polish2c.mjs"
# ((FIX-2Ck, PC-2Ce's Q2) A staged commit takes the flow at its own time (main.js stageCommit, relayCommit: this.now(), not
# St.base): fix2ck.mjs (FIX2CK_ONLY=flow).)
LIST_SUITES["muts-fix2ck-flow.json"] = "fix2ck.mjs"
# ((FIX-2Ck, PC-2Ce's Q3) The cable cap worked out again as cables drop (flow.js step: wire while some are held back), so the
# +N pill counts what the cap holds back now and goes with its cables: fix2ck.mjs (FIX2CK_ONLY=pill).) ((FIX-2Cv5, item 1)
# FP-3 went to muts-fix2cv-retired.json, with why: with no firm one waiting, step's recount lets nothing in and counts
# nothing, so letting the pill go at the first drop changes nothing.)
# ((FIX-2Cv6, item 4) FP-4: counted only till its rest, the burst's runs gone from the +N with their rows still lit. FP-1 and
# FP-2 (step's recount at a drop removed or put off) went to muts-fix2cv-retired.json, with why: the +N no longer changes at a
# drop.) ((FIX-2Cv7, item 1; the lead's call) The +N counts a held-back process only while the cap is on and its cable would
# still be drawn with no cap (flow.js wire: NO_CAP, endSeen), the Safety limit turned off lets it go in the next frame and the
# pill's words follow its count at a step (main.js capOff, capSeen): FP-4 re-aimed (till its rest alone, no fade, no end),
# FP-5..11 (FIX2CK_ONLY=pill: (a), (a2), (c), (d)). FP-1 and FP-2 are back, in muts-fix2cv-rest.json: a cut cable's drop counts
# again (uncut (c)).)
LIST_SUITES["muts-fix2ck-pill.json"] = "fix2ck.mjs"
# ((FIX-2Ck, PC-2Ce's Q4) The Safety limit's words once on the hint bar, hovered words too long for the room left of them on
# the whole line with those words aside (main.js safeStep, hintNow, drawHint; draw.js hintWhole): fix2ck.mjs (FIX2CK_ONLY=hint).)
LIST_SUITES["muts-fix2ck-hint.json"] = "fix2ck.mjs"
# ((FIX-2Ck, CUT-2C's patch) A new picture's rows' kinds worked out in the turn that commits it (main.js warmRows ->
# unseenKinds), not in the first render that draws it: cut2c.mjs.)
LIST_SUITES["muts-fix2ck-kinds.json"] = "cut2c.mjs"
# ((FIX-2Ck, REV-POLISH-2Cf's issue 3) A lit row's meter drawn at its life from its light on (treedraw.js listMeters' end by
# main.js litEndsLanded: the lights landed by the flow's clock): fix2ck.mjs (FIX2CK_ONLY=meter).)
LIST_SUITES["muts-fix2ck-meter.json"] = "fix2ck.mjs"
# ((MERGE-2M2l) The join of POLISH-2Ce's zoom with FIX-2Ch/2Cl's round: a pane on Init behind a zoomed neighbour opens
# nothing while Init's round is to run or its close is owed (main.js loop): fix2ch.mjs 17 (z).)
LIST_SUITES["muts-merge2m2l.json"] = "fix2ch.mjs"
# ((FIX-2Co, REV-POLISH-2Cf's Medium) A copy Herdr doesn't draw follows a changed space from its 1 s check (main.js loopCheck):
# a lone old pane in a space not shown lets its dropped point's space go within a second: cap2c.mjs 11.)
LIST_SUITES["muts-fix2co-lone.json"] = "cap2c.mjs"
# ((FIX-2Co, REV-POLISH-2Cf's Low) A close Herdr refused, of a move's old pane (nav.js moved, shut) or the cap's (capTo, kept
# for docked() and adoptPending), said on the new pane too (shared comet.note: paneNote): cap2c.mjs 35.)
LIST_SUITES["muts-fix2co-refused.json"] = "cap2c.mjs"
# ((FIX-2Co, its survey of the stub's rules) A lone pane's ✕ (it stays, showing nothing) ends its loop's generation and lets its
# space's Feed go (nav.js closeMine), so an answer on its way is never drawn: cap2c.mjs 45 (c), (e).)
LIST_SUITES["muts-fix2co-lonex.json"] = "cap2c.mjs"
# ((FIX-2Co2, item 5; REV-POLISH-2Cf's Low 6) Rows whose life runs out on a layout drawn back while a hold (his wheel, a staged
# take) holds their death's layout: drawn dead as each ends whatever timer waited, the tree drawn once a death (main.js
# lifeTimer's hold, deadOnBack, endNext): polish2c.mjs (POLISH_ONLY=long, "held").)
LIST_SUITES["muts-fix2co-held.json"] = "polish2c.mjs"
# ((FIX-2Co2, item 7; REV-MERGE-2M2l's part split) The Inspector's run times counting on to the second, from the first frame back
# too, nothing written off screen (main.js runRows, runRetime, runTickSoon; drawnAgain, awayDraw): polish2c.mjs
# (POLISH_ONLY=runtime).)
LIST_SUITES["muts-fix2co-runtime.json"] = "polish2c.mjs"
# ((FIX-2Cz, item 6; REV-FIX-2Co's issue 6) Its fixes no check covered, the review's planted bugs: comet's own layout following
# a mark moved while the window is hidden (main.js loopCheck's follow): cap2c.mjs 11 (CAP2C_ONLY=11); that layout's run-time
# tick stopping in a hidden window and a picked process's run time on the tick (main.js the tick's firing, runRows):
# polish2c.mjs "runtime" (POLISH_ONLY=runtime; POLISH_RUNTIME=own-hidden or picked for one case).)
LIST_SUITES["muts-fix2cz-follow.json"] = "cap2c.mjs"
LIST_SUITES["muts-fix2cz-tick.json"] = "polish2c.mjs"
# ((FIX-2Cz, item 1; REV-FIX-2Co's issue 5) Rows whose life runs out while a hold (his wheel, a staged take) keeps their death's
# layout away, on any layout: drawn dead as each ends and out of the counts, the dead draws batched; a staged layout committed
# with rows dead in its stages read as of now (main.js lifeTimer's hold, deadOnBack's ANY, deadLaid; tabs.js LiveCounts.take's
# KEPT): polish2c.mjs (POLISH_ONLY=long, "held": back, stay, staged, dense).)
LIST_SUITES["muts-fix2cz-held.json"] = "polish2c.mjs"
# ((FIX-2Cz, item 1) And none of that work while frameless (deadLaid only once warmRows worked the rows' ends out): show5.mjs 8k i.)
LIST_SUITES["muts-fix2cz-heldf.json"] = "show5.mjs"
# ((FIX-2Cz, item 2; REV-FIX-2Co's issue 3) A lone pane shown in the second before its 1 s check after a dock dropped its
# point draws nothing of the old space from its first frame and asks comet-core nothing more of it (main.js dropped, the
# render's blank frame, seenAgain, follow's redraw): cap2c.mjs 11.)
LIST_SUITES["muts-fix2cz-first.json"] = "cap2c.mjs"
# ((FIX-2Cz, item 3; REV-FIX-2Co's issue 2) A dock's note on its new pane says what stayed and what closed first, whole at
# his pane widths (nav.js paneNote's parts, dockNote; capTo's capRefused and capGone): cap2c.mjs 35.)
LIST_SUITES["muts-fix2cz-note.json"] = "cap2c.mjs"
# ((FIX-2Cz, item 4; REV-FIX-2Co's issue 4) A lone pane's ✕ lets go of everything follow() lets go of with the space before
# (nav.js closeMine: seq, run, treeReal, the flow's letGo, spaceLeft): cap2c.mjs 45 (c). CAP2C_ONLY=45 runs it alone.)
LIST_SUITES["muts-fix2cz-lone.json"] = "cap2c.mjs"
# ((FIX-2Cz, item 5; REV-FIX-2Co's issue 1) No run-time tick while the process Inspector is drawn 0 px wide, folded into its
# strip, and its times true from the first frame it slides out or unfolds and while its box narrows back (main.js runRows,
# procsFolded, the tick's firing, drawInsp; list.js sideEl, procsHidden, SLIDE_SETTLE_MS): polish2c.mjs "runtime"
# (POLISH_ONLY=runtime POLISH_RUNTIME=folded runs that case alone).)
LIST_SUITES["muts-fix2cz-fold.json"] = "polish2c.mjs"
# ((FIX-2Cz, item 7) On a layout drawn back a row whose life ran out drawn dead though the pointer holds the tree, its end an
# event there, the hold's dead draw under the pointer's hold too (life.js lifeOf, nextLife; main.js lifeTimer):
# polish2c.mjs "long" (POLISH_ONLY=long; POLISH_HELD=pspell,pspellstill,pointed,pstaged for the pointer's ways).)
LIST_SUITES["muts-fix2cz-backheld.json"] = "polish2c.mjs"
# ((FIX-2Cz3, item 1; the lead's call, with REV-FIX-2Cz's two conditions) A red row whose life runs out on a layout read as of
# now drawn dead at the dead level every dead row has, at once, its own end starting the hold's dead draw (life.js lifeOf,
# DEAD_LEVEL; main.js deadOnBack, endNext): polish2c.mjs "long" (POLISH_ONLY=long; POLISH_HELD=redstay,redalone,redback,
# redroot,redpointed for its ways, dense and pspell judge .env so too).)
LIST_SUITES["muts-fix2cz3-red.json"] = "polish2c.mjs"
# ((FIX-2Cz3, item 2; REV-FIX-2Cz's issues 2 and 3) A row the pointer's hold keeps once gone from the layout now drawn dead, at
# once and still (its leftover bulb too), its red cleared (life.js lifeOf's `dead`; point.js OUT): polish2c.mjs "long"
# (POLISH_ONLY=long; POLISH_HELD=pspell,pspellstill,pstill for the pointer's ways).)
LIST_SUITES["muts-fix2cz3-kept.json"] = "polish2c.mjs"
# ((FIX-2Cz3, item 3; REV-FIX-2Cz's issues 4 and 5) A lone pane's ✕ resets the filters as follow() does (nav.js closeMine):
# cap2c.mjs 45 (c), its WeakRefs taken as closeMine runs (CAP2C_ONLY=45).)
LIST_SUITES["muts-fix2cz3-lone.json"] = "cap2c.mjs"
# ((FIX-2Cz3, item 4; REV-FIX-2Cz's issue 6) A dock's note names every comet pane that stays, a lone one its cap emptied too,
# first and whole at his pane widths (nav.js dockNote's emptied, paneNote, capTo's capStayed, docked and adoptPending): cap2c.mjs
# 35 (CAP2C_ONLY=35).)
LIST_SUITES["muts-fix2cz3-note.json"] = "cap2c.mjs"
# ((FIX-2Cz4, item 1; FIX-2Cz3's found-not-fixed) A row going at its death's layout drawn dead from its end as it fades out (its
# end carried while it goes, a red row's kept too), and one a filter took away alive drawn dead from its end, a render then
# (life.js lifeOf's GONE and UNTIL; treedraw.js listRows): polish2c.mjs "long" (POLISH_ONLY=long; POLISH_HELD=gone,gonechip).)
LIST_SUITES["muts-fix2cz4-gone.json"] = "polish2c.mjs"
# ((FIX-2Cz4, item 2; REV-FIX-2Cz's by-reading note) An alert's look ends at its end on a layout read as of now (a hold, one
# drawn back): its row drawn plain while it lives on, its meter and files row too, a red folder once no alert under it is drawn,
# ⚠ dropping then, the hold looking at its end; at its row's end in the same hold still plain, drawn dead, and its going copy and
# meter plain after the hold (life.js redEndsOf; main.js redEnds, redOffAt, filesRedNow, alertCount, deadOnBack, endNext;
# treedraw.js listRows, listMeters): polish2c.mjs "long" (POLISH_ONLY=long; POLISH_HELD=alertend,alertendback,alertendstaged,
# alertendfolder,alertendtwo,alertendlong,alertendroot).)
LIST_SUITES["muts-fix2cz4-alertend.json"] = "polish2c.mjs"
# ((FIX-2Cz4, item 3; FIX-2Cz3's not-covered) A red folder leaving the layout under the pointer's hold: kept in place (point.js
# heldTree's OUT) drawn dead and without red from its end, and one a chain took in (its folder holding one folder alone) lit as
# that chain row is while its file lives (heldTree's stand-in): polish2c.mjs "long" (POLISH_ONLY=long;
# POLISH_HELD=pfolder,pfolderdeep).)
LIST_SUITES["muts-fix2cz4-folder.json"] = "polish2c.mjs"
# ((FIX-2Cz5, item 1; REV-FIX-2Cz3's issues 1 and 2) A row waiting for its light whose record drew it red, once its alert's look
# has ended: drawn dark until its light lands, never in the waiting toucher's colour nor written into its record (treedraw.js
# listRows), and its files row held back until then (main.js filesFollow): polish2c.mjs "long" (POLISH_ONLY=long;
# POLISH_HELD=waitred,waitredwheel,waitredlate,waitreddeath).)
LIST_SUITES["muts-fix2cz5-waitred.json"] = "polish2c.mjs"
# ((FIX-2Cz5, item 2; REV-FIX-2Cz3's issue 3) The files Inspector's row of an alert whose look has ended on a layout read as of now
# drawn without red, in its last toucher's colour (main.js filesRedNow): polish2c.mjs "long" (POLISH_ONLY=long;
# POLISH_HELD=alertend,alertendback,alertendstaged,alertendfolder,alertendtwo,alertendlong,alertendroot).)
LIST_SUITES["muts-fix2cz5-filecolor.json"] = "polish2c.mjs"
# ((FIX-2Cv, REV-FIX-2Ck's Medium) A new step of the Safety limit ends the last step's note, so the bar never says "off" beside
# "on" (main.js safeStep): fix2cv.mjs (FIX2CV_ONLY=note).)
LIST_SUITES["muts-fix2cv-note.json"] = "fix2cv.mjs"
# ((FIX-2Cv, REV-FIX-2Ck's Low 2) The meters' memo of the rows' ends as drawn kept by layout in a WeakMap, so it holds no
# layout the view no longer draws (main.js litEndsLanded): fix2cv.mjs (FIX2CV_ONLY=memo).)
LIST_SUITES["muts-fix2cv-memo.json"] = "fix2cv.mjs"
# ((FIX-2Cv, REV-FIX-2Ck's Low 3) A process the cable cap held back that has ended gets no cable later, after its rows lit
# (flow.js wire's capOut: at a step's recount and at a take): fix2cv.mjs (FIX2CV_ONLY=late).)
LIST_SUITES["muts-fix2cv-late.json"] = "fix2cv.mjs"
# ((FIX-2Cv, REV-FIX-2Ck's Low 5) A note too long for the room beside the Safety limit's words gets the whole hint line while it
# shows, those words stepping aside (main.js drawHint): fix2cv.mjs (FIX2CV_ONLY=pane).)
LIST_SUITES["muts-fix2cv-pane.json"] = "fix2cv.mjs"
# ((FIX-2Cv, REV-FIX-2Ck's Nit 7) A drawn cable the cap cuts for a firm one fades its whole 300 ms (flow.js wire's cut):
# fix2cv.mjs (FIX2CV_ONLY=cut).) ((FIX-2Cv4, item 5) FIX2CV_ONLY=cut,capnum: with the firm one now waiting for the place,
# the cut scene's staged takes no longer fall inside a cut's fade, so FVC-3 (the fade begun again at every wiring) is killed
# by capnum's cut ones fading only down, its pictures every 100 ms.) ((FIX-2Cv5, item 1) Still cut,capnum with the firm one
# drawn at once again: the cut scene alone lets FVC-3 survive (its staged takes, ~300 ms apart, fall outside a cut's fade).)
LIST_SUITES["muts-fix2cv-cut.json"] = "fix2cv.mjs"
# ((FIX-2Cv2, REV-FIX-2Cv's issue 3) A step of the Safety limit that comes on or changes ends a note that takes the whole hint
# line beside its words, so its amber words show from its frame (main.js safeStep, noteTakesLine): fix2cv.mjs (FIX2CV_ONLY=step).)
# ((FIX-2Cv6, item 3; REV-FIX-2Cv4's issue 3, the lead's call) Such a note now waits out the step's hold and comes back for the
# rest of its 6 s (main.js drawHint's begun(), say()'s `at`): FVS-7..10 (FIX2CV_ONLY=step,answer,hold); FVS-1..6, aimed at the
# end and noteTakesLine, gone, went to muts-fix2cv-retired.json, with why.)
LIST_SUITES["muts-fix2cv-step.json"] = "fix2cv.mjs"
# ((FIX-2Cv2, REV-FIX-2Cv's issue 7) Every hint line's words too long for the room beside the Safety limit's take the whole
# line, those words stepping aside (main.js drawHint's line()): fix2cv.mjs (FIX2CV_ONLY=words).)
LIST_SUITES["muts-fix2cv-words.json"] = "fix2cv.mjs"
# ((FIX-2Cv2, REV-FIX-2Cv's issue 6; the lead's call) A process the cable cap held back, running or ended, gets a cable only
# for a touch since, so every cable carries a touch (flow.js wire's capOut): fix2cv.mjs (FIX2CV_ONLY=empty).) ((FIX-2Cv4,
# item 6; REV-FIX-2Cv2's Nit) Pointing at, picking and narrowing to one, and a turn bringing one back, too: FVE-5..7, the
# review's RV2-1 and RV2-2 among them.)
LIST_SUITES["muts-fix2cv-empty.json"] = "fix2cv.mjs"
# ((FIX-2Cv2, REV-FIX-2Cv's issue 8) The +N pill's words name what sets the cable cap, the Safety limit's setting by its path
# in the settings window, and fit RAM's pane (main.js hintOf's flow-capped): fix2cv.mjs (FIX2CV_ONLY=capwords).) ((FIX-2Cv5,
# item 2) At 900 px too, and words giving the cap's most name the firm ones: FVT-6.)
LIST_SUITES["muts-fix2cv-capwords.json"] = "fix2cv.mjs"
# ((FIX-2Cv3, FIX-2Cv2's what's left 2; the lead's call) A step of the Safety limit that comes on or changes takes the hint line
# from words that would take it whole beside its words, its words holding it 3 s (main.js safeStep, safeHeld, drawHint's
# said()): fix2cv.mjs (FIX2CV_ONLY=hold).)
LIST_SUITES["muts-fix2cv-hold.json"] = "fix2cv.mjs"
# ((FIX-2Cv3, FIX-2Cv2's what's left 4) Settings › Map › Safety limit's words say what the code does, the cable cap that
# follows the setting too, in the row's room (settings.js round2Rows; main.js flowTake, flow.js wire): fix2cv.mjs
# (FIX2CV_ONLY=about).) ((FIX-2Cv5, item 2; the lead's call) And "at most 64 cables" names the firm ones the cap keeps past it
# (an alert's, the picked, the pointed at): FVA-12..15; FVA-1..9 re-aimed at the new words, their changes as before.)
LIST_SUITES["muts-fix2cv-about.json"] = "fix2cv.mjs"
# ((FIX-2Cv4, REV-FIX-2Cv2's Medium) Words said after a Safety step take the hint line at once: a note and the back-on-screen
# words (main.js drawHint's line()): fix2cv.mjs (FIX2CV_ONLY=answer). muts-fix2cv-retired.json records FVH-11 and FVH-14,
# whose planted change is that fix now, with why: not a list mutate.py runs.)
LIST_SUITES["muts-fix2cv-answer.json"] = "fix2cv.mjs"
# ((FIX-2Cv4, REV-FIX-2Cv2's Medium, older) A cut cable the cap lets be again keeps its fade unless its process touched since
# the cap left it out (flow.js wire): fix2cv.mjs (FIX2CV_ONLY=uncut).) ((FIX-2Cv5, item 1) Its scene holds rustc back at
# cat-a's take, so step still counts again at k-61's drop: with no firm one waiting, nothing else is held back there.)
LIST_SUITES["muts-fix2cv-uncut.json"] = "fix2cv.mjs"
# ((FIX-2Cv4, REV-FIX-2Cv2's Low) A step's 3 s hold of the hint line counts from the first frame its words are drawn (main.js
# hintNow, safeStep, safeHeld): fix2cv.mjs (FIX2CV_ONLY=lag).)
LIST_SUITES["muts-fix2cv-lag.json"] = "fix2cv.mjs"
# ((FIX-2Cv4, REV-FIX-2Cv2's Low; the lead's call) Back-on-screen words standing at a step wait out its hold and come back
# while their minute lasts (main.js drawHint, safeStep): fix2cv.mjs (FIX2CV_ONLY=back,answer,hold: FVB-3 and FVB-4, words
# said during a hold, by answer and hold alone). FVH-4..6 went to
# muts-fix2cv-retired.json, with why.)
LIST_SUITES["muts-fix2cv-back.json"] = "fix2cv.mjs"
# ((FIX-2Cv4, REV-FIX-2Cv2's Nit; the lead's e.g.) The cap's numbers true at every frame: a cut cable fading counts as drawn,
# not in the +N, and keeps its place; a firm one waits for it, counted meanwhile (flow.js wire's seats): fix2cv.mjs
# (FIX2CV_ONLY=capnum). SM2-31 (muts-show2.json), whose planted change is that fix now, went to muts-fix2cv-retired.json.)
# ((FIX-2Cv5, item 1; the lead's call) No firm one waits: it's drawn from its picture's take beside the cut one fading, its
# touches with it; a newcomer that isn't firm still waits for a fade, counted (flow.js wire's cap order). FVX-1 (its
# planted change the fix), FVX-4..8 (the seats loop's lines, gone) and FVX-9 (no `due`: it changes nothing) went to
# muts-fix2cv-retired.json, with FVE-8 (muts-fix2cv-empty.json).)
# ((FIX-2Cv6, item 4; REV-FIX-2Cv4's issue 4, the lead's call) And the +N keeps counting a held-back process while a row it lit
# with no cable drawn lives (flow.js wire's `carried`, `unwired`): FVX-16..20 (FIX2CV_ONLY=capnum,uncut,empty: FVX-19 by
# uncut's (b)).)
LIST_SUITES["muts-fix2cv-capnum.json"] = "fix2cv.mjs"
# ((FIX-2Cv6, item 1; REV-FIX-2Cv4's issue 1, older) Two alerts on one file 200 ms apart: its row and its red folder red from
# the first alert's ripple frame (main.js partLooks: the row drawn as the processes of its own ripples lit so far did it, red
# once an alert's has; redWaits), and a process with nothing on its way standing in for nothing: fix2cv.mjs
# (FIX2CV_ONLY=capnum,red).)
LIST_SUITES["muts-fix2cv-red.json"] = "fix2cv.mjs"
# ((FIX-2Cv6, item 2; REV-FIX-2Cv4's issue 2) Words begun during a step's hold take the line at once: the search's typing words,
# a bad pattern's and the lag's (main.js drawHint's begun(), filter.js typingAt, fail's lagAt): fix2cv.mjs
# (FIX2CV_ONLY=begun,hold: FVG-5 the rule the wrong way round, by hold too).) ((FIX-2Cv7, item 2; REV-FIX-2Cv6's issue 3) And
# words begun before a step that change inside its hold (filter.js typingAt at each keystroke, fail's lagAt at each change of
# the lag's words): FVG-4 re-aimed, FVG-6 and FVG-7 (begun's badin, morein, lagin, lagio cases; FVG-3 by its focus case).)
LIST_SUITES["muts-fix2cv-begun.json"] = "fix2cv.mjs"
# ((FIX-2Cv7, item 1; REV-FIX-2Cv6's issues 2, 12 and 13, the lead's call) The +N falls at a counted process's rest or end plus
# GONE_MS with no drop or take then (flow.js wire's capTill, step, moving), a raise of Row life brings no count back (the
# floor), and a cut cable's drop counts again with nothing else held back (step's CUT): fix2cv.mjs
# (FIX2CV_ONLY=rest,uncut,empty,capnum). FP-1 and FP-2, back from muts-fix2cv-retired.json, by uncut (c).)
LIST_SUITES["muts-fix2cv-rest.json"] = "fix2cv.mjs"
# ((FIX-2Cv7, item 3; REV-FIX-2Cv6's issue 4, older) A folder closed by hand that stands for an alert's file red from ⚠'s frame
# (main.js partLooks' FOLD, redWaits' drawnRed): fix2cv.mjs (FIX2CV_ONLY=fold,red,capnum: FVF-4 by red). FVD-1 re-aimed.)
LIST_SUITES["muts-fix2cv-fold.json"] = "fix2cv.mjs"
# ((FIX-2Cv7, item 4; REV-FIX-2Cv6's issue 6, older) A row new to the layout (flow.js take's fresh rows) loses its last-drawn
# record (main.js flowTake), so a row back in the tree waits drawn as nothing of its old look: fix2cv.mjs (FIX2CV_ONLY=red,
# and FVO-3, every row's record let go at every take, by capnum and fold: FIX2CV_ONLY=red,capnum,fold).)
LIST_SUITES["muts-fix2cv-rows.json"] = "fix2cv.mjs"
# ((FIX-2Cv7, item 5; REV-FIX-2Cv6's issues 8 and 9, the lead's call) A note that says how something stands ends when it changes
# (main.js say()'s STILL, noteTrue, noteWatch, noteLook: looked at only while the line and the view draw it), and one held by a
# step comes back only with NOTE_BACK_MS left: fix2cv.mjs (FIX2CV_ONLY=ended,step,answer,hold,pane: FVY-4 by step). The lines
# it moved re-aimed: B2Y54, G4, FXE-34, FXE-37, FVR-1, FVP-1, FVP-3, FVS-8..10, G18, R2FE16, R2FE20, TK-76, TK-85, TK-104,
# TK-105, TK-107, TK-114 and muts.json's 16.)
LIST_SUITES["muts-fix2cv-ended.json"] = "fix2cv.mjs"
# ((FIX-2Cv7, item 6; REV-FIX-2Cv6's Nits 10 and 11) The lone come-back words "… · Herdr didn't close it", whole at 540 px, and
# clear() letting go of what the old view's cables carried (flow.js carried): fix2cv.mjs (FIX2CV_ONLY=carried,step). The
# words' entries re-aimed: CAP2CM-8, FIX2CB-9, FIX2CB-10, FIX2CF-1, FIX2CF-2.)
LIST_SUITES["muts-fix2cv-carried.json"] = "fix2cv.mjs"
# ((FIX-2Cv8, item 1; REV-FIX-2Cv7's issue 1, new in dbd54dbe) A row the last rows render drew keeps its last-drawn record at a
# take that calls it new (main.js flowTake: rowmove.js `shown`), so one still drawn on its way out that the next layout brings
# back is drawn in its last look till its new light: fix2cv.mjs (FIX2CV_ONLY=onscreen,red). FVO-0, FVO-1 and FVO-3
# (muts-fix2cv-rows.json) re-aimed at the line it moved.)
LIST_SUITES["muts-fix2cv-onscreen.json"] = "fix2cv.mjs"
# ((FIX-2Cv8, item 2; REV-FIX-2Cv7's Nit 2) The Safety limit turned off takes the cap out of the flow's context at once (main.js
# capOff), so a cut cable's drop before the relayout's take counts with no cap: fix2cv.mjs (FIX2CV_ONLY=capoff).)
LIST_SUITES["muts-fix2cv-capoff.json"] = "fix2cv.mjs"
# ((FIX-2Cv8, item 3; REV-FIX-2Cv7's Nit 3) "… › Follow" hovered on a list that fits offers no click (main.js treeFollowHint):
# fix2cv.mjs (FIX2CV_ONLY=followfits). muts-r2fe.json's comment-only control re-aimed at the note it moved.)
LIST_SUITES["muts-fix2cv-followfits.json"] = "fix2cv.mjs"
# ((FIX-2Cv8, item 4; REV-FIX-2Cv7's Nit 4) The notes it named that say how something stands end when that changes (main.js
# clearHistory's "Nothing in the history to clear", rejoin's "comet couldn't draw the spaces together"; nav.js moveTo's "The
# monitor is in X › Y already" and "X › Y has a comet already, showing …"): fix2cv.mjs (FIX2CV_ONLY=standing). rejoin's note
# and "The monitor is in X › Y already" have no drawn check (no scene here changes their state), so no entry for them.
# D2C2-1..3 (muts-dock2c2.json) re-aimed at the line it moved.)
LIST_SUITES["muts-fix2cv-standing.json"] = "fix2cv.mjs"
# ((FIX-2Cv8, item 5; REV-FIX-2Cv7's Nit 6) FVY-2 (muts-fix2cv-ended.json: the looks stopping after the first) by a drawn check
# too: fix2cv twoinit, two views of Init, the pane's ✕ stopping what the layout's note says it records (FIX2CV_ONLY=ended,step,
# answer,hold,pane,twoinit).)
SUITE = os.environ.get("COMET_SUITE", "verify.mjs")
# ((CRASH3) How long the checks may run before they count as a hang: 90 s, or COMET_MUT_TIMEOUT (soak 15 runs ~80 s alone).)
TIMEOUT = float(os.environ.get("COMET_MUT_TIMEOUT", "90"))
MSG = 220
# ((FINAL) The comment-only entry's name: "comment only", "comment-only" or "must survive" in it.)
COMMENT = re.compile(r"comment[- ]only|must survive", re.I)


def fresh():
    shutil.rmtree(COPY, ignore_errors=True)
    shutil.copytree(SRC, COPY)
    shutil.rmtree(COPY_OPEN, ignore_errors=True)
    shutil.copytree(SRC_OPEN, COPY_OPEN)


def suite():
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        env = {**os.environ, "COMET_MOD": COPY, "COMET_OPEN": COPY_OPEN, "TZ": "UTC"}
        try:
            r = subprocess.run(["node", os.path.join(HERE, SUITE)], env=env, stdout=out, stderr=err, stdin=subprocess.DEVNULL, timeout=TIMEOUT)
            code = r.returncode
        except subprocess.TimeoutExpired:
            code = "timeout"
            err.write(f"\nError: the checks ran past {TIMEOUT:g} s (a hang)\n".encode())
        out.seek(0)
        err.seek(0)
        return code, out.read().decode("utf-8", "replace"), err.read().decode("utf-8", "replace")


def why(out, err):
    lines = (out + "\n" + err).splitlines()
    pick = next((l for l in lines if "AssertionError" in l), None)
    if pick is not None:
        # The assertion's own message is the line after node's "AssertionError [...]: " when it's on its own.
        i = lines.index(pick)
        rest = pick.split(":", 1)[1].strip() if ":" in pick else ""
        if not rest and i + 1 < len(lines):
            rest = lines[i + 1].strip()
        pick = "AssertionError: " + rest
    else:
        import re
        named = re.compile(r"^\s*(?:Uncaught )?[A-Za-z]*Error(?: \[[A-Z_]+\])?: ")
        pick = next((l for l in err.splitlines() + out.splitlines() if named.match(l)), None)
        if pick is None:
            pick = next((l for l in err.splitlines() + out.splitlines() if "Error" in l), "")
    return pick.strip()[:MSG]


def run(muts):
    results = []
    for name, path, old, new in muts:
        fresh()
        f = os.path.join(COPY_OPEN, path[len("comet-open/"):]) if path.startswith("comet-open/") else os.path.join(COPY, path)
        if not os.path.isfile(f):
            results.append((name, f"NO FILE {path}", ""))
            continue
        text = open(f).read()
        n = text.count(old)
        if n != 1:
            results.append((name, f"BAD MUTATION (found {n}x)", ""))
            continue
        open(f, "w").write(text.replace(old, new))
        code, out, err = suite()
        results.append((name, "killed" if code != 0 else "SURVIVED", why(out, err) if code != 0 else ""))
        print(" | ".join(results[-1]), flush=True)
    shutil.rmtree(COPY, ignore_errors=True)
    shutil.rmtree(COPY_OPEN, ignore_errors=True)
    print(f"\n{sum(r[1] == 'killed' for r in results)} killed, {sum(r[1] == 'SURVIVED' for r in results)} survived, "
          f"{sum(r[1] not in ('killed', 'SURVIVED') for r in results)} bad, of {len(results)}")
    return results


if __name__ == "__main__":
    SUITE = os.environ.get("COMET_SUITE") or LIST_SUITES.get(os.path.basename(sys.argv[1]), "verify.mjs")
    print(f"checks: {SUITE}", flush=True)
    res = run(json.load(open(sys.argv[1])))
    # The comment-only entry must survive (its name says so, wherever it sits; else the first); every other one must be
    # killed.
    marked = [i for i, r in enumerate(res) if COMMENT.search(r[0])] or ([0] if res else [])
    ok = bool(res) and all(res[i][1] == "SURVIVED" for i in marked) and all(r[1] == "killed" for i, r in enumerate(res) if i not in marked)
    sys.exit(0 if ok else 1)
