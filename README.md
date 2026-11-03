# ProteinColorBead

ProteinColorBead is a web application for the visualization of **pre-aligned** protein multiple sequence alignments (MSA). Each amino acid is drawn as a symbol whose **shape, size and colour** encode overlapping physicochemical properties (hydrophobic, aromatic, sulfur-containing, negatively or positively ionizable, polar uncharged, special backbone residues), in the manner of overlapping regions of a Venn diagram. The application never realigns sequences: it displays the alignment exactly as provided.

The same symbol specification drives both the interactive browser viewer and the Matplotlib publication export, so the figure you download has the same geometry as what you see on screen.

> **Status:** pre-publication. Citation details will be added when the associated article is published (see [Citation](#citation)).

## Features

- **Input formats:** FASTA, PIR, Clustal, Stockholm and MSF (file extensions `.fasta`, `.fa`, `.faa`, `.pir`, `.msa`, `.aln`), by file upload or by pasting text. Up to 30 MB per file (configurable).
- **Validation and terminal gap padding:** sequences of unequal length in FASTA/PIR are completed with terminal gaps (C-terminal by default, N-terminal optional). Internal gaps are never inserted.
- **Interactive viewer:** canvas-based, viewport-rendered viewer for large alignments, with zoom, scrolling, residue tooltips and rectangular region selection.
- **Customization:** symbol size, horizontal and vertical spacing, sequence connector line (gray, black or none), font family, residue letter size, sequence label size, sequence identifiers, position numbering (interval and start value), background colour, transparent export background, cell size and figure width/height.
- **Property Colour Visibility:** the colours of four property categories (negatively ionizable, positively ionizable, sulfur-containing, polar uncharged) can be switched off individually. Switched-off residues keep their shape and size and are drawn white with a black outline and letter.
- **Publication export (Matplotlib):** PNG (50–1200 DPI), SVG (editable text) and PDF (embedded TrueType fonts), for the whole alignment or a selected region.
- **Documentation pages:** methodology and symbol legend, user documentation, about and privacy pages.
- **No database, no user accounts.** The backend is stateless.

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
scripts/                 deployment check and release-copy helpers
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
3. Explore the alignment in the viewer (zoom, scroll, hover for residue details, drag to select a region).
4. Adjust the figure in the **Customize** panel.
5. Export the whole alignment or the selected region as **PNG, SVG or PDF**.

## Deployment and institutional self-hosting

ProteinColorBead can run entirely on an institution's own server, for example for unpublished or confidential sequences. See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for:

- local installation, Linux server deployment (Nginx, HTTPS, systemd) and Docker deployment;
- configuration variables and upload limits;
- a source-code-based description of how uploaded sequences are processed, stored and logged;
- access restriction, updates and maintenance.

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
# backend must be running; tests call it over HTTP
REACT_APP_BACKEND_URL=http://127.0.0.1:8001 python -m pytest -q -n 0 tests
scripts/check_deployment.sh http://127.0.0.1:8001     # from the repository root
```

See docs/DEPLOYMENT.md (section "Testing an installation") for details and rate-limit settings for test runs.

## Citation

A citation file is provided in [CITATION.cff](CITATION.cff). The associated publication is not yet available; publication details and a DOI will be added when they exist.

## License

Released under the [MIT License](LICENSE).

## Contact

Angel Gonzalez Wong, Laboratori de Medicina Computacional, Unitat de Bioestadistica, Facultat de Medicina, Universitat Autonoma de Barcelona. Contact: angelbioinf@gmail.com
