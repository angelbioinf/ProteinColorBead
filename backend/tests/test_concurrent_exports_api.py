# Remote API test: concurrent /api/export requests keep SVG text and match solo output (iteration 16)
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor

import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
IDS = ["TEST_alpha", "TEST_beta", "TEST_gamma"]
SEQS = ["ACDEFGHIKL" * 6, "-CDE--HIK-" * 6, "MNPQRSTVWY" * 6]
JOBS = [
    ({"numbering_start": -5, "numbering_interval": 10, "show_labels": True}, "svg"),
    ({"layout": "wrapped", "block_columns": 20, "show_property_track": True}, "svg"),
    ({"show_property_track": True}, "pdf"),
    ({}, "png"),
]


def strip(b):
    return re.sub(rb"<dc:date>.*?</dc:date>|/CreationDate \(.*?\)|id=\"[^\"]+\"|#[a-z0-9]{8,}\b|url\(#[^)]+\)|xlink:href=\"#[^\"]+\"", b"", b)


def post(job):
    st, fmt = job
    for _ in range(3):
        r = requests.post(f"{API}/export", json={"ids": IDS, "sequences": SEQS, "format": fmt, "dpi": 72, "settings": st}, timeout=120)
        if r.status_code != 429:
            return r
        time.sleep(30)
    return r


def test_health():
    r = requests.get(f"{API}/health", timeout=30)
    assert r.status_code == 200, r.text
    print(r.text)


def test_concurrent_exports_match_solo():
    solo = []
    for job in JOBS:
        r = post(job)
        assert r.status_code == 200, r.text
        solo.append(r.content)
        time.sleep(1)
    with ThreadPoolExecutor(max_workers=8) as pool:
        par = list(pool.map(post, JOBS * 2))
    assert all(r.status_code == 200 for r in par), [r.status_code for r in par]
    for i, r in enumerate(par):
        j = i % len(JOBS)
        if JOBS[j][1] == "svg":
            t = r.text
            assert "<text" in t and ">TEST_alpha<" in t.replace("</text>", "<"), f"job {j}: id label not <text>"
        if JOBS[j][1] != "png":
            assert strip(r.content) == strip(solo[j]), f"job {j} ({JOBS[j][1]}) differs from solo"
        else:
            assert r.content[:8] == b"\x89PNG\r\n\x1a\n"
            assert r.content == solo[j] or abs(len(r.content) - len(solo[j])) < 64, f"png job differs"
    s0 = par[0].text
    assert ">-5</text>" in s0 or ">\u22125</text>" in s0
    assert "Property Barcode" in par[1].text
