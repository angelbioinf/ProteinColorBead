import os
from pathlib import Path

import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
CYT = Path(__file__).resolve().parents[2] / "examples" / "PF00034_cytochrome_c_seed.fasta"


def _parse(text, name="edited.fasta"):
    r = requests.post(f"{BASE}/alignment/parse", files={"file": (name, text.encode())}, timeout=60)
    assert r.status_code == 200, r.text
    return r.json()


def _edited():
    """Mimic the editor: move the first residue that has a gap on its right one column right, and swap rows 1 and 2."""
    with open(CYT, "rb") as fh:
        d = requests.post(f"{BASE}/alignment/parse", files={"file": ("cyt.fasta", fh)}, timeout=60).json()
    seqs = list(d["sequences"])
    ids = list(d["ids"])
    s = seqs[0]
    j = next(i for i in range(len(s) - 1) if s[i] != "-" and s[i + 1] == "-")
    seqs[0] = s[:j] + "-" + s[j] + s[j + 2:]
    seqs[0], seqs[1] = seqs[1], seqs[0]
    ids[0], ids[1] = ids[1], ids[0]
    return d, ids, seqs


def test_edited_fasta_reimports_exactly():
    original, ids, seqs = _edited()
    fasta = "".join(f">{i}\n{s}\n" for i, s in zip(ids, seqs))
    back = _parse(fasta)
    assert back["ids"] == ids and back["sequences"] == seqs
    assert back["length"] == original["length"] and back["padding"]["applied"] is False
    ungap = lambda x: x.replace("-", "")
    assert sorted(map(ungap, back["sequences"])) == sorted(map(ungap, original["sequences"]))


@pytest.mark.parametrize("fmt", ["png", "svg", "pdf"])
def test_edited_alignment_exports(fmt):
    _, ids, seqs = _edited()
    r = requests.post(f"{BASE}/export", json={"ids": ids, "sequences": seqs, "format": fmt, "dpi": 100,
                                              "settings": {"hidden_colors": ["polar"]}}, timeout=120)
    assert r.status_code == 200, r.text[:300]
    assert r.content[:4] in (b"\x89PNG", b"%PDF") or b"<svg" in r.content[:2000]
