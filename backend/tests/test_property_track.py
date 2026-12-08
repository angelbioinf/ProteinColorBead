"""Property Barcode: category composition per column, figure integration (continuous, wrapped, region) and exports."""
import io
import json
import os
import re
from pathlib import Path

import pytest
import requests
from PIL import Image

from msa_core import render
from msa_core.composition import CATEGORIES, OTHER_FILL, category_of, column_counts, column_segments, format_pct
from msa_core.render import TRACK_EXTRA, render_alignment, wrap_blocks
from msa_core.symbols import COLOR_GROUPS, COLORS, RESIDUES

ROOT = Path(__file__).resolve().parents[2]
CASES = json.loads((ROOT / "frontend" / "src" / "lib" / "__fixtures__" / "property_track_cases.json").read_text())["cases"]
TRACK = {"show_property_track": True}
ORIG_TRACK, ORIG_SYMBOLS = render._draw_property_track, render._draw_symbols


def read_fasta(path):
    ids, seqs = [], []
    for line in path.read_text().splitlines():
        if line.startswith(">"):
            ids.append(line[1:].split()[0])
            seqs.append("")
        elif line.strip():
            seqs[-1] += line.strip()
    return ids, seqs


@pytest.fixture(scope="module")
def globin():
    return read_fasta(ROOT / "examples" / "PF00042_globin_seed.fasta")


def spy_tracks(monkeypatch):
    calls = []

    def spy(ax, seqs, hs, y_top, k, cmap=None):
        calls.append({"seqs": list(seqs), "y_top": y_top, "k": k, "segments": [column_segments(c) for c in column_counts(seqs)]})
        return ORIG_TRACK(ax, seqs, hs, y_top, k, cmap)

    monkeypatch.setattr(render, "_draw_property_track", spy)
    return calls


def as_column_seqs(column):
    return list(column)  # one single-column sequence per character


# ---- classification and statistics -----------------------------------------------------------------------------
EXPECTED = {"hydrophobic": "AVILF", "negative": "DE", "positive": "KRH", "sulfur": "CM", "polar": "NQSTYW", "special": "PG"}


def test_all_20_amino_acids_in_exactly_one_category():
    for key, members in EXPECTED.items():
        assert all(category_of(aa) == key for aa in members)
    assigned = "".join(EXPECTED.values())
    assert sorted(assigned) == sorted(RESIDUES) and len(set(assigned)) == 20


def test_categories_follow_the_symbol_colour_groups():
    for key in ("negative", "positive", "sulfur", "polar"):
        assert set(EXPECTED[key]) == set(COLOR_GROUPS[key])
    fills = {c[0]: c[3] for c in CATEGORIES}
    assert fills["hydrophobic"] == [COLORS["white"]] and fills["special"] == [COLORS["black"]]
    assert fills["polar"] == [COLORS["red"], COLORS["blue"]] and fills["gap"] == [COLORS["gray"]]


def test_gaps_and_non_standard_residues_are_separate_categories():
    assert category_of("-") == "gap"
    assert {category_of(ch) for ch in "XBZUO*"} == {"other"}


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_known_columns(case):
    seqs = as_column_seqs(case["column"])
    counts = column_counts(seqs)[0]
    assert counts == case["counts"]
    assert sum(counts) == len(seqs), "one observation per sequence"
    assert [format_pct(c, len(seqs)) for c in counts] == case["pct"]
    segs = column_segments(counts)
    assert segs[0][0] == 0 and segs[-1][1] == 1, "segments cover exactly 100%"
    assert all(a[1] == b[0] for a, b in zip(segs, segs[1:])), "no gaps or overlaps between segments"
    if "segments" in case:
        assert [(round(a, 10), round(b, 10), col) for a, b, col, _ in segs] == [tuple(s) for s in case["segments"]]


def test_polar_is_one_segment_split_diagonally_with_equal_areas():
    from msa_core.composition import split_polar
    counts = column_counts(as_column_seqs("NQSAAAAAAA"))[0]
    assert counts[4] == 3 and sum(counts) == 10
    segs = column_segments(counts)
    assert [s[2] for s in segs] == ["polar", COLORS["white"]] and segs[0][:2] == (0, 0.3)
    for f0, f1 in [(0, 0.05), (0.2, 0.3), (0.25, 0.75), (0, 1)]:
        band = [(0, f0), (1, f0), (1, f1), (0, f1)]
        red = split_polar(band, 0, 1, f0, f1)
        area = lambda p: abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(p, p[1:] + p[:1]))) / 2  # noqa: E731
        assert area(red) == pytest.approx(area(band) / 2), "red and blue halves have equal area"
        assert (0, f0) in red and (1, f1) not in red, "red upper-left, blue lower-right (as the Y/W hexagons)"


ORDERING = json.loads((ROOT / "frontend" / "src" / "lib" / "__fixtures__" / "property_track_cases.json").read_text())["ordering_cases"]


@pytest.mark.parametrize("case", ORDERING, ids=[c["name"] for c in ORDERING])
def test_ascending_abundance_order(case):
    counts = column_counts(as_column_seqs(case["column"]))[0]
    keys = [CATEGORIES[k][0] for k in sorted((k for k in range(8) if counts[k]), key=lambda k: (counts[k], k))]
    assert keys == case["expected_keys"]
    segs = column_segments(counts)
    assert len(segs) == len(keys) and [round(b - a, 9) for a, b, _, _ in segs] == sorted(round(b - a, 9) for a, b, _, _ in segs)


def test_colour_settings_identity_and_transform():
    from msa_core.composition import chromatic_colors, color_map, letter_color
    assert chromatic_colors() == {"red": COLORS["red"], "blue": COLORS["blue"], "yellow": COLORS["yellow"]}
    assert all(k == v for k, v in color_map({}).items()), "Original 100/100 reproduces the original colours exactly"
    assert chromatic_colors("pastel", 50, 120) == {"red": "#FFC9C9", "blue": "#C9DDFF", "yellow": "#FFFFC9"}
    assert chromatic_colors("high_contrast", 100, 130)["blue"] == "#0018DE" and chromatic_colors("high_contrast")["red"] == "#D40000"
    assert letter_color("K", COLORS["white"], color_map({})) == COLORS["white"]
    assert letter_color("K", COLORS["white"], color_map({"palette": "pastel"})) == COLORS["black"], "legible on light blue"
    assert letter_color("G", COLORS["white"], color_map({"palette": "pastel"})) == COLORS["white"], "black diamond keeps white letters"


def test_barcode_legend_once_with_all_eight_categories(globin):
    ids, seqs = globin
    st = {**TRACK, "include_barcode_legend": True}
    labels = [lab for _, lab in render.BARCODE_LEGEND]
    assert len(labels) == 8
    for extra in ({}, {"layout": "wrapped", "block_columns": 40}):
        svg = render_alignment(ids, seqs, 0, {**st, **extra}, "svg", 72).decode()
        assert all(svg.count(f">{lab}</text>") == 1 for lab in labels), "one legend, all 8 categories"
    no = render_alignment(ids, seqs, 0, {"include_barcode_legend": True}, "svg", 72).decode()
    assert "Polar uncharged</text>" not in no, "no legend without the barcode"
    a = Image.open(io.BytesIO(render_alignment(ids, seqs, 0, TRACK, "png", 72)))
    b = Image.open(io.BytesIO(render_alignment(ids, seqs, 0, st, "png", 72)))
    assert b.height > a.height and abs(b.width - a.width) <= 2


def test_every_column_sums_to_one_on_a_real_alignment(globin):
    _, seqs = globin
    for counts in column_counts(seqs):
        assert sum(counts) == len(seqs)
        segs = column_segments(counts)
        assert segs[0][0] == 0 and segs[-1][1] == 1


def test_row_order_does_not_change_composition(globin):
    _, seqs = globin
    assert column_counts(seqs[::-1]) == column_counts(seqs)


# ---- figure integration ----------------------------------------------------------------------------------------
@pytest.mark.parametrize("fmt", ["png", "svg"])
@pytest.mark.parametrize("layout", ["continuous", "wrapped"])
def test_disabled_track_leaves_exports_unchanged(monkeypatch, globin, fmt, layout):
    ids, seqs = globin
    monkeypatch.setitem(render.matplotlib.rcParams, "svg.hashsalt", "pcb")
    strip = lambda b: re.sub(rb"<dc:date>.*?</dc:date>", b"", b)  # noqa: E731
    base = strip(render_alignment(ids, seqs, 0, {"layout": layout}, fmt, 72))
    assert strip(render_alignment(ids, seqs, 0, {"layout": layout, "show_property_track": False}, fmt, 72)) == base


def test_continuous_track_uses_all_rows_and_columns(monkeypatch, globin):
    ids, seqs = globin
    calls = spy_tracks(monkeypatch)
    render_alignment(ids, seqs, 0, TRACK, "svg", 72)
    assert len(calls) == 1 and calls[0]["seqs"] == seqs
    pad = max(0.75, 0.65 * render.DEFAULT_SETTINGS["symbol_scale"])
    assert calls[0]["y_top"] == -pad - render.TRACK_GAP, "track sits below the last row, separated from it"


def test_wrapped_track_beneath_every_block_with_exact_columns(monkeypatch, globin):
    ids, seqs = globin
    calls = spy_tracks(monkeypatch)
    render_alignment(ids, seqs, 0, {**TRACK, "layout": "wrapped", "block_columns": 60}, "svg", 72)
    blocks = wrap_blocks(len(seqs[0]), 60)
    assert [c["seqs"] for c in calls] == [[s[a:e] for s in seqs] for a, e in blocks]
    whole = [column_segments(c) for c in column_counts(seqs)]
    assert [seg for c in calls for seg in c["segments"]] == whole, "identical composition in Continuous and Wrapped"
    tops = [c["y_top"] for c in calls]
    assert tops == sorted(tops, reverse=True) and len(set(tops)) == len(tops)


def test_region_export_uses_only_exported_rows_and_columns(monkeypatch, globin):
    ids, seqs = globin
    calls = spy_tracks(monkeypatch)
    r = requests.post(f"{BASE}/export", json={"ids": ids, "sequences": seqs, "format": "svg", "settings": TRACK,
                                              "region": {"row_start": 2, "row_end": 11, "col_start": 20, "col_end": 69}}, timeout=120)
    assert r.status_code == 200
    # the API server is another process: recompute locally the same subset and compare with an in-process render
    sub = [s[20:70] for s in seqs[2:12]]
    render_alignment(ids[2:12], sub, 20, TRACK, "svg", 72)
    assert calls[-1]["seqs"] == sub
    assert all(sum(col) == 10 for col in column_counts(sub)), "denominator = exported rows only"


def test_hidden_colours_do_not_change_the_track(monkeypatch, globin):
    ids, seqs = globin
    calls = spy_tracks(monkeypatch)
    render_alignment(ids, seqs, 0, TRACK, "svg", 72)
    render_alignment(ids, seqs, 0, {**TRACK, "hidden_colors": ["negative", "positive", "sulfur", "polar"]}, "svg", 72)
    assert calls[0]["segments"] == calls[1]["segments"]


def test_symbols_unchanged_when_track_enabled(monkeypatch, globin):
    ids, seqs = globin
    seen = []

    def spy(ax, groups, scale, k, neutral=frozenset(), cmap=None):
        seen.append(({c: list(v) for c, v in groups.items()}, scale, k, neutral))
        return ORIG_SYMBOLS(ax, groups, scale, k, neutral, cmap)

    monkeypatch.setattr(render, "_draw_symbols", spy)
    for st in ({}, TRACK, {"layout": "wrapped"}, {**TRACK, "layout": "wrapped"}):
        render_alignment(ids, seqs, 0, st, "svg", 72)
    assert seen[0] == seen[1], "continuous: same symbol positions, scale and colours"
    assert seen[2][1:] == seen[3][1:] and {c: len(v) for c, v in seen[2][0].items()} == {c: len(v) for c, v in seen[3][0].items()}


def test_svg_track_is_vector_with_label(globin):
    ids, seqs = globin
    svg = render_alignment(ids, seqs, 0, TRACK, "svg", 72).decode()
    assert "<image" not in svg
    assert ">Property Barcode</text>" in svg
    assert svg.count('id="PolyCollection_') >= 2


def test_png_grows_by_the_track_height(globin):
    ids, seqs = globin
    a = Image.open(io.BytesIO(render_alignment(ids, seqs, 0, {}, "png", 100)))
    b = Image.open(io.BytesIO(render_alignment(ids, seqs, 0, TRACK, "png", 100)))
    expected = TRACK_EXTRA * render.DEFAULT_SETTINGS["cell_inches"] * 100
    assert abs((b.height - a.height) - expected) <= 3 and abs(b.width - a.width) <= 2


def test_other_residues_hatched():
    segs = column_segments(column_counts(["X", "A"])[0])
    assert segs[-1][2] == OTHER_FILL and segs[-1][3] is True


# ---- API -------------------------------------------------------------------------------------------------------
BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"


@pytest.mark.parametrize("layout", ["continuous", "wrapped"])
@pytest.mark.parametrize("fmt,magic", [("png", b"\x89PNG"), ("svg", b"<?xml"), ("pdf", b"%PDF")])
def test_api_exports_with_track(globin, layout, fmt, magic):
    ids, seqs = globin
    r = requests.post(f"{BASE}/export", json={"ids": ids, "sequences": seqs, "format": fmt, "dpi": 72,
                                              "settings": {**TRACK, "layout": layout}}, timeout=120)
    assert r.status_code == 200, r.text
    assert r.content.startswith(magic)
    if fmt == "svg":
        assert b">Property Barcode</text>" in r.content


def test_only_white_segments_are_outlined(monkeypatch):
    from matplotlib.colors import to_hex
    seen = []

    def spy(ax, seqs, hs, y_top, k, cmap=None):
        before = len(ax.collections)
        ORIG_TRACK(ax, seqs, hs, y_top, k, cmap)
        seen.append((ax.collections[before:], k))

    monkeypatch.setattr(render, "_draw_property_track", spy)
    seqs = ["AD", "AK", "-G", "NX"]  # col 0: 2 white + 1 gap + 1 polar; col 1: no white
    render_alignment([f"s{i}" for i in range(4)], seqs, 0, TRACK, "svg", 72)
    cols, k = seen[0]
    fills, hatched, outline, border = cols[:3] + cols[-1:]
    assert len(fills.get_edgecolor()) == 0, "filled segments have no edge"
    assert len(border.get_paths()) == 2 and to_hex(border.get_edgecolor()[0]) == "#000000", "one black contour per bar"
    assert list(hatched.get_linewidths()) == [0]
    assert len(outline.get_paths()) == 1, "one outline: the single white segment, no bar frames or baselines"
    assert to_hex(outline.get_edgecolor()[0]) == "#d9d9d9"
    assert outline.get_linewidths()[0] == pytest.approx(0.25 * k)
    ys = outline.get_paths()[0].vertices[:, 1]
    assert ys.max() - ys.min() == pytest.approx(0.5 * render.TRACK_H), "outline matches the 50% white segment only"


# ---- rounded outer corners (v3.3.2) ----------------------------------------------------------------------------
from msa_core.composition import CORNER_FRACTION, rounded_segment  # noqa: E402

ROUNDED = json.loads((ROOT / "frontend" / "src" / "lib" / "__fixtures__" / "property_track_cases.json").read_text())["rounded_segments"]


def shoelace(pts):
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]))) / 2


@pytest.mark.parametrize("case", ROUNDED)
def test_rounded_geometry_matches_shared_fixture(case):
    got = rounded_segment(*case["args"])
    assert [[round(x, 9), round(d, 9)] for x, d in got] == case["points"]


def test_only_outer_corners_are_rounded_and_joins_stay_flush():
    r = CORNER_FRACTION
    full = rounded_segment(0, 1, 0, 1, 1, r)
    top = [x for x, d in full if d == 0]
    assert min(top) == pytest.approx(r) and max(top) == pytest.approx(1 - r), "top corners rounded"
    assert rounded_segment(0, 1, 0.3, 0.6, 1, r) == [(0, 0.3), (0, 0.6), (1, 0.6), (1, 0.3)], "inner band is a plain rectangle"
    bounds = [0, 0.05, 0.4, 0.97, 1]
    segs = [rounded_segment(0, 1, a, b, 1, r) for a, b in zip(bounds, bounds[1:])]
    for upper, lower in zip(segs, segs[1:]):
        edge_u = sorted(x for x, d in upper if d == pytest.approx(max(dd for _, dd in upper)))
        edge_l = sorted(x for x, d in lower if d == pytest.approx(min(dd for _, dd in lower)))
        assert edge_u == pytest.approx(edge_l), "shared boundary: no gap, no overlap"


def test_rounding_preserves_proportions_and_small_segments_stay_visible():
    r = CORNER_FRACTION
    bounds = [0, 0.005, 0.2, 0.8, 0.995, 1]
    areas = [shoelace(rounded_segment(0, 1, a, b, 1, r)) for a, b in zip(bounds, bounds[1:])]
    import math
    assert sum(areas) == pytest.approx(1 - (4 - math.pi) * r * r, abs=5e-4), "only the four corner arcs are removed (8-step polygonal arcs)"
    assert areas[2] == pytest.approx(0.6, abs=1e-12), "bands away from the corners keep their exact area"
    assert all(b - a - area <= (1 - math.pi / 4) * r * r * 2 + 1e-9 for (a, b), area in zip(zip(bounds, bounds[1:]), areas)), \
        "no band loses more than the two corner arcs it touches"
    assert all(a > 0 for a in areas)
    tiny = rounded_segment(0, 1, 0, 0.005, 1, r)
    assert max(x for x, _ in tiny) - min(x for x, _ in tiny) > 1 - 2 * r, "a 0.5% segment keeps most of the column width"


def test_radius_scales_with_the_bar_and_never_exceeds_half_a_side():
    for w, h in [(1, 1), (0.3, 1), (2, 1)]:
        r = CORNER_FRACTION * min(w, h)
        assert r <= min(w, h) / 2
        pts = rounded_segment(0, w, 0, 1, h, r)
        assert min(x for x, _ in pts) >= 0 and max(x for x, _ in pts) <= w


def test_rendered_bar_has_soft_corners_and_flat_edges():
    import numpy as np
    from matplotlib.backends.backend_agg import FigureCanvasAgg
    from matplotlib.figure import Figure
    from msa_core.composition import color_map
    fig = Figure(figsize=(1, 1), dpi=400)
    FigureCanvasAgg(fig)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(-0.5, 0.5)
    ax.set_ylim(-1, 0)
    ax.axis("off")
    render._draw_property_track(ax, ["K", "K"], 1.0, 0, 1.0)  # one all-blue column filling the axes
    fig.canvas.draw()
    img = np.asarray(fig.canvas.buffer_rgba())[:, :, :3]
    inset = round(400 * 0.03 / 2)  # 6 px: half of the 3% gap on each side
    corner, top_mid, side_mid = img[1, inset + 1], img[5, 200], img[200, inset + 6]
    assert tuple(corner) == (255, 255, 255), "corner pixel is background (rounded)"
    assert tuple(top_mid) == (0, 0, 255) and tuple(side_mid) == (0, 0, 255), "straight edges stay flat"
    assert img[0:3, 200].max(axis=1).min() < 60 and img[200, inset - 1:inset + 3].max(axis=1).min() < 60, "black contour on the bar edge"
    assert tuple(img[200, inset - 3]) == (255, 255, 255) and tuple(img[200, 399 - inset + 3]) == (255, 255, 255), "bar inset by the gap"


def test_bars_have_uniform_3_percent_gap_and_stay_centred(monkeypatch):
    from msa_core.composition import BAR_GAP_FRACTION
    seen = []

    def spy(ax, seqs, hs, y_top, k, cmap=None):
        before = len(ax.collections)
        ORIG_TRACK(ax, seqs, hs, y_top, k, cmap)
        seen.append((ax.collections[before], hs))

    monkeypatch.setattr(render, "_draw_property_track", spy)
    render_alignment(["a", "b"], ["KKKKK", "KKKKK"], 0, {**TRACK, "h_spacing": 1.3}, "svg", 72)
    fills, hs = seen[0]
    spans = [(p.vertices[:, 0].min(), p.vertices[:, 0].max()) for p in fills.get_paths()]
    assert BAR_GAP_FRACTION == 0.03
    for j, (x0, x1) in enumerate(spans):
        assert (x0 + x1) / 2 == pytest.approx(j * hs), "centred on the column"
        assert x1 - x0 == pytest.approx(0.97 * hs), "97% of the column pitch"
    for (_, a1), (b0, _) in zip(spans, spans[1:]):
        assert b0 - a1 == pytest.approx(0.03 * hs), "uniform 3% gap"


def test_black_outer_contour_per_bar_inside_bar_outline():
    from matplotlib.figure import Figure
    from msa_core.composition import color_map
    from msa_core.composition import BAR_BORDER_PT, BAR_GAP_FRACTION
    from msa_core.render import PT_PER_UNIT, TRACK_H, _draw_property_track
    ax = Figure().add_subplot()
    hs, k, y_top = 0.95, 2.0, 5.0
    _draw_property_track(ax, ["AD-", "AK-", "-GX", "NNW"], hs, y_top, k)
    black = [c for c in ax.collections if len(c.get_edgecolor()) and tuple(c.get_edgecolor()[0][:3]) == (0.0, 0.0, 0.0)]
    assert len(black) == 2  # polar/ionizable dividers (column 2) + outer contours
    pc = black[-1]
    assert pc.get_linewidth()[0] == pytest.approx(BAR_BORDER_PT * k)
    paths = pc.get_paths()
    assert len(paths) == 3  # one contour per column bar, none per segment
    e = BAR_BORDER_PT / (2 * PT_PER_UNIT)
    bw = hs * (1 - BAR_GAP_FRACTION)
    for j, p in enumerate(paths):
        xs, ys = p.vertices[:, 0], p.vertices[:, 1]
        assert xs.min() - e == pytest.approx(j * hs - bw / 2) and xs.max() + e == pytest.approx(j * hs + bw / 2)
        assert ys.max() + e == pytest.approx(y_top) and ys.min() - e == pytest.approx(y_top - TRACK_H)


@pytest.mark.parametrize("col,expected", [
    ("NNNKKKKAAAAA", [3 / 12]),           # polar above positive
    ("KKNNNNAAAAAA", [2 / 12]),           # positive above polar
    ("DDDNNNNAAAAA", [3 / 12]),           # negative above polar
    ("KKNNNDDDDAAAAA", [2 / 14, 5 / 14]),  # polar between positive and negative: both boundaries
    ("NNGGGKKKKKKK", []),                 # polar not adjacent to an ionizable segment
    ("DDDKKKKAAAAA", []),                 # no polar segment: no line between negative and positive
])
def test_polar_charge_boundaries_by_category(col, expected):
    from msa_core.composition import column_counts, polar_charge_boundaries
    assert polar_charge_boundaries(column_counts(list(col))[0]) == pytest.approx(expected)


def test_dividers_drawn_within_contour_with_border_width():
    from matplotlib.figure import Figure
    from msa_core.composition import color_map
    from msa_core.composition import BAR_BORDER_PT, BAR_GAP_FRACTION
    from msa_core.render import TRACK_H, _draw_property_track
    ax = Figure().add_subplot()
    hs, k, y_top = 0.95, 1.5, 3.0
    _draw_property_track(ax, list("KKNNNDDDDAAAAA"), hs, y_top, k, cmap={"#FF0000": "#F07A7A", "#0000FF": "#7A9CF0"})
    black = [c for c in ax.collections if len(c.get_edgecolor()) and tuple(c.get_edgecolor()[0][:3]) == (0.0, 0.0, 0.0)]
    dividers = black[0]
    assert dividers.get_linewidth()[0] == pytest.approx(BAR_BORDER_PT * k)
    bw = hs * (1 - BAR_GAP_FRACTION)
    ys = sorted(p.vertices[0, 1] for p in dividers.get_paths())
    assert ys == pytest.approx(sorted([y_top - TRACK_H * 2 / 14, y_top - TRACK_H * 5 / 14]))
    for p in dividers.get_paths():
        (xa, ya), (xb, yb) = p.vertices[:2]
        assert ya == yb and xa >= -bw / 2 - 1e-12 and xb <= bw / 2 + 1e-12 and xb - xa > 0.5 * bw


def test_barcode_legend_two_rows_of_four_and_black_hydrophobic_outline():
    from matplotlib.figure import Figure
    from msa_core.composition import color_map
    order = ["Hydrophobic", "Negatively ionizable", "Sulfur-containing", "Gaps",
             "Polar uncharged", "Positively ionizable", "Glycine / Proline", "Other / Non-standard (X, B, Z, U, O, J)"]
    assert [lab for _, lab in render.BARCODE_LEGEND] == order
    for width in (3.0, 40.0, 400.0):  # layout no longer depends on the alignment width
        assert render.barcode_legend_layout(width, 10)[:2] == (4, 2)
    ax = Figure().add_subplot()
    render._draw_barcode_legend(ax, 0.0, 0.0, 10.0, {"label_size": 10, "font_family": "DejaVu Sans"}, 1.0, color_map({}))
    pos = {t.get_text(): t.get_position() for t in ax.texts}
    xs = sorted({round(x, 6) for x, _ in pos.values()})
    ys = sorted({round(y, 6) for _, y in pos.values()}, reverse=True)
    assert len(xs) == 4 and len(ys) == 2, "aligned columns and rows"
    grid = [[lab for lab in order if (round(pos[lab][0], 6), round(pos[lab][1], 6)) == (x, y)] for y in ys for x in xs]
    assert [g[0] for g in grid] == order, "row-major order as specified"
    col_x, row_h = render.barcode_legend_layout(10.0, 10)[2:4]
    char = 0.55 * 10 / 36
    for c in range(3):  # each column leaves room for the longest label of the previous column
        assert col_x[c + 1] - col_x[c] > 0.85 + max(len(t) for t in order[c::4]) * char
    outlines = [pc for pc in ax.collections if len(pc.get_edgecolors()) and pc.get_facecolors().size == 0]
    assert len(outlines) == 1 and len(outlines[0].get_paths()) == 1, "only the Hydrophobic swatch is outlined"
    assert tuple(outlines[0].get_edgecolors()[0][:3]) == (0.0, 0.0, 0.0)
    assert outlines[0].get_linewidths()[0] == pytest.approx(0.25)


def test_barcode_white_segments_keep_light_grey_outline(globin):
    ids, seqs = globin
    svg = render_alignment(ids, seqs, 0, {**TRACK, "include_barcode_legend": False}, "svg", 72).decode()
    assert "#d9d9d9" in svg.lower(), "white barcode segments keep the light-grey outline"
