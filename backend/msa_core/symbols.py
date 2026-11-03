"""Venn-inspired amino acid symbol definitions.

Faithful translation of the reference script msa_to_image_v3.py. One data unit equals one
alignment cell; in the reference figure (figsize = L/2 inches) one cell spans 0.5 in = 36 pt,
so scatter marker sizes (pt^2) are converted to data units with PT_PER_UNIT.
"""
import math

PT_PER_UNIT = 36.0
REFERENCE_FONT_PT = 10.0
GAP_CHAR = "-"
UNKNOWN_FONT_COLOR = "#6B7280"

# Matplotlib named colours used by the reference script.
COLORS = {
    "white": "#FFFFFF", "red": "#FF0000", "blue": "#0000FF", "yellow": "#FFFF00",
    "black": "#000000", "gray": "#808080", "green": "#008000",
}

# Reference script tables (kept verbatim for traceability).
SCRIPT_CATEGORY = {
    "A": "non-polar", "C": "sulfur", "D": "negative", "E": "negative",
    "F": "aromatic", "G": "special", "H": "positive", "I": "non-polar",
    "K": "positive", "L": "non-polar", "M": "sulfur", "N": "polar",
    "P": "special", "Q": "polar", "R": "positive", "S": "polar",
    "T": "polar", "V": "non-polar", "W": "polar", "Y": "polar",
}
WHITE_FONT_AA = {"N", "S", "T", "Q", "K", "R", "H", "Y", "W", "G", "P"}


def _scatter_r(s):
    return math.sqrt(s) / 2 / PT_PER_UNIT


# ---- Shared reference geometry (all values are VISIBLE outer dimensions in cell units) ----
# D: opposite-vertex distance of the regular hexagons (W, Y, H, F); pointy-top, as in the script (Phe size).
HEX_RADIUS = 500 * 2 / 2000
D = 2 * HEX_RADIUS
LARGE_CIRCLE_DIAMETER = 0.95 * D          # I, L, M, E, R, K, Q
SMALL_CIRCLE_DIAMETER = 0.65 * D          # A, V, C, D, N, S, T
DIAMOND_DIAGONAL = 0.70 * D               # G, P (square rotated 45 deg)
OUTLINE_PT = 0.75                         # thin black outline of white symbols (script linewidth)
# Distance the outer stroke boundary extends beyond the path, per half stroke width:
# 1 for circles, 1/sin(60 deg) at the 120 deg mitred corners of a regular hexagon.
MITER_CIRCLE = 1.0
MITER_HEXAGON = 1.0 / math.sin(math.radians(60))


def _hex_points(radius):
    return [[radius * math.cos(math.pi / 6 + k * math.pi / 3),
             radius * math.sin(math.pi / 6 + k * math.pi / 3)] for k in range(6)]


def _circle(diameter, fill, edge=None, lw=0.0):
    return {"type": "circle", "r": diameter / 2, "outer_r": diameter / 2, "miter": MITER_CIRCLE,
            "fill": COLORS[fill], "edge": COLORS[edge] if edge else None, "lw": lw}


def _poly(points, fill, edge=None, lw=0.0, miter=1.0):
    outer = max(math.hypot(x, y) for x, y in points)
    return {"type": "poly", "points": points, "outer_r": outer, "miter": miter,
            "fill": COLORS[fill], "edge": COLORS[edge] if edge else None, "lw": lw}


def _wedge(r, a1, a2, fill):
    return {"type": "wedge", "r": r, "outer_r": r, "miter": MITER_CIRCLE, "a1": a1, "a2": a2,
            "fill": COLORS[fill], "edge": None, "lw": 0.0}


def _hexagon(fill, edge=None, lw=0.0):
    return [_poly(_hex_points(HEX_RADIUS), fill, edge, lw, MITER_HEXAGON)]


def _split_hexagon():
    # draw_45_degree_split_hexagon: vertices[:4] red, vertices[3:]+[0] blue
    pts = _hex_points(HEX_RADIUS)
    return [_poly(pts[:4], "red"), _poly(pts[3:] + [pts[0]], "blue")]


# Shared red/blue division direction, taken from the Y/W hexagon split line (vertex 0 -> vertex 3,
# both on the red/blue boundary). Math coordinates (y up); renderers handle screen-y inversion.
_HEX = _hex_points(HEX_RADIUS)
SPLIT_DIRECTION = (_HEX[0][0] - _HEX[3][0], _HEX[0][1] - _HEX[3][1])
SPLIT_ANGLE = math.degrees(math.atan2(SPLIT_DIRECTION[1], SPLIT_DIRECTION[0])) % 180.0


def _split_circle(diameter):
    # Straight line through the centre parallel to the hexagon split; red half on the upper-left side
    # (the half swept counter-clockwise from the split direction, exactly as the hexagon's red vertices 0..3).
    r = diameter / 2
    a = SPLIT_ANGLE
    return [_wedge(r, a, a + 180, "red"), _wedge(r, a + 180, a + 360, "blue")]


def _diamond():
    h = DIAMOND_DIAGONAL / 2
    return [_poly([[0, h], [h, 0], [0, -h], [-h, 0]], "black")]


def _white_circle(diameter):
    return [_circle(diameter, "white", "black", OUTLINE_PT)]


_GEOMETRY = {
    "A": _white_circle(SMALL_CIRCLE_DIAMETER),
    "V": _white_circle(SMALL_CIRCLE_DIAMETER),
    "I": _white_circle(LARGE_CIRCLE_DIAMETER),
    "L": _white_circle(LARGE_CIRCLE_DIAMETER),
    "C": [_circle(SMALL_CIRCLE_DIAMETER, "yellow")],
    "M": [_circle(LARGE_CIRCLE_DIAMETER, "yellow")],
    "D": [_circle(SMALL_CIRCLE_DIAMETER, "red")],
    "E": [_circle(LARGE_CIRCLE_DIAMETER, "red")],
    "K": [_circle(LARGE_CIRCLE_DIAMETER, "blue")],
    "R": [_circle(LARGE_CIRCLE_DIAMETER, "blue")],
    "H": _hexagon("blue"),
    "F": _hexagon("white", "black", OUTLINE_PT),
    "Y": _split_hexagon(),
    "W": _split_hexagon(),
    "N": _split_circle(SMALL_CIRCLE_DIAMETER),
    "S": _split_circle(SMALL_CIRCLE_DIAMETER),
    "T": _split_circle(SMALL_CIRCLE_DIAMETER),
    "Q": _split_circle(LARGE_CIRCLE_DIAMETER),
    "G": _diamond(),
    "P": _diamond(),
}

# Property colour visibility: switchable colour categories and their neutral (white, black outline) symbols.
# Same outer dimensions as the coloured symbols; hydrophobic (A, V, I, L, F) and special (G, P) are never switched.
COLOR_GROUPS = {
    "negative": ["D", "E"],
    "positive": ["K", "R", "H"],
    "sulfur": ["C", "M"],
    "polar": ["N", "Q", "S", "T", "Y", "W"],
}
_LARGE = {"M", "E", "K", "R", "Q"}
_HEXAGONAL = {"H", "Y", "W"}
NEUTRAL_GEOMETRY = {
    aa: _hexagon("white", "black", OUTLINE_PT) if aa in _HEXAGONAL
    else _white_circle(LARGE_CIRCLE_DIAMETER if aa in _LARGE else SMALL_CIRCLE_DIAMETER)
    for members in COLOR_GROUPS.values() for aa in members
}


def neutral_residues(hidden_groups):
    return {aa for g in (hidden_groups or []) for aa in COLOR_GROUPS.get(g, [])}


_META = {
    "A": ("Alanine", "Ala", ["Non-polar (hydrophobic)", "Small side chain"], "Small white circle, black outline"),
    "C": ("Cysteine", "Cys", ["Sulfur-containing (thiol)", "Small side chain"], "Small yellow circle"),
    "D": ("Aspartate", "Asp", ["Negatively ionizable (acidic)", "Small side chain"], "Small red circle"),
    "E": ("Glutamate", "Glu", ["Negatively ionizable (acidic)", "Large side chain"], "Large red circle"),
    "F": ("Phenylalanine", "Phe", ["Aromatic", "Non-polar"], "White hexagon, black outline"),
    "G": ("Glycine", "Gly", ["Special residue", "No side chain, backbone flexibility"], "Black diamond"),
    "H": ("Histidine", "His", ["Positively ionizable (basic)", "Aromatic imidazole ring", "Large side chain"], "Blue hexagon"),
    "I": ("Isoleucine", "Ile", ["Non-polar (aliphatic)", "Large side chain"], "Large white circle, black outline"),
    "K": ("Lysine", "Lys", ["Positively ionizable (basic)", "Large side chain"], "Large blue circle"),
    "L": ("Leucine", "Leu", ["Non-polar (aliphatic)", "Large side chain"], "Large white circle, black outline"),
    "M": ("Methionine", "Met", ["Sulfur-containing (thioether)", "Large side chain"], "Large yellow circle"),
    "N": ("Asparagine", "Asn", ["Polar, uncharged", "Hydrogen-bond donor and acceptor"], "Small split red/blue circle"),
    "P": ("Proline", "Pro", ["Special residue", "Cyclic imino acid, backbone rigidity"], "Black diamond"),
    "Q": ("Glutamine", "Gln", ["Polar, uncharged", "Hydrogen-bond donor and acceptor", "Large side chain"], "Large split red/blue circle"),
    "R": ("Arginine", "Arg", ["Positively ionizable (basic)", "Large side chain"], "Large blue circle"),
    "S": ("Serine", "Ser", ["Polar, uncharged", "Hydrogen-bond donor and acceptor", "Small side chain"], "Small split red/blue circle"),
    "T": ("Threonine", "Thr", ["Polar, uncharged", "Hydrogen-bond donor and acceptor"], "Small split red/blue circle"),
    "V": ("Valine", "Val", ["Non-polar (aliphatic)", "Small side chain"], "Small white circle, black outline"),
    "W": ("Tryptophan", "Trp", ["Aromatic", "Polar (indole N-H)"], "Split red/blue hexagon"),
    "Y": ("Tyrosine", "Tyr", ["Aromatic", "Polar (phenolic O-H)"], "Split red/blue hexagon"),
}

LEGEND_ORDER = ["A", "V", "I", "L", "F", "W", "Y", "C", "M", "D", "E", "K", "R", "H", "N", "Q", "S", "T", "G", "P"]

CLASSES = [
    {"key": "nonpolar", "label": "Non-polar (white)", "members": ["A", "V", "I", "L"],
     "description": "Hydrophobic aliphatic residues: white circles with a thin black outline."},
    {"key": "aromatic", "label": "Aromatic (hexagon)", "members": ["F", "W", "Y", "H"],
     "description": "A hexagon marks an aromatic ring. Its fill shows the residue's other property: white for non-polar Phe, split red/blue for polar Trp and Tyr, and blue for positively ionizable His."},
    {"key": "sulfur", "label": "Sulfur-containing (yellow)", "members": ["C", "M"],
     "description": "Thiol and thioether side chains: yellow circles."},
    {"key": "negative", "label": "Negatively ionizable (red)", "members": ["D", "E"],
     "description": "Acidic residues: red circles."},
    {"key": "positive", "label": "Positively ionizable (blue)", "members": ["K", "R", "H"],
     "description": "Basic residues are blue. Lys and Arg are blue circles. Histidine is a blue hexagon because it is both basic and aromatic."},
    {"key": "polar", "label": "Polar uncharged (split red/blue)", "members": ["N", "Q", "S", "T"],
     "description": "Circles are split into equal red (upper-left, acceptor) and blue (lower-right, donor) halves by a line through the centre. The same division applies to the Y/W hexagons."},
    {"key": "special", "label": "Special (diamond)", "members": ["G", "P"],
     "description": "Residues with unusual backbone behaviour: identical symmetric black diamonds with white letters."},
]

GAP_SYMBOL = {"name": "Gap", "three": "Gap", "parts": [_circle(_scatter_r(50), "black")],
              "description": "Small black dot", "font_color": None}


def residue_spec():
    residues = {}
    for aa, (name, three, props, desc) in _META.items():
        residues[aa] = {
            "code": aa, "name": name, "three": three,
            "script_category": SCRIPT_CATEGORY[aa],
            "properties": props, "description": desc,
            "font_color": COLORS["white"] if aa in WHITE_FONT_AA else COLORS["black"],
            "parts": _GEOMETRY[aa],
        }
        if aa in NEUTRAL_GEOMETRY:
            residues[aa]["neutral_parts"] = NEUTRAL_GEOMETRY[aa]
    return residues


RESIDUES = residue_spec()


def symbol_spec():
    return {
        "pt_per_unit": PT_PER_UNIT,
        "reference_font_pt": REFERENCE_FONT_PT,
        "colors": COLORS,
        "gap_char": GAP_CHAR,
        "unknown_font_color": UNKNOWN_FONT_COLOR,
        "residues": RESIDUES,
        "gap": GAP_SYMBOL,
        "legend_order": LEGEND_ORDER,
        "dimensions": {"D": D, "large_circle": LARGE_CIRCLE_DIAMETER, "small_circle": SMALL_CIRCLE_DIAMETER,
                       "diamond_diagonal": DIAMOND_DIAGONAL, "split_angle_deg": SPLIT_ANGLE, "hexagon_vertex_to_vertex": 2 * HEX_RADIUS},
        "classes": CLASSES,
        "color_groups": COLOR_GROUPS,
    }
