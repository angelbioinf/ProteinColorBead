"""Terminal gap padding of unequal-length precomputed alignments."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from msa_core.parsing import AlignmentError, parse_alignment_text  # noqa: E402
from msa_core.render import render_alignment  # noqa: E402


def parse(text, mode="auto", name="x.fasta"):
    return parse_alignment_text(text, name, mode)


def test_equal_length_alignment_untouched():
    a = parse(">a\nAC-DE\n>b\nACKDE\n")
    assert a["sequences"] == ["AC-DE", "ACKDE"]
    assert a["padding"]["applied"] is False
    assert not any("terminal gaps" in w for w in a["warnings"])


def test_shorter_c_terminal_default_assumption():
    a = parse(">a\nMKVLAT\n>b\nMKVL\n>c\nMKV\n")
    assert a["sequences"] == ["MKVLAT", "MKVL--", "MKV---"]
    p = a["padding"]
    assert p["applied"] and p["mode"] == "c_terminal" and p["assumed"] is True and p["length"] == 6
    assert [(s["id"], s["n_terminal_gaps"], s["c_terminal_gaps"]) for s in p["sequences"]] == [("b", 0, 2), ("c", 0, 3)]
    assert any("by default" in w for w in a["warnings"])


def test_shorter_c_terminal_explicit_choice_not_flagged_as_assumed():
    a = parse(">a\nMKVLAT\n>b\nMKVL\n", "c_terminal")
    assert a["sequences"][1] == "MKVL--" and a["padding"]["assumed"] is False


def test_shorter_n_terminal_user_choice():
    a = parse(">a\nMKVLAT\n>b\nVLAT\n", "n_terminal")
    assert a["sequences"] == ["MKVLAT", "--VLAT"]
    assert a["padding"]["mode"] == "n_terminal" and a["padding"]["sequences"][0]["n_terminal_gaps"] == 2


def test_n_terminal_from_explicit_header_annotation():
    a = parse(">a\nMKVLAT\n>b nterm_gaps=2\nVLAT\n")
    assert a["sequences"][1] == "--VLAT"
    entry = a["padding"]["sequences"][0]
    assert entry["explicit"] is True and a["padding"]["assumed"] is False


def test_internal_gaps_preserved():
    a = parse(">a\nMK--LAT-Q\n>b\nM-V-L\n")
    assert a["sequences"] == ["MK--LAT-Q", "M-V-L----"]
    a = parse(">a\nMK--LAT-Q\n>b\nM-V-L\n", "n_terminal")
    assert a["sequences"][1] == "----M-V-L"


def test_mixed_terminal_padding():
    text = ">ref\nMKVLATQW\n>b nterm_gaps=2\nVLAT\n>c\nMKVLAT\n>d nterm_gaps=3\nLATQW\n"
    a = parse(text)
    assert a["sequences"] == ["MKVLATQW", "--VLAT--", "MKVLAT--", "---LATQW"]
    ent = {e["id"]: (e["n_terminal_gaps"], e["c_terminal_gaps"], e["explicit"]) for e in a["padding"]["sequences"]}
    assert ent == {"b": (2, 2, True), "c": (0, 2, False), "d": (3, 0, True)}
    assert a["padding"]["assumed"] is True


def test_explicit_nterm_exceeding_deficit_rejected():
    with pytest.raises(AlignmentError) as e:
        parse(">a\nMKVLAT\n>b nterm_gaps=5\nVLAT\n")
    assert "exceeds" in " ".join(e.value.errors)


def test_pir_padding():
    a = parse(">P1;a\ndesc\nMKVLAT*\n>P1;b\ndesc nterm_gaps=1\nKVL*\n", name="x.pir")
    assert a["sequences"] == ["MKVLAT", "-KVL--"]


def test_invalid_characters_still_rejected_with_unequal_lengths():
    with pytest.raises(AlignmentError):
        parse(">a\nMKV1AT\n>b\nMKV\n")


def test_invalid_padding_mode():
    with pytest.raises(AlignmentError):
        parse(">a\nMK\n>b\nM\n", "middle")


def test_nterm_tag_on_full_length_sequence_warns():
    a = parse(">a nterm_gaps=2\nMKVLAT\n>b\nMKVL\n")
    assert a["sequences"] == ["MKVLAT", "MKVL--"]
    assert any("ignored" in w for w in a["warnings"])
    b = parse(">a nterm_gaps=1\nMKV\n>b\nMKV\n")
    assert any("ignored" in w for w in b["warnings"])


def test_clustal_unequal_lengths_clear_message():
    text = "CLUSTAL W\n\na   MKVLAT\nb   MKV\n\n"
    with pytest.raises(AlignmentError) as e:
        parse(text, name="x.aln")
    assert "FASTA and PIR" in " ".join(e.value.errors)


def test_padded_alignment_exports():
    a = parse(">a\nMKVLAT\n>b\nVLA\n")
    for fmt in ("png", "svg", "pdf"):
        assert len(render_alignment(a["ids"], a["sequences"], 0, {}, fmt, 100)) > 1000
