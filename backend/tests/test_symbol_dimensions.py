"""Programmatic validation of visible symbol dimensions in the Matplotlib export (PNG raster measurement)."""
import io
import sys
from pathlib import Path as _P

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, str(_P(__file__).resolve().parents[1]))

from msa_core.render import render_alignment  # noqa: E402
from msa_core.symbols import D, RESIDUES  # noqa: E402

LARGE = "ILMERKQ"
SMALL = "AVCDNST"
HEXES = "WYHF"
DIAMONDS = "GP"
CELL_IN, DPI = 1.0, 400
PX_PER_UNIT = CELL_IN * DPI
SETTINGS = {"show_labels": False, "show_numbering": False, "include_legend": False,
            "transparent": True, "cell_inches": CELL_IN, "font_size": 0.001, "connector_line": "none"}


def measure(aa, dpi=DPI, scale=1.0):
    """Visible width/height (cell units) and centre offset of one symbol rendered alone."""
    s = dict(SETTINGS, symbol_scale=scale)
    png = render_alignment(["x"], [aa], 0, s, "png", dpi)
    a = np.asarray(Image.open(io.BytesIO(png)).convert("RGBA"))[:, :, 3]
    ys, xs = np.nonzero(a > 127)
    ppu = CELL_IN * dpi
    w = (xs.max() - xs.min() + 1) / ppu
    h = (ys.max() - ys.min() + 1) / ppu
    cx = ((xs.max() + xs.min()) / 2 - (a.shape[1] - 1) / 2) / ppu
    cy = ((ys.max() + ys.min()) / 2 - (a.shape[0] - 1) / 2) / ppu
    return w, h, cx, cy


TOL = 2.5 / PX_PER_UNIT  # +-2.5 px at 400 px per cell (antialiasing)


@pytest.mark.parametrize("aa", HEXES)
def test_hexagon_reference(aa):
    w, h, _, _ = measure(aa)
    assert abs(h - D) < TOL  # opposite vertices (pointy-top) define D
    assert abs(w - D * np.sqrt(3) / 2) < TOL


@pytest.mark.parametrize("aa", LARGE)
def test_large_circles_095D(aa):
    w, h, _, _ = measure(aa)
    assert abs(w - 0.95 * D) < TOL and abs(h - 0.95 * D) < TOL


@pytest.mark.parametrize("aa", SMALL)
def test_small_circles_065D(aa):
    w, h, _, _ = measure(aa)
    assert abs(w - 0.65 * D) < TOL and abs(h - 0.65 * D) < TOL


@pytest.mark.parametrize("aa", DIAMONDS)
def test_diamonds_070D_black_white_letter(aa):
    w, h, _, _ = measure(aa)
    assert abs(w - 0.7 * D) < TOL and abs(h - 0.7 * D) < TOL
    part = RESIDUES[aa]["parts"][0]
    assert part["fill"] == "#000000" and part["edge"] is None
    assert RESIDUES[aa]["font_color"] == "#FFFFFF"
    assert RESIDUES["G"]["parts"] == RESIDUES["P"]["parts"]


@pytest.mark.parametrize("aa", LARGE + SMALL + HEXES + DIAMONDS)
def test_symbols_centred(aa):
    _, _, cx, cy = measure(aa)
    assert abs(cx) < TOL and abs(cy) < TOL


@pytest.mark.parametrize("dpi", [150, 300, 600])
def test_proportions_independent_of_dpi(dpi):
    ratios = [measure(aa, dpi)[1] for aa in "HIA"]
    assert abs(ratios[1] / ratios[0] - 0.95) < 0.02
    assert abs(ratios[2] / ratios[0] - 0.65) < 0.02


def test_proportions_preserved_under_symbol_scale():
    h = [measure(aa, 200, 1.6)[1] for aa in "HIAG"]
    assert abs(h[0] - 1.6 * D) < 3 / 200
    assert abs(h[1] / h[0] - 0.95) < 0.02 and abs(h[2] / h[0] - 0.65) < 0.02 and abs(h[3] / h[0] - 0.7) < 0.02


def test_default_column_spacing_large_circles_touch():
    """Default centre-to-centre column distance is 0.95 D: large circles touch, nothing overlaps."""
    s = {k: v for k, v in SETTINGS.items()}
    png = render_alignment(["x"], ["KKK"], 0, s, "png", DPI)
    a = np.asarray(Image.open(io.BytesIO(png)).convert("RGBA"))
    blue = (a[:, :, 2] > 200) & (a[:, :, 0] < 60) & (a[:, :, 3] > 250)
    mid = blue.shape[0] // 2
    xs = np.nonzero(a[mid, :, 3] > 127)[0]
    span = (xs.max() - xs.min() + 1) / PX_PER_UNIT
    assert abs(span - (2 * 0.95 * D + 0.95 * D)) < TOL  # 3 circles of 0.95 D, centres 0.95 D apart, no gaps
    ys, xs2 = np.nonzero(a[:, :, 3] > 127)
    assert abs((ys.max() - ys.min() + 1) / PX_PER_UNIT - 0.95 * D) < TOL


def test_hexagon_gap_at_default_spacing():
    png = render_alignment(["x"], ["HH"], 0, dict(SETTINGS), "png", DPI)
    a = np.asarray(Image.open(io.BytesIO(png)).convert("RGBA"))
    row = a[a.shape[0] // 2, :, 3] > 127
    xs = np.nonzero(row)[0]
    gap = (np.count_nonzero(~row[xs.min():xs.max() + 1])) / PX_PER_UNIT
    assert abs(gap - (0.95 - np.sqrt(3) / 2) * D) < TOL
