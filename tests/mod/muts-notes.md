# Planted bugs dropped from the lists, and why

Each line: the list, the entry's name as it was, and why it went. A list's run (tests/mod/mutate.py) needs none of
these; they are kept here so a later run that misses one knows it was dropped on purpose.

## Part FINAL (Dec 12 2026, round 2's deploy commit)
- muts-b2y.json, `F58 a meter always full (moved from muts-ft: tree.mjs 11 went to b2.mjs 58)`: the same change as
  B2Y144 in the same list (treedraw.js's row meter `.w(down ? hh : Math.max(hh, mw * Math.min(1, runs ? r.meter :
  goal))).rounded(hh / 2)` made `.w(Math.max(hh, mw)).rounded(hh / 2)`), identical since F58 came over from muts-ft
  (M6b, 008806c) with B2Y144's text. B2Y144 stays; b2.mjs 58 kills it.
