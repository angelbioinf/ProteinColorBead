#!/usr/bin/env bash
# Write a clean copy of the repository for publication: every tracked or untracked, non-ignored file of
# the working tree, minus paths marked export-ignore in .gitattributes (development-platform artefacts).
# Usage: scripts/make_release_copy.sh [OUTPUT_DIR]
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
OUT="${1:-../ProteinColorBead-release}"
[ -e "$OUT" ] && { echo "Output directory $OUT already exists" >&2; exit 1; }
mkdir -p "$OUT"
git ls-files --cached --others --exclude-standard \
  | git check-attr --stdin export-ignore \
  | awk -F': ' '$3 != "set" { print $1 }' \
  | while IFS= read -r f; do
      [ -f "$f" ] || continue
      mkdir -p "$OUT/$(dirname "$f")"
      cp -p "$f" "$OUT/$f"
    done
echo "Clean copy written to $OUT ($(find "$OUT" -type f | wc -l) files)"
