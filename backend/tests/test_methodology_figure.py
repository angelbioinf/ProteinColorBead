"""The Methodology page shows the supplied watermarked figure, unmodified, with its true proportions."""
import hashlib
import re
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FIGURE = ROOT / "frontend" / "public" / "images" / "venn_physchem_encoding_scheme_v4_wm.webp"
SUPPLIED_SHA256 = "b51a977001fee2c40a648f04a933c9019ca311216928651a5ccdb2710517fdee"


def test_figure_is_the_supplied_file():
    assert hashlib.sha256(FIGURE.read_bytes()).hexdigest() == SUPPLIED_SHA256


def test_methodology_page_uses_figure_with_native_aspect_ratio():
    page = (ROOT / "frontend" / "src" / "pages" / "Methodology.jsx").read_text()
    m = re.search(r'src=\{asset\("/images/venn_physchem_encoding_scheme_v4_wm\.webp"\)\}.*?width=\{(\d+)\} height=\{(\d+)\} className="h-auto w-full max-w-\[703px\]"', page, re.S)
    assert m, "figure keeps the existing 703 px display width with automatic height"
    assert (int(m[1]), int(m[2])) == Image.open(FIGURE).size
