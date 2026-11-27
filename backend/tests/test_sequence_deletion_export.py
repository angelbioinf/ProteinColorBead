"""Exports of an alignment after sequence deletion: only the remaining rows, full length and numbering, gap-only columns kept."""
import re

import pytest

from msa_core.composition import column_counts
from msa_core.render import render_alignment

ORIGINAL_IDS = ["s1", "s2", "s3", "s4", "s5"]
ORIGINAL = ["AD-NK-", "AE-QR-", "VD-SH-", "LK-TC-", "GP-QM-"]
KEEP = [1, 3, 4]  # s1 and s3 deleted in the editor
IDS = [ORIGINAL_IDS[i] for i in KEEP]
SEQS = [ORIGINAL[i] for i in KEEP]
SETTINGS = {"show_property_track": True, "include_barcode_legend": True, "show_numbering": True}


def test_svg_contains_only_remaining_rows_and_full_numbering():
    svg = render_alignment(IDS, SEQS, settings=SETTINGS, fmt="svg")
    svg = (svg[0] if isinstance(svg, tuple) else svg).decode()
    for i in IDS:
        assert f">{i}<" in svg
    for i in ("s1", "s3"):
        assert f">{i}<" not in svg
    full = render_alignment(ORIGINAL_IDS, ORIGINAL, settings=SETTINGS, fmt="svg")
    full = (full[0] if isinstance(full, tuple) else full).decode()
    width = lambda t: re.search(r'<svg[^>]* width="([\d.]+)pt"', t).group(1)
    assert width(svg) == width(full)  # same columns, so the figure keeps the full alignment width


@pytest.mark.parametrize("fmt", ["png", "svg", "pdf"])
@pytest.mark.parametrize("layout", ["continuous", "wrapped"])
def test_formats_render(fmt, layout):
    out = render_alignment(IDS, SEQS, settings={**SETTINGS, "layout": layout, "block_columns": 4}, fmt=fmt)
    assert len(out[0] if isinstance(out, tuple) else out) > 500


def test_barcode_counts_use_remaining_rows():
    counts = column_counts(SEQS)
    assert len(counts) == 6 and all(sum(col) == len(SEQS) for col in counts)
    assert counts[2][6] == counts[5][6] == len(SEQS)  # gap-only columns are kept and counted as gaps
