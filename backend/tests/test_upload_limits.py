"""Upload size limit (30 MiB) and large-file reliability tests."""
import os
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("MAX_UPLOAD_MB", "30")

from fastapi.testclient import TestClient  # noqa: E402

import server  # noqa: E402
from msa_core import config  # noqa: E402

MIB = 1024 * 1024
LIMIT = 30 * MIB
L = 5000
ALPHABET = np.frombuffer(b"ACDEFGHIKLMNPQRSTVWY-", dtype=np.uint8)


def make_fasta(path, target_bytes, seed=0):
    """Valid aligned FASTA of exactly target_bytes (equal-length sequences, one line each)."""
    rec = 8 + L + 1  # ">s00000\n" + seq + "\n"
    n = target_bytes // rec
    extra = target_bytes - n * rec
    rng = np.random.default_rng(seed)
    with open(path, "wb") as fh:
        for i in range(n):
            header = f">s{i:05d}" + ((" " + "x" * (extra - 1)) if i == 0 and extra else "")
            fh.write(header.encode() + b"\n")
            fh.write(ALPHABET[rng.integers(0, 21, L)].tobytes() + b"\n")
    assert os.path.getsize(path) == target_bytes
    return n


@pytest.fixture(scope="module")
def client():
    return TestClient(server.app)


def upload(client, path):
    server.general_limit.hits.clear()
    with open(path, "rb") as fh:
        return client.post("/api/alignment/parse", files={"file": ("big.fasta", fh, "text/plain")})


def test_limit_is_30_mib():
    assert config.MAX_UPLOAD_BYTES == LIMIT


@pytest.mark.parametrize("size", [10 * MIB, 20 * MIB, 29 * MIB, LIMIT])
def test_accepts_up_to_limit(client, tmp_path, size):
    p = tmp_path / "a.fasta"
    n = make_fasta(p, size)
    r = upload(client, p)
    assert r.status_code == 200, r.text[:300]
    d = r.json()
    assert d["num_sequences"] == n and d["length"] == L


def test_rejects_over_limit(client, tmp_path):
    p = tmp_path / "b.fasta"
    make_fasta(p, LIMIT + 1)
    r = upload(client, p)
    assert r.status_code == 413
    detail = r.json()["detail"]
    assert "30 MB" in detail["message"] and "31,457,280" in detail["errors"][0]


def test_temp_files_removed(client, tmp_path, monkeypatch):
    tmp_dir = tmp_path / "uploads"
    tmp_dir.mkdir()
    monkeypatch.setattr(config, "UPLOAD_TMP_DIR", str(tmp_dir))
    p = tmp_path / "c.fasta"
    make_fasta(p, 2 * MIB)
    assert upload(client, p).status_code == 200
    make_fasta(p, LIMIT + 10)
    assert upload(client, p).status_code == 413
    assert list(tmp_dir.iterdir()) == []


def test_export_after_large_upload_region(client, tmp_path):
    p = tmp_path / "d.fasta"
    make_fasta(p, 10 * MIB)
    d = upload(client, p).json()
    for fmt in ("png", "svg", "pdf"):
        server.export_limit.hits.clear()
        body = {"ids": d["ids"], "sequences": d["sequences"], "format": fmt, "dpi": 150,
                "region": {"row_start": 0, "row_end": 9, "col_start": 100, "col_end": 159}, "settings": {}}
        r = client.post("/api/export", json=body)
        assert r.status_code == 200 and len(r.content) > 1000
