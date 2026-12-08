# Changelog

All notable changes to ProteinColorBead are listed here, newest first. Entries are taken from the
repository history and release notes. Versions 3.3.1, 3.3.2 and 3.3.4 were development iterations
that were not tagged; their changes are included in the next tagged release.

## [3.4.0] — 2026-12-08 — Stable Scientific Publication Release

Stabilization release intended as the reference version for the associated publication. The amino acid
encoding, the Property Barcode calculation, the alignment editor and the default settings are unchanged.

### Security
- FastAPI updated from 0.110.1 to 0.165.2 and Starlette pinned at 1.10.0 (previously 0.37.2), which resolves
  the published Starlette advisories CVE-2024-47874, CVE-2025-54121, CVE-2026-48710, CVE-2026-54283,
  CVE-2026-54282, CVE-2026-48818 and CVE-2026-48817.
- The upload size limit no longer depends on the `Host` header or on `Content-Length`: the upload route is
  matched on the raw request path, a declared oversize is rejected before any body is read, and bodies
  sent without `Content-Length` are counted while they stream in and cut off at the limit.

### Fixed
- Deployment under a URL subpath (for example `/proteincb/`): navigation links, direct access to and
  reload of every page, the methodology figure and the licence text now follow the base path chosen at
  build time (`PUBLIC_URL`). Root deployments are built exactly as before.
- Property Barcode export legend: the "Other / Non-standard" label now lists all six accepted
  non-standard residue codes (X, B, Z, U, O, J). J was already accepted and counted in this category.
- Documentation page: export legend behaviour, default visibility of the Property Barcode and supported
  file extensions now match the implementation.

### Added
- Stockholm (`.sto`) and MSF (`.msf`) file extensions. The format is still detected from the file content.
- Subpath deployment guide with Nginx and Apache configuration examples (`docs/DEPLOYMENT.md`, section J;
  `deploy/nginx/subpath-example.conf`, `deploy/apache/subpath-example.conf`).
- `backend/requirements.lock.txt`: the complete pinned Python environment used for testing.
- Regression tests for the upload size protections (`backend/tests/test_upload_security.py`).
- `CHANGELOG.md`, `.zenodo.json`, and tested-configuration and maintenance notes in the deployment guide.

### Changed
- Exported figure file names end in `_ColorBead` instead of the former `_venn` (for example
  `PF00036_ColorBead_300dpi.png`, `PF00036_ColorBead.svg`, `PF00036_ColorBead_pos5-20.pdf`); the name
  suggested by the API is `ProteinColorBead.<format>`. Figure contents are unchanged.
- A single version identifier, 3.4.0, in the interface footer, About page, API metadata, package metadata,
  `CITATION.cff` and `README.md`.
- `LICENSE` contains the standard MIT text; the institutional statement is kept in `README.md` and on the
  About page. The copyright notice is unchanged.
- Institutional contact address and funding acknowledgments updated.
- Frontend build image uses Node.js 22 LTS; the backend image installs with the lock file. These Docker
  changes have not yet been built; run `scripts/docker_verify.sh` before relying on them.
- API title renamed from the former working name to "ProteinColorBead API"; development comments removed.

### Post-release bibliographic and documentation update
These changes were made after the v3.4.0 release was tagged and archived (Zenodo,
https://doi.org/10.5281/zenodo.24984273). They are not part of that archive and do not modify the
scientific encoding or any application processing functionality. The version remains 3.4.0.
- About page, How to cite: official Zenodo software citation with its version DOI, software BibTeX entry
  and a link to the Zenodo record covering all versions, shown separately from the citation of the
  article in preparation.
- Release and bibliographic metadata synchronized: release date, Zenodo DOI in `CITATION.cff` and
  `README.md`, DOI badge.
- `docs/DEPLOYMENT.md`: validation information corrected to the final results (473 automated tests;
  Docker and desktop browser validation performed by the author; remaining limitations). This supersedes
  the statement above that the Docker changes had not yet been built.

## [3.3.9] — 2026-12-02 — Property Barcode Legend Refinement
- Property Barcode legend arranged in a fixed two-row, four-column layout.
- Thin black outline on the white Hydrophobic legend symbol.
- Consistent legend rendering in PNG, SVG and PDF exports and in Continuous and Wrapped layouts.
- Export dimension calculations updated.

## [3.3.8] — 2026-11-30 — Video Demonstration
- Demonstration video on the Documentation page, with native playback controls, English subtitles and
  a poster image.
- "Watch demo video" button on the home page.

## [3.3.7] — 2026-11-30 — Property Barcode Visual Refinement
- Thin 0.35 pt black outer border on each Property Barcode bar.
- Dividing lines between polar and adjacent positively or negatively ionizable segments.
- Consistent rendering across colour palettes, zoom levels, layouts and export formats.

## [3.3.6] — 2026-11-27 — Sequence Deletion in Alignment Editor
- Deletion of one or several sequences in Edit mode, integrated with Undo, Redo and Restore Original.
- Alignment length, column numbering and the original alignment are preserved.
- Property Barcode, statistics and exports follow the remaining sequences.

## [3.3.5] — 2026-11-27 — Colour Customization and Property Barcode Enhancements
- Original, Pastel and High contrast colour palettes; colour intensity and contrast controls; palette
  preview swatches.
- Property Barcode: ascending-abundance stacking, diagonal red/blue polar segments, improved placement,
  shown by default.
- Optional Property Barcode export legend; improved export size estimation.

## [3.3.3] — 2026-11-19 — Property Barcode Appearance
- Subtly rounded outer corners and a uniform 3% gap between barcode columns.

## [3.3] — 2026-11-18 — Physicochemical Property Barcode
- Per-column composition barcode of the symbol categories, including gaps and non-standard residues.
- Live updates during alignment editing; Continuous and Wrapped layouts; PNG, SVG and PDF export.
- More reliable simultaneous figure exports.

## [3.2.1] — 2026-11-09
- Updated methodology figure.
- MIT License page.

## [3.2] — 2026-11-09 — Wrapped Alignment
- Continuous and Wrapped display modes with a configurable number of columns per block.
- Wrapped figure export in PNG, SVG and PDF.
- Download of manually edited alignments as aligned FASTA.

## [3.1] — 2026-11-04 — Interactive Alignment Editor
- Manual displacement of residues and residue blocks through gaps; sequence reordering.
- Undo, Redo and Restore Original.

## [3.0] — 2026-11-03
- Example Pfam seed alignments and figure gallery.
- Deployment documentation and configuration updates.

## [1.0.0] — 2026-11-03
- Initial release: physicochemical symbol encoding, interactive viewer, PNG/SVG/PDF export.
