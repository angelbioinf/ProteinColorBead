"""The website's full-license page serves an exact copy of the repository LICENSE file."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_public_license_is_identical_to_repository_license():
    assert (ROOT / "frontend" / "public" / "LICENSE.txt").read_bytes() == (ROOT / "LICENSE").read_bytes()


def test_license_attribution_unchanged():
    text = (ROOT / "LICENSE").read_text(encoding="utf-8")
    assert text.startswith("MIT License\n\nCopyright (c) 2026 Angel Gonzalez Wong\nDeveloped at the Universitat Autònoma de Barcelona (UAB)\n")
