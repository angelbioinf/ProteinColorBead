# Remote API tests for numbering_start setting on /api/export (iteration 5)
import os
import time

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
SEQS = {"ids": ["s1", "s2"], "sequences": ["AKGTDAKGTDAKGTDAKGTDAKGTD", "KAVCDKAVCDKAVCDKAVCDKAVCD"]}


def export(settings, region=None, fmt="svg"):
    time.sleep(3.2)  # 20 exports/min limit
    body = {**SEQS, "format": fmt, "dpi": 150, "settings": settings}
    if region:
        body["region"] = region
    return requests.post(f"{API}/export", json=body, timeout=60)


def test_numbering_start_100_svg():
    r = export({"numbering_start": 100, "numbering_interval": 10})
    assert r.status_code == 200, r.text
    assert ">100<" in r.text and ">110<" in r.text and ">120<" in r.text
    assert ">1<" not in r.text


def test_default_start_is_1():
    r = export({"numbering_interval": 10})
    assert r.status_code == 200
    assert ">1<" in r.text and ">10<" in r.text and ">20<" in r.text


def test_negative_start():
    r = export({"numbering_start": -5, "numbering_interval": 10})
    assert r.status_code == 200, r.text
    # matplotlib may render minus as unicode minus
    assert (">-5<" in r.text) or (">\u22125<" in r.text) or (">-5" in r.text)
    assert ">0<" in r.text and ">10<" in r.text


def test_region_offset():
    r = export({"numbering_start": 1, "numbering_interval": 10},
               region={"row_start": 0, "row_end": 1, "col_start": 5, "col_end": 20})
    assert r.status_code == 200, r.text
    assert ">6<" in r.text and ">10<" in r.text and ">20<" in r.text


@pytest.mark.parametrize("val", [1.5, "abc", 1_000_001, -1_000_001])
def test_invalid_numbering_start(val):
    time.sleep(0.5)
    r = requests.post(f"{API}/export", json={**SEQS, "format": "svg", "settings": {"numbering_start": val}}, timeout=30)
    assert r.status_code == 422, (val, r.status_code)


def test_png_pdf_with_start():
    r = export({"numbering_start": 100}, fmt="png")
    assert r.status_code == 200 and r.content[:4] == b"\x89PNG"
    r = export({"numbering_start": 100}, fmt="pdf")
    assert r.status_code == 200 and r.content[:4] == b"%PDF"
