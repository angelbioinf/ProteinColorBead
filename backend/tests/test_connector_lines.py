"""Optional horizontal sequence connector lines (gray 50% default, black, none)."""
import io
import re
import sys
from pathlib import Path as _P

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, str(_P(__file__).resolve().parents[1]))

from msa_core.render import DEFAULT_SETTINGS, render_alignment  # noqa: E402

DPI = 400  # cell 1 in -> 400 px per cell; 0.5 pt line ~ 2.8 px
BASE = {"show_labels": False, "show_numbering": False, "background": "#FFFFFF", "cell_inches": 1.0, "font_size": 0.001}
SEQS = ["A-G-T", "KAVCD"]


def raster(mode, seqs=SEQS):
    png = render_alignment(["a", "b"][: len(seqs)], seqs, 0, dict(BASE, connector_line=mode), "png", DPI)
    return np.asarray(Image.open(io.BytesIO(png)).convert("RGB")).astype(int)


def row_centres(img):
    """y pixel of each row's symbol centres (from the first column symbol bbox)."""
    ink = img.sum(2) < 740
    xs = np.nonzero(ink.any(0))[0]
    first = ink[:, xs.min(): xs.min() + int(0.3 * DPI)]
    ys = np.nonzero(first.any(1))[0]
    runs = np.split(ys, np.nonzero(np.diff(ys) > 1)[0] + 1)
    return [int(round((r[0] + r[-1]) / 2)) for r in runs]


def test_default_is_gray():
    assert DEFAULT_SETTINGS["connector_line"] == "gray"


@pytest.mark.parametrize("mode,rgb", [("gray", (128, 128, 128)), ("black", (0, 0, 0))])
def test_line_colour_centred_between_symbols(mode, rgb):
    img = raster(mode)
    ref = raster("none")
    for y in row_centres(ref):
        diff = np.nonzero((np.abs(img[y] - ref[y]).sum(1) > 30))[0]
        assert len(diff) > 0
        exact = np.abs(img[y, diff] - rgb).max(1) <= 2
        assert exact.mean() > 0.97  # exact colour where visible (only antialiased symbol edges differ)
        # line is thin and centred: visible rows of the line straddle y
        col = diff[len(diff) // 2]
        band = slice(y - DPI // 4, y + DPI // 4)
        line_rows = np.nonzero(np.abs(img[band, col] - ref[band, col]).sum(1) > 30)[0] + y - DPI // 4
        assert line_rows.max() - line_rows.min() + 1 <= 6  # ~0.5 pt (2.8 px) plus antialiasing
        assert abs((line_rows.max() + line_rows.min()) / 2 - y) <= 1  # vertically centred on the symbols


def test_none_removes_lines():
    none, gray = raster("none"), raster("gray")
    line_px = np.abs(gray - none).sum(2) > 30
    assert line_px.any()
    # where the gray line would be, 'none' shows plain background (except antialiased symbol edges)
    assert np.all(none[line_px] == 255, axis=1).mean() > 0.99
    assert not np.any(np.all(none == 128, axis=2) & line_px)


def test_line_behind_symbols():
    # inside the white A circle (row 0, col 0) the centre pixels stay white with a line enabled
    img = raster("black")
    ref = raster("none")
    y = row_centres(ref)[0]
    xs = np.nonzero((ref.sum(2) < 740).any(0))[0]
    cx = xs.min() + int(0.65 / 2 * DPI)  # centre of the first small circle (0.65 D wide)
    assert np.all(img[y, cx - 20: cx + 20] == ref[y, cx - 20: cx + 20])


def test_symbol_positions_unchanged():
    a, b = raster("none"), raster("black")
    assert a.shape == b.shape
    changed = np.nonzero((np.abs(a - b).sum(2) > 30).any(1))[0]
    centres = row_centres(a)
    assert all(min(abs(y - c) for c in centres) <= 3 for y in changed)  # only the line band changes


def test_vector_exports_carry_setting():
    svg = render_alignment(["a"], ["A-G"], 0, dict(BASE, connector_line="gray"), "svg", 300).decode()
    assert re.search(r"stroke:\s*#808080", svg)
    svg_none = render_alignment(["a"], ["A-G"], 0, dict(BASE, connector_line="none"), "svg", 300).decode()
    assert "#808080" not in svg_none
    pdf = render_alignment(["a"], ["A-G"], 0, dict(BASE, connector_line="black"), "pdf", 300)
    assert pdf.startswith(b"%PDF")
