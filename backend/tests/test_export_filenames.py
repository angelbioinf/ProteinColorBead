"""Download names of exported figures: API Content-Disposition and the frontend naming rule."""
import os
from pathlib import Path

import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "src"
IDS, SEQS = ["a", "b"], ["MKHRDE-CAV", "MKHRDECAV-"]
LAYOUTS = {"continuous": {}, "wrapped": {"layout": "wrapped", "block_columns": 5}}


def export(fmt, settings, **extra):
    return requests.post(f"{BASE_URL}/api/export", json={"ids": IDS, "sequences": SEQS, "format": fmt, "settings": settings, **extra}, timeout=120)


@pytest.mark.parametrize("layout", LAYOUTS)
@pytest.mark.parametrize("fmt,dpi,name", [("png", 300, "ProteinColorBead_300dpi.png"), ("png", 72, "ProteinColorBead_72dpi.png"),
                                          ("svg", 300, "ProteinColorBead.svg"), ("pdf", 300, "ProteinColorBead.pdf")])
def test_api_content_disposition(layout, fmt, dpi, name):
    r = export(fmt, LAYOUTS[layout], dpi=dpi)
    assert r.status_code == 200, r.text
    assert r.headers["content-disposition"] == f'attachment; filename="{name}"'


def test_api_region_export_uses_the_same_name():
    r = export("pdf", {}, region={"row_start": 0, "row_end": 1, "col_start": 2, "col_end": 6})
    assert r.status_code == 200 and r.headers["content-disposition"] == 'attachment; filename="ProteinColorBead.pdf"'


def test_frontend_uses_the_colorbead_naming_rule():
    rule = (FRONTEND / "lib" / "exportFilename.js").read_text(encoding="utf-8")
    panel = (FRONTEND / "components" / "msa" / "ExportPanel.jsx").read_text(encoding="utf-8")
    assert "_ColorBead" in rule and "figureFilename(" in panel
    assert "venn" not in rule.lower() and "_venn" not in panel


def test_no_legacy_export_name_in_the_backend():
    server = (Path(__file__).resolve().parents[1] / "server.py").read_text(encoding="utf-8")
    assert "venn_msa" not in server
