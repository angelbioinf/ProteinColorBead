# Remote API tests for sequence connector line option (gray default / black / none) on /api/export
import time
import io
import os
import re

import numpy as np
import pytest
import requests
from PIL import Image

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
PAYLOAD = {"ids": ["s1", "s2"], "sequences": ["AKGTD", "KAVCD"]}
BASE_S = {"show_labels": False, "show_numbering": False, "cell_inches": 1.0, "font_size": 3.0}


def export(fmt, mode=None, dpi=300, extra=None):
    s = dict(BASE_S, **(extra or {}))
    if mode is not None:
        s["connector_line"] = mode
    time.sleep(3.2)  # stay under the 20 exports/min rate limit
    return requests.post(f"{API}/export", json={**PAYLOAD, "format": fmt, "dpi": dpi, "settings": s}, timeout=60)


def mid_between(img):
    """Return pixel colour midway between col0 and col1 on row 0's centre line."""
    h, w, _ = img.shape
    ink = img.sum(2) < 700
    rows = np.nonzero(ink.any(1))[0]
    cols = np.nonzero(ink.any(0))[0]
    return rows, cols


# SVG colour checks
@pytest.mark.parametrize("mode", ["gray", "black", "none"])
def test_svg_connector(mode):
    r = export("svg", mode)
    assert r.status_code == 200, r.text
    svg = r.text
    has_gray = "#808080" in svg
    if mode == "gray":
        assert has_gray
    else:
        assert not has_gray
    if mode == "black":
        # LineCollection paths with black stroke
        assert re.search(r"stroke:\s*#000000", svg)


def test_svg_default_is_gray():
    r = export("svg", None)
    assert r.status_code == 200
    assert "#808080" in r.text


def test_svg_settings_omitted_default_gray():
    r = requests.post(f"{API}/export", json={**PAYLOAD, "format": "svg"}, timeout=60)
    assert r.status_code == 200
    assert "#808080" in r.text


@pytest.mark.parametrize("fmt,magic", [("png", b"\x89PNG"), ("pdf", b"%PDF")])
@pytest.mark.parametrize("mode", ["gray", "black", "none"])
def test_png_pdf_formats(fmt, magic, mode):
    r = export(fmt, mode)
    assert r.status_code == 200, r.text
    assert r.content[:4] == magic[:4]


@pytest.mark.parametrize("bad", ["red", "Gray", "", 1])
def test_invalid_connector_422(bad):
    r = export("png", bad)
    assert r.status_code == 422
    j = r.json()
    d = j.get("detail", j)
    assert "message" in d and "errors" in d, j


def test_png_pixels_between_symbols():
    """Midpoint between col 0 and col 1 centres on row 0: gray ~128, black ~0, none = white."""
    res = {}
    for mode in ["gray", "black", "none"]:
        r = export("png", mode, dpi=600)
        img = np.asarray(Image.open(io.BytesIO(r.content)).convert("RGB")).astype(int)
        res[mode] = img
    # Lines differ only in connector; find column of max difference between gray and none
    diff = np.abs(res["gray"] - res["none"]).sum(2)
    ys, xs = np.nonzero(diff > 30)
    assert len(ys) > 0, "no connector difference found"
    # only horizontal: distinct y bands should be 2 (2 rows)
    yu = np.unique(ys)
    bands = np.split(yu, np.nonzero(np.diff(yu) > 1)[0] + 1)
    assert len(bands) == 2, [(b[0], b[-1]) for b in bands]
    for b in bands:
        band = diff[b[0]:b[-1] + 1] > 30
        per_col = band.sum(0)[band.any(0)]
        assert np.median(per_col) <= 10  # 0.5 pt at the 0.5 in reference cell -> 1 pt at this 1 in cell (8.3 px @600dpi) + antialiasing
        y = int(b[len(b) // 2])
        row_x = xs[(ys >= b[0]) & (ys <= b[-1])]
        x = int(np.median(row_x))
        g = res["gray"][y, x]
        k = res["black"][y, x]
        n = res["none"][y, x]
        assert all(abs(c - 128) < 20 for c in g), g
        assert all(c < 40 for c in k), k
        assert all(c > 240 for c in n), n
    # same image size for all modes (symbols not moved)
    assert res["gray"].shape == res["none"].shape == res["black"].shape
