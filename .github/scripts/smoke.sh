#!/usr/bin/env bash
# Arranca la imagen con datos vacíos y comprueba /health y que /api/version pide sesión.
# Uso: smoke.sh IMAGEN VERSION_ESPERADA
set -euo pipefail
image=$1
version=$2
name="rats-crumbs-smoke-$$"

cleanup() {
  result=$?
  if (( result != 0 )); then
    echo "::error::La imagen no ha superado la prueba"
    docker logs "$name" 2>&1 || true
  fi
  docker rm -fv "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

test "$(docker image inspect -f '{{.Architecture}}' "$image")" = amd64
docker run -d --name "$name" --init --pull=never -p 127.0.0.1::8420 \
  -v /datos -e UPDATE_CHECK_ENABLED=false "$image" >/dev/null
url="http://$(docker port "$name" 8420/tcp | head -n 1)"

for _ in {1..30}; do
  health=$(curl -fsS --max-time 3 "$url/health" 2>/dev/null || true)
  [[ -n "$health" ]] && break
  sleep 1
done
echo "GET /health: $health"
test "$health" = "{\"status\":\"ok\",\"version\":\"$version\"}"
test "$(curl -s -o /dev/null -w '%{http_code}' "$url/api/version")" = 401
echo "Imagen $version comprobada: /health responde y /api/version pide sesión." >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"
