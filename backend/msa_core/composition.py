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
BAR_BORDER_COLOR = "#000000"  # outer contour of each complete column bar (not of its segments)
BAR_BORDER_PT = 0.35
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
    """Stacked segments (start, end, colour, hatched) as exact fractions of the bar; boundaries are cumulative counts / n.
    Ascending abundance from the top (least abundant first, most abundant at the bottom); ties keep the category order.
    Polar uncharged is one segment with colour "polar" (drawn split diagonally red/blue)."""
    n = sum(col_counts)
    out, cum = [], 0
    for k in _stack_order(col_counts):
        c = col_counts[k]
        fills = CATEGORIES[k][3]
        out.append((cum / n, (cum + c) / n, "polar" if len(fills) == 2 else fills[0], k == OTHER))
        cum += c
    return out


def _stack_order(col_counts):
    return sorted((k for k in range(len(CATEGORIES)) if col_counts[k]), key=lambda k: (col_counts[k], k))


_POLAR_CHARGED = ({"polar", "negative"}, {"polar", "positive"})


def polar_charge_boundaries(col_counts):
    """Fractions (from the top) of the shared boundaries between the polar segment and an adjacent negatively or
    positively ionizable segment; decided by category identity, never by rendered colour."""
    n, cum, out = sum(col_counts), 0, []
    order = _stack_order(col_counts)
    for a, b in zip(order, order[1:]):
        cum += col_counts[a]
        if {CATEGORIES[a][0], CATEGORIES[b][0]} in _POLAR_CHARGED:
            out.append(cum / n)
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


# ---- v3.3.4 colour settings (presentation only; mirrored by frontend lib/composition.js) -----------------------
PALETTES = {
    "original": {"red": COLORS["red"], "blue": COLORS["blue"], "yellow": COLORS["yellow"]},
    "pastel": {"red": "#F07A7A", "blue": "#7A9CF0", "yellow": "#FFF27A"},
    "high_contrast": {"red": "#D40000", "blue": "#0030C8", "yellow": "#FFD000"},
}
WHITE_LETTER_ON_CHROMATIC = "HKRNQSTWY"  # residues whose white letter sits on a red/blue fill


def _adjust(hex_color, intensity, contrast):
    out = []
    for i in (1, 3, 5):
        v = 255 - (255 - int(hex_color[i:i + 2], 16)) * intensity
        v = 128 + (v - 128) * contrast
        out.append(max(0, min(255, math.floor(v + 0.5))))
    return "#{:02X}{:02X}{:02X}".format(*out)


def chromatic_colors(palette="original", intensity=100, contrast=100):
    """Effective red/blue/yellow; white, black, gap grey and the 'other' pattern never change."""
    base = PALETTES.get(palette, PALETTES["original"])
    return {k: _adjust(v, intensity / 100, contrast / 100) for k, v in base.items()}


def color_map(s):
    """Original hex -> effective hex for the chromatic colours (identity for Original 100/100)."""
    eff = chromatic_colors(s.get("palette", "original"), s.get("color_intensity", 100), s.get("color_contrast", 100))
    return {COLORS[k]: v for k, v in eff.items()}


def _luminance(hex_color):
    r, g, b = (int(hex_color[i:i + 2], 16) for i in (1, 3, 5))
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255


def letter_color(ch, base, cmap):
    """Keeps letters legible: white letters on red/blue fills turn black when those fills become light."""
    light = max(_luminance(cmap.get(COLORS["red"], COLORS["red"])), _luminance(cmap.get(COLORS["blue"], COLORS["blue"]))) > 0.5
    return COLORS["black"] if light and base == COLORS["white"] and ch in WHITE_LETTER_ON_CHROMATIC else base


def split_polar(poly, x0, x1, d0, d1):
    """Red part of a polar band: the band polygon clipped to the upper-left side of the corner-to-corner diagonal
    from (x0, d1) to (x1, d0) (depth downward), the same red/blue placement as the Y/W hexagons. Equal areas before
    outer-corner rounding."""
    side = lambda x, d: (x1 - x0) * (d - d1) - (d0 - d1) * (x - x0)  # noqa: E731  (<= 0: red side)
    out = []
    for (ax_, ad), (bx, bd) in zip(poly, poly[1:] + poly[:1]):
        sa, sb = side(ax_, ad), side(bx, bd)
        if sa <= 0:
            out.append((ax_, ad))
        if (sa <= 0) != (sb <= 0):
            t = sa / (sa - sb)
            out.append((ax_ + t * (bx - ax_), ad + t * (bd - ad)))
    return out
