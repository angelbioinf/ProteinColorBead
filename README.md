# ProteinColorBead

ProteinColorBead is a web application for the visualization of **pre-aligned** protein multiple sequence alignments (MSA). Each amino acid is drawn as a symbol whose **shape, size and colour** encode overlapping physicochemical properties (hydrophobic, aromatic, sulfur-containing, negatively or positively ionizable, polar uncharged, special backbone residues), in the manner of overlapping regions of a Venn diagram. 

The same symbol specification drives both the interactive browser viewer and the Matplotlib publication export, so the figure you download has the same geometry as what you see on screen.

> **Status:** pre-publication. Citation details will be added when the associated article is published (see [How to Cite](#how-to-cite)).

## Features

- **Input formats:** FASTA, PIR, Clustal, Stockholm and MSF (file extensions `.fasta`, `.fa`, `.faa`, `.pir`, `.msa`, `.aln`), by file upload or by pasting text. Up to 30 MB per file (configurable).
- **Validation and terminal gap padding:** sequences of unequal length in FASTA/PIR are completed with terminal gaps (C-terminal by default, N-terminal optional). Internal gaps are never inserted.
- **Interactive viewer:** canvas-based, viewport-rendered viewer for large alignments, with zoom, scrolling, residue tooltips and rectangular region selection.
- **Physicochemical symbol representation:** each amino acid is represented by a symbol whose shape, size and colour encode physicochemical properties according to the ProteinColorBead classification. The same scientific symbol specifications are used for on-screen visualization and publication-quality exports.
- **Customization:** symbol size, horizontal and vertical spacing, sequence connector line (gray, black or none), font family, residue letter size, sequence label size, sequence identifiers, position numbering (interval and start value), background colour, transparent export background, cell size and figure width/height. Display long alignments as vertically stacked blocks of consecutive alignment columns, with a configurable number of columns per block (60 by default). Each block retains its original alignment-column numbering. 
- **Property Colour Visibility:** the colours of four property categories (negatively ionizable, positively ionizable, sulfur-containing and polar uncharged) can be switched off individually. Switched-off residues retain their shape and size and are displayed in white with a black outline and residue letter. This visual setting does not alter the underlying Property Barcode composition statistics.
- **Physicochemical Property Barcode:** optionally display a compact, colour-coded composition barcode beneath each alignment column. Each barcode represents the relative frequencies of ProteinColorBead symbol categories, including gaps (grey) and non-standard residues (separately distinguished). Polar uncharged residues contribute equally to red and blue graphical segments without double-counting. The barcode updates automatically when the alignment is edited, supports Continuous and Wrapped layouts, and can be included in PNG, SVG and PDF exports. Enable it using Show Property Barcode.
- **Alignment editor (Edit alignment mode):** manually refine an existing alignment by dragging individual residues horizontally through available gaps, move rectangular blocks of residues (Shift+drag to select, one or several rows) while preserving their internal gap structure. Residues never cross other residues, no columns are inserted, and every operation is validated, undoable and reversible (Restore original). Multiple rows can be selected using Ctrl/Cmd-click or Shift-click. Editing operations support Undo, Redo and Restore Original Alignment. The edited alignment is reflected in the viewer and exported figures and can be downloaded as aligned FASTA. No automatic sequence realignment is performed.
- **Publication-quality exports:** export the complete alignment or a selected region as PNG (50–1200 DPI), SVG (editable text) or PDF (embedded TrueType fonts). Exports reflect the current edited alignment, selected layout and optional Property Barcode.
- **Documentation pages:** methodology and symbol legend, visualizer documentation, About, Privacy and MIT License pages.
- **Self-hosting:** deployment options include institutional Linux servers and Docker-based installations. No database or user accounts are required; the backend is stateless.

## Architecture

```
backend/                 Python 3.11, FastAPI
  server.py              REST API (/api/*): parsing, export, symbol specification, limits, samples
  msa_core/
    symbols.py           amino acid symbol geometry, colours, sizes (single source of truth)
    parsing.py           Biopython parsing, format detection, validation, terminal gap padding
    render.py            Matplotlib renderer (PNG/SVG/PDF)
    samples.py           synthetic demonstration alignments
    config.py            limits read from environment variables
  tests/                 pytest suite
frontend/                React 19 (Create React App + CRACO), Tailwind CSS
  src/lib/renderer.js    canvas renderer of the /api/symbols specification
  src/components/msa/    viewer, Customize panel, export panel, legend
  src/pages/             Home, MSA Visualizer, Methodology & Legend, Documentation, About, Privacy
  src/config/about.js    editable About page content
deploy/                  Nginx and systemd configuration examples
docs/DEPLOYMENT.md       installation, server deployment and self-hosting guide
scripts/                 deployment check, Docker verification, gallery rendering and release-copy helpers
docs/gallery/            README example figures rendered from examples/
docker-compose.yml       container deployment (HTTP); docker-compose.https.yml adds HTTPS
```

## Requirements

| Component | Version |
|---|---|
| Operating system | Linux (tested on Debian 12 / Ubuntu 22.04+ class systems); macOS works for local development |
| Python | 3.11 |
| Node.js | 20 LTS or newer (build tested with Node.js 20 and 24) |
| Yarn | 1.22 (classic) |
| Fonts (server) | DejaVu and Liberation fonts (`fonts-dejavu-core`, `fonts-liberation`) for the export renderer |
| Docker (optional) | Docker Engine with the Compose plugin |

Windows is not tested; use WSL2 or Docker.

## Quick start (local)

```bash
git clone https://github.com/angelbioinf/ProteinColorBead.git
cd ProteinColorBead

# Backend (terminal 1)
cd backend
python3.11 -m venv .venv
. .venv/bin/activate
pip install -r requirements.prod.txt
cp .env.example .env
uvicorn server:app --host 127.0.0.1 --port 8001

# Frontend (terminal 2)
cd frontend
cp .env.example .env                       # then set REACT_APP_BACKEND_URL=http://localhost:8001
yarn install --frozen-lockfile
yarn start
```

Open <http://localhost:3000>. The API health check is <http://localhost:8001/api/health>.

With Docker instead:

```bash
cp .env.example .env
docker compose up -d --build
```

Then open <http://localhost:8080>.

## Usage

1. Open **MSA Visualizer**.
2. Upload an aligned FASTA (or PIR, Clustal, Stockholm, MSF) file, paste the alignment, or load a demonstration alignment.
3. Explore the alignment in the viewer (zoom, scroll, hover for residue details, drag to select a region). Choose between Continuous and Wrapped Alignment to display long alignments in a single continuous view or in consecutive blocks of columns.
4. Optionally enable Show Property Barcode to visualize the physicochemical symbol composition of each alignment column, including gaps and non-standard residues.
5. Use Edit alignment to manually move residues or blocks, reorder sequences, and refine the alignment without automatic realignment. Use Undo, Redo or Restore Original Alignment as needed.
6. Adjust symbol appearance, spacing, labels, numbering and figure settings in the customization controls.
7. Export the whole alignment or the selected region as **PNG, SVG or PDF**. The exported figure reflects the current alignment edits, layout and Property Barcode settings.
8. If the alignment has been edited, download the modified sequences as aligned FASTA when needed.

## Deployment and institutional self-hosting

ProteinColorBead can run entirely on an institution's own server, for example for unpublished or confidential sequences. See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for:

- local installation, Linux server deployment (Nginx, HTTPS, systemd) and Docker deployment;
- configuration variables and upload limits;
- a source-code-based description of how uploaded sequences are processed, stored and logged;
- access restriction, updates and maintenance.

## Example gallery

The figures below were rendered by the ProteinColorBead export engine (Matplotlib) from the real Pfam seed alignments in [`examples/`](examples/), with the default settings (no colour categories hidden, 100 DPI). Each shows the **first 12 sequences** of the alignment over **all alignment positions**; columns are kept exactly as in the Pfam seed, so columns that are gaps in these 12 sequences remain visible as gap dots. Click a figure to view it at full resolution. Regenerate them with `python scripts/render_gallery.py`.

**Cytochrome c family (Pfam PF00034.27, Cytochrom_C).** First 12 of 46 sequences, 156 positions. Columns 20–24 contain the haem-binding CxxCH motif, conserved in all 12 sequences: two sulfur-containing cysteines (yellow circles) followed by histidine (blue hexagon).

![ProteinColorBead rendering of the first 12 sequences of the Pfam PF00034 cytochrome c seed alignment](docs/gallery/PF00034_cytochrome_c_seed.png)

**Globin family (Pfam PF00042.29, Globin).** First 12 of 73 sequences (annelid globins and fish, reptile and bird myoglobins), 141 positions. Histidine (blue hexagon) is conserved in all 12 sequences at column 78 and in at least 10 of 12 at column 39, consistent with the proximal and distal haem-pocket histidines; phenylalanine at column 18 is also invariant in these sequences.

![ProteinColorBead rendering of the first 12 sequences of the Pfam PF00042 globin seed alignment](docs/gallery/PF00042_globin_seed.png)

**Homeodomain family (Pfam PF00046.36, Homeodomain).** First 12 of 136 sequences, 66 positions. The recognition-helix motif W-F-Q-N-R-R at columns 56–61 is conserved in all 12 sequences: aromatic hexagons (W split red/blue as polar aromatic, F white as non-polar aromatic) followed by polar uncharged and positively ionizable residues. The basic N-terminal arm (positively ionizable R/K, blue) is visible at columns 1–5.

![ProteinColorBead rendering of the first 12 sequences of the Pfam PF00046 homeodomain seed alignment](docs/gallery/PF00046_homeodomain_seed.png)

Data: Pfam seed alignments (CC0 1.0), obtained from InterPro; see [examples/README.md](examples/README.md) for sources and citations.

## Example datasets

The [`examples/`](examples/) folder contains real protein alignments (Pfam seed alignments of cytochrome c, globin and homeodomain families) ready to upload in the MSA Visualizer. See [examples/README.md](examples/README.md) for sources and licence.

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
# the tests call a running backend over HTTP; start one with high rate limits
RATE_LIMIT_PER_MINUTE=100000 EXPORT_RATE_LIMIT_PER_MINUTE=100000 uvicorn server:app --port 8001 &
REACT_APP_BACKEND_URL=http://127.0.0.1:8001 python -m pytest -q -n 0 tests
cd .. && scripts/check_deployment.sh http://127.0.0.1:8001
# alignment editor engine (frontend unit tests)
cd frontend && CI=true yarn test --watchAll=false
```

See docs/DEPLOYMENT.md (section "Testing an installation") for details.

## How to Cite

The scientific article describing ProteinColorBead is in preparation. Until it is published, please cite the software itself using the metadata in [CITATION.cff](CITATION.cff) (GitHub shows it under "Cite this repository").

When the article is available, its reference will replace the placeholders below:

> [Authors]. ProteinColorBead: a physicochemical symbol representation of multiple sequence alignments. *[Journal]* [Volume]:[Pages] ([Year]). doi:[DOI]

```bibtex
@article{proteincolorbead,
  title   = {ProteinColorBead: a physicochemical symbol representation of multiple sequence alignments},
  author  = {[Authors]},
  journal = {[Journal]},
  year    = {[Year]},
  volume  = {[Volume]},
  pages   = {[Pages]},
  doi     = {[DOI]}
}
```

Software citation (usable now):

```bibtex
@software{proteincolorbead_software,
  author  = {Gonzalez Wong, Angel},
  title   = {ProteinColorBead},
  version = {1.0.0},
  year    = {2026},
  url     = {https://github.com/angelbioinf/ProteinColorBead},
  license = {MIT}
}
```

## License

Released under the [MIT License](LICENSE).

## Contact

Angel Gonzalez Wong, Laboratori de Medicina Computacional, Unitat de Bioestadistica, Facultat de Medicina, Universitat Autonoma de Barcelona. Contact: angelbioinf@gmail.com
