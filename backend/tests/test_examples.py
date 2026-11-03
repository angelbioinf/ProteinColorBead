import os
from pathlib import Path

import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
EXAMPLES = Path(__file__).resolve().parents[2] / "examples"
EXPECTED = {
    "PF00034_cytochrome_c_seed.fasta": (46, 156),
    "PF00042_globin_seed.fasta": (73, 141),
    "PF00046_homeodomain_seed.fasta": (136, 66),
}


@pytest.mark.parametrize("name,shape", EXPECTED.items())
def test_example_alignment_parses(name, shape):
    path = EXAMPLES / name
    with open(path, "rb") as fh:
        r = requests.post(f"{BASE}/alignment/parse", files={"file": (name, fh)}, timeout=60)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["format"] == "FASTA"
    assert (d["num_sequences"], d["length"]) == shape
    assert all(len(s) == shape[1] for s in d["sequences"])
    assert d["padding"]["applied"] is False, "examples are already aligned; no terminal padding expected"


@pytest.mark.parametrize("fmt", ["png", "svg", "pdf"])
def test_example_alignment_exports(fmt):
    with open(EXAMPLES / "PF00034_cytochrome_c_seed.fasta", "rb") as fh:
        d = requests.post(f"{BASE}/alignment/parse", files={"file": ("cyt.fasta", fh)}, timeout=60).json()
    r = requests.post(f"{BASE}/export", json={"ids": d["ids"], "sequences": d["sequences"], "format": fmt, "dpi": 100}, timeout=120)
    assert r.status_code == 200, r.text[:300]
    assert r.content[:4] in (b"\x89PNG", b"%PDF") or b"<svg" in r.content[:2000]
