#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────────────────
# Sky Legend Flight: switch on the Google satellite map (and optional sharper 3D photos).
#   sudo bash /opt/globalnftlegend/deploy/flight-maps-setup.sh
# Writes web/flight/config.js on this server (it is NOT stored in GitHub).
# Safe to run again to change or remove the keys.
# ──────────────────────────────────────────────────────────────────────────────
set -euo pipefail
cd "$(dirname "$0")/.."
GREEN=$'\e[32m'; YELLOW=$'\e[33m'; RED=$'\e[31m'; BOLD=$'\e[1m'; RESET=$'\e[0m'
CONF=web/flight/config.js
cur() { [ -f "$CONF" ] && grep -oE "$1: '[^']*'" "$CONF" | sed -E "s/.*: '([^']*)'/\1/" || true; }
echo "${BOLD}Sky Legend Flight: map keys${RESET}"
echo "Optional: Google Maps API key (starts with AIza) for the Google satellite map. Enter to skip/keep, NONE to remove."
read -r -p "Google Maps API key: " GKEY </dev/tty || true
[ -z "$GKEY" ] && GKEY="$(cur googleMapsKey)"
[ "$GKEY" = NONE ] && GKEY=""
if [ -n "$GKEY" ] && ! [[ "$GKEY" =~ ^AIza[0-9A-Za-z_-]{35}$ ]]; then
  echo "${RED}✘ That does not look like a Google Maps API key (AIza + 35 letters/numbers). Nothing was changed.${RESET}"; exit 1
fi
echo
echo "Optional: ArcGIS key for sharper satellite photos in the 3D view (Enter to skip, NONE to remove)."
read -r -p "ArcGIS key: " EKEY </dev/tty || true
[ -z "$EKEY" ] && EKEY="$(cur esriKey)"
[ "$EKEY" = NONE ] && EKEY=""
if [ -n "$EKEY" ] && ! [[ "$EKEY" =~ ^[A-Za-z0-9._-]{20,400}$ ]]; then
  echo "${RED}✘ That ArcGIS key has unexpected characters. Nothing was changed.${RESET}"; exit 1
fi
echo
echo "Optional: free Cesium ion token for real mountains, 3D buildings and sharp aerial photos (Enter to skip, NONE to remove)."
read -r -p "Cesium ion token: " CKEY </dev/tty || true
[ -z "$CKEY" ] && CKEY="$(cur cesiumIonToken)"
[ "$CKEY" = NONE ] && CKEY=""
if [ -n "$CKEY" ] && ! [[ "$CKEY" =~ ^[A-Za-z0-9._-]{40,2000}$ ]]; then
  echo "${RED}✘ That Cesium ion token has unexpected characters. Nothing was changed.${RESET}"; exit 1
fi
cat > "$CONF" <<CFG
// Sky Legend Flight settings (written by deploy/flight-maps-setup.sh on $(date -u +%Y-%m-%d)).
window.FLIGHT_CONFIG = { googleMapsKey: '$GKEY', esriKey: '$EKEY', cesiumIonToken: '$CKEY' };
CFG
chmod 644 "$CONF"
echo
echo "${GREEN}✔ Saved.${RESET} Open https://globalnftlegend.net/flight/ and reload the page (Ctrl+F5)."
[ -n "$CKEY" ] && echo "  ${YELLOW}Cesium:${RESET} in cesium.com/ion → Access Tokens, limit the token to https://globalnftlegend.net (Allowed URLs)."
[ -n "$GKEY" ] && echo "  ${YELLOW}Important:${RESET} in Google Cloud, restrict this key to websites: https://globalnftlegend.net/* and to the Maps JavaScript API only."
