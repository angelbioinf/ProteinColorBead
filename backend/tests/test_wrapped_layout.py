"""Wrapped alignment layout: block splitting, symbol fidelity vs continuous layout, PNG/SVG/PDF exports, API."""
import io
import os
import re
from pathlib import Path

import pytest
import requests
from PIL import Image

from msa_core import render
from msa_core.render import PDF_MAX_PAGE_IN, RenderError, render_alignment, wrap_blocks, wrapped_geometry

EXAMPLES = Path(__file__).resolve().parents[2] / "examples"
WRAP = {"layout": "wrapped", "block_columns": 60}
ORIG_SYMBOLS, ORIG_LETTERS = render._draw_symbols, render._draw_letters


def read_fasta(path):
    ids, seqs = [], []
    for line in path.read_text().splitlines():
        if line.startswith(">"):
            ids.append(line[1:].split()[0])
            seqs.append("")
        elif line.strip():
            seqs[-1] += line.strip()
    return ids, seqs


@pytest.fixture(scope="module")
def globin():
    return read_fasta(EXAMPLES / "PF00042_globin_seed.fasta")


def capture(monkeypatch, ids, seqs, settings, fmt="svg", col_offset=0):
    """Record every symbol position, symbol scale, line-width factor and neutral set passed to the shared renderer."""
    calls = {"symbols": [], "letters": [], "texts": []}
    orig_s, orig_l = ORIG_SYMBOLS, ORIG_LETTERS

    def sym(ax, groups, scale, k, neutral=frozenset(), cmap=None):
        calls["symbols"].append(({c: list(v) for c, v in groups.items()}, scale, k, neutral))
        return orig_s(ax, groups, scale, k, neutral, cmap)

    def let(ax, groups, font_units, family, neutral=frozenset(), cmap=None):
        calls["letters"].append((font_units, family, neutral))
        return orig_l(ax, groups, font_units, family, neutral, cmap)

    monkeypatch.setattr(render, "_draw_symbols", sym)
    monkeypatch.setattr(render, "_draw_letters", let)
    out = render_alignment(ids, seqs, col_offset, settings, fmt, 72)
    return out, calls


# ---- block splitting -------------------------------------------------------------------------------------------
def test_exact_multiple():
    assert wrap_blocks(240, 60) == [(0, 60), (60, 120), (120, 180), (180, 240)]


def test_shorter_final_block():
    assert wrap_blocks(109, 40) == [(0, 40), (40, 80), (80, 109)]
    assert wrap_blocks(5, 60) == [(0, 5)]


@pytest.mark.parametrize("length,width", [(1, 5), (59, 60), (60, 60), (61, 60), (1000, 7), (156, 60)])
def test_blocks_cover_every_column_once_in_order(length, width):
    cols = [c for a, e in wrap_blocks(length, width) for c in range(a, e)]
    assert cols == list(range(length))
    assert all(e - a == width for a, e in wrap_blocks(length, width)[:-1])


# ---- continuous layout unchanged -------------------------------------------------------------------------------
@pytest.mark.parametrize("fmt", ["png", "svg"])
def test_continuous_output_ignores_block_settings(monkeypatch, globin, fmt):
    ids, seqs = globin
    strip = lambda b: re.sub(rb"<dc:date>.*?</dc:date>", b"", b)  # noqa: E731
    monkeypatch.setitem(render.matplotlib.rcParams, "svg.hashsalt", "pcb")  # deterministic clip-path ids
    base = strip(render_alignment(ids, seqs, 0, {}, fmt, 72))
    assert strip(render_alignment(ids, seqs, 0, {"layout": "continuous", "block_columns": 17}, fmt, 72)) == base


# ---- scientific fidelity ---------------------------------------------------------------------------------------
def test_every_residue_and_gap_drawn_once_with_identical_symbol_parameters(monkeypatch, globin):
    ids, seqs = globin
    _, cont = capture(monkeypatch, ids, seqs, {})
    _, wrap = capture(monkeypatch, ids, seqs, WRAP)
    (cg, cs, ck, cn), (wg, ws, wk, wn) = cont["symbols"][0], wrap["symbols"][0]
    assert (cs, ck, cn) == (ws, wk, wn), "same symbol scale, stroke scale and colour visibility"
    assert cont["letters"] == wrap["letters"], "same letter size, font and colours"
    assert {c: len(v) for c, v in cg.items()} == {c: len(v) for c, v in wg.items()}


def test_wrapped_positions_map_to_original_columns(monkeypatch, globin):
    ids, seqs = globin
    _, calls = capture(monkeypatch, ids, seqs, WRAP)
    groups = calls["symbols"][0][0]
    hs = render.DEFAULT_SETTINGS["h_spacing"]
    g = wrapped_geometry(len(seqs), len(seqs[0]), render._resolve(WRAP))
    blocks = wrap_blocks(len(seqs[0]), 60)
    hu = len(blocks) * g["block_h"] + (len(blocks) - 1) * render.WRAP_GAP
    seen = {}
    for ch, pts in groups.items():
        for x, y in pts:
            j = round(x / hs)
            b = int((hu - y) // (g["block_h"] + render.WRAP_GAP))
            top = hu - b * (g["block_h"] + render.WRAP_GAP)
            i = round((top - g["header"] - g["ruler"] - g["pad"] - y) / render.DEFAULT_SETTINGS["v_spacing"])
            seen[(i, blocks[b][0] + j)] = ch
    assert len(seen) == len(seqs) * len(seqs[0])
    assert all(seqs[i][c] == ch for (i, c), ch in seen.items())


def test_hidden_colours_preserved(monkeypatch, globin):
    ids, seqs = globin
    hidden = ["negative", "polar"]
    _, cont = capture(monkeypatch, ids, seqs, {"hidden_colors": hidden})
    _, wrap = capture(monkeypatch, ids, seqs, {**WRAP, "hidden_colors": hidden})
    assert cont["symbols"][0][3] == wrap["symbols"][0][3] and cont["symbols"][0][3]


# ---- exports ---------------------------------------------------------------------------------------------------
def svg_texts(svg):
    return re.findall(r"<text[^>]*>([^<]*)</text>", svg.decode())


def test_svg_headers_and_repeated_identifiers(globin):
    ids, seqs = globin  # 73 x 141 -> 3 blocks
    svg = render_alignment(ids, seqs, 0, WRAP, "svg", 72)
    texts = svg_texts(svg)
    assert [t for t in texts if t.startswith("Columns")] == ["Columns 1–60", "Columns 61–120", "Columns 121–141"]
    assert all(texts.count(i) == 3 for i in ids[:5])
    assert b"<image" not in svg, "symbols remain vector paths"


def test_headers_follow_region_offset_and_numbering_start(globin):
    ids, seqs = globin
    sub = [s[30:130] for s in seqs[:10]]
    svg = render_alignment(ids[:10], sub, 30, {**WRAP, "block_columns": 40}, "svg", 72)
    assert [t for t in svg_texts(svg) if t.startswith("Columns")] == ["Columns 31–70", "Columns 71–110", "Columns 111–130"]
    svg = render_alignment(ids[:3], [s[:50] for s in seqs[:3]], 0, {**WRAP, "block_columns": 25, "numbering_start": 101}, "svg", 72)
    assert [t for t in svg_texts(svg) if t.startswith("Columns")] == ["Columns 101–125", "Columns 126–150"]


def test_png_dimensions_follow_wrapped_layout(globin):
    ids, seqs = globin
    cont = Image.open(io.BytesIO(render_alignment(ids, seqs, 0, {}, "png", 50)))
    wrap = Image.open(io.BytesIO(render_alignment(ids, seqs, 0, WRAP, "png", 50)))
    assert wrap.width < cont.width * 0.6 and wrap.height > cont.height * 2.5


def test_png_pixel_limit_reports_clear_error():
    seqs = ["ACDEFGHIKL" * 30] * 400
    with pytest.raises(RenderError, match="wrapped PNG"):
        render_alignment([f"s{i}" for i in range(400)], seqs, 0, {**WRAP, "block_columns": 30}, "png", 600)


def pdf_pages(pdf):
    """(width_in, height_in) of every page, read from the uncompressed page dictionaries."""
    boxes = re.findall(rb"/Type /Page\b.*?/MediaBox \[ *([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) *\]", pdf, re.S)
    return [((float(x1) - float(x0)) / 72, (float(y1) - float(y0)) / 72) for x0, y0, x1, y1 in boxes]


def page_blocks(monkeypatch, ids, seqs, settings):
    pages = []
    orig = render._wrapped_figure

    def spy(ids_, seqs_, blocks, *a):
        pages.append(list(blocks))
        return orig(ids_, seqs_, blocks, *a)

    monkeypatch.setattr(render, "_wrapped_figure", spy)
    return render_alignment(ids, seqs, 0, settings, "pdf", 72), pages


def test_pdf_single_page_when_it_fits(monkeypatch, globin):
    ids, seqs = globin
    pdf, pages = page_blocks(monkeypatch, ids, seqs, WRAP)
    assert len(pdf_pages(pdf)) == 1 and pages == [wrap_blocks(141, 60)]


def test_pdf_paginates_whole_blocks_when_too_tall(monkeypatch):
    n, length = 60, 1200  # 20 blocks of ~31 in -> beyond one 200 in page
    ids = [f"seq{i}" for i in range(n)]
    seqs = [("ACDEFGHIKLMNPQRSTVWY-" * 60)[:length]] * n
    pdf, pages = page_blocks(monkeypatch, ids, seqs, WRAP)
    sizes = pdf_pages(pdf)
    assert len(sizes) == len(pages) > 1
    assert all(h <= PDF_MAX_PAGE_IN for _, h in sizes)
    assert [b for p in pages for b in p] == wrap_blocks(length, 60), "every block exactly once, in order, never split"
    assert len({round(w, 1) for w, _ in sizes}) == 1, "consistent block width on every page"


def test_pdf_block_taller_than_page_is_rejected():
    n = 450
    with pytest.raises(RenderError, match="single wrapped block"):
        render_alignment([f"s{i}" for i in range(n)], ["ACDEFGHIKL" * 10] * n, 0, {**WRAP, "block_columns": 100}, "pdf", 72)


def test_performance_long_alignment():
    import time
    n, length = 100, 1900
    seqs = [("ACDEFGHIKLMNPQRSTVWY--" * 90)[:length]] * n
    t = time.time()
    render_alignment([f"s{i}" for i in range(n)], seqs, 0, WRAP, "pdf", 72)
    assert time.time() - t < 60


# ---- API -------------------------------------------------------------------------------------------------------
BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"


@pytest.mark.parametrize("fmt,magic", [("png", b"\x89PNG"), ("svg", b"<?xml"), ("pdf", b"%PDF")])
def test_api_wrapped_export(globin, fmt, magic):
    ids, seqs = globin
    r = requests.post(f"{BASE}/export", json={"ids": ids, "sequences": seqs, "format": fmt, "dpi": 72, "settings": WRAP}, timeout=120)
    assert r.status_code == 200, r.text
    assert r.content.startswith(magic)


def test_api_wrapped_region_and_edited_order(globin):
    ids, seqs = globin
    order = [3, 0, 2, 1]
    r = requests.post(f"{BASE}/export", json={
        "ids": [ids[i] for i in order], "sequences": [seqs[i] for i in order], "format": "svg",
        "region": {"row_start": 0, "row_end": 3, "col_start": 59, "col_end": 140}, "settings": {**WRAP, "block_columns": 50}}, timeout=120)
    assert r.status_code == 200, r.text
    texts = svg_texts(r.content)
    assert [t for t in texts if t.startswith("Columns")] == ["Columns 60–109", "Columns 110–141"]
    labels = [t for t in texts if t in ids]
    assert labels == [ids[i] for i in order] * 2


@pytest.mark.parametrize("bad", [{"layout": "wrapped", "block_columns": 4}, {"layout": "wrapped", "block_columns": 1001}, {"layout": "grid"}])
def test_api_rejects_invalid_layout_settings(globin, bad):
    ids, seqs = globin
    r = requests.post(f"{BASE}/export", json={"ids": ids[:2], "sequences": seqs[:2], "format": "svg", "settings": bad}, timeout=60)
    assert r.status_code == 422
