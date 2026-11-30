#!/usr/bin/env bash
# Updates the Ridge Rush web game to the latest version on GitHub.
#   sudo bash /opt/globalnftlegend/deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(id -u)" = 0 ] || { echo "Please run with sudo."; exit 1; }
[ -f deploy/.env ] || { echo "Not installed yet. Run: sudo bash deploy/install.sh"; exit 1; }
WEB_MODE="$(grep -E '^WEB_MODE=' deploy/.env | cut -d= -f2-)"
SITE_DIR="$(grep -E '^SITE_DIR=' deploy/.env | cut -d= -f2- || true)"; SITE_DIR="${SITE_DIR:-web}"

OLD="$(git rev-parse --short HEAD 2>/dev/null || echo copied)"
if [ "${SKIP_PULL:-0}" = 1 ]; then
  echo "▶ Using the files already on the server (SKIP_PULL=1)"
else
  echo "▶ Downloading the latest version"
  git pull --ff-only
fi
[ -f "$SITE_DIR/index.html" ] || { echo "✘ $SITE_DIR/index.html is missing."; exit 1; }
chmod -R a+rX "$SITE_DIR"

if [ "$WEB_MODE" = caddy ] || [ "$WEB_MODE" = manual ]; then
  echo "▶ Restarting the web server"
  (cd deploy && docker compose pull -q && docker compose up -d --remove-orphans)
  docker image prune -f >/dev/null
fi
# nginx / Apache serve the folder directly: nothing to restart.

echo "✔ Updated $OLD → $(git rev-parse --short HEAD 2>/dev/null || echo copied)"
