# Iteration 2: /api/symbols final geometry (D, circles, diamonds) + export validation shape
import os
import math
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
SMALL = {"ids": ["s1", "s2"], "sequences": ["GPHWLIAVK-", "GPYFMEDNST"], "format": "png", "dpi": 100}


@pytest.fixture(scope="module")
def spec():
    r = requests.get(f"{API}/symbols", timeout=30)
    assert r.status_code == 200
    return r.json()


# Hexagon residues share radius 0.5 (D = 1.0)
@pytest.mark.parametrize("aa", list("WYHF"))
def test_hexagons(spec, aa):
    parts = spec["residues"][aa]["parts"]
    for p in parts:
        assert p["type"] == "poly"
        for x, y in p["points"]:
            assert abs(math.hypot(x, y) - 0.5) < 1e-9
        assert abs(p["outer_r"] - 0.5) < 1e-9


@pytest.mark.parametrize("aa", list("ILMERKQ"))
def test_large_circles(spec, aa):
    for p in spec["residues"][aa]["parts"]:
        assert p["type"] in ("circle", "wedge") and abs(p["r"] - 0.475) < 1e-9


@pytest.mark.parametrize("aa", list("AVCDNST"))
def test_small_circles(spec, aa):
    for p in spec["residues"][aa]["parts"]:
        assert p["type"] in ("circle", "wedge") and abs(p["r"] - 0.325) < 1e-9


@pytest.mark.parametrize("aa", ["G", "P"])
def test_diamonds(spec, aa):
    r = spec["residues"][aa]
    assert len(r["parts"]) == 1
    p = r["parts"][0]
    assert p["type"] == "poly"
    exp = [[0, .35], [.35, 0], [0, -.35], [-.35, 0]]
    for (x, y), (ex, ey) in zip(p["points"], exp):
        assert abs(x - ex) < 1e-9 and abs(y - ey) < 1e-9
    assert p["fill"].upper() == "#000000" and p["edge"] is None
    assert r["font_color"].upper() == "#FFFFFF"
    assert r["description"] == "Black diamond"


def test_dimensions_block(spec):
    d = spec["dimensions"]
    assert d["D"] == pytest.approx(1.0)
    assert d["large_circle"] == pytest.approx(0.95)
    assert d["small_circle"] == pytest.approx(0.65)
    assert d["diamond_diagonal"] == pytest.approx(0.7)
    assert d["hexagon_vertex_to_vertex"] == pytest.approx(1.0)


# Export still works (full + region) and validation shape
@pytest.mark.parametrize("fmt,magic", [("png", b"\x89PNG"), ("svg", b"<?xml"), ("pdf", b"%PDF")])
def test_export_formats(fmt, magic):
    r = requests.post(f"{API}/export", json={**SMALL, "format": fmt}, timeout=60)
    assert r.status_code == 200, r.text[:300]
    assert r.content[:5].startswith(magic)


def test_export_region():
    body = {**SMALL, "region": {"row_start": 0, "row_end": 1, "col_start": 0, "col_end": 4}}
    r = requests.post(f"{API}/export", json=body, timeout=60)
    print(r.status_code, r.text[:200] if r.status_code != 200 else "")
    assert r.status_code == 200 and r.content[:4] == b"\x89PNG"


def test_validation_error_shape():
    r = requests.post(f"{API}/export", json={**SMALL, "dpi": "abc"}, timeout=30)
    assert r.status_code == 422
    d = r.json()["detail"]
    assert isinstance(d, dict) and "message" in d and isinstance(d["errors"], list) and d["errors"]
    print(d)


def test_validation_missing_field():
    r = requests.post(f"{API}/export", json={"format": "png"}, timeout=30)
    assert r.status_code == 422
    d = r.json()["detail"]
    assert d["message"] and d["errors"]
