# API regression tests for Protein Venn MSA Visualizer (public URL)
import io
import os
import struct
import time

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"

FASTA = ">s1\nMKHRDE-CAVILFWYNQSTGP\n>s2\nMKHRDECAVILFWYNQSTGP-\n"
SMALL = {"ids": ["s1", "s2"], "sequences": ["MKHRDE-CAVILFWYNQSTGP", "MKHRDECAVILFWYNQSTGP-"]}


def png_size(b):
    assert b[:8] == b"\x89PNG\r\n\x1a\n"
    return struct.unpack(">II", b[16:24])


def upload(name, content):
    if isinstance(content, str):
        content = content.encode()
    return requests.post(f"{API}/alignment/parse", files={"file": (name, io.BytesIO(content), "application/octet-stream")}, timeout=60)


# ---------- basic GET endpoints ----------
class TestBasics:
    def test_health(self):
        r = requests.get(f"{API}/health", timeout=20)
        assert r.status_code == 200 and r.json()["status"] == "ok"

    def test_symbols(self):
        r = requests.get(f"{API}/symbols", timeout=20)
        assert r.status_code == 200
        d = r.json()
        res = d.get("residues") or d
        print("symbols keys:", list(d.keys())[:10])
        assert len([k for k in res if len(k) == 1 and k.isalpha()]) == 20 or len(res) >= 20
        h = res["H"]
        parts = h["parts"]
        assert len(parts) == 1 and parts[0]["type"] == "poly"
        assert len(parts[0]["points"]) == 6
        assert parts[0]["fill"].upper() == "#0000FF"
        assert "gap" in d or "-" in res or "gap_symbol" in d

    def test_samples(self):
        r = requests.get(f"{API}/samples/small", timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["num_sequences"] == len(d["sequences"]) and d["length"] == len(d["sequences"][0])
        t = time.time()
        r = requests.get(f"{API}/samples/large", timeout=60)
        print("large sample time", time.time() - t)
        d = r.json()
        assert d["num_sequences"] == 200 and d["length"] == 2000
        assert all(len(s) == 2000 for s in d["sequences"])

    def test_sample_download_and_404(self):
        r = requests.get(f"{API}/samples/small/download", timeout=30)
        assert r.status_code == 200 and r.text.startswith(">")
        assert "attachment" in r.headers.get("content-disposition", "")
        assert requests.get(f"{API}/samples/nope", timeout=20).status_code == 404

    def test_reference_legend_png(self):
        r = requests.get(f"{API}/reference/legend?format=png", timeout=60)
        assert r.status_code == 200 and r.headers["content-type"] == "image/png"
        png_size(r.content)


# ---------- parsing ----------
class TestParse:
    def test_fasta(self):
        r = upload("a.fasta", FASTA)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["format"] == "FASTA" and d["num_sequences"] == 2 and d["length"] == 21

    def test_pir(self):
        pir = ">P1;seq1\nprotein one\nMKHRDE-CAV*\n>P1;seq2\nprotein two\nMKHRDECAV-*\n"
        r = upload("a.pir", pir)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["format"] == "PIR" and d["ids"] == ["seq1", "seq2"] and d["length"] == 10

    def test_clustal(self):
        aln = "CLUSTAL W (1.83) multiple sequence alignment\n\nseq1      MKHRDE-CAV\nseq2      MKHRDECAV-\n          ****** **\n"
        r = upload("a.aln", aln)
        assert r.status_code == 200, r.text
        assert r.json()["format"] == "Clustal" and r.json()["length"] == 10

    def test_msa_fasta_content(self):
        r = upload("a.msa", FASTA)
        assert r.status_code == 200 and r.json()["format"] == "FASTA"

    # unequal lengths are now padded with C-terminal gaps by default (iteration 3 behaviour change)
    def test_unequal_padded(self):
        r = upload("u.fasta", ">a\nMKHR\n>b\nMKH\n")
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["sequences"] == ["MKHR", "MKH-"] and d["padding"]["applied"] and d["padding"]["assumed"]

    @pytest.mark.parametrize("name,content", [
        ("d.fasta", ">a\nMK12\n>b\nMKHR\n"),
        ("n.fasta", ">a\nACGTACGT\n>b\nACGTAC-T\n"),
        ("x.docx", FASTA),
        ("e.fasta", ""),
        ("g.fasta", "hello world\nthis is not an alignment\n"),
    ])
    def test_invalid_422(self, name, content):
        r = upload(name, content)
        assert r.status_code == 422, (name, r.status_code, r.text)
        det = r.json()["detail"]
        assert isinstance(det["message"], str) and isinstance(det["errors"], list)
        print(name, det["message"], det["errors"][:2])

    def test_too_large_413(self):
        big = (">a\n" + "M" * 80 + "\n") * (31 * 1024 * 1024 // 84)
        r = upload("big.fasta", big)
        assert r.status_code == 413, r.status_code


# ---------- export ----------
class TestExport:
    def test_formats(self):
        for fmt, ct, magic in [("png", "image/png", b"\x89PNG"), ("svg", "image/svg+xml", b"<?xml"), ("pdf", "application/pdf", b"%PDF")]:
            r = requests.post(f"{API}/export", json={**SMALL, "format": fmt, "dpi": 300}, timeout=60)
            assert r.status_code == 200, r.text
            assert r.headers["content-type"].startswith(ct)
            assert r.content[:5].startswith(magic[:4]) or magic in r.content[:200]

    def test_dpi_differs(self):
        a = requests.post(f"{API}/export", json={**SMALL, "format": "png", "dpi": 300}, timeout=60)
        b = requests.post(f"{API}/export", json={**SMALL, "format": "png", "dpi": 600}, timeout=60)
        w1, h1 = png_size(a.content)
        w2, h2 = png_size(b.content)
        print("300dpi", w1, h1, "600dpi", w2, h2)
        assert w2 > w1 * 1.8 and h2 > h1 * 1.8

    def test_region_ok_and_out_of_range(self):
        r = requests.post(f"{API}/export", json={**SMALL, "format": "png", "dpi": 300,
                                                 "region": {"row_start": 0, "row_end": 1, "col_start": 2, "col_end": 8}}, timeout=60)
        assert r.status_code == 200
        r = requests.post(f"{API}/export", json={**SMALL, "format": "png", "region": {"row_start": 0, "row_end": 5, "col_start": 0, "col_end": 3}}, timeout=60)
        assert r.status_code == 422 and "outside" in r.json()["detail"]["message"]

    def test_oversized_svg(self):
        d = requests.get(f"{API}/samples/large", timeout=60).json()
        t = time.time()
        r = requests.post(f"{API}/export", json={"ids": d["ids"], "sequences": d["sequences"], "format": "svg"}, timeout=120)
        print("oversize time", time.time() - t, r.text[:300])
        assert r.status_code == 422 and "region" in r.json()["detail"]["message"].lower()

    def test_invalid_settings(self):
        r = requests.post(f"{API}/export", json={**SMALL, "settings": {"font_family": "Comic Sans"}}, timeout=30)
        assert r.status_code == 422
        r = requests.post(f"{API}/export", json={**SMALL, "settings": {"background": "red"}}, timeout=30)
        assert r.status_code == 422
