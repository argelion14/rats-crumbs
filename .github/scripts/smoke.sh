#!/usr/bin/env bash
# Arranca la imagen con datos vacíos, comprueba /health y que se pide sesión, y crea un PDF.
# Uso: smoke.sh IMAGEN VERSION_ESPERADA
set -euo pipefail
image=$1
version=$2
name="rats-crumbs-smoke-$$"
tmp=$(mktemp -d)

cleanup() {
  result=$?
  if (( result != 0 )); then
    echo "::error::La imagen no ha superado la prueba"
    docker logs "$name" 2>&1 || true
  fi
  docker rm -fv "$name" >/dev/null 2>&1 || true
  rm -rf "$tmp"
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
test "$(curl -s -o /dev/null -w '%{http_code}' "$url/api/exportaciones")" = 401

# Una nota con tildes y emojis, y su PDF: comprueba Typst, sus fuentes y los permisos de la carpeta.
send() { curl -fsS -b "$tmp/cookies" -c "$tmp/cookies" -H "Origin: $url" "$@"; }
code=$(docker logs "$name" 2>&1 | sed -n 's/^Código para crear el administrador: //p')
send -o /dev/null --data-urlencode "code=$code" --data-urlencode name=prueba --data-urlencode password=prueba-de-humo \
  --data-urlencode repeat=prueba-de-humo "$url/empezar"
docker exec "$name" node scripts/recuperar-acceso.js | grep -q '^Usuario: prueba$'
test "$(curl -s -o /dev/null -w '%{http_code}' -b "$tmp/cookies" "$url/api/version")" = 401
password=$(docker exec "$name" node scripts/recuperar-acceso.js | sed -n 's/^Contraseña nueva: //p')
send -o /dev/null --data-urlencode name=prueba --data-urlencode "password=$password" "$url/entrar"
send -o /dev/null --data-urlencode day=2026-12-06 --data-urlencode 'body=Mañana, café y pingüinos 👩‍👩‍👧‍👦 🎉' "$url/"
send -o /dev/null --data-urlencode alcance=todo "$url/exportar?/create"
for _ in {1..30}; do
  jobs=$(curl -fsS -b "$tmp/cookies" "$url/api/exportaciones")
  [[ "$jobs" =~ \"status\":\"(ready|failed)\" ]] && break
  sleep 1
done
echo "PDF: $jobs"
[[ "$jobs" == *'"status":"ready"'* && "$jobs" =~ \"id\":\"([0-9a-f-]+)\" ]]
send -o "$tmp/diario.pdf" "$url/api/exportaciones/${BASH_REMATCH[1]}"
test "$(head -c 5 "$tmp/diario.pdf")" = %PDF-

echo "Imagen $version comprobada: /health responde, pide sesión y crea un PDF." >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"
