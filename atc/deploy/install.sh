#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────────────────
# SkyControl Academy: install or update on the VPS (next to Ridge Rush).
#   sudo bash /opt/globalnftlegend/atc/deploy/install.sh
# What it does:
#   1. pulls the latest code from GitHub
#   2. builds and starts the Streamlit app in Docker on 127.0.0.1:<port>
#   3. adds an nginx site for atc.globalnftlegend.net (existing sites are not touched)
#   4. gets a free HTTPS certificate (Let's Encrypt) once the domain points here
# Safe to run again for every update.
# Optional: ATC_DOMAIN=atc.example.com  ADMIN_USER=yourname  NONINTERACTIVE=1
# ──────────────────────────────────────────────────────────────────────────────
set -euo pipefail
GREEN=$'\e[32m'; YELLOW=$'\e[33m'; RED=$'\e[31m'; BOLD=$'\e[1m'; RESET=$'\e[0m'
ok() { echo "${GREEN}✔ $*${RESET}"; }
warn() { echo "${YELLOW}⚠ $*${RESET}"; }
die() { echo "${RED}✘ $*${RESET}" >&2; exit 1; }
ask() { local q="$1" def="${2:-}" ans=""; [ "${NONINTERACTIVE:-0}" = 1 ] && { echo "$def"; return; }; read -r -p "$q${def:+ [$def]}: " ans </dev/tty || true; echo "${ans:-$def}"; }

[ "$(id -u)" = 0 ] || die "Please run with sudo."
ATC_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REPO_DIR="$(cd "$ATC_DIR/.." && pwd)"
ENV_FILE="$ATC_DIR/deploy/.env"
cd "$REPO_DIR"

echo "${BOLD}SkyControl Academy: install / update${RESET}"
if [ -d .git ]; then
  git pull --ff-only -q && ok "Code updated ($(git rev-parse --short HEAD))" || warn "Could not pull from GitHub; using the code already here."
fi
command -v docker >/dev/null && docker compose version >/dev/null 2>&1 || die "Docker is missing. Install Ridge Rush first (deploy/install.sh installs Docker)."

# ---------------------------------------------------------------------------- settings (kept between updates)
port_free() { ! ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]$1\$"; }
get_env() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2- || true; }
if [ ! -f "$ENV_FILE" ]; then
  DOMAIN="${ATC_DOMAIN:-$(ask "Domain for the ATC game" "atc.globalnftlegend.net")}"
  DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN%/}"
  DOMAIN="$(echo "$DOMAIN" | tr 'A-Z' 'a-z')"
  # only a plain domain is accepted (typing a command here by mistake must not become the "domain")
  [[ "$DOMAIN" =~ ^([a-z0-9-]+\.)+[a-z]{2,}$ ]] && [[ "$DOMAIN" != *sudo* ]] && [[ "$DOMAIN" != *.sh ]] \
    || die "'$DOMAIN' is not a domain name. Just press Enter to use atc.globalnftlegend.net. Nothing was changed; run the installer again."
  ADMIN="${ADMIN_USER:-$(ask "Your game username that should be ADMIN (you create it in the game later)" "admin")}"
  [[ "$ADMIN" =~ ^[A-Za-z0-9_]{3,20}$ ]] || die "Admin username: 3-20 letters, numbers or _ (no spaces). Nothing was changed; run the installer again."
  PORT=8503; while ! port_free "$PORT"; do PORT=$((PORT + 1)); [ "$PORT" -gt 8599 ] && die "No free port 8503-8599."; done
  cat > "$ENV_FILE" <<EOF
# SkyControl Academy settings (created $(date -u +%Y-%m-%d)). Edit, then run install.sh again.
ATC_DOMAIN=$DOMAIN
ATC_PORT=$PORT
ATC_ADMINS=$ADMIN
# Optional, for more live-map requests (free OpenSky account, API client):
OPENSKY_CLIENT_ID=
OPENSKY_CLIENT_SECRET=
EOF
  chmod 600 "$ENV_FILE"
  ok "Settings saved in atc/deploy/.env"
fi
DOMAIN="$(get_env ATC_DOMAIN)"; PORT="$(get_env ATC_PORT)"

# ---------------------------------------------------------------------------- app container
echo "Building and starting the app (first time takes a few minutes)…"
(cd "$ATC_DIR/deploy" && ATC_PORT="$PORT" docker compose up -d --build --remove-orphans) >/dev/null
for _ in $(seq 1 40); do curl -fsS "http://127.0.0.1:$PORT/_stcore/health" >/dev/null 2>&1 && break; sleep 2; done
curl -fsS "http://127.0.0.1:$PORT/_stcore/health" >/dev/null 2>&1 && ok "App running on 127.0.0.1:$PORT" \
  || die "The app did not start. See: cd $ATC_DIR/deploy && docker compose logs atc"

# ---------------------------------------------------------------------------- nginx site
if ! command -v nginx >/dev/null; then
  warn "nginx not found. Point your web server at http://127.0.0.1:$PORT (with WebSocket support) for $DOMAIN."
  exit 0
fi
if [ -d /etc/nginx/sites-available ]; then SITE=/etc/nginx/sites-available/$DOMAIN; LINK=/etc/nginx/sites-enabled/$DOMAIN
else SITE=/etc/nginx/conf.d/$DOMAIN.conf; LINK=""; fi
if [ ! -f "$SITE" ]; then
  cat > "$SITE" <<EOF
# SkyControl Academy (Streamlit) - added by atc/deploy/install.sh
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    client_max_body_size 5m;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;        # Streamlit needs WebSockets
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 86400;
    }
}
EOF
  [ -n "$LINK" ] && ln -sf "$SITE" "$LINK"
  if nginx -t >/dev/null 2>&1; then systemctl reload nginx 2>/dev/null || nginx -s reload; ok "nginx: added site $DOMAIN"
  else rm -f "$SITE" ${LINK:+"$LINK"}; die "nginx rejected the new site (removed it again, nothing changed). Check: nginx -t"; fi
else
  ok "nginx site for $DOMAIN already exists (left as it is)"
fi

# ---------------------------------------------------------------------------- HTTPS
SERVER_IP="$(curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || true)"
DNS_IP="$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}')"
if grep -q "ssl_certificate" "$SITE" 2>/dev/null; then
  ok "HTTPS already set up"
elif [ -n "$SERVER_IP" ] && [ "$DNS_IP" = "$SERVER_IP" ]; then
  command -v certbot >/dev/null || apt-get install -y -qq certbot python3-certbot-nginx >/dev/null
  if certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect >/dev/null 2>&1; then ok "HTTPS enabled"
  else warn "Could not get a certificate automatically. Run:  certbot --nginx -d $DOMAIN"; fi
else
  warn "$DOMAIN does not point to this server yet (DNS says '${DNS_IP:-nothing}', server is '${SERVER_IP:-?}')."
  echo "   Add a DNS 'A' record:  atc  →  ${SERVER_IP:-your server IP}   then run this script again for HTTPS."
fi

echo
echo "${BOLD}${GREEN}Done.${RESET} Open: http${DNS_IP:+s}://$DOMAIN"
echo "  Admin: create the account '$(get_env ATC_ADMINS | cut -d, -f1)' in the game; it gets the 🛠️ Admin page."
echo "  Logs:  cd $ATC_DIR/deploy && docker compose logs -f atc"
echo "  Backup the database:  docker cp \$(docker compose -f $ATC_DIR/deploy/docker-compose.yml ps -q atc):/data/atc.db ~/atc-backup.db"
