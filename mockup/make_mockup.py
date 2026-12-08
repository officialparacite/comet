#!/usr/bin/env python3
"""Draws the space monitor mockup: the rift space while Kiro runs `cargo test`.
Boxes keep their size; a bar along the bottom of each box (and under each folder's name)
grows with how often it was touched.

Writes mockup.svg next to this file. Render it with:
  resvg --use-font-file JetBrainsMono-Variable.ttf -w 3200 mockup.svg mockup.png
"""
import random
from pathlib import Path
from xml.sax.saxutils import escape

W = 1600

# RAM's colors
BG = "#0a100d"
HEADER_BG = "#0c1510"
FRAME_BG = "#0e1712"
FRAME_STROKE = "#2a4033"
BAND_BG = "#0b120e"
CARD_BG = "#111c16"
CARD_STROKE = "#1f3027"
TILE_BG = "#16241c"
TILE_STROKE = "#22352a"
FG = "#c8f7d3"
MUTED = "#9fc7aa"
DIM = "#6f9a7e"
AMBER = "#ffb547"   # written
CYAN = "#6fe3d3"    # read
GREEN = "#7ee2a0"   # new
RED = "#ff6b6b"     # a sensitive file
VIOLET = "#b48cff"  # kiro and everything it started
WHITE = "#e8efe9"   # the user's own terminal (nvim)
FONT = "JetBrains Mono, Menlo, monospace"
KIND_COLOR = {"read": CYAN, "write": AMBER, "new": GREEN}

# Layers, drawn in this order: trails run over the tiles but under the names.
LAYERS = ("base", "cards", "tiles", "trails", "text", "crumbs", "procs", "ui")
layers = {k: [] for k in LAYERS}


def add(layer, s):
    layers[layer].append(s)


def text(x, y, s, size=13, fill=FG, weight=400, anchor="start", opacity=1.0, layer="text", halo=None):
    h = (f'stroke="{halo}" stroke-width="5" stroke-linejoin="round" paint-order="stroke" '
         if halo else "")
    add(layer, f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" '
               f'font-weight="{weight}" fill="{fill}" fill-opacity="{opacity:.2f}" {h}'
               f'text-anchor="{anchor}">{escape(s)}</text>')


def rect(x, y, w, h, rx=8, fill="none", stroke="none", sw=1.0, fo=1.0, so=1.0, extra="", layer="tiles"):
    add(layer, f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" '
               f'fill="{fill}" fill-opacity="{fo:.2f}" stroke="{stroke}" stroke-opacity="{so:.2f}" '
               f'stroke-width="{sw}" {extra}/>')


def path(d, stroke, sw=1.5, fill="none", opacity=1.0, layer="text"):
    add(layer, f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" '
               f'stroke-opacity="{opacity:.2f}" stroke-linecap="round" stroke-linejoin="round"/>')


def circle(cx, cy, r, fill, fo=1.0, layer="procs", extra=""):
    add(layer, f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r}" fill="{fill}" fill-opacity="{fo:.2f}" {extra}/>')


def width_of(s, size):
    return len(s) * size * 0.6   # JetBrains Mono: every glyph is 0.6 em wide


def mix(c1, c2, t):
    a = [int(c1[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(c2[i:i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(a[k] + (b[k] - a[k]) * t):02x}" for k in range(3))


# ---------- small drawn symbols (no glyphs placed by hand) ----------
def chevron(x, y, color, s=4, layer="text"):
    path(f"M {x} {y - s} L {x + s} {y} L {x} {y + s}", color, 1.6, layer=layer)


def arrow_out(x, y, color, layer="ui"):          # points out of the space
    path(f"M {x} {y + 8} L {x + 8} {y} M {x + 3} {y} L {x + 8} {y} L {x + 8} {y + 5}", color, 1.4, layer=layer)


def eye_off(x, y, color, layer="text"):          # hidden reads
    path(f"M {x - 9} {y} Q {x} {y - 8} {x + 9} {y} Q {x} {y + 8} {x - 9} {y} Z", color, 1.3, layer=layer)
    circle(x, y, 2.4, color, layer=layer)
    path(f"M {x - 8} {y + 7} L {x + 8} {y - 7}", color, 1.4, layer=layer)


def alert_icon(x, y, color, layer="ui"):         # a triangle with !
    path(f"M {x} {y - 7} L {x + 8} {y + 6} L {x - 8} {y + 6} Z", color, 1.5, layer=layer)
    path(f"M {x} {y - 2} L {x} {y + 1.5}", color, 1.6, layer=layer)
    circle(x, y + 4, 0.9, color, layer=layer)


# ---------- the map's parts ----------
def tile(x, y, w, h, name, kind="idle", s=1.0, badge=None, rx=8):
    """A file. Color says what was done to it; brightness says how long ago."""
    if kind == "idle":
        rect(x, y, w, h, rx, TILE_BG, TILE_STROKE, 1)
        text(x + 14, y + 27, name, 13, DIM, halo=TILE_BG)
        return
    c = KIND_COLOR[kind]
    if s >= 0.95:   # happening right now: a soft glow
        rect(x - 2, y - 2, w + 4, h + 4, rx, c, fo=0.28, extra='filter="url(#soft)"', layer="cards")
    rect(x, y, w, h, rx, TILE_BG)
    fo = 0.05 + 0.17 * s
    rect(x, y, w, h, rx, c, c, 1.5, fo=fo, so=0.22 + 0.78 * s)
    out = name.startswith(("~", "$"))
    top = max(v for k, v in COUNTS.items() if k.startswith(("~", "$")) == out)
    often_bar(x + 12, y + h - 9, w - 24, share(COUNTS.get(name, 0), top), c)
    text(x + 14, y + 27, name, 13, FG, 500, opacity=0.5 + 0.5 * s, halo=mix(TILE_BG, c, fo))
    if badge:
        bw = width_of(badge, 11) + 14
        rect(x + 14, y + h - 31, bw, 19, 9.5, c, c, 1, fo=0.12, so=0.35 + 0.4 * s)
        text(x + 14 + bw / 2, y + h - 17.5, badge, 11, c, 600, anchor="middle", opacity=0.6 + 0.4 * s)


def card(x, y, w, h, title, folded=False, badge=None, badge_color=None):
    """A folder. A folded one shows a chevron and a count instead of its files."""
    rect(x, y, w, h, 10, CARD_BG, CARD_STROKE, 1, layer="cards")
    often_bar(x + 16, y + 33, w - 32, share(FOLDERS[title], max(FOLDERS.values())), MUTED, layer="cards")
    tx = x + 16
    if folded:
        chevron(x + 18, y + 21, MUTED)
        tx = x + 32
    text(tx, y + 26, title, 13, MUTED, 700)
    if badge:
        bw = width_of(badge, 11) + 14
        rect(x + w - 16 - bw, y + 12, bw, 20, 10, badge_color, badge_color, 1, fo=0.12, so=0.5)
        text(x + w - 16 - bw / 2, y + 26, badge, 11, badge_color, 600, anchor="middle")


def dot_field(x, y, w, h, color, hot, seed, peak, spread, base=0.07, pitch=12, r=2.8):
    """The inside of a folded folder: lit dots where its files are being touched."""
    rnd = random.Random(seed)
    cols = int((w - pitch) // pitch) + 1
    rows = int((h - pitch) // pitch) + 1
    ox = x + (w - (cols - 1) * pitch) / 2
    oy = y + (h - (rows - 1) * pitch) / 2
    for j in range(rows):
        for i in range(cols):
            cx, cy = ox + i * pitch, oy + j * pitch
            d = ((cx - hot[0]) ** 2 + ((cy - hot[1]) * 1.3) ** 2) ** 0.5
            near = max(0.0, 1 - d / spread)
            a = base + peak * near * rnd.random() ** 0.6 + 0.05 * rnd.random()
            circle(cx, cy, r, color, min(a, 0.95), layer="tiles")


def arc(p, q, b, steps=40):
    """One jump from file to file: a gentle arc; b > 0 bows it clockwise."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    cx = (p[0] + q[0]) / 2 - dy * b
    cy = (p[1] + q[1]) / 2 + dx * b
    return [((1 - t) ** 2 * p[0] + 2 * (1 - t) * t * cx + t * t * q[0],
             (1 - t) ** 2 * p[1] + 2 * (1 - t) * t * cy + t * t * q[1])
            for t in (k / steps for k in range(steps + 1))]


def trail(points, color, bends, end_color=None, r0=0.9, r1=2.8, o0=0.12, o1=0.95, gap=10):
    """Where a process has been: a dotted line, small and faint at the oldest end,
    bigger and brighter toward the circle. A larger dot marks each file it passed."""
    pts = []
    for (p, q), b in zip(zip(points, points[1:]), bends):
        seg = arc(p, q, b)
        pts += seg[1:] if pts else seg
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + ((pts[i][0] - pts[i - 1][0]) ** 2 + (pts[i][1] - pts[i - 1][1]) ** 2) ** 0.5)
    total = cum[-1]
    s_at, j = total - 16, len(pts) - 1      # start just outside the circle and walk back
    while s_at > 0:
        while cum[j - 1] > s_at:
            j -= 1
        f = (s_at - cum[j - 1]) / (cum[j] - cum[j - 1])
        x = pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f
        y = pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f
        t = s_at / total
        c = mix(color, end_color, t) if end_color else color
        circle(x, y, round(r0 + (r1 - r0) * t, 2), c, o0 + (o1 - o0) * t, layer="trails")
        s_at -= gap
    m = len(points)
    for i, (px, py) in enumerate(points[:-1]):
        t = i / (m - 1)
        c = mix(color, end_color, t) if end_color else color
        circle(px, py, 4, c, (0.35 + 0.55 * t) * (o1 / 0.95), layer="crumbs")


def process(cx, cy, name, color, running=True, selected=False, alert=False, count=None):
    """A process: glows while it runs, dims when it has ended; its name sits on top."""
    if running:
        circle(cx, cy, 38, f"url(#glow-{color[1:]})")
        add("procs", f'<circle cx="{cx}" cy="{cy}" r="18" fill="none" stroke="{color}" '
                     f'stroke-opacity="0.45" stroke-width="1.5"/>')
    if alert:
        add("procs", f'<circle cx="{cx}" cy="{cy}" r="17" fill="none" stroke="{RED}" stroke-width="2"/>')
    circle(cx, cy, 11, color, 1.0 if running else 0.4)
    circle(cx, cy, 4, BG)
    if selected:
        add("procs", f'<circle cx="{cx}" cy="{cy}" r="23" fill="none" stroke="{WHITE}" stroke-width="2"/>')
    if count:
        circle(cx + 14, cy - 12, 9, color)
        circle(cx + 14, cy - 12, 9, "none", extra=f'stroke="{BG}" stroke-width="2"')
        text(cx + 14, cy - 8.5, count, 10, BG, 700, anchor="middle", layer="procs")
    pw = width_of(name, 12) + 16
    ly = cy - (36 if selected else 30)
    rect(cx - pw / 2, ly - 13, pw, 19, 9.5, BG, color, 1, fo=0.92, so=0.55 if running else 0.25, layer="procs")
    text(cx, ly + 1, name, 12, color, 600, anchor="middle", opacity=1.0 if running else 0.55, layer="procs")


# ---------- sizes ----------
TW, TH, HG, VG = 138, 76, 12, 16      # a file tile, the gaps between tiles
PAD, TITLE, BPAD = 16, 42, 18         # inside a folder card


def card_w(cols, tile_w=TW):
    return cols * tile_w + (cols - 1) * HG + 2 * PAD


def card_h(rows):
    return TITLE + rows * TH + (rows - 1) * VG + BPAD


def slot(cx, cy, col, row, tile_w=TW):
    return cx + PAD + col * (tile_w + HG), cy + TITLE + row * (TH + VG)


def anchor(x, y, w=TW, h=TH):
    """Where a circle sits on a file: bottom right, under the name's row."""
    return (x + w - 28, y + h - 26)


pos = {}

# How many times each file was opened (read or written) since watching started.
COUNTS = {"diff.rs": 4, "err.rs": 9, "main.rs": 7, "patch.rs": 0, "proto.rs": 8,
          "review.rs": 5, "run.rs": 6, "scan.rs": 24, "syntax.rs": 18, "timing.rs": 12,
          "apply_test.py": 3, "bench.py": 0, "compare.py": 0, "e2e.py": 0, "oldgit.sh": 0,
          "herdr-feature-request.md": 0, "protocol.md": 2,
          ".gitignore": 3, "Cargo.lock": 16, "Cargo.toml": 14, "DESIGN.md": 0, "features.md": 0,
          "README.md": 0,
          "~/.ssh/id_ed25519": 1, "$TMPDIR/rustdoctest": 86, "~/.gitconfig": 2, "~/.cargo/registry": 1204}
FOLDERS = {"src": 93, "tests": 3, "docs": 2, "target": 2341, ".git": 1024}
KIND_OF = {}


def share(count, top):
    import math
    return math.log1p(count) / math.log1p(top) if count else 0.0


def often_bar(x, y, w, frac, color, layer="text"):
    """The "how often" bar: the busiest one in its area spans the whole width."""
    if frac <= 0:
        return
    rect(x, y, max(6.0, w * frac), 3, 1.5, color, fo=0.85, layer=layer)

# ---------- the space (~/Repos/rift) ----------
FX, FY, FW = 20, 72, 1146
ROW_A, ROW_B = 112, 112 + card_h(2) + 20
ROW_C = ROW_B + card_h(2) + 20
FH = ROW_C + TH + 20 - FY
rect(FX, FY, FW, FH, 14, FRAME_BG, FRAME_STROKE, 1.5, layer="base")
text(40, FY + 27, "~/Repos/rift", 13, MUTED, 700)

# src
src = [("diff.rs", "read", 0.2), ("err.rs", "write", 0.9), ("main.rs", "write", 1.0),
       ("patch.rs", "idle", 0), ("proto.rs", "read", 0.3),
       ("review.rs", "read", 0.15), ("run.rs", "read", 0.2), ("scan.rs", "read", 1.0),
       ("syntax.rs", "read", 0.65), ("timing.rs", "read", 0.4)]
card(40, ROW_A, card_w(5), card_h(2), "src")
for i, (name, kind, s) in enumerate(src):
    x, y = slot(40, ROW_A, i % 5, i // 5)
    tile(x, y, TW, TH, name, kind, s)
    pos[name] = anchor(x, y)

# tests
tests = [("apply_test.py", "new", 0.7), ("bench.py", "idle", 0), ("compare.py", "idle", 0),
         ("e2e.py", "idle", 0), ("oldgit.sh", "idle", 0)]
card(40, ROW_B, card_w(3), card_h(2), "tests")
for i, (name, kind, s) in enumerate(tests):
    x, y = slot(40, ROW_B, i % 3, i // 3)
    tile(x, y, TW, TH, name, kind, s)
    pos[name] = anchor(x, y)

# docs (long names, so wider tiles)
DX = 40 + card_w(3) + 16
DW = 40 + card_w(5) - DX
docs = [("herdr-feature-request.md", "idle", 0), ("protocol.md", "read", 0.3)]
card(DX, ROW_B, DW, card_h(2), "docs")
for i, (name, kind, s) in enumerate(docs):
    x, y = slot(DX, ROW_B, 0, i, DW - 2 * PAD)
    tile(x, y, DW - 2 * PAD, TH, name, kind, s)
    pos[name] = anchor(x, y, DW - 2 * PAD)

# folded folders: git ignores target, and .git is git's own
KX = 40 + card_w(5) + 16
KW = FX + FW - 20 - KX
cargo_at = (KX + KW * 0.5, ROW_A + 118)
card(KX, ROW_A, KW, card_h(2), "target", folded=True, badge="2,341", badge_color=AMBER)
rect(KX + PAD, ROW_A + TITLE, KW - 2 * PAD, card_h(2) - TITLE - BPAD, 8, TILE_BG, AMBER, 1.2, so=0.55)
dot_field(KX + PAD, ROW_A + TITLE, KW - 2 * PAD, card_h(2) - TITLE - BPAD, AMBER, cargo_at, 7, 0.85, 150)

git_at = (KX + KW * 0.32, ROW_B + 118)
card(KX, ROW_B, KW, card_h(2), ".git", folded=True, badge="1,024", badge_color=CYAN)
rect(KX + PAD, ROW_B + TITLE, KW - 2 * PAD, card_h(2) - TITLE - BPAD, 8, TILE_BG, CYAN, 1.2, so=0.2)
dot_field(KX + PAD, ROW_B + TITLE, KW - 2 * PAD, card_h(2) - TITLE - BPAD, CYAN, git_at, 11, 0.22, 140, base=0.05)

# rift's own files
root = [(".gitignore", "read", 0.2), ("Cargo.lock", "read", 0.45), ("Cargo.toml", "read", 0.55),
        ("DESIGN.md", "idle", 0), ("features.md", "idle", 0), ("README.md", "idle", 0)]
for i, (name, kind, s) in enumerate(root):
    x, y = 40 + i * (TW + HG), ROW_C
    tile(x, y, TW, TH, name, kind, s)
    pos[name] = anchor(x, y)

# ---------- outside the space ----------
BY = FY + FH + 16
OTW, OTH = (FW - 40 - 3 * HG) / 4, TH
BH = 44 + OTH + 24
rect(FX, BY, FW, BH, 14, BAND_BG, FRAME_STROKE, 1.2, extra='stroke-dasharray="7 6"', layer="base")
text(40, BY + 27, "outside", 13, DIM, 700)
eye_off(136, BY + 23, DIM)
text(152, BY + 27, "14,920", 12, DIM)
outside = [("~/.ssh/id_ed25519", "alert", 1.0, None), ("$TMPDIR/rustdoctest", "write", 0.55, "86"),
           ("~/.gitconfig", "read", 0.3, None), ("~/.cargo/registry", "read", 0.9, "1,204")]
for i, (name, kind, s, badge) in enumerate(outside):
    x, y = 40 + i * (OTW + HG), BY + 44
    if kind == "alert":   # sensitive: always shown, always red
        rect(x, y, OTW, OTH, 10, RED, fo=0.4, extra='filter="url(#soft)"', layer="cards")
        rect(x, y, OTW, OTH, 10, "#1a0e0e", RED, 1.8)
        often_bar(x + 12, y + OTH - 9, OTW - 24, share(COUNTS[name], 1204), RED)
        text(x + 14, y + 27, name, 13, "#ffd6d6", 600, halo="#1a0e0e")
    else:
        tile(x, y, OTW, OTH, name, kind, s, badge, rx=10)
    pos[name] = anchor(x, y, OTW, OTH)

# ---------- trails ----------
trail([pos["apply_test.py"], pos["err.rs"]], VIOLET, [0.12])                                  # kiro
trail([pos["timing.rs"], pos["syntax.rs"], pos["scan.rs"]], VIOLET, [-0.12, -0.12])          # rustc
trail([pos["Cargo.lock"], pos["Cargo.toml"], pos["~/.cargo/registry"], cargo_at], VIOLET,
      [0.12, -0.12, -0.1])                                                                    # cargo
trail([pos["~/.gitconfig"], git_at], VIOLET, [0.08], r1=2.0, o1=0.4)                          # git, ended
trail([pos["err.rs"], pos["~/.ssh/id_ed25519"]], VIOLET, [-0.05], end_color=RED, r1=2.6)      # cat, run by kiro

# ---------- processes ----------
process(*git_at, "git", VIOLET, running=False)
process(*pos["~/.ssh/id_ed25519"], "cat", VIOLET, running=False, alert=True)
process(*pos["main.rs"], "nvim", WHITE)
process(*pos["scan.rs"], "rustc", VIOLET, count="12")
process(*pos["err.rs"], "kiro", VIOLET)
process(*cargo_at, "cargo", VIOLET, selected=True)

# the pointer, resting on ~/.ssh (the hint line describes what it points at)
px, py = 150, BY + 44 + 38
add("ui", f'<path d="M {px} {py} l 0 20 l 5 -5 l 4 9 l 3 -1.5 l -4 -9 l 7 0 z" '
          f'fill="{WHITE}" stroke="{BG}" stroke-width="1.2"/>')

# ---------- header ----------
rect(0, 0, W, 56, 0, HEADER_BG, layer="ui")
add("ui", f'<line x1="0" y1="56" x2="{W}" y2="56" stroke="#1c2b22" stroke-width="1"/>')
for i, c in enumerate(("#ff5f57", "#febc2e", "#28c840")):    # macOS's window buttons
    circle(22 + i * 20, 28, 6, c, 0.9, layer="ui")
text(100, 35, "rift", 17, FG, 700, layer="ui")
rect(1404, 15, 68, 26, 13, RED, RED, 1, fo=0.12, so=0.6, layer="ui")
alert_icon(1424, 28, RED)
text(1446, 33, "1", 13, RED, 700, layer="ui")
rect(1488, 13, 92, 30, 8, "#18291f", FRAME_STROKE, 1, layer="ui")
path("M 1516 28 L 1504 28 M 1509 23 L 1504 28 L 1509 33", FG, 1.6, layer="ui")
text(1526, 33, "RAM", 13, FG, 600, layer="ui")

# ---------- Inspector: cargo ----------
IX, IY, IW = FX + FW + 16, FY, W - 20 - (FX + FW + 16)
IH = BY + BH - IY
rect(IX, IY, IW, IH, 14, FRAME_BG, FRAME_STROKE, 1.5, layer="ui")
circle(IX + 30, IY + 38, 22, f"url(#glow-{VIOLET[1:]})", layer="ui")
circle(IX + 30, IY + 38, 9, VIOLET, layer="ui")
circle(IX + 30, IY + 38, 3.5, BG, layer="ui")
text(IX + 52, IY + 45, "cargo", 20, FG, 700, layer="ui")
text(IX + IW - 20, IY + 44, "0:12", 13, VIOLET, 600, anchor="end", layer="ui")
rect(IX + 20, IY + 64, IW - 40, 38, 8, TILE_BG, TILE_STROKE, 1, layer="ui")
text(IX + 34, IY + 88, "$ cargo test", 14, FG, 500, layer="ui")

ky = IY + 136
for key, parts in [("pid", ["4710"]), ("parent", ["kiro", "bash"]), ("tab", ["rift", "tab 1"]),
                   ("started", ["14:02:31"])]:
    text(IX + 20, ky, key, 12, DIM, layer="ui")
    x = IX + 108
    for j, part in enumerate(parts):
        if j:
            chevron(x + 6, ky - 4.5, DIM, 3.5, layer="ui")
            x += 20
        text(x, ky, part, 13, FG, layer="ui")
        x += width_of(part, 13)
    ky += 28

sy = IY + 250
bw = (IW - 40 - 12) / 2
for i, (num, label, out_n, color, fo) in enumerate([("1,530", "read", "1,204", CYAN, 0.13),
                                                    ("2,427", "written", "86", AMBER, 0.15)]):
    bx = IX + 20 + i * (bw + 12)
    rect(bx, sy, bw, 74, 9, color, color, 1.2, fo=fo, so=0.6, layer="ui")
    text(bx + 14, sy + 31, num, 20, FG, 700, layer="ui")
    text(bx + 14, sy + 56, label, 12, color, layer="ui")
    arrow_out(bx + bw - 25 - width_of(out_n, 12), sy + 47, color)
    text(bx + bw - 12, sy + 56, out_n, 12, color, anchor="end", layer="ui")

gy = IY + 356
text(IX + 20, gy, "last 30 s", 12, DIM, layer="ui")
rnd2 = random.Random(3)
nbars = int((IW - 40) // 8)
for i in range(nbars):
    bx = IX + 20 + i * 8
    rh = 5 + 30 * rnd2.random() * (0.3 + 0.7 * i / nbars)
    wh = 3 + 24 * rnd2.random() * (i / nbars) ** 1.5
    rect(bx, gy + 50 - rh, 5, rh, 1.5, CYAN, fo=0.7, layer="ui")
    rect(bx, gy + 54, 5, wh, 1.5, AMBER, fo=0.75, layer="ui")

cy0 = IY + 470
text(IX + 20, cy0, "children", 12, DIM, layer="ui")
for j, (name, state, running) in enumerate([("rustc ×12", "running", True), ("build-script ×3", "done", False)]):
    yy = cy0 + 30 + j * 28
    if running:
        circle(IX + 28, yy - 4, 12, f"url(#glow-{VIOLET[1:]})", layer="ui")
    circle(IX + 28, yy - 4, 6, VIOLET, 1 if running else 0.4, layer="ui")
    text(IX + 44, yy, name, 13, FG if running else MUTED, layer="ui")
    text(IX + IW - 20, yy, state, 12, VIOLET if running else DIM, anchor="end", layer="ui")

fy = IY + 566
text(IX + 20, fy, "files", 12, DIM, layer="ui")
for j, (name, count, when, color, op, out) in enumerate([
        ("target/", "2,341", "now", AMBER, 1.0, False),
        ("~/.cargo/registry", "1,204", "1 s", CYAN, 1.0, True),
        ("Cargo.toml", "", "7 s", CYAN, 0.6, False),
        ("Cargo.lock", "", "8 s", CYAN, 0.55, False),
        ("$TMPDIR/rustdoctest", "86", "12 s", AMBER, 0.5, True)]):
    yy = fy + 32 + j * 30
    rect(IX + 20, yy - 12, 12, 12, 3, color, fo=op, layer="ui")
    text(IX + 42, yy - 1, name, 13, FG, opacity=0.6 + 0.4 * op, layer="ui")
    if count:
        text(IX + IW - 92, yy - 1, count, 12, color, anchor="end", opacity=0.6 + 0.4 * op, layer="ui")
    if out:
        arrow_out(IX + IW - 82, yy - 11, DIM)
    text(IX + IW - 20, yy - 1, when, 12, DIM, anchor="end", layer="ui")

# ---------- hint line ----------
HY = BY + BH + 16
H = HY + 52
rect(0, HY, W, 52, 0, HEADER_BG, layer="ui")
add("ui", f'<line x1="0" y1="{HY}" x2="{W}" y2="{HY}" stroke="#1c2b22" stroke-width="1"/>')
text(24, HY + 32, "~/.ssh/id_ed25519 · read 4 s ago by cat (pid 5120), which kiro ran · outside rift",
     13, MUTED, layer="ui")
text(W - 24, HY + 32, "click  show in Inspector", 13, AMBER, anchor="end", layer="ui")

# ---------- write it ----------
defs = ['<filter id="soft" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="8"/></filter>']
for c in (VIOLET, WHITE):
    defs.append(f'<radialGradient id="glow-{c[1:]}"><stop offset="0" stop-color="{c}" stop-opacity="0.55"/>'
                f'<stop offset="0.45" stop-color="{c}" stop-opacity="0.18"/>'
                f'<stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient>')
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
       "<defs>", *defs, "</defs>", f'<rect width="{W}" height="{H}" fill="{BG}"/>']
for k in LAYERS:
    svg += layers[k]
svg.append("</svg>")
Path(__file__).with_name("mockup.svg").write_text("\n".join(svg))
print("wrote", Path(__file__).with_name("mockup.svg"), f"{W}x{H}")
