#!/usr/bin/env python3
"""same2cd's named differences, measured for a merge (part SAME-2C).

    python3 tests/mod/same2cd-measure.py measure HEAD BASE MEASURED [--reel DIR] [--out FILE] [--join] [--head-files-ok]
    python3 tests/mod/same2cd-measure.py check HEAD MEASURED [--reel DIR] [--head-mod REV]

Every REV is a commit's full id (40 hex digits). The tool works in this repo: each commit's files are taken by git
archive into a temporary folder (mode 700, removed at the end) and HEAD's tests draw same2cd.mjs's scenes, each build in
a child of its own, one at a time: the look-alike (look), the same on his old engine (old) and, with --reel, his own
pictures (reel; COMET_REEL is the folder given, read where it is and never copied). --scenes look,old,reel picks.
Run the tool under nice: its children inherit it.

measure: BASE's mod and MEASURED's drawn frame by frame. Each run of frames where MEASURED's frame differs from BASE's
becomes an entry: its frames, "measured" MEASURED, "differs" (what differs in it, below), and "commit" and "why" null for
the merge to fill (same2cd refuses an entry without them; --join gives one entry per scene with all its runs). Then
HEAD's own mod against MEASURED's with no list, as check does: so the merge can show that HEAD moved nothing but those
frames. --out FILE writes HEAD's same2cd-named.json with these scenes' entries in place of the ones it had (a key of the
same scene and N under other pictures is dropped: HEAD's tests never draw it), "base" BASE, "base_files" BASE's .js files
by name (SAME-2Cb: same2cd knows the base by them too), and "mods" the sums the children report for BASE, MEASURED and
every build a kept entry names.

check: HEAD's mod (or --head-mod REV's, with HEAD's tests) against MEASURED's, no list: exit 0 when every frame of every
scene is the same, his reel's scene included (or both mods have the same .js files, which draw the same frames in every
scene), else 1 with each run that differs. (SAME-2Cb) Without his reel's scene (no --reel, or --scenes without reel) and
other files, check never passes: it ends 3, "NOT CHECKED", after the scenes it drew. measure's last part ends the same way.

Where a merge measures (SAME-2Cb, REV-SAME-2C's issue 3): MEASURED is the reviewed branch head the merge takes (for
MERGE-2M2l, the polish branch's final head), never the merged head. For a mod with MEASURED's own .js files same2cd runs
no measured build and checks the named frames only for differing from BASE, so entries measured on HEAD's own files prove
nothing on HEAD: measure refuses such a MEASURED (exit 2, before drawing) unless --head-files-ok, meant for a HEAD that only
adds tests to a reviewed MEASURED (as afd74a6c does to c50b7a8d), and then warns at its start and its end. After measure,
`check HEAD MEASURED --reel ...` shows that HEAD moved nothing else; a check against a build with HEAD's own files passes
with nothing drawn and says nothing about those frames. A frame only the merged head draws has no reviewed build to be
measured on: it is a bug to fix first, or is named only after check's kinds are read against what the change meant to draw.

What differs: the kinds of drawn parts whose number or ops differ in a run, by same2cd.mjs's SAME2CD_KINDS (an id's part
before ':' or '~': meter, life, row, files-row, insp-proc…), each with the number of the run's frames it differs in, and
where their number differs at the run's first frame, the first build's count for the second's. Nothing else of a frame
(no path a row's id holds) is read or printed. Exit 2 on a refused input or a run that failed, 3 when his reel's scene
wasn't drawn and nothing else differs.
"""
import argparse
import collections
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ID = re.compile(r"^[0-9a-f]{40}$")
SCENES = ("look", "old", "reel")
# (Words for the kinds a frame draws most; any other kind is printed as it is.)
WORDS = {"meter": "meters", "life": "life divs", "row": "tree rows", "busy": "busy rows", "busy-meter": "busy meters",
         "files-row": "files rows", "files-name": "files names", "files-kind": "files kinds", "insp-proc": "Inspector rows",
         "insp-kind": "Inspector kinds", "insp-time": "Inspector times", "insp-procfile": "Inspector files",
         "strip-dot": "strip dots", "strip-kind": "strip kinds", "flash": "flashes", "comet-hint": "the hint line",
         "tree-rows": "the rows' part", "tree-meters": "the meters' part", "list-rows": "the list's rows part",
         "list-meters": "the list's meters part", "root": "parts above every id", "other": "parts with other ids"}
TMP = None


def die(msg, code=2):
    print(f"same2cd-measure: {msg}", file=sys.stderr)
    sys.exit(code)


def repo():
    r = subprocess.run(["git", "-C", HERE, "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    if r.returncode:
        die("not inside comet's git repo (git archive takes each commit from it)")
    return r.stdout.strip()


def commit(R, rev, what):
    if not ID.match(rev or ""):
        die(f"{what} {rev!r}: give the commit's full id (40 hex digits)")
    r = subprocess.run(["git", "-C", R, "rev-parse", "--verify", "--quiet", rev + "^{commit}"], capture_output=True, text=True)
    if r.returncode or r.stdout.strip() != rev:
        die(f"{what} {rev}: no such commit in {R}")
    return rev


def archive(R, rev, paths, dest):
    os.makedirs(dest, mode=0o700)
    a = subprocess.Popen(["git", "-C", R, "archive", rev, *paths], stdout=subprocess.PIPE)
    t = subprocess.run(["tar", "-x", "-C", dest], stdin=a.stdout)
    a.stdout.close()
    if a.wait() or t.returncode:
        die(f"git archive {rev} {' '.join(paths)} failed")


def mod_files(d):
    return sorted(f for f in os.listdir(d) if f.endswith(".js"))


def same_mod(a, b):
    """Whether two mod folders hold the same top-level .js files, byte for byte (what the harness loads)."""
    fa, fb = mod_files(a), mod_files(b)
    if fa != fb:
        return False
    for f in fa:
        with open(os.path.join(a, f), "rb") as x, open(os.path.join(b, f), "rb") as y:
            if x.read() != y.read():
                return False
    return True


def draw(tree, mod, scene, reel, tag):
    """One child: HEAD's same2cd.mjs drawing SCENE over MOD; its SAME2CD_INFO (scene key, mod sum, frames, kinds)."""
    out, log = os.path.join(TMP, f"info-{tag}.json"), os.path.join(TMP, f"log-{tag}.txt")
    env = {k: v for k, v in os.environ.items() if k not in ("COMET_BASE", "COMET_MEASURED", "SAME2CD_OUT", "SAME2CD_NAMED",
                                                           "SAME2CD_OLD", "COMET_REEL", "SAME_N", "COMET_MOD")}
    env.update(TZ="UTC", TMPDIR=TMP, COMET_MOD=mod, SAME2CD_INFO=out, SAME2CD_KINDS="1")
    if scene == "old":
        env["SAME2CD_OLD"] = "1"
    if scene == "reel":
        env["COMET_REEL"] = reel
    with open(log, "w") as lf:
        r = subprocess.run(["node", os.path.join("tests", "mod", "same2cd.mjs")], cwd=tree, env=env, stdin=subprocess.DEVNULL,
                           stdout=lf, stderr=subprocess.STDOUT)
    if r.returncode or not os.path.exists(out):
        with open(log) as lf:
            tail = lf.read()[-1500:]
        die(f"{tag}: same2cd.mjs ended {r.returncode}:\n{tail}")
    with open(out) as f:
        info = json.load(f)
    os.remove(out)
    os.remove(log)
    if "kinds" not in info:
        die(f"{tag}: HEAD's same2cd.mjs wrote no kinds (it needs SAME-2C's SAME2CD_KINDS)")
    return info


def runs(idx):
    out = []
    for i in idx:
        if out and i == out[-1][1] + 1:
            out[-1][1] = i
        else:
            out.append([i, i])
    return out


def spell(rs):
    return ", ".join(f"{a}" if a == b else f"{a}-{b}" for a, b in rs) or "none"


def differs(A, B, frames):
    """What differs between A's and B's frames FRAMES (indices): the kinds, by how many of those frames each differs in."""
    n = collections.Counter()
    for i in frames:
        ka, kb = A["kinds"][i], B["kinds"][i]
        for k in set(ka) | set(kb):
            if ka.get(k) != kb.get(k):
                n[k] += 1
    i0 = frames[0]
    ka, kb = A["kinds"][i0], B["kinds"][i0]
    words = []
    for k, c in sorted(n.items(), key=lambda kc: (-kc[1], kc[0])):
        x, y = ka.get(k, [0])[0], kb.get(k, [0])[0]
        words.append(f"{WORDS.get(k, k)} {c}" + (f" ({x} for {y} at frame {i0})" if x != y else ""))
    return f"in {len(frames)} frame{'s' if len(frames) > 1 else ''}: " + ", ".join(words)


def compare(A, B):
    if A["scene"] != B["scene"]:
        die(f"the two runs drew other scenes ({A['scene']}, {B['scene']})")
    if len(A["frames"]) != len(B["frames"]):
        die(f"{A['scene']}: {len(A['frames'])} frames against {len(B['frames'])}")
    return [i for i, (x, y) in enumerate(zip(A["frames"], B["frames"])) if x != y]


def main():
    global TMP
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=("measure", "check"))
    ap.add_argument("revs", nargs="+", help="measure: HEAD BASE MEASURED; check: HEAD MEASURED (full ids)")
    ap.add_argument("--reel", help="his reel's folder (COMET_REEL): the reel scene runs only with it")
    ap.add_argument("--scenes", default="look,old,reel")
    ap.add_argument("--out", help="measure: write HEAD's same2cd-named.json with these entries here")
    ap.add_argument("--join", action="store_true", help="measure: one entry per scene holding all its runs")
    ap.add_argument("--head-mod", help="check: this commit's mod against MEASURED's, with HEAD's tests")
    ap.add_argument("--head-files-ok", action="store_true",
                    help="measure: go on (warned) when MEASURED has HEAD's own .js files: a HEAD that only adds tests to a reviewed MEASURED")
    ap.add_argument("--types", help="Herdr's gpui-kit.d.ts to copy into each mod (default: this repo's, if there)")
    a = ap.parse_args()
    if len(a.revs) != (3 if a.what == "measure" else 2):
        die("measure takes HEAD BASE MEASURED, check HEAD MEASURED")
    scenes = [s for s in a.scenes.split(",") if s]
    if not scenes or any(s not in SCENES for s in scenes):
        die(f"--scenes: some of {','.join(SCENES)}")
    if "reel" in scenes and not a.reel:
        scenes.remove("reel")
        # ((SAME-2Cb, REV-SAME-2C's issue 2) Not a pass without it: his reel's scene is the PC's lane 1 run, the one likeliest
        # to fail alone, so a run that skipped it ends 3 (at the end of main()), never 0.)
        print("(no --reel: his reel's scene NOT drawn, so this run can't pass: give --reel <his reel's folder>)")
    if a.reel and not os.path.isdir(a.reel):
        die(f"--reel {a.reel}: not a folder")
    R = repo()
    revs = [commit(R, r, w) for r, w in zip(a.revs, ("HEAD", "BASE", "MEASURED") if a.what == "measure" else ("HEAD", "MEASURED"))]
    head = revs[0]
    hmod = commit(R, a.head_mod, "--head-mod") if a.head_mod else head
    types = a.types or os.path.join(R, "mod", "mods", "comet", "gpui-kit.d.ts")
    TMP = tempfile.mkdtemp(prefix="same2cd-measure.")
    os.chmod(TMP, 0o700)
    try:
        tree = os.path.join(TMP, "tree")
        archive(R, head, ["tests", "mod"], tree)
        mods = {}

        def mod_of(rev):
            if rev not in mods:
                if rev == head:
                    mods[rev] = os.path.join(tree, "mod", "mods", "comet")
                else:
                    archive(R, rev, ["mod"], os.path.join(TMP, rev))
                    mods[rev] = os.path.join(TMP, rev, "mod", "mods", "comet")
                if os.path.exists(types):
                    shutil.copy(types, mods[rev])
            return mods[rev]

        if not os.path.exists(types):
            print(f"(no {types}: the harness runs herdr-app check in the temporary tree)")
        drawn = {}

        def frames_of(rev, scene):
            m = mod_of(rev)
            for (r2, s2), info in drawn.items():
                if s2 == scene and same_mod(mod_of(r2), m):
                    return info
            drawn[(rev, scene)] = draw(tree, m, scene, a.reel, f"{rev[:8]}-{scene}")
            return drawn[(rev, scene)]

        bad = 0
        own = False
        if a.what == "measure":
            base, meas = revs[1], revs[2]
            # ((SAME-2Cb, REV-SAME-2C's issue 3) Entries measured on HEAD's own files name HEAD's frames after themselves:
            # same2cd runs no child for them on HEAD (the same files), so there they're checked only for differing from BASE.)
            own = same_mod(mod_of(head), mod_of(meas))
            if own and not a.head_files_ok:
                die(f"MEASURED {meas} has HEAD {head[:8]}'s own .js files, so on HEAD (and on any build with these files) same2cd runs "
                    f"no measured build and checks the frames named here only for differing from BASE: measured on it, they would "
                    f"prove nothing there (REV-SAME-2C's issue 3). A merge measures on the reviewed branch head it takes (for "
                    f"MERGE-2M2l the polish branch's final head), never on the merged head, then runs check HEAD MEASURED --reel. A "
                    f"frame only the merged head draws is a bug to fix first, or is named only after check's kinds are read against "
                    f"what the change meant to draw. If MEASURED was reviewed and HEAD only adds tests to it (as afd74a6c does to "
                    f"c50b7a8d), give --head-files-ok.")
            if own:
                warn = (f"WARNING: MEASURED {meas[:8]} has HEAD {head[:8]}'s own .js files (--head-files-ok): on HEAD and on any build "
                        f"with these files same2cd checks these named frames only for differing from BASE, so they stand on "
                        f"MEASURED's own review alone")
                print(warn)
            print(f"measure: MEASURED {meas} against BASE {base}, drawn by HEAD {head}'s tests")
            entries, sums = {}, {}
            for sc in scenes:
                B, M = frames_of(base, sc), frames_of(meas, sc)
                sums[base], sums[meas] = B["mod"], M["mod"]
                d = compare(M, B)
                rs = runs(d)
                print(f"  {M['scene']}: {len(M['frames'])} frames; {len(d)} differ: {spell(rs)}")
                es = []
                groups = [[i for x, y in rs for i in range(x, y + 1)]] if a.join and rs else [list(range(x, y + 1)) for x, y in rs]
                for g in groups:
                    w = differs(M, B, g)
                    print(f"    {spell(runs(g))}: {w}")
                    es.append({"frames": spell(runs(g)), "commit": None, "measured": meas, "why": None, "differs": w})
                entries[M["scene"]] = es
            print(f"then HEAD {hmod}'s mod against MEASURED's, no list:")
        else:
            meas = revs[1]
            print(f"check: {'HEAD' if hmod == head else '--head-mod'} {hmod}'s mod against MEASURED {meas}'s, no list, drawn by HEAD {head}'s tests")
        if same_mod(mod_of(hmod), mod_of(meas)):
            same_files = True
            print(f"  the same .js files: the same frames in every scene")
        else:
            same_files = False
            for sc in scenes:
                H, M = frames_of(hmod, sc), frames_of(meas, sc)
                d = compare(H, M)
                bad += len(d)
                print(f"  {H['scene']}: {len(H['frames'])} frames; {len(d)} differ: {spell(runs(d))}")
                for x, y in runs(d):
                    print(f"    {spell([[x, y]])}: {differs(H, M, list(range(x, y + 1)))}")
        if a.what == "measure" and a.out:
            with open(os.path.join(tree, "tests", "mod", "same2cd-named.json")) as f:
                old = json.load(f)
            new = {"about": old.get("about", []), "base": revs[1], "base_files": mod_files(mod_of(revs[1])), "mods": {}, "scenes": {}}
            if old.get("base") != revs[1]:
                print(f"(HEAD's list names its frames against {old.get('base')}: its other scenes dropped)")
            else:
                for k, v in old.get("scenes", {}).items():
                    if any(k == s or k.startswith(":".join(s.split(":")[:2]) + ":") for s in entries):
                        continue
                    new["scenes"][k] = v
            new["scenes"].update(entries)
            kept = [k for k in new["scenes"] if k not in entries]
            if kept:
                print(f"(kept from HEAD's list as they were, not measured here: {', '.join(kept)})")
            # ((MERGE-2M2l) An entry by two branches names both heads as "measured".)
            keep = {x for v in new["scenes"].values() for e in v for x in (e.get("measured") if isinstance(e.get("measured"), list) else [e.get("measured")])}
            for k, v in old.get("mods", {}).items():
                if k in keep and k not in sums:
                    new["mods"][k] = v
            for k in (revs[1], *sorted(x for x in sums if x != revs[1])):
                new["mods"][k] = sums[k]
            with open(a.out, "w") as f:
                f.write(json.dumps(new, indent=2, ensure_ascii=False) + "\n")
            n = sum(len(v) for v in entries.values())
            print(f"wrote {a.out}: {n} entr{'ies' if n != 1 else 'y'} for {', '.join(entries)}; each one's commit and why to fill")
        who = f"{'HEAD' if hmod == head else '--head-mod'} {hmod[:8]}'s mod"
        if own:
            print(warn)
        if bad:
            print(f"FAIL: {bad} frames of {who} differ from MEASURED {meas[:8]}'s (scenes {', '.join(scenes)})")
            return 1
        # ((SAME-2Cb) Two mods with the same .js files draw the same frames in every scene, his reel's too; else a pass needs
        # his reel's scene drawn.)
        if "reel" not in scenes and not same_files:
            why = "no --reel" if "reel" in a.scenes.split(",") else "--scenes leaves it out"
            print(f"NOT CHECKED: his reel's scene wasn't drawn ({why}): {who} draws MEASURED {meas[:8]}'s frames in "
                  f"{', '.join(scenes)}, but check passes only with his reel's scene drawn too (--reel <his reel's folder>)")
            return 3
        if same_files:
            print(f"PASS: {who} has MEASURED {meas[:8]}'s .js files, so it draws its frames in every scene, his reel's too (nothing drawn)")
            return 0
        print(f"PASS: {who} draws MEASURED {meas[:8]}'s frames in every scene run ({', '.join(scenes)})")
        return 0
    finally:
        shutil.rmtree(TMP, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
