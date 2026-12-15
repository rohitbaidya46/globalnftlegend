#!/usr/bin/env bash
# Tells Bing, Yandex, Seznam and Naver (via IndexNow) that the site's pages changed, so they recrawl
# within hours instead of weeks. Safe to run any time; update.sh runs it after each update.
#   bash deploy/indexnow.sh                 (uses DOMAIN from deploy/.env)
#   DOMAIN=globalnftlegend.net bash deploy/indexnow.sh
# The key below must match the file web/<key>.txt, which proves to IndexNow that you own the site.
set -uo pipefail
cd "$(dirname "$0")/.."
KEY="2ff317fce8b683cebd33af670ba7f52a"
if [ -z "${DOMAIN:-}" ] && [ -f deploy/.env ]; then
  DOMAIN="$(grep -E '^DOMAIN=' deploy/.env | tail -1 | cut -d= -f2- | tr -d '"'"'"' ')"
fi
[ -n "${DOMAIN:-}" ] || { echo "IndexNow skipped: no DOMAIN set."; exit 0; }
[ -f "web/$KEY.txt" ] || { echo "IndexNow skipped: web/$KEY.txt is missing."; exit 0; }
# Every <loc> in the sitemap, rewritten to this server's domain.
URLS="$(grep -o '<loc>[^<]*</loc>' web/sitemap.xml | grep -v '\.jpg<' | sed -E "s#<loc>https?://[^/]+#https://$DOMAIN#; s#</loc>##" )"
[ -n "$URLS" ] || { echo "IndexNow skipped: no URLs in sitemap."; exit 0; }
LIST="$(printf '%s\n' "$URLS" | sed 's/.*/"&"/' | paste -sd, -)"
BODY="{\"host\":\"$DOMAIN\",\"key\":\"$KEY\",\"keyLocation\":\"https://$DOMAIN/$KEY.txt\",\"urlList\":[$LIST]}"
CODE="$(curl -s -o /dev/null -w '%{http_code}' -m 20 -X POST https://api.indexnow.org/indexnow \
  -H 'Content-Type: application/json; charset=utf-8' -d "$BODY")"
case "$CODE" in
  200|202) echo "✔ IndexNow: submitted $(printf '%s\n' "$URLS" | wc -l) URLs for $DOMAIN" ;;
  *) echo "IndexNow returned HTTP $CODE (not fatal). 403 = key file not reachable yet; 422 = URLs not on $DOMAIN." ;;
esac
exit 0
