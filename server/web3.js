// Ridge Rush web3: wallet sign-in, NLT Points ledger, on-chain verified purchases, NLT token claims.
// Everything is configured with environment variables (deploy/.env); disabled until NLT_ADDRESS,
// CREATOR_WALLET and RPC_URL are set. The payout wallet holds only the claim budget you send it.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ethers } = require('ethers');

const CHAINS = {
  1: { name: 'Ethereum', explorer: 'https://etherscan.io', rpc: 'https://ethereum-rpc.publicnode.com' },
  8453: { name: 'Base', explorer: 'https://basescan.org', rpc: 'https://mainnet.base.org' },
  84532: { name: 'Base Sepolia (test)', explorer: 'https://sepolia.basescan.org', rpc: 'https://sepolia.base.org' },
  11155111: { name: 'Sepolia (test)', explorer: 'https://sepolia.etherscan.io', rpc: 'https://ethereum-sepolia-rpc.publicnode.com' },
};

const env = process.env;
const CHAIN_ID = parseInt(env.CHAIN_ID || '8453', 10);
const CHAIN = CHAINS[CHAIN_ID] || { name: env.CHAIN_NAME || 'Chain ' + CHAIN_ID, explorer: env.EXPLORER_URL || '', rpc: '' };
const RPC_URL = env.RPC_URL || CHAIN.rpc;
const NLT_ADDRESS = (env.NLT_ADDRESS || '').trim();
const CREATOR_WALLET = (env.CREATOR_WALLET || '').trim();
const PAYOUT_KEY = (env.PAYOUT_PRIVATE_KEY || '').trim();
const DATA_DIR = env.DATA_DIR || '/data';
const CFG = {
  claimRate: Number(env.CLAIM_RATE || 0.1),          // NLT tokens per NLT Point
  claimDailyCap: Number(env.CLAIM_DAILY_CAP || 200), // tokens per wallet per day
  claimMin: Number(env.CLAIM_MIN || 10),             // minimum tokens per claim
  earnDailyCap: Number(env.EARN_DAILY_CAP || 5000),  // points per wallet per day
  earnMaxReport: Number(env.EARN_MAX_REPORT || 4000),
  earnMinInterval: Number(env.EARN_MIN_INTERVAL || 15), // seconds between reports
  confirmations: Number(env.PURCHASE_CONFIRMATIONS || 1),
};

const VALID = (a) => { try { return ethers.isAddress(a) && a !== ethers.ZeroAddress; } catch (e) { return false; } };
const enabled = VALID(NLT_ADDRESS) && VALID(CREATOR_WALLET) && !!RPC_URL;

// ---------------- shop catalogue (prices in ETH; override with SHOP_PRICES='{"veh:monster":"0.002"}')
function buildShop(game) {
  const items = [];
  const vPrice = { dirtbike: '0.0005', tractor: '0.0008', racekart: '0.0012', monster: '0.0018', rover: '0.0025' };
  game.VEHICLES.forEach(v => { if (v.unlockCost > 0) items.push({ id: 'veh:' + v.id, kind: 'vehicle', ref: v.id, name: v.name, priceEth: vPrice[v.id] || '0.001' }); });
  game.OUTFITS.forEach(o => { if (o.cost > 0) items.push({ id: (o.character ? 'char:' : 'outfit:') + o.id, kind: 'character', ref: o.id, name: o.character ? o.id[0].toUpperCase() + o.id.slice(1) : 'Pip ' + o.id, priceEth: o.character ? '0.0006' : '0.0003' }); });
  game.VEHICLES.forEach(v => items.push({ id: 'skins:' + v.id, kind: 'skins', ref: v.id, name: v.name + ' colours', priceEth: '0.0003' }));
  game.STAGES.forEach(s => { if (s.unlockCost > 0) items.push({ id: 'stage:' + s.id, kind: 'stage', ref: s.id, name: s.name, priceEth: '0.0005' }); });
  let over = {};
  try { over = env.SHOP_PRICES ? JSON.parse(env.SHOP_PRICES) : {}; } catch (e) { console.warn('[web3] SHOP_PRICES is not valid JSON'); }
  items.forEach(it => { if (over[it.id]) it.priceEth = String(over[it.id]); it.priceWei = ethers.parseEther(it.priceEth).toString(); });
  return items.filter(it => it.priceEth !== '0' && over[it.id] !== 'off');
}

// ---------------- tiny JSON store (atomic writes)
function Store(file) {
  this.file = file;
  this.data = { accounts: {}, sessions: {}, usedTx: {} };
  try { this.data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* new store */ }
  this.saving = Promise.resolve();
}
Store.prototype.save = function () {
  const json = JSON.stringify(this.data);
  const tmp = this.file + '.tmp';
  this.saving = this.saving.then(() => fs.promises.writeFile(tmp, json)).then(() => fs.promises.rename(tmp, this.file)).catch(e => console.error('[web3] save failed', e.message));
  return this.saving;
};
Store.prototype.account = function (addr) {
  const a = this.data.accounts[addr] || (this.data.accounts[addr] = { earned: 0, claimedPoints: 0, claimedTokens: 0, purchases: [], days: {}, claims: [] });
  return a;
};

const today = () => new Date().toISOString().slice(0, 10);

function create(game) {
  const shop = buildShop(game);
  const api = { enabled, handle, raceReward, addressForToken };
  if (!enabled) {
    console.log('[web3] disabled (set NLT_ADDRESS, CREATOR_WALLET and RPC_URL to enable)');
    return api;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const store = new Store(path.join(DATA_DIR, 'web3.json'));
  const provider = new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID, { staticNetwork: true });
  const ERC20 = ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)', 'function symbol() view returns (string)', 'function transfer(address,uint256) returns (bool)'];
  const nltRead = new ethers.Contract(NLT_ADDRESS, ERC20, provider);
  const payout = PAYOUT_KEY ? new ethers.Wallet(PAYOUT_KEY, provider) : null;
  const nltWrite = payout ? new ethers.Contract(NLT_ADDRESS, ERC20, payout) : null;
  const nonces = new Map();
  const locks = new Set();
  let token = { symbol: 'NLT', decimals: 18 };
  nltRead.symbol().then(s => { token.symbol = s; }).catch(() => {});
  nltRead.decimals().then(d => { token.decimals = Number(d); }).catch(() => {});
  console.log('[web3] enabled on ' + CHAIN.name + ' (chain ' + CHAIN_ID + '), NLT ' + NLT_ADDRESS + ', creator ' + CREATOR_WALLET + (payout ? ', payout ' + payout.address : ', NO payout wallet (claims off)'));

  function session(req) {
    const h = req.headers.authorization || '';
    const t = h.startsWith('Bearer ') ? h.slice(7) : '';
    const s = t && store.data.sessions[t];
    if (!s || s.exp < Date.now()) return null;
    return s.addr;
  }
  function addressForToken(t) { const s = t && store.data.sessions[t]; return s && s.exp > Date.now() ? s.addr : null; }

  function day(acc) {
    const d = today();
    if (!acc.days[d]) { acc.days = { [d]: { earned: 0, claimed: 0 } }; }
    return acc.days[d];
  }
  function credit(addr, points, source) {
    const acc = store.account(addr), d = day(acc);
    const room = Math.max(0, CFG.earnDailyCap - d.earned);
    const add = Math.max(0, Math.min(Math.floor(points), room));
    acc.earned += add; d.earned += add;
    acc.lastEarn = Date.now();
    store.save();
    return add;
  }
  function raceReward(tokenStr, points) { const a = addressForToken(tokenStr); return a ? credit(a, points, 'race') : 0; }

  function me(addr) {
    const acc = store.account(addr), d = day(acc);
    const claimablePoints = Math.max(0, acc.earned - acc.claimedPoints);
    const claimableTokens = Math.min(claimablePoints * CFG.claimRate, Math.max(0, CFG.claimDailyCap - d.claimed));
    return {
      address: addr, earned: acc.earned, claimedPoints: acc.claimedPoints, claimedTokens: acc.claimedTokens,
      claimablePoints, claimableTokens: Math.floor(claimableTokens * 1000) / 1000, todayEarned: d.earned, todayClaimed: d.claimed,
      purchases: acc.purchases, claims: acc.claims.slice(-5)
    };
  }

  async function handle(req, res, url) {
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
    try {
      if (url === '/api/config') {
        return send(200, { enabled: true, chainId: CHAIN_ID, chainName: CHAIN.name, explorer: CHAIN.explorer, rpcUrl: RPC_URL,
          nlt: { address: NLT_ADDRESS, symbol: token.symbol, decimals: token.decimals }, creator: CREATOR_WALLET,
          claims: !!payout, claim: { rate: CFG.claimRate, dailyCap: CFG.claimDailyCap, min: CFG.claimMin, earnDailyCap: CFG.earnDailyCap }, shop });
      }
      const body = req.method === 'POST' ? await readJson(req) : {};
      if (url.startsWith('/api/nonce')) {
        const addr = (new URLSearchParams(url.split('?')[1] || '').get('address') || '').toLowerCase();
        if (!VALID(addr)) return send(400, { error: 'bad_address' });
        const nonce = crypto.randomBytes(12).toString('hex');
        const message = 'Sign in to Ridge Rush\n\nWallet: ' + ethers.getAddress(addr) + '\nNonce: ' + nonce + '\nIssued: ' + new Date().toISOString() +
                        '\n\nThis only proves you own the wallet. It costs nothing and sends no transaction.';
        nonces.set(addr, { message, exp: Date.now() + 5 * 60000 });
        return send(200, { message });
      }
      if (url === '/api/login') {
        const addr = String(body.address || '').toLowerCase(), n = nonces.get(addr);
        if (!n || n.exp < Date.now()) return send(400, { error: 'nonce_expired' });
        let signer;
        try { signer = ethers.verifyMessage(n.message, String(body.signature || '')).toLowerCase(); } catch (e) { return send(400, { error: 'bad_signature' }); }
        if (signer !== addr) return send(401, { error: 'bad_signature' });
        nonces.delete(addr);
        const t = crypto.randomBytes(24).toString('hex');
        store.data.sessions[t] = { addr, exp: Date.now() + 30 * 86400000 };
        for (const k of Object.keys(store.data.sessions)) if (store.data.sessions[k].exp < Date.now()) delete store.data.sessions[k];
        store.save();
        return send(200, { token: t, me: me(addr) });
      }
      const addr = session(req);
      if (!addr) return send(401, { error: 'login_required' });

      if (url === '/api/me') {
        const out = me(addr);
        try { out.nltBalance = ethers.formatUnits(await nltRead.balanceOf(addr), token.decimals); } catch (e) { out.nltBalance = null; }
        return send(200, out);
      }
      if (url === '/api/earn') {
        const acc = store.account(addr);
        if (acc.lastEarn && Date.now() - acc.lastEarn < CFG.earnMinInterval * 1000) return send(429, { error: 'too_fast', me: me(addr) });
        const pts = Math.max(0, Math.min(CFG.earnMaxReport, Math.floor(Number(body.points) || 0)));
        const added = credit(addr, pts, String(body.source || 'run'));
        return send(200, { added, me: me(addr) });
      }
      if (url === '/api/purchase') {
        const item = shop.find(i => i.id === body.itemId);
        const hash = String(body.txHash || '').toLowerCase();
        if (!item) return send(400, { error: 'unknown_item' });
        if (!/^0x[0-9a-f]{64}$/.test(hash)) return send(400, { error: 'bad_tx' });
        if (store.data.usedTx[hash]) return send(409, { error: 'tx_used' });
        const acc = store.account(addr);
        if (acc.purchases.includes(item.id)) return send(200, { ok: true, me: me(addr) });
        const tx = await provider.getTransaction(hash);
        if (!tx) return send(202, { pending: true });
        const rc = await provider.getTransactionReceipt(hash);
        if (!rc) return send(202, { pending: true });
        const conf = (await provider.getBlockNumber()) - rc.blockNumber + 1;
        if (conf < CFG.confirmations) return send(202, { pending: true });
        if (rc.status !== 1) return send(400, { error: 'tx_failed' });
        if (!tx.to || tx.to.toLowerCase() !== CREATOR_WALLET.toLowerCase()) return send(400, { error: 'wrong_recipient' });
        if (tx.from.toLowerCase() !== addr) return send(400, { error: 'wrong_sender' });
        if (BigInt(tx.value) < BigInt(item.priceWei)) return send(400, { error: 'too_little' });
        if (tx.chainId !== undefined && tx.chainId !== null && Number(tx.chainId) !== CHAIN_ID) return send(400, { error: 'wrong_chain' });
        store.data.usedTx[hash] = { addr, item: item.id, at: Date.now() };
        acc.purchases.push(item.id);
        await store.save();
        return send(200, { ok: true, me: me(addr) });
      }
      if (url === '/api/claim') {
        if (!payout) return send(503, { error: 'claims_off' });
        if (locks.has(addr)) return send(409, { error: 'claim_in_progress' });
        locks.add(addr);
        try {
          const acc = store.account(addr), d = day(acc), m = me(addr);
          const tokens = Math.floor(m.claimableTokens * 1000) / 1000;
          if (tokens < CFG.claimMin) return send(400, { error: 'below_min', me: m });
          const points = Math.ceil(tokens / CFG.claimRate);
          const amount = ethers.parseUnits(tokens.toFixed(3), token.decimals);
          const bal = await nltRead.balanceOf(payout.address);
          if (bal < amount) return send(503, { error: 'payout_empty' });
          // reserve first so a crash can never pay twice
          acc.claimedPoints += points; acc.claimedTokens += tokens; d.claimed += tokens;
          const rec = { tokens, points, at: Date.now(), hash: null, status: 'sending' };
          acc.claims.push(rec);
          await store.save();
          let tx;
          try { tx = await nltWrite.transfer(addr, amount); }
          catch (e) {
            acc.claimedPoints -= points; acc.claimedTokens -= tokens; d.claimed -= tokens; rec.status = 'failed';
            await store.save();
            console.error('[web3] claim transfer failed', e.shortMessage || e.message);
            return send(502, { error: 'transfer_failed' });
          }
          rec.hash = tx.hash; rec.status = 'sent';
          await store.save();
          tx.wait(1).then(r => { rec.status = r && r.status === 1 ? 'confirmed' : 'failed'; store.save(); }).catch(() => {});
          return send(200, { hash: tx.hash, tokens, explorer: CHAIN.explorer ? CHAIN.explorer + '/tx/' + tx.hash : '', me: me(addr) });
        } finally { locks.delete(addr); }
      }
      return send(404, { error: 'not_found' });
    } catch (e) {
      console.error('[web3]', e.shortMessage || e.message);
      return send(500, { error: 'server_error' });
    }
  }
  return api;
}

function readJson(req) {
  return new Promise((resolve) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 8192) { req.destroy(); resolve({}); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')); } catch (e) { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

// disabled stub so the rest of the server works without web3
function handleDisabled(req, res) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ enabled: false })); }

module.exports = { create, handleDisabled, CHAINS };
