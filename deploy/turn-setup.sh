#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────────────────
# Ridge Rush: voice chat relay (TURN server) so voice works on every network.
#   sudo bash /opt/globalnftlegend/deploy/turn-setup.sh
# Without it, voice chat between some phones (mobile data, strict Wi-Fi) fails.
# Runs coturn in Docker on this VPS (UDP/TCP 3478 + UDP 49160-49200), creates a
# random password, saves it in deploy/.env and restarts the race server.
# Safe to re-run. To use another TURN service instead, put its details in
# deploy/.env (TURN_URLS, TURN_USER, TURN_PASS) and run: sudo bash deploy/update.sh
# ──────────────────────────────────────────────────────────────────────────────
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(id -u)" = 0 ] || { echo "Please run with sudo."; exit 1; }
ENV_FILE=deploy/.env
[ -f "$ENV_FILE" ] || { echo "Install the game first: sudo bash deploy/install.sh"; exit 1; }
GREEN=$'\e[32m'; YELLOW=$'\e[33m'; RED=$'\e[31m'; BOLD=$'\e[1m'; RESET=$'\e[0m'
ok() { echo "${GREEN}✔ $*${RESET}"; }
warn() { echo "${YELLOW}⚠ $*${RESET}"; }
die() { echo "${RED}✘ $*${RESET}" >&2; exit 1; }
get_env() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- || true; }
set_env() { if grep -qE "^$1=" "$ENV_FILE"; then sed -i "s|^$1=.*|$1=$2|" "$ENV_FILE"; else echo "$1=$2" >> "$ENV_FILE"; fi; }

WEB_MODE="$(get_env WEB_MODE)"
DOMAIN="$(get_env DOMAIN)"
dc() {
  if [ "$WEB_MODE" = caddy ] || [ "$WEB_MODE" = manual ]; then (cd deploy && docker compose "$@")
  else (cd deploy && docker compose -f docker-compose.yml -f compose.raceport.yml "$@"); fi
}

PUBLIC_IP="$(curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || true)"
[[ "$PUBLIC_IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Could not find this server's public IP address."
HOST="${DOMAIN:-$PUBLIC_IP}"
[ "$HOST" = localhost ] && HOST="$PUBLIC_IP"

TURN_USER=ridgerush
TURN_PASS="$(get_env TURN_PASS)"
[ -n "$TURN_PASS" ] || TURN_PASS="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"

echo "${BOLD}Starting the TURN relay (coturn)…${RESET}"
docker rm -f globalnftlegend-turn >/dev/null 2>&1 || true
docker run -d --name globalnftlegend-turn --restart unless-stopped --network host coturn/coturn:4.6.2 \
  -n --listening-port=3478 --fingerprint --lt-cred-mech --user="$TURN_USER:$TURN_PASS" --realm="$HOST" \
  --external-ip="$PUBLIC_IP" --min-port=49160 --max-port=49200 --no-cli --no-tls --no-dtls \
  --no-multicast-peers --denied-peer-ip=10.0.0.0-10.255.255.255 --denied-peer-ip=172.16.0.0-172.31.255.255 \
  --denied-peer-ip=192.168.0.0-192.168.255.255 --denied-peer-ip=127.0.0.0-127.255.255.255 >/dev/null
sleep 2
docker ps --filter name=globalnftlegend-turn --format '{{.Status}}' | grep -q Up && ok "TURN relay running on $HOST:3478" || die "coturn did not start: docker logs globalnftlegend-turn"

if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow 3478/udp >/dev/null; ufw allow 3478/tcp >/dev/null; ufw allow 49160:49200/udp >/dev/null
  ok "Firewall (ufw): opened 3478 and 49160-49200/udp"
else
  echo "If your VPS provider has a firewall panel, open UDP+TCP 3478 and UDP 49160-49200 there."
fi

set_env TURN_URLS "turn:$HOST:3478?transport=udp,turn:$HOST:3478?transport=tcp"
set_env TURN_USER "$TURN_USER"
set_env TURN_PASS "$TURN_PASS"
chmod 600 "$ENV_FILE"
echo "Restarting the race server…"
dc up -d --force-recreate race >/dev/null
sleep 3
ok "Voice chat now uses the relay when a direct connection is not possible."
