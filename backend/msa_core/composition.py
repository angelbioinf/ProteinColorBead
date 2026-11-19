"""Physicochemical Property Barcode (Property Barcode): per-column composition by ProteinColorBead symbol category (mirrored by frontend lib/composition.js).

Each sequence contributes exactly one observation per column (one residue or one gap). Every residue belongs to exactly
one category; polar uncharged residues count once but are drawn as two equal red and blue halves.
"""
import math

from .symbols import COLOR_GROUPS, COLORS, GAP_CHAR

OTHER_FILL = "#D9D9D9"
OUTLINE_COLOR = "#4D4D4D"  # hatch lines of the "other" segment
WHITE_OUTLINE_COLOR = "#D9D9D9"  # only white (hydrophobic) segments are outlined, so they stay visible on white
WHITE_OUTLINE_PT = 0.25
BAR_GAP_FRACTION = 0.03  # uniform gap between neighbouring bars, as a fraction of the column pitch (bars stay centred)
CORNER_FRACTION = 0.12  # outer-corner radius of each column bar, as a fraction of min(bar width, bar height)
ARC_STEPS = 8  # vertices per quarter circle in exported vector polygons
SEAM_OVERLAP = 0.004  # fill overlap (fraction of bar) hidden under the next segment; visible boundaries are unchanged
CATEGORIES = [
    # key, label, members, fill colours (two colours = equal halves)
    ("hydrophobic", "Hydrophobic", "AVILF", [COLORS["white"]]),
    ("negative", "Negatively ionizable", "".join(COLOR_GROUPS["negative"]), [COLORS["red"]]),
    ("positive", "Positively ionizable", "".join(COLOR_GROUPS["positive"]), [COLORS["blue"]]),
    ("sulfur", "Sulfur-containing", "".join(COLOR_GROUPS["sulfur"]), [COLORS["yellow"]]),
    ("polar", "Polar uncharged", "".join(COLOR_GROUPS["polar"]), [COLORS["red"], COLORS["blue"]]),
    ("special", "Backbone-special", "PG", [COLORS["black"]]),
    ("gap", "Gaps", GAP_CHAR, [COLORS["gray"]]),
    ("other", "Other / non-standard", "", [OTHER_FILL]),
]
OTHER = len(CATEGORIES) - 1
CODE = {ch: i for i, (_, _, members, _) in enumerate(CATEGORIES) for ch in members}


def category_of(ch):
    return CATEGORIES[CODE.get(ch, OTHER)][0]


def column_counts(seqs):
    """counts[j][k] = number of sequences whose column j falls in category k."""
    counts = [[0] * len(CATEGORIES) for _ in range(len(seqs[0]) if seqs else 0)]
    for seq in seqs:
        for j, ch in enumerate(seq):
            counts[j][CODE.get(ch, OTHER)] += 1
    return counts


def format_pct(count, n):
    """Percentage of all included sequences (gaps included), half-up rounded to one decimal, as shown in the browser."""
    return f"{(math.floor(1000 * count / n + 0.5) / 10 if n else 0):g}%"


def column_segments(col_counts):
    """Stacked segments (start, end, colour, hatched) as exact fractions of the bar; boundaries are cumulative counts / n."""
    n = sum(col_counts)
    out, cum = [], 0
    for k, (_, _, _, fills) in enumerate(CATEGORIES):
        c = col_counts[k]
        if not c or not n:
            continue
        if len(fills) == 2:
            out.append((cum / n, (cum + c / 2) / n, fills[0], False))
            out.append(((cum + c / 2) / n, (cum + c) / n, fills[1], False))
        else:
            out.append((cum / n, (cum + c) / n, fills[0], k == OTHER))
        cum += c
    return out


def _inset(d, h, r):
    """Horizontal inset of a bar with rounded outer corners at depth d below its top (0 inside the straight part)."""
    e = r - d if d < r else d - (h - r) if d > h - r else 0.0
    return r - math.sqrt(max(0.0, r * r - e * e)) if e > 0 else 0.0


def rounded_segment(x0, x1, f0, f1, h, r):
    """Outline of the band [f0, f1] of a bar spanning x0..x1 and depth 0..h, whose four OUTER corners are rounded
    with radius r; boundaries between bands stay straight and flush. Returns (x, depth) vertices, depth downward."""
    d0, d1 = f0 * h, f1 * h
    arc = [r - r * math.sin(math.pi / 2 * i / ARC_STEPS) for i in range(ARC_STEPS + 1)]
    ds = sorted({d0, d1, *(d for a in arc for d in (a, h - a) if d0 < d < d1)})
    left = [(x0 + _inset(d, h, r), d) for d in ds]
    right = [(x1 - _inset(d, h, r), d) for d in reversed(ds)]
    return left + right
