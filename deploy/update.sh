#!/usr/bin/env bash
# Updates Ridge Rush (web game + online race server) to the latest version on GitHub.
#   sudo bash /opt/globalnftlegend/deploy/update.sh
# Re-runs the installer with your saved settings, so new parts (like the race server) are set up too.
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(id -u)" = 0 ] || { echo "Please run with sudo."; exit 1; }
[ -f deploy/.env ] || { echo "Not installed yet. Run: sudo bash deploy/install.sh"; exit 1; }
OLD="$(git rev-parse --short HEAD 2>/dev/null || echo copied)"
if [ "${SKIP_PULL:-0}" != 1 ]; then
  echo "▶ Downloading the latest version"
  git pull --ff-only
fi
sed -i 's/\r$//' deploy/*.sh 2>/dev/null || true
NONINTERACTIVE=1 SKIP_PULL=1 INSTALL_DIR="$(pwd)" bash deploy/install.sh
docker image prune -f >/dev/null 2>&1 || true
bash deploy/indexnow.sh || true   # ask search engines to recrawl changed pages
echo "✔ Updated $OLD → $(git rev-parse --short HEAD 2>/dev/null || echo copied)"
