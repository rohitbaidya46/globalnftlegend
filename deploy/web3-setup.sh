#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────────────────
# Ridge Rush: switch on web3 (wallet sign-in, Creator Shop, NLT airdrop claims).
#   sudo bash /opt/globalnftlegend/deploy/web3-setup.sh
# Asks for the chain, your existing NLT token contract and your creator wallet,
# checks the contract on-chain, and creates a separate PAYOUT wallet on this server
# for airdrop claims (its key stays in deploy/.env, readable by root only).
# Your own wallets' keys are never needed. Safe to re-run to change settings.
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
ask() { local q="$1" def="${2:-}" ans=""; read -r -p "$q${def:+ [$def]}: " ans </dev/tty || true; echo "${ans:-$def}"; }
get_env() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- || true; }
set_env() {
  if grep -qE "^$1=" "$ENV_FILE"; then sed -i "s|^$1=.*|$1=$2|" "$ENV_FILE"; else echo "$1=$2" >> "$ENV_FILE"; fi
}
is_addr() { [[ "$1" =~ ^0x[0-9a-fA-F]{40}$ ]]; }

WEB_MODE="$(get_env WEB_MODE)"
dc() {
  if [ "$WEB_MODE" = caddy ] || [ "$WEB_MODE" = manual ]; then (cd deploy && docker compose "$@")
  else (cd deploy && docker compose -f docker-compose.yml -f compose.raceport.yml "$@"); fi
}
dc ps race >/dev/null 2>&1 || die "The race server is not running. Run: sudo bash deploy/update.sh"

echo "${BOLD}Ridge Rush: web3 setup${RESET}"
echo
echo "Which blockchain is your NLT token on?"
echo "  1) Base            (chain 8453, low fees)"
echo "  2) Ethereum        (chain 1, higher fees)"
echo "  3) Base Sepolia    (chain 84532, free TEST network)"
echo "  4) Ethereum Sepolia(chain 11155111, free TEST network)"
cur_chain="$(get_env CHAIN_ID)"
case "$(ask "Choose 1-4" "$( [ "$cur_chain" = 1 ] && echo 2 || ([ "$cur_chain" = 84532 ] && echo 3) || ([ "$cur_chain" = 11155111 ] && echo 4) || echo 1)")" in
  2) CHAIN_ID=1; DEF_RPC=https://ethereum-rpc.publicnode.com ;;
  3) CHAIN_ID=84532; DEF_RPC=https://sepolia.base.org ;;
  4) CHAIN_ID=11155111; DEF_RPC=https://ethereum-sepolia-rpc.publicnode.com ;;
  *) CHAIN_ID=8453; DEF_RPC=https://mainnet.base.org ;;
esac
echo "Public RPC endpoints work but are rate-limited; a free Alchemy/Infura/QuickNode URL is more reliable."
RPC_URL="$(ask "RPC URL" "$( [ "$cur_chain" = "$CHAIN_ID" ] && get_env RPC_URL || echo "$DEF_RPC")")"
[[ "$RPC_URL" =~ ^https?:// ]] || die "The RPC URL must start with https://"

NLT_ADDRESS="$(ask "Your NLT token contract address (0x…)" "$(get_env NLT_ADDRESS)")"
is_addr "$NLT_ADDRESS" || die "That is not a contract address (0x + 40 hex characters)."
CREATOR_WALLET="$(ask "Creator wallet that receives Shop payments (0x…)" "$(get_env CREATOR_WALLET)")"
is_addr "$CREATOR_WALLET" || die "That is not a wallet address (0x + 40 hex characters)."

echo
echo "Checking the token on-chain…"
CHECK="$(dc exec -T -e CHECK_RPC="$RPC_URL" -e CHECK_TOKEN="$NLT_ADDRESS" -e CHECK_CHAIN="$CHAIN_ID" race node -e '
const { ethers } = require("/app/server/node_modules/ethers");
(async () => {
  const p = new ethers.JsonRpcProvider(process.env.CHECK_RPC, +process.env.CHECK_CHAIN, { staticNetwork: true });
  const net = await p.send("eth_chainId", []);
  if (parseInt(net, 16) !== +process.env.CHECK_CHAIN) { console.log("ERR wrong chain: the RPC is chain " + parseInt(net, 16)); return; }
  const code = await p.getCode(process.env.CHECK_TOKEN);
  if (code === "0x") { console.log("ERR no contract at that address on this chain"); return; }
  const t = new ethers.Contract(process.env.CHECK_TOKEN, ["function symbol() view returns (string)", "function decimals() view returns (uint8)", "function totalSupply() view returns (uint256)"], p);
  const [s, d, ts] = await Promise.all([t.symbol(), t.decimals(), t.totalSupply()]);
  console.log("OK " + s + " " + d + " " + ethers.formatUnits(ts, d));
})().catch(e => console.log("ERR " + (e.shortMessage || e.message)));' 2>/dev/null | tail -1)"
case "$CHECK" in
  OK*) read -r _ SYM DEC SUPPLY <<<"$CHECK"; ok "Token found: $SYM (decimals $DEC, total supply $SUPPLY)" ;;
  *) die "Token check failed: ${CHECK#ERR }" ;;
esac

PAYOUT_KEY="$(get_env PAYOUT_PRIVATE_KEY)"
if [ -z "$PAYOUT_KEY" ]; then
  echo "Creating the airdrop payout wallet on this server…"
  PAIR="$(dc exec -T race node -e 'const { ethers } = require("/app/server/node_modules/ethers"); const w = ethers.Wallet.createRandom(); console.log(w.address + " " + w.privateKey);' | tail -1)"
  PAYOUT_ADDRESS="${PAIR%% *}"; PAYOUT_KEY="${PAIR##* }"
  [[ "$PAYOUT_KEY" =~ ^0x[0-9a-fA-F]{64}$ ]] || die "Could not create the payout wallet."
  set_env PAYOUT_PRIVATE_KEY "$PAYOUT_KEY"
else
  # read the key from the container's own environment (never put it on a command line)
  PAYOUT_ADDRESS="$(dc exec -T race node -e 'const { ethers } = require("/app/server/node_modules/ethers"); console.log(process.env.PAYOUT_PRIVATE_KEY ? new ethers.Wallet(process.env.PAYOUT_PRIVATE_KEY).address : "restart-needed");' | tail -1)"
fi

set_env CHAIN_ID "$CHAIN_ID"
set_env RPC_URL "$RPC_URL"
set_env NLT_ADDRESS "$NLT_ADDRESS"
set_env CREATOR_WALLET "$CREATOR_WALLET"
grep -q '^CLAIM_RATE=' "$ENV_FILE" || set_env CLAIM_RATE 0.1
grep -q '^CLAIM_DAILY_CAP=' "$ENV_FILE" || set_env CLAIM_DAILY_CAP 200
grep -q '^CLAIM_MIN=' "$ENV_FILE" || set_env CLAIM_MIN 10
chmod 600 "$ENV_FILE"

echo "Restarting the race server with web3 on…"
dc up -d --force-recreate race >/dev/null
sleep 3
if [ "$PAYOUT_ADDRESS" = restart-needed ]; then
  PAYOUT_ADDRESS="$(dc exec -T race node -e 'const { ethers } = require("/app/server/node_modules/ethers"); console.log(new ethers.Wallet(process.env.PAYOUT_PRIVATE_KEY).address);' | tail -1)"
fi
dc logs --tail 20 race 2>/dev/null | grep -q '\[web3\] enabled' && ok "Web3 is ON" || warn "Check the race server log: cd deploy && docker compose logs race"

echo
echo "${BOLD}${GREEN}Done.${RESET} Players now see a 🔗 WEB3 button in the main menu."
echo "  Shop payments (ETH) go straight to your creator wallet: $CREATOR_WALLET"
echo
echo "${BOLD}Fund the airdrop payout wallet${RESET} (it only pays what you send it):"
echo "  Address: ${BOLD}$PAYOUT_ADDRESS${RESET}"
echo "  1. Send it the NLT ($SYM) budget for airdrops (e.g. 10,000 $SYM)."
echo "  2. Send it a little ETH on this chain for gas (e.g. 0.005 ETH on Base)."
echo "  Claims: 1 NLT Point = $(get_env CLAIM_RATE) $SYM, max $(get_env CLAIM_DAILY_CAP) $SYM per wallet per day, min $(get_env CLAIM_MIN)."
echo "  Change these in $ENV_FILE (CLAIM_RATE, CLAIM_DAILY_CAP, CLAIM_MIN, SHOP_PRICES), then run this script again."
