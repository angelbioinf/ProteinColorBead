"""The frontend's Property Barcode legend label widths must equal the renderer's own font metrics."""
import json
import re
from pathlib import Path

import pytest
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure

from msa_core.render import BARCODE_LEGEND, barcode_legend_layout, render_alignment

METRICS = json.loads((Path(__file__).resolve().parents[2] / "frontend/src/lib/barcodeLegendMetrics.json").read_text())


def test_labels_match_backend_legend():
    assert METRICS["labels"] == [label for _, label in BARCODE_LEGEND]


@pytest.mark.parametrize("family", sorted(METRICS["widths_at_1pt"]))
def test_widths_match_matplotlib(family):
    fig = Figure(dpi=72)
    r = FigureCanvasAgg(fig).get_renderer()
    for label, w in zip(METRICS["labels"], METRICS["widths_at_1pt"][family]):
        t = fig.text(0, 0, label, fontsize=1000, family=family)
        assert t.get_window_extent(r).width / 1000 == pytest.approx(w, abs=1e-3)
        t.remove()


@pytest.mark.parametrize("family,size,cols,cell", [("DejaVu Sans", 14, 6, 0.5), ("Liberation Serif", 8, 3, 0.3), ("DejaVu Sans Mono", 10, 6, 0.5)])
def test_predicted_extent_matches_pdf_width(family, size, cols, cell):
    s = dict(show_property_track=True, include_barcode_legend=True, label_size=size, font_family=family,
             cell_inches=cell, show_labels=False, show_numbering=False)
    data = render_alignment(["a", "b"], ["ADKNQ-GPCMX"[:cols]] * 2, settings=s, fmt="pdf")
    data = data[0] if isinstance(data, tuple) else data
    width_in = float(re.search(rb"/MediaBox \[([^\]]*)\]", data).group(1).split()[2]) / 72 - 0.3
    per_row, _, col_w, _, _ = barcode_legend_layout((cols - 1) * 0.95 + 1.5, size)
    pred = max((i % per_row) * col_w + 0.85 + size * w / 36 for i, w in enumerate(METRICS["widths_at_1pt"][family])) * cell
    assert width_in == pytest.approx(pred, abs=0.005)
