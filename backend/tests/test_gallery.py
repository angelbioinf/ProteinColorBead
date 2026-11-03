import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
NAMES = ["PF00034_cytochrome_c_seed", "PF00042_globin_seed", "PF00046_homeodomain_seed"]


@pytest.fixture(scope="module")
def rendered(tmp_path_factory):
    out = tmp_path_factory.mktemp("gallery")
    code = (
        "import sys, pathlib; sys.path.insert(0, sys.argv[1] + '/scripts'); import render_gallery as g; "
        "g.OUT = pathlib.Path(sys.argv[2]); g.main()"
    )
    subprocess.run([sys.executable, "-c", code, str(ROOT), str(out)], check=True, capture_output=True)
    return out


@pytest.mark.parametrize("name", NAMES)
def test_gallery_figure_reproducible(rendered, name):
    committed = ROOT / "docs" / "gallery" / f"{name}.png"
    assert committed.exists()
    assert (rendered / f"{name}.png").read_bytes() == committed.read_bytes(), (
        f"{name}.png differs from a fresh render: the renderer output changed, or run scripts/render_gallery.py"
    )
