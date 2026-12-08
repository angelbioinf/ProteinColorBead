"""Stockholm (.sto) and MSF (.msf) files are accepted by extension; the format is still detected from content."""
import os

import pytest
import requests

from msa_core.config import ALLOWED_EXTENSIONS
from msa_core.parsing import AlignmentError, parse_alignment_text

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
STOCKHOLM = "# STOCKHOLM 1.0\nseq1  MKHRDE-CAV\nseq2  MKHRDECAV-\n//\n"
MSF = ("!!AA_MULTIPLE_ALIGNMENT 1.0\n\n test.msf  MSF: 10  Type: P  Check: 0 ..\n\n"
       " Name: seq1  Len: 10  Check: 0  Weight: 1.00\n Name: seq2  Len: 10  Check: 0  Weight: 1.00\n\n//\n\n"
       "seq1  MKHRDE.CAV\nseq2  MKHRDECAV.\n")
FASTA = ">seq1\nMKHRDE-CAV\n>seq2\nMKHRDECAV-\n"


def upload(name, content):
    return requests.post(f"{BASE_URL}/api/alignment/parse", files={"file": (name, content.encode())}, timeout=30)


def test_allowed_extensions():
    assert ALLOWED_EXTENSIONS == {".fasta", ".fa", ".faa", ".pir", ".msa", ".aln", ".sto", ".msf"}
    assert requests.get(f"{BASE_URL}/api/limits", timeout=30).json()["allowed_extensions"] == sorted(ALLOWED_EXTENSIONS)


@pytest.mark.parametrize("name,content,fmt", [("a.sto", STOCKHOLM, "Stockholm"), ("a.msf", MSF, "MSF"), ("A.STO", STOCKHOLM, "Stockholm")])
def test_upload_by_extension(name, content, fmt):
    r = upload(name, content)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["format"] == fmt and d["ids"] == ["seq1", "seq2"]
    assert d["sequences"] == ["MKHRDE-CAV", "MKHRDECAV-"] and d["warnings"] == []


@pytest.mark.parametrize("name", ["a.sto", "a.msf"])
def test_format_is_detected_from_content_not_extension(name):
    d = parse_alignment_text(FASTA, name)
    assert d["format"] == "FASTA" and d["sequences"] == ["MKHRDE-CAV", "MKHRDECAV-"]


@pytest.mark.parametrize("name", ["a.stockholm", "a.txt", "a.sto.exe"])
def test_other_extensions_still_rejected(name):
    r = upload(name, STOCKHOLM)
    assert r.status_code == 422 and "Unsupported file extension" in r.json()["detail"]["message"]
    with pytest.raises(AlignmentError):
        parse_alignment_text(STOCKHOLM, name)


def test_existing_validation_applies_to_new_extensions():
    r = upload("a.sto", "# STOCKHOLM 1.0\nseq1  MKH1DE\nseq2  MKHRDE\n//\n")
    assert r.status_code == 422 and any("unsupported character" in e for e in r.json()["detail"]["errors"])
