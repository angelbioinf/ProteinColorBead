#!/usr/bin/env bash
# Build, start, test and remove a temporary ProteinColorBead Docker stack, without touching other
# services: own Compose project name, localhost-only port, no HTTPS ports, and full cleanup on exit.
#
# Usage: scripts/docker_verify.sh [PORT]        (default port 18080, bound to 127.0.0.1 only)
#        KEEP_IMAGES=1 scripts/docker_verify.sh  keep the built images afterwards (faster reruns)
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${1:-18080}"
PROJECT="pcbverify$$"
CREATED_ENV=0
TIMEOUT=180

command -v docker >/dev/null || { echo "docker is not installed" >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "the Docker Compose plugin (docker compose) is required" >&2; exit 1; }
command -v curl >/dev/null || { echo "curl is required" >&2; exit 1; }
if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
  echo "port $PORT is already in use on 127.0.0.1; choose another: $0 <PORT>" >&2; exit 1
fi

cleanup() {
  local status=$?
  echo "== cleaning up (project $PROJECT)"
  local rmi=(--rmi local)
  [ "${KEEP_IMAGES:-0}" = "1" ] && rmi=()
  docker compose -p "$PROJECT" down --volumes --remove-orphans "${rmi[@]}" >/dev/null 2>&1 || true
  [ "$CREATED_ENV" = "1" ] && rm -f .env
  [ $status -eq 0 ] && echo "== RESULT: PASSED" || echo "== RESULT: FAILED (exit $status)"
}
trap cleanup EXIT

if [ ! -f .env ]; then
  cp .env.example .env
  CREATED_ENV=1
  echo "== no .env found: using .env.example for this run (removed afterwards)"
fi

export PCB_BIND_ADDRESS=127.0.0.1 PCB_HTTP_PORT="$PORT"

echo "== building images (project $PROJECT)"
docker compose -p "$PROJECT" build

echo "== starting stack on http://127.0.0.1:$PORT"
docker compose -p "$PROJECT" up -d

echo "== waiting for the API (up to ${TIMEOUT}s)"
for ((i = 0; i < TIMEOUT; i += 3)); do
  curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && break
  sleep 3
done
curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null || {
  echo "API did not become healthy; recent logs:" >&2
  docker compose -p "$PROJECT" logs --tail 50 >&2 || true
  exit 1
}

echo "== running deployment checks"
scripts/check_deployment.sh "http://127.0.0.1:$PORT"

echo "== container status"
docker compose -p "$PROJECT" ps
