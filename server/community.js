// Ridge Rush community API (works with or without web3):
//   GET/POST /api/lb    weekly event leaderboard (everyone drives the same track that week)
//   GET/POST /api/save  cloud save under a private code (move progress to another phone)
//   GET      /api/ice   voice chat relay (TURN) settings, if TURN_URLS is set
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || '/data';
const EPOCH = Date.UTC(2024, 0, 1);
const weekIndex = () => Math.floor((Date.now() - EPOCH) / (7 * 86400000));
const MAX_SPEED = 45;            // m/s, faster than any vehicle can really go
const LB_SIZE = 100, LB_SHOW = 20;
const SAVE_MAX = 64 * 1024;
const CODE_RE = /^[A-Z2-9]{10}$/;

function create() {
  try { fs.mkdirSync(path.join(DATA_DIR, 'saves'), { recursive: true }); fs.accessSync(path.join(DATA_DIR, 'saves'), fs.constants.W_OK); }
  catch (e) {
    console.error('[community] ' + DATA_DIR + ' is not writable (' + e.code + '): leaderboard and cloud save are off');
    return { handle: async (req, res, url) => url.startsWith('/api/lb') || url.startsWith('/api/save') ? (res.writeHead(503, { 'content-type': 'application/json' }), res.end('{"error":"storage_off"}'), true) : null };
  }
  const lbFile = path.join(DATA_DIR, 'leaderboard.json');
  let lb = {};
  try { lb = JSON.parse(fs.readFileSync(lbFile, 'utf8')); } catch (e) { lb = {}; }
  let lbSaving = Promise.resolve();
  const saveLb = () => {
    const json = JSON.stringify(lb);
    lbSaving = lbSaving.then(() => fs.promises.writeFile(lbFile + '.tmp', json)).then(() => fs.promises.rename(lbFile + '.tmp', lbFile)).catch(e => console.error('[lb] save failed', e.message));
  };
  // simple per-IP rate limit
  const hits = new Map();
  const limited = (ip, kind, max, windowMs) => {
    const k = kind + ip, now = Date.now(), h = (hits.get(k) || []).filter(t => now - t < windowMs);
    h.push(now); hits.set(k, h);
    return h.length > max;
  };
  setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (!h.some(t => now - t < 3600000)) hits.delete(k); }, 600000).unref();

  const clean = (s, n) => String(s || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, n);
  function board(week, pid) {
    const list = (lb[week] || []);
    const out = { week, top: list.slice(0, LB_SHOW).map(e => ({ name: e.name, dist: e.dist, me: e.pid === pid })), prize: process.env.LB_PRIZE || '' };
    const i = pid ? list.findIndex(e => e.pid === pid) : -1;
    if (i >= 0) out.mine = { rank: i + 1, dist: list[i].dist };
    out.players = list.length;
    return out;
  }

  async function handle(req, res, url) {
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); return true; };
    const ip = (req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress || '';   // the proxy appends the real address last
    const q = new URLSearchParams(url.split('?')[1] || '');
    const route = url.split('?')[0];
    if (route === '/api/ice') {
      const urls = (process.env.TURN_URLS || '').split(',').map(s => s.trim()).filter(Boolean);
      const ice = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
      if (urls.length) ice.push({ urls, username: process.env.TURN_USER || '', credential: process.env.TURN_PASS || '' });
      return send(200, { iceServers: ice });
    }
    if (route === '/api/lb') {
      const week = weekIndex();
      if (req.method !== 'POST') return send(200, board(week, clean(q.get('pid'), 32)));
      if (limited(ip, 'lb', 12, 60000)) return send(429, { error: 'too_fast' });
      const b = await readJson(req);
      const pid = clean(b.pid, 32), dist = Math.floor(+b.dist || 0), time = +b.time || 0;
      if (!/^[0-9a-f]{24}$/.test(pid)) return send(400, { error: 'bad_pid' });
      if (+b.week !== week) return send(400, { error: 'old_week', ...board(week, pid) });
      // a distance has to be possible in the time it took
      if (!(dist > 0 && time > 0 && time < 3600 && dist <= 30 + time * MAX_SPEED)) return send(400, { error: 'not_possible', ...board(week, pid) });
      const list = lb[week] || (lb[week] = []);
      const name = clean(b.name, 14) || 'Pip';
      const cur = list.find(e => e.pid === pid);
      if (cur) { cur.name = name; if (dist > cur.dist) { cur.dist = dist; cur.at = Date.now(); } }
      else list.push({ pid, name, dist, at: Date.now() });
      list.sort((a, c) => c.dist - a.dist || a.at - c.at);
      list.length = Math.min(list.length, LB_SIZE);
      for (const w of Object.keys(lb)) if (+w < week - 4) delete lb[w];
      saveLb();
      return send(200, board(week, pid));
    }
    if (route === '/api/save') {
      if (req.method !== 'POST') {
        if (limited(ip, 'sg', 20, 600000)) return send(429, { error: 'too_fast' });
        const code = clean(q.get('code'), 12).toUpperCase();
        if (!CODE_RE.test(code)) return send(400, { error: 'bad_code' });
        try { return send(200, { data: JSON.parse(await fs.promises.readFile(path.join(DATA_DIR, 'saves', code + '.json'), 'utf8')) }); }
        catch (e) { return send(404, { error: 'no_save' }); }
      }
      if (limited(ip, 'sp', 30, 3600000)) return send(429, { error: 'too_fast' });
      const b = await readJson(req);
      if (!b.data || typeof b.data !== 'object') return send(400, { error: 'no_data' });
      const json = JSON.stringify(b.data);
      if (json.length > SAVE_MAX) return send(413, { error: 'too_big' });
      let code = clean(b.code, 12).toUpperCase();
      if (!CODE_RE.test(code)) code = newCode();
      const file = path.join(DATA_DIR, 'saves', code + '.json');
      await fs.promises.writeFile(file + '.tmp', json);
      await fs.promises.rename(file + '.tmp', file);
      return send(200, { code });
    }
    return null;
  }
  return { handle };
}

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(10), b => A[b % A.length]).join('');
}
function readJson(req) {
  return new Promise((resolve) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 80 * 1024) { req.destroy(); resolve({}); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')); } catch (e) { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}
module.exports = { create };
