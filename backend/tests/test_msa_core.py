import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from msa_core.parsing import AlignmentError, parse_alignment_text  # noqa: E402
from msa_core.render import render_alignment  # noqa: E402
from msa_core.symbols import RESIDUES  # noqa: E402

FASTA = ">s1\nACDEFGHIKL-MNPQRSTVWY\n>s2\nACDEFGHIKLMMNPQRSTVW-\n"
PIR = ">P1;s1\ndesc one\nACDEFGHIK-*\n>P1;s2\ndesc two\nACDEFGHIKL*\n"


def test_twenty_residues_defined():
    assert set(RESIDUES) == set("ACDEFGHIKLMNPQRSTVWY")


def test_histidine_is_blue_hexagon():
    h = RESIDUES["H"]
    assert h["script_category"] == "positive"
    assert len(h["parts"]) == 1 and h["parts"][0]["type"] == "poly"
    assert len(h["parts"][0]["points"]) == 6
    assert h["parts"][0]["fill"] == "#0000FF"


def test_hexagons_share_geometry():
    def outline(aa):
        pts = [tuple(p) for part in RESIDUES[aa]["parts"] for p in part["points"]]
        return sorted(set((round(x, 9), round(y, 9)) for x, y in pts))
    assert outline("H") == outline("F") == outline("Y") == outline("W")


def test_diamonds_symmetric_and_shared():
    g, p = RESIDUES["G"]["parts"], RESIDUES["P"]["parts"]
    assert g == p and len(g) == 1
    (top, right, bottom, left) = g[0]["points"]
    assert abs(top[1] - right[0]) < 1e-12 and top[1] == -bottom[1] and right[0] == -left[0]
    assert g[0]["fill"] == "#000000" and g[0]["edge"] is None


def test_split_circles_parallel_to_hexagon():
    import math
    red_hex = RESIDUES["Y"]["parts"][0]["points"]
    (x0, y0), (x3, y3) = red_hex[0], red_hex[3]
    hex_angle = math.degrees(math.atan2(y0 - y3, x0 - x3)) % 180
    assert abs(x0 + x3) < 1e-12 and abs(y0 + y3) < 1e-12  # hexagon split passes through the centre
    for aa in "NQST":
        red, blue = RESIDUES[aa]["parts"]
        assert abs(red["a1"] % 180 - hex_angle) < 1e-9 and abs(red["a2"] - red["a1"] - 180) < 1e-9
        assert abs(blue["a1"] - red["a2"]) < 1e-9 and abs(blue["a2"] - blue["a1"] - 180) < 1e-9
        assert red["fill"] == "#FF0000" and blue["fill"] == "#0000FF"
        assert red["a1"] < 135 < red["a2"]  # red contains the upper-left direction
    assert abs(RESIDUES["Q"]["parts"][0]["r"] - 0.475) < 1e-12 and abs(RESIDUES["N"]["parts"][0]["r"] - 0.325) < 1e-12


def test_split_symbols():
    for aa in "NQST":
        assert [p["type"] for p in RESIDUES[aa]["parts"]] == ["wedge", "wedge"]
    for aa in "WY":
        assert [p["fill"] for p in RESIDUES[aa]["parts"]] == ["#FF0000", "#0000FF"]


def test_parse_fasta_and_pir():
    a = parse_alignment_text(FASTA, "x.fasta")
    assert a["num_sequences"] == 2 and a["length"] == 21
    b = parse_alignment_text(PIR, "x.pir")
    assert b["format"] == "PIR" and b["length"] == 10


def test_unequal_lengths_padded_by_default():
    a = parse_alignment_text(">a\nACDE\n>b\nACD\n", "x.fa")
    assert a["sequences"] == ["ACDE", "ACD-"] and a["padding"]["assumed"] is True


def test_export_still_requires_equal_lengths():
    from msa_core.parsing import validate_sequences
    with pytest.raises(AlignmentError) as e:
        validate_sequences(["a", "b"], ["ACDE", "ACD"])
    assert "inconsistent" in " ".join(e.value.errors)


def test_invalid_character_rejected():
    with pytest.raises(AlignmentError):
        parse_alignment_text(">a\nAC1E\n>b\nACDE\n", "x.fa")


def test_bad_extension_rejected():
    with pytest.raises(AlignmentError):
        parse_alignment_text(FASTA, "x.docx")


def test_numbering_start_offsets_labels():
    a = parse_alignment_text(FASTA, "x.fasta")
    svg = render_alignment(a["ids"], a["sequences"], 0, {"numbering_start": 100, "numbering_interval": 10}, "svg", 100).decode()
    assert ">100<" in svg and ">110<" in svg and ">120<" in svg
    svg = render_alignment(a["ids"], [s[5:] for s in a["sequences"]], 5, {"numbering_start": -3, "numbering_interval": 5}, "svg", 100).decode()
    assert ">2<" in svg and ">5<" in svg  # region starting at column 6 -> label -3 + 5 = 2


def test_default_letter_size_14():
    from msa_core.render import DEFAULT_SETTINGS
    assert DEFAULT_SETTINGS["font_size"] == 14.0 and DEFAULT_SETTINGS["numbering_start"] == 1


@pytest.mark.parametrize("fmt", ["png", "svg", "pdf"])
def test_render_formats(fmt):
    a = parse_alignment_text(FASTA, "x.fasta")
    out = render_alignment(a["ids"], a["sequences"], 0, {}, fmt, 150)
    assert len(out) > 1000
