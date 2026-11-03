#!/usr/bin/env bash
# Smoke test of a running ProteinColorBead instance.
# Usage: scripts/check_deployment.sh <BASE_URL>   e.g. http://127.0.0.1:8001 or https://proteincolorbead.example.org
set -euo pipefail
BASE="${1:?Usage: $0 <BASE_URL>}"
BASE="${BASE%/}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "ok   $*"; }

curl -fsS "$BASE/api/health" | grep -q '"ok"' || fail "health"
ok "GET /api/health"

curl -fsS "$BASE/api/symbols" -o "$TMP/symbols.json"
python3 - "$TMP/symbols.json" <<'EOF' || fail "symbols"
import json, sys
s = json.load(open(sys.argv[1]))
assert set(s["residues"]) == set("ACDEFGHIKLMNPQRSTVWY"), "20 amino acids expected"
assert set(s["color_groups"]) == {"negative", "positive", "sulfur", "polar"}
EOF
ok "GET /api/symbols (20 residues, 4 colour groups)"

curl -fsS -X POST "$BASE/api/alignment/parse-text" -H "Content-Type: application/json" \
  -d '{"text": ">seq1\nACDEFGHIKLMNPQRSTVWY\n>seq2\nACDEFGHIKL-NPQRSTVWY\n", "filename": "check.fasta"}' -o "$TMP/parsed.json"
python3 -c "import json,sys; d=json.load(open(sys.argv[1])); assert d['num_sequences']==2 and d['length']==20" "$TMP/parsed.json" || fail "parse-text"
ok "POST /api/alignment/parse-text"

printf '>seq1\nACDEFGHIKLMNPQRSTVWY\n>seq2\nACDEFGHIKLMNPQRSTV\n' > "$TMP/upload.fasta"
curl -fsS -X POST "$BASE/api/alignment/parse" -F "file=@$TMP/upload.fasta" -o "$TMP/upload.json"
python3 -c "import json,sys; d=json.load(open(sys.argv[1])); assert d['length']==20" "$TMP/upload.json" || fail "file upload"
ok "POST /api/alignment/parse (file upload, terminal gap padding)"

BODY='{"ids":["seq1","seq2"],"sequences":["ACDEFGHIKLMNPQRSTVWY","ACDEFGHIKL-NPQRSTVWY"],"dpi":100,"format":"FMT"}'
for fmt in png svg pdf; do
  curl -fsS -X POST "$BASE/api/export" -H "Content-Type: application/json" -d "${BODY/FMT/$fmt}" -o "$TMP/out.$fmt"
  case $fmt in
    png) head -c 8 "$TMP/out.png" | od -An -c | grep -q "P   N   G" || fail "png signature" ;;
    svg) grep -q "<svg" "$TMP/out.svg" || fail "svg content" ;;
    pdf) head -c 5 "$TMP/out.pdf" | grep -q "%PDF-" || fail "pdf signature" ;;
  esac
  ok "POST /api/export ($fmt)"
done

if curl -fsS "$BASE/" -o "$TMP/index.html" 2>/dev/null && grep -q 'id="root"' "$TMP/index.html"; then
  ok "GET / (frontend served)"
else
  echo "note GET / did not return the frontend (expected when BASE_URL points at the backend only)"
fi
echo "All checks passed for $BASE"
