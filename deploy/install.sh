#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────────────────
# Ridge Rush (globalnftlegend): one-command VPS installer for the browser version.
# Ubuntu 22.04/24.04 or Debian 12, run as root:
#
#   git clone https://<TOKEN>@github.com/rohitbaidya46/globalnftlegend.git /opt/globalnftlegend \
#     && bash /opt/globalnftlegend/deploy/install.sh
#
# Serves the browser game in web/ (HTML5, ready to go) on your domain with HTTPS.
# To serve a Unity WebGL build instead, run with SITE_DIR=WebBuild.
#  - Ports 80/443 free      → installs Caddy (Docker) with automatic HTTPS + firewall.
#  - nginx / Apache present → ADDS the game as an extra site (existing sites untouched,
#                             config validated and rolled back on error) + Let's Encrypt.
#  - anything else on 80/443 (e.g. another Docker web server) → runs the game on a private
#                             port and prints the one remaining step. Nothing is touched.
# Safe to re-run. SKIP_PULL=1 uses files already copied to INSTALL_DIR (no GitHub access).
# Optional env vars: DOMAIN, ACME_EMAIL, REPO_URL, INSTALL_DIR, NONINTERACTIVE=1, SKIP_FIREWALL=1
# ──────────────────────────────────────────────────────────────────────────────
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/rohitbaidya46/globalnftlegend.git}"
INSTALL_DIR="${INSTALL_DIR:-/opt/globalnftlegend}"
SITE=globalnftlegend
GREEN=$'\e[32m'; YELLOW=$'\e[33m'; RED=$'\e[31m'; BOLD=$'\e[1m'; RESET=$'\e[0m'
step() { echo; echo "${BOLD}▶ $*${RESET}"; }
ok() { echo "${GREEN}✔ $*${RESET}"; }
warn() { echo "${YELLOW}⚠ $*${RESET}"; }
die() { echo "${RED}✘ $*${RESET}" >&2; exit 1; }
ask() {
  local q="$1" def="${2:-}" ans=""
  if [ "${NONINTERACTIVE:-0}" = 1 ]; then echo "$def"; return; fi
  read -r -p "$q${def:+ [$def]}: " ans </dev/tty || true
  echo "${ans:-$def}"
}

[ "$(id -u)" = 0 ] || die "Please run as root:  sudo bash install.sh"
command -v apt-get >/dev/null || die "This installer supports Ubuntu/Debian only."
echo "${BOLD}Ridge Rush: web game installer${RESET}"

# ── 1. Settings ──
ENV_FILE="$INSTALL_DIR/deploy/.env"
if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
  ok "Existing installation found for $DOMAIN (mode: $WEB_MODE). Settings kept."
else
  valid_domain() { [[ "$1" =~ ^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$ ]]; }
  valid_email() { [ -z "$1" ] || [[ "$1" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]; }
  for _ in 1 2 3; do
    DOMAIN="${DOMAIN:-$(ask "Domain for the game, without https:// (e.g. play.example.com)" "")}"
    DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"
    DOMAIN="$(echo "$DOMAIN" | tr 'A-Z' 'a-z' | tr -d '[:space:]')"
    valid_domain "$DOMAIN" && break
    warn "'$DOMAIN' is not a domain name. Type only the domain, like play.example.com"; DOMAIN=""
  done
  valid_domain "$DOMAIN" || die "No valid domain given."
  for _ in 1 2 3; do
    ACME_EMAIL="${ACME_EMAIL:-$(ask "Email for HTTPS certificate notices (or leave empty)" "")}"
    valid_email "$ACME_EMAIL" && break
    warn "'$ACME_EMAIL' is not an email address."; ACME_EMAIL=""
  done
  valid_email "$ACME_EMAIL" || ACME_EMAIL=""
fi

# ── 2. Base packages ──
export DEBIAN_FRONTEND=noninteractive
if command -v git >/dev/null && command -v curl >/dev/null && command -v ss >/dev/null; then
  ok "Base packages already installed"
else
  step "Installing base packages"
  if fuser /var/lib/dpkg/lock-frontend >/dev/null 2>&1 || pgrep -x unattended-upgr >/dev/null 2>&1; then
    warn "Ubuntu is installing its own updates in the background. Waiting for it to finish (can take a few minutes)…"
  fi
  apt-get -o DPkg::Lock::Timeout=600 update -qq >/dev/null
  apt-get -o DPkg::Lock::Timeout=600 install -y -qq git curl ca-certificates iproute2 >/dev/null
  ok "git, curl ready"
fi

# ── 3. Code ──
step "Downloading the game"
if [ "${SKIP_PULL:-0}" = 1 ]; then
  [ -d "$INSTALL_DIR" ] || die "SKIP_PULL=1 but $INSTALL_DIR does not exist. Copy the project there first."
  ok "Using the files already in $INSTALL_DIR (SKIP_PULL=1, no GitHub access needed)"
elif [ -d "$INSTALL_DIR/.git" ]; then
  git -C "$INSTALL_DIR" pull --ff-only -q || die "Could not update $INSTALL_DIR (local changes?)."
else
  mkdir -p "$(dirname "$INSTALL_DIR")"
  git clone -q "$REPO_URL" "$INSTALL_DIR" || die "Could not download $REPO_URL.
   If the repository is private, create a read-only GitHub token (Settings → Developer settings →
   Fine-grained tokens → Contents: Read-only, only this repository) and run:
   REPO_URL=https://<TOKEN>@github.com/rohitbaidya46/globalnftlegend.git bash install.sh"
fi
cd "$INSTALL_DIR"
ok "Code in $INSTALL_DIR ($(git rev-parse --short HEAD 2>/dev/null || echo 'copied files'))"

SITE_DIR="${SITE_DIR:-web}"
[ -f "$SITE_DIR/index.html" ] || die "No game found in $INSTALL_DIR/$SITE_DIR (index.html is missing).
   Make sure the latest code is pushed to GitHub, then run this installer again."
chmod -R a+rX "$SITE_DIR"

# ── 4. Detect other web servers (never disturb them) ──
port_owner() { ss -Htlnp "sport = :$1" 2>/dev/null | grep -oP 'users:\(\("\K[^"]+' | head -1 || true; }
port_free() { [ -z "$(ss -Htln "sport = :$1" 2>/dev/null)" ]; }
if [ -z "${WEB_MODE:-}" ]; then
  step "Checking for other websites on this server"
  OWNER="$(port_owner 80)"; [ -n "$OWNER" ] || OWNER="$(port_owner 443)"
  case "$OWNER" in
    "") WEB_MODE=caddy ;;
    nginx) WEB_MODE=nginx ;;
    apache2|httpd) WEB_MODE=apache ;;
    *) WEB_MODE=manual ;;
  esac
  WEB_PORT=8090
  if [ "$WEB_MODE" = manual ]; then
    while ! port_free "$WEB_PORT"; do WEB_PORT=$((WEB_PORT + 1)); [ "$WEB_PORT" -gt 8190 ] && die "No free port between 8090 and 8190."; done
  fi
  case "$WEB_MODE" in
    caddy) ok "Ports 80/443 are free: a dedicated HTTPS web server (Caddy) will be installed." ;;
    nginx|apache) ok "Existing $WEB_MODE found: the game will be ADDED as an extra site. Existing sites are not changed." ;;
    manual) warn "Ports 80/443 are used by '$OWNER'. They will NOT be touched; the game will run on 127.0.0.1:$WEB_PORT." ;;
  esac
  RACE_PORT=8092
  while ! port_free "$RACE_PORT"; do RACE_PORT=$((RACE_PORT + 1)); [ "$RACE_PORT" -gt 8192 ] && die "No free port between 8092 and 8192."; done
  mkdir -p deploy
  cat > "$ENV_FILE" <<EOF
# Generated by deploy/install.sh on $(date -u +%Y-%m-%dT%H:%MZ).
DOMAIN=$DOMAIN
ACME_EMAIL=$ACME_EMAIL
WEB_MODE=$WEB_MODE
WEB_PORT=$WEB_PORT
RACE_PORT=$RACE_PORT
SITE_DIR=$SITE_DIR
COMPOSE_FILE=docker-compose.yml:$([ "$WEB_MODE" = caddy ] && echo compose.public.yml || echo compose.private.yml)
EOF
  chmod 600 "$ENV_FILE"
fi

# older installs: add settings that did not exist yet
if ! grep -q '^RACE_PORT=' "$ENV_FILE"; then
  RACE_PORT=8092
  while ! port_free "$RACE_PORT"; do RACE_PORT=$((RACE_PORT + 1)); done
  echo "RACE_PORT=$RACE_PORT" >> "$ENV_FILE"
fi
RACE_PORT="$(grep -E '^RACE_PORT=' "$ENV_FILE" | cut -d= -f2-)"

# ── 5. DNS check (warning only) ──
DNS_OK=0
SERVER_IP="$(curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || true)"
DOMAIN_IP="$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}' || true)"
if [ -n "$SERVER_IP" ] && [ "$SERVER_IP" = "$DOMAIN_IP" ]; then
  DNS_OK=1; ok "$DOMAIN → $SERVER_IP"
else
  warn "$DOMAIN points to '${DOMAIN_IP:-nothing}', but this server is '${SERVER_IP:-unknown}'."
  warn "At your domain registrar create an A record for $DOMAIN (and www.$DOMAIN) → ${SERVER_IP:-<server IP>}"
fi

# ── 6. Docker: the online race server always runs in Docker; in caddy/manual modes the web server too ──
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  step "Installing Docker"
  curl -fsSL https://get.docker.com | sh >/dev/null
  systemctl enable --now docker >/dev/null 2>&1 || true
fi
docker info >/dev/null 2>&1 || die "Docker is installed but not running. Try: systemctl start docker"
if [ "$WEB_MODE" = caddy ] && [ "${SKIP_FIREWALL:-0}" != 1 ] && { command -v ufw >/dev/null 2>&1 || apt-get install -y -qq ufw >/dev/null 2>&1; }; then
  step "Configuring firewall (SSH, HTTP, HTTPS)"
  ufw allow OpenSSH >/dev/null 2>&1 || ufw allow 22/tcp >/dev/null
  ufw allow 80/tcp >/dev/null && ufw allow 443/tcp >/dev/null && ufw allow 443/udp >/dev/null
  ufw --force enable >/dev/null && ok "Firewall active"
fi
step "Building and starting the game + online race server (first time takes a few minutes)"
if [ "$WEB_MODE" = caddy ] || [ "$WEB_MODE" = manual ]; then
  (cd deploy && docker compose up -d --build --remove-orphans)
  for _ in $(seq 1 20); do (cd deploy && docker compose exec -T race wget -qO- http://127.0.0.1:8080/health >/dev/null 2>&1) && break; sleep 1; done
  (cd deploy && docker compose exec -T race wget -qO- http://127.0.0.1:8080/health >/dev/null 2>&1) && ok "Web server and race server running" || warn "Race server did not answer yet. Check: cd $INSTALL_DIR/deploy && docker compose logs race"
else
  (cd deploy && docker compose -f docker-compose.yml -f compose.raceport.yml up -d --build race)
  for _ in $(seq 1 20); do curl -fsS "http://127.0.0.1:$RACE_PORT/health" >/dev/null 2>&1 && break; sleep 1; done
  curl -fsS "http://127.0.0.1:$RACE_PORT/health" >/dev/null 2>&1 && ok "Race server running on 127.0.0.1:$RACE_PORT" || warn "Race server did not answer yet. Check: cd $INSTALL_DIR/deploy && docker compose logs race"
fi

# ── 7. nginx / Apache: add a site next to the existing ones ──
site_conflict() { grep -RlsiE "(server_name|ServerName|ServerAlias)[^;]*[[:space:]](www\.)?${DOMAIN//./\\.}([[:space:];]|$)" "$@" 2>/dev/null | grep -v "$SITE" | head -1 || true; }
HTTPS_NOTE=""
get_cert() {
  if [ "$DNS_OK" != 1 ]; then
    HTTPS_NOTE="HTTPS not enabled yet (domain does not point here). After fixing DNS run:  certbot --$1 -d $DOMAIN"
    return
  fi
  apt-get install -y -qq certbot "python3-certbot-$1" >/dev/null
  local args=(--"$1" -n --agree-tos --redirect -d "$DOMAIN")
  getent ahostsv4 "www.$DOMAIN" >/dev/null 2>&1 && args+=(-d "www.$DOMAIN")
  if [ -n "${ACME_EMAIL:-}" ]; then args+=(-m "$ACME_EMAIL"); else args+=(--register-unsafely-without-email); fi
  if certbot "${args[@]}" >/dev/null 2>&1; then
    ok "HTTPS certificate installed (auto-renews)"
  else
    HTTPS_NOTE="Could not get a certificate automatically. Run:  certbot --$1 -d $DOMAIN"
  fi
}

ROOT="$INSTALL_DIR/$SITE_DIR"
if [ "$WEB_MODE" = nginx ]; then
  step "Adding $DOMAIN to nginx (other sites untouched)"
  CONF_DIR=/etc/nginx/sites-available; [ -d "$CONF_DIR" ] || CONF_DIR=/etc/nginx/conf.d
  CONF="$CONF_DIR/$SITE.conf"
  if [ ! -f "$CONF" ]; then
    OTHER="$(site_conflict /etc/nginx)"
    [ -n "$OTHER" ] && die "nginx already has a site for $DOMAIN in $OTHER. Not changing it."
    cat > "$CONF" <<EOF
# Ridge Rush web game, added by $INSTALL_DIR/deploy/install.sh
server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;
    root $ROOT;
    index index.html;
    gzip on;
    gzip_types text/css application/javascript application/wasm application/octet-stream application/json;
    location ~* \.wasm\$ { types { } default_type application/wasm; add_header Cache-Control "public, max-age=3600"; }
    location /Build/ { add_header Cache-Control "public, max-age=3600"; }
    location = /index.html { add_header Cache-Control "no-cache"; }
    location /ws {
        proxy_pass http://127.0.0.1:$RACE_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_read_timeout 3600s;
    }
    location /api/ {
        proxy_pass http://127.0.0.1:$RACE_PORT;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    }
    location / { try_files \$uri \$uri/ =404; add_header Cache-Control "no-cache"; }
}
EOF
    [ "$CONF_DIR" = /etc/nginx/sites-available ] && ln -sf "$CONF" "/etc/nginx/sites-enabled/$SITE.conf"
    if ! OUT="$(nginx -t 2>&1)"; then
      rm -f "$CONF" "/etc/nginx/sites-enabled/$SITE.conf"
      die "nginx rejected the new site, so it was removed again. Your other sites are unchanged. nginx said:
$OUT"
    fi
    systemctl reload nginx 2>/dev/null || nginx -s reload
    ok "nginx now serves $DOMAIN"
  fi
  if ! grep -q 'location /ws' "$CONF"; then
    cp "$CONF" "$CONF.bak"
    WSBLOCK="    location /ws {\n        proxy_pass http://127.0.0.1:$RACE_PORT;\n        proxy_http_version 1.1;\n        proxy_set_header Upgrade \$http_upgrade;\n        proxy_set_header Connection \"upgrade\";\n        proxy_set_header Host \$host;\n        proxy_read_timeout 3600s;\n    }"
    awk -v blk="$WSBLOCK" '!done && /location \/ \{/ { print blk; done = 1 } { print }' "$CONF.bak" > "$CONF"
    if nginx -t >/dev/null 2>&1; then systemctl reload nginx 2>/dev/null || nginx -s reload; ok "nginx: online racing (/ws) enabled"; rm -f "$CONF.bak"
    else mv "$CONF.bak" "$CONF"; warn "Could not add the /ws rule to nginx automatically (config restored)."; fi
  fi
  if ! grep -q 'location /api/' "$CONF"; then
    cp "$CONF" "$CONF.bak"
    APIBLOCK="    location /api/ {\n        proxy_pass http://127.0.0.1:$RACE_PORT;\n        proxy_set_header Host \$host;\n        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;\n    }"
    awk -v blk="$APIBLOCK" '!done && /location \/ \{/ { print blk; done = 1 } { print }' "$CONF.bak" > "$CONF"
    if nginx -t >/dev/null 2>&1; then systemctl reload nginx 2>/dev/null || nginx -s reload; ok "nginx: web3 API (/api/) enabled"; rm -f "$CONF.bak"
    else mv "$CONF.bak" "$CONF"; warn "Could not add the /api/ rule to nginx automatically (config restored)."; fi
  fi
  get_cert nginx
elif [ "$WEB_MODE" = apache ]; then
  step "Adding $DOMAIN to Apache (other sites untouched)"
  CONF=/etc/apache2/sites-available/$SITE.conf
  if [ ! -f "$CONF" ]; then
    OTHER="$(site_conflict /etc/apache2)"
    [ -n "$OTHER" ] && die "Apache already has a site for $DOMAIN in $OTHER. Not changing it."
    cat > "$CONF" <<EOF
# Ridge Rush web game, added by $INSTALL_DIR/deploy/install.sh
<VirtualHost *:80>
    ServerName $DOMAIN
    ServerAlias www.$DOMAIN
    DocumentRoot $ROOT
    <Directory $ROOT>
        Require all granted
        Options -Indexes
    </Directory>
    AddType application/wasm .wasm
    ProxyPass /ws ws://127.0.0.1:$RACE_PORT/ws
    ProxyPassReverse /ws ws://127.0.0.1:$RACE_PORT/ws
    ProxyPass /api/ http://127.0.0.1:$RACE_PORT/api/
    ProxyPassReverse /api/ http://127.0.0.1:$RACE_PORT/api/
    <IfModule mod_deflate.c>
        AddOutputFilterByType DEFLATE text/html text/css application/javascript application/wasm application/octet-stream application/json
    </IfModule>
</VirtualHost>
EOF
    a2enmod deflate proxy proxy_http proxy_wstunnel >/dev/null 2>&1 || true
    a2ensite "$SITE" >/dev/null
    if ! OUT="$(apachectl configtest 2>&1)"; then
      a2dissite "$SITE" >/dev/null 2>&1 || true; rm -f "$CONF"
      die "Apache rejected the new site, so it was removed again. Your other sites are unchanged. Apache said:
$OUT"
    fi
    systemctl reload apache2 2>/dev/null || apachectl graceful
    ok "Apache now serves $DOMAIN"
  fi
  for f in /etc/apache2/sites-available/$SITE*.conf; do
    [ -f "$f" ] && ! grep -q 'ProxyPass /api/' "$f" || continue
    a2enmod proxy proxy_http proxy_wstunnel >/dev/null 2>&1 || true
    cp "$f" "$f.bak"
    grep -q 'ProxyPass /ws' "$f" || sed -i "s#</VirtualHost>#    ProxyPass /ws ws://127.0.0.1:$RACE_PORT/ws\n    ProxyPassReverse /ws ws://127.0.0.1:$RACE_PORT/ws\n</VirtualHost>#" "$f"
    sed -i "s#</VirtualHost>#    ProxyPass /api/ http://127.0.0.1:$RACE_PORT/api/\n    ProxyPassReverse /api/ http://127.0.0.1:$RACE_PORT/api/\n</VirtualHost>#" "$f"
    if apachectl configtest >/dev/null 2>&1; then rm -f "$f.bak"; else mv "$f.bak" "$f"; warn "Could not add the /ws rule to Apache automatically (config restored)."; fi
  done
  systemctl reload apache2 2>/dev/null || apachectl graceful 2>/dev/null || true
  get_cert apache
fi

# ── 8. Summary ──
echo
echo "${BOLD}${GREEN}Ridge Rush is installed.${RESET}"
case "$WEB_MODE" in
  caddy)
    echo "  Game:   https://$DOMAIN"
    [ "$DNS_OK" = 1 ] || echo "  (HTTPS starts automatically once $DOMAIN points to ${SERVER_IP:-this server}.)" ;;
  nginx|apache)
    if [ -z "$HTTPS_NOTE" ] && [ "$DNS_OK" = 1 ]; then echo "  Game:   https://$DOMAIN"; else echo "  Game:   http://$DOMAIN"; fi
    [ -n "$HTTPS_NOTE" ] && warn "$HTTPS_NOTE" ;;
  manual)
    echo "  The game runs at http://127.0.0.1:$WEB_PORT on this server."
    echo "  One step left: in the web server that owns ports 80/443, add a site for $DOMAIN that"
    echo "  reverse-proxies to http://127.0.0.1:$WEB_PORT, with WebSocket upgrades allowed for /ws (online racing)."
    echo "  (If that server runs in Docker, use"
    echo "  http://host.docker.internal:$WEB_PORT with extra_hosts: host.docker.internal:host-gateway)." ;;
esac
grep -q '^NLT_ADDRESS=0x' "$ENV_FILE" || echo "  Web3 (wallets, Creator Shop, NLT airdrop) is off until you run:  sudo bash $INSTALL_DIR/deploy/web3-setup.sh"
echo "  Online racing:  menu → RACE ONLINE  (server health: curl -s http://127.0.0.1:${RACE_PORT}/health on nginx/Apache setups)"
echo "  Update after pushing changes to GitHub:  sudo bash $INSTALL_DIR/deploy/update.sh"
