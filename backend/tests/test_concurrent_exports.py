"""Exports run concurrently in the API thread pool; matplotlib rcParams must not leak between them."""
import re
from concurrent.futures import ThreadPoolExecutor

from msa_core.render import render_alignment

IDS = ["alpha", "beta", "gamma"]
SEQS = ["ACDEFGHIKL" * 6, "-CDE--HIK-" * 6, "MNPQRSTVWY" * 6]
JOBS = [({"numbering_start": -5}, "svg"), ({"layout": "wrapped", "block_columns": 20, "show_property_track": True}, "svg"),
        ({"show_property_track": True}, "pdf"), ({}, "png")] * 4


def strip(b):
    return re.sub(rb"<dc:date>.*?</dc:date>|/CreationDate \(.*?\)|id=\"[^\"]+\"|#[a-z0-9]{8,}\b", b"", b)


def test_concurrent_exports_match_sequential_output():
    sequential = [strip(render_alignment(IDS, SEQS, 0, st, fmt, 72)) for st, fmt in JOBS]
    with ThreadPoolExecutor(max_workers=4) as pool:
        parallel = list(pool.map(lambda job: strip(render_alignment(IDS, SEQS, 0, job[0], job[1], 72)), JOBS))
    assert parallel == sequential
    svg = parallel[0].decode()
    assert ">alpha</text>" in svg and (">-5</text>" in svg or ">\u22125</text>" in svg), "SVG text stays editable text"
