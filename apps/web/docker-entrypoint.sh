#!/bin/sh
# Entrypoint: genera /env.js con el origen del API (visto desde el navegador).
# La misma imagen sirve cualquier entorno sin rebuild (API_URL en deploy).
set -eu
API_URL="${API_URL:-http://localhost:3000}"
case "$API_URL" in
  http://*|https://*) ;;
  *) echo "API_URL inválida ($API_URL), uso default" >&2; API_URL="http://localhost:3000" ;;
esac
ESCAPED="$(printf '%s' "$API_URL" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"
printf 'window.__KELSYS_ENV__ = { API_URL: "%s" };\n' "$ESCAPED" > /usr/share/nginx/html/env.js
exec "$@"
