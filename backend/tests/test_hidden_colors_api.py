# Remote API tests for Property Colour Visibility (settings.hidden_colors) on /api/export and /api/symbols
import hashlib
import os
import re
import time

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"

# Only polar residues + non-switchable ones, so red/blue can only come from polar residues
POLAR_ONLY = {"ids": ["p1", "p2"], "sequences": ["NQSTYWAVG", "NQSTYWILP"]}
ALL20 = {"ids": ["s1", "s2"], "sequences": ["MKHRDE-CAVILFWYNQSTGP", "MKHRDECAVILFWYNQSTGP-"]}


def export(payload, fmt="svg", hidden=None, omit=False, dpi=150):
    time.sleep(3.2)  # 20 exports/min rate limit
    s = {} if omit else {"hidden_colors": hidden if hidden is not None else []}
    return requests.post(f"{API}/export", json={**payload, "format": fmt, "dpi": dpi, "settings": s}, timeout=90)


def fills(svg):
    return [c.lower() for c in re.findall(r"fill:\s*(#[0-9a-fA-F]{6})", svg)]


# Spec exposes colour groups and neutral parts
class TestSpec:
    def test_symbols_color_groups(self):
        d = requests.get(f"{API}/symbols", timeout=20).json()
        assert d["color_groups"] == {"negative": ["D", "E"], "positive": ["K", "R", "H"],
                                     "sulfur": ["C", "M"], "polar": ["N", "Q", "S", "T", "Y", "W"]}
        res = d["residues"]
        for aa in "DEKRHCMNQSTYW":
            np_ = res[aa]["neutral_parts"]
            assert all(p["fill"] == "#FFFFFF" and p["edge"] == "#000000" for p in np_)
            assert len(np_) == 1
            # same outer size as coloured symbol
            assert abs(np_[0]["outer_r"] - max(p["outer_r"] for p in res[aa]["parts"])) < 1e-9, aa
            assert np_[0]["type"] == ("poly" if aa in "HYW" else "circle"), aa
        for aa in "AVILFGP":
            assert "neutral_parts" not in res[aa]


# Export validation and rendering with hidden_colors
class TestExportHidden:
    def test_invalid_value_422(self):
        r = export(ALL20, "png", ["hydrophobic"])
        assert r.status_code == 422

    def test_too_many_values_422(self):
        r = export(ALL20, "png", ["polar"] * 5)
        assert r.status_code == 422

    def test_polar_hidden_no_red_blue_svg(self):
        base = export(POLAR_ONLY, "svg", [])
        assert base.status_code == 200
        f0 = fills(base.text)
        assert "#ff0000" in f0 and "#0000ff" in f0
        r = export(POLAR_ONLY, "svg", ["polar"])
        assert r.status_code == 200
        f = fills(r.text)
        assert "#ff0000" not in f and "#0000ff" not in f

    def test_sulfur_only_svg(self):
        r = export(ALL20, "svg", ["negative", "positive", "polar"])
        assert r.status_code == 200
        f = fills(r.text)
        assert "#ffff00" in f
        assert "#ff0000" not in f and "#0000ff" not in f

    def test_all_hidden_svg(self):
        r = export(ALL20, "svg", ["negative", "positive", "sulfur", "polar"])
        assert r.status_code == 200
        f = fills(r.text)
        for c in ("#ff0000", "#0000ff", "#ffff00"):
            assert c not in f
        # neutral symbols: white fill with black stroke (matplotlib omits default black fill style)
        assert "fill: #ffffff; stroke: #000000" in r.text.lower()

    def test_negative_only_hidden_keeps_others(self):
        r = export(ALL20, "svg", ["negative"])
        f = fills(r.text)
        assert r.status_code == 200
        assert "#0000ff" in f and "#ffff00" in f and "#ff0000" in f  # red still from polar split

    def test_default_omitted_equals_empty_png(self):
        a = export(ALL20, "png", omit=True)
        b = export(ALL20, "png", [])
        assert a.status_code == 200 and b.status_code == 200
        assert hashlib.md5(a.content).hexdigest() == hashlib.md5(b.content).hexdigest()

    def test_hidden_png_differs(self):
        a = export(ALL20, "png", [])
        b = export(ALL20, "png", ["sulfur"])
        assert b.status_code == 200 and b.content[:8] == b"\x89PNG\r\n\x1a\n"
        assert a.content != b.content

    def test_pdf_hidden(self):
        r = export(ALL20, "pdf", ["polar", "positive"])
        assert r.status_code == 200 and r.content[:4] == b"%PDF"
