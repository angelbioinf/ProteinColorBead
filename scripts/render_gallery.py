#!/usr/bin/env python3
"""Render the README example gallery from examples/*.fasta with the ProteinColorBead export renderer.

Usage (from the repository root, with the backend requirements installed):
    python scripts/render_gallery.py
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from msa_core.parsing import parse_alignment_file  # noqa: E402
from msa_core.render import render_alignment  # noqa: E402

ROWS = 12
DPI = 100
EXAMPLES = ["PF00034_cytochrome_c_seed", "PF00042_globin_seed", "PF00046_homeodomain_seed"]
OUT = ROOT / "docs" / "gallery"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name in EXAMPLES:
        src = ROOT / "examples" / f"{name}.fasta"
        aln = parse_alignment_file(str(src), src.name, "auto")
        png = render_alignment(aln["ids"][:ROWS], aln["sequences"][:ROWS], 0, {}, "png", DPI)
        (OUT / f"{name}.png").write_bytes(png)
        print(f"{name}: {min(ROWS, aln['num_sequences'])} of {aln['num_sequences']} sequences x {aln['length']} positions")


if __name__ == "__main__":
    main()
