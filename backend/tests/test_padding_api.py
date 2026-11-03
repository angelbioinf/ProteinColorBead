# Remote API tests for terminal-gap padding (iteration 3)
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
UNEQ = ">a\nMKVLATQW\n>b nterm_gaps=2\nVLAT\n>c\nMKVLAT\n"


def upload(content, name="u.fasta", padding=None):
    params = {"padding": padding} if padding else None
    return requests.post(f"{API}/alignment/parse", params=params,
                         files={"file": (name, content.encode(), "text/plain")}, timeout=30)


# parse upload: equal / auto / modes
class TestParsePadding:
    def test_equal_not_applied(self):
        r = upload(">a\nMKHR\n>b\nMK-R\n")
        assert r.status_code == 200
        assert r.json()["padding"]["applied"] is False

    def test_auto_default(self):
        r = upload(UNEQ)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["sequences"] == ["MKVLATQW", "--VLAT--", "MKVLAT--"]
        p = d["padding"]
        assert p["applied"] and p["mode"] == "c_terminal" and p["assumed"] is True and p["length"] == 8
        e = {x["id"]: x for x in p["sequences"]}
        assert e["b"] == {"id": "b", "original_length": 4, "n_terminal_gaps": 2, "c_terminal_gaps": 2, "explicit": True}
        assert e["c"]["n_terminal_gaps"] == 0 and e["c"]["c_terminal_gaps"] == 2 and e["c"]["explicit"] is False
        w = " ".join(d["warnings"])
        assert "terminal gaps" in w and "by default" in w

    def test_n_terminal(self):
        d = upload(UNEQ, padding="n_terminal").json()
        assert d["sequences"] == ["MKVLATQW", "--VLAT--", "--MKVLAT"]
        assert d["padding"]["mode"] == "n_terminal" and d["padding"]["assumed"] is False

    def test_c_terminal_not_assumed(self):
        d = upload(UNEQ, padding="c_terminal").json()
        assert d["sequences"][2] == "MKVLAT--" and d["padding"]["assumed"] is False

    def test_internal_gaps_preserved(self):
        d = upload(">a\nMK-VLATQW\n>b\nM-KV-L\n").json()
        assert d["sequences"] == ["MK-VLATQW", "M-KV-L---"]

    def test_pir_padded(self):
        pir = ">P1;s1\nprot\nMKHRDECAV*\n>P1;s2\nprot\nMKHRD*\n"
        r = upload(pir, "a.pir")
        assert r.status_code == 200, r.text
        assert r.json()["sequences"][1] == "MKHRD----"

    def test_nterm_exceeds_422(self):
        r = upload(">a\nMKVLATQW\n>b nterm_gaps=9\nVLAT\n")
        assert r.status_code == 422
        assert any("nterm_gaps" in e for e in r.json()["detail"]["errors"])

    def test_invalid_chars_422(self):
        r = upload(">a\nMK12QW\n>b\nMKV\n")
        assert r.status_code == 422

    def test_invalid_padding_422(self):
        r = upload(UNEQ, padding="middle")
        assert r.status_code == 422, r.text
        body = r.json()
        det = body.get("detail", body)
        assert "message" in det and "errors" in det, body


# parse-text with padding field
class TestParseText:
    def test_text_n_terminal(self):
        r = requests.post(f"{API}/alignment/parse-text", json={"text": UNEQ, "filename": "x.fasta", "padding": "n_terminal"}, timeout=30)
        assert r.status_code == 200, r.text
        assert r.json()["sequences"][2] == "--MKVLAT"

    def test_text_default(self):
        r = requests.post(f"{API}/alignment/parse-text", json={"text": UNEQ, "filename": "x.fasta"}, timeout=30)
        assert r.json()["padding"]["assumed"] is True

    def test_text_invalid_padding(self):
        r = requests.post(f"{API}/alignment/parse-text", json={"text": UNEQ, "filename": "x.fasta", "padding": "zzz"}, timeout=30)
        assert r.status_code == 422


# export: rejects raw unequal, accepts padded
class TestExportPadding:
    def test_reject_unequal(self):
        r = requests.post(f"{API}/export", json={"ids": ["a", "b"], "sequences": ["MKVL", "MK"], "format": "png", "dpi": 100}, timeout=60)
        assert r.status_code == 422
        assert "inconsistent" in str(r.json()).lower()

    @pytest.mark.parametrize("fmt,magic", [("png", b"\x89PNG"), ("svg", b"<"), ("pdf", b"%PDF")])
    def test_export_padded(self, fmt, magic):
        d = upload(UNEQ).json()
        r = requests.post(f"{API}/export", json={"ids": d["ids"], "sequences": d["sequences"], "format": fmt, "dpi": 150}, timeout=60)
        assert r.status_code == 200, r.text
        assert magic in r.content[:300]
