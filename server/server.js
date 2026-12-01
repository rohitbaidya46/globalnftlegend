// Ridge Rush race server: lobbies, synced race start, position relay, bots, ranks.
//   node server/server.js            (PORT=8080 by default)
//   STATIC=1 node server/server.js   also serves ../web for local testing
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 8080;
const WEB = path.join(__dirname, '..', 'web');
const MAX_PLAYERS = 4;
const QUICK_WAIT = +process.env.QUICK_WAIT || 8;      // seconds a quick-race lobby waits for humans
const START_DELAY = 4000;                              // ms countdown before GO
const RACE_DISTANCE = 1000;
const RACE_TIMEOUT = 240000;                           // ms
const MAX_SPEED = 45;                                  // m/s: no vehicle is this fast, so faster moves are cheats
const TICK = 100;                                      // ms

// ---- share the game's own track maths (core.js + data.js + terrain.js) ----
const ctx = { console, Math, Date };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['core.js', 'data.js', 'terrain.js']) vm.runInContext(fs.readFileSync(path.join(WEB, 'js', f), 'utf8'), ctx, { filename: f });
const RR = ctx.RR, STAGES = ctx.RR_STAGES, VEHICLES = ctx.RR_VEHICLES, OUTFITS = ctx.RR_OUTFITS;
const web3 = require('./web3').create({ STAGES, VEHICLES, OUTFITS });
const community = require('./community').create();
const sky = require('./sky').create();      // Sky Legend Flight: pilots + chat
const RANK_REWARD = [300, 200, 120, 80], DNF_REWARD = 40;
const stageIds = STAGES.map(s => s.id), vehicleIds = VEHICLES.map(v => v.id), outfitIds = OUTFITS.map(o => o.id);

const BOT_NAMES = ['Rusty Ravi', 'Turbo Tara', 'Pebble Pete', 'Zippy Zoe', 'Muddy Max', 'Comet Kai', 'Dusty Dee', 'Rocket Rin'];

// ---- helpers ----
const rooms = new Map();
let nextId = 1;
const clean = (s, n) => String(s || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, n);
const pick = (val, list, dflt) => (list.includes(val) ? val : dflt);
const num = (v, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0; };
function code4() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = Array.from(crypto.randomBytes(4), b => A[b % A.length]).join(''); } while (rooms.has(c));
  return c;
}
function send(p, msg) { if (!p.bot && p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); }
function broadcast(room, msg) { const s = JSON.stringify(msg); for (const p of room.players) if (!p.bot && p.ws.readyState === 1) p.ws.send(s); }
const publicPlayer = p => ({ id: p.id, name: p.name, vehicle: p.vehicle, skin: p.skin, outfit: p.outfit, bot: !!p.bot, mic: !!p.mic });
const humans = room => room.players.filter(p => !p.bot);

function lobbyUpdate(room, onlyIfChanged) {
  const startsIn = room.waitUntil ? Math.max(0, Math.ceil((room.waitUntil - Date.now()) / 1000)) : 0;
  const msg = JSON.stringify({ t: 'lobby', room: { code: room.code, private: room.private, hostId: room.hostId, stage: room.stage, startsIn, players: room.players.map(publicPlayer) } });
  if (onlyIfChanged && msg === room.lastLobby) return;
  room.lastLobby = msg;
  for (const p of room.players) if (!p.bot && p.ws.readyState === 1) p.ws.send(msg);
}

function createRoom(isPrivate, host) {
  const room = { code: code4(), private: isPrivate, hostId: host.id, stage: host.stage, players: [], phase: 'lobby',
                 waitUntil: 0, timer: null, order: [] };
  rooms.set(room.code, room);
  return room;
}

function join(room, p) {
  leave(p);
  room.players.push(p);
  p.room = room;
  if (!room.private) {
    if (!room.waitUntil) room.waitUntil = Date.now() + QUICK_WAIT * 1000;
    if (humans(room).length >= MAX_PLAYERS) room.waitUntil = Date.now();
    ensureTimer(room);
  }
  lobbyUpdate(room);
}

function leave(p) {
  const room = p.room;
  if (!room) return;
  p.room = null;
  if (room.phase === 'race') {
    p.dnf = true; p.left = true;
    checkRaceEnd(room);
  } else {
    room.players = room.players.filter(x => x !== p);
    if (room.hostId === p.id && humans(room).length) room.hostId = humans(room)[0].id;
  }
  if (!humans(room).some(x => !x.left)) closeRoom(room);
  else if (room.phase === 'lobby') lobbyUpdate(room);
}

function closeRoom(room) {
  clearInterval(room.timer);
  rooms.delete(room.code);
  for (const p of room.players) if (p.room === room) p.room = null;
}

function ensureTimer(room) {
  if (room.timer) return;
  room.timer = setInterval(() => tick(room), TICK);
}

function findQuickRoom(p) {
  for (const r of rooms.values()) if (!r.private && r.phase === 'lobby' && humans(r).length < MAX_PLAYERS) return r;
  return createRoom(false, p);
}

// ---- race ----
function startRace(room) {
  room.phase = 'race';
  room.waitUntil = 0;
  // fill empty places with computer racers
  const minRacers = room.private ? 2 : MAX_PLAYERS;
  while (room.players.length < minRacers) {
    const used = new Set(room.players.map(x => x.name));
    const name = BOT_NAMES.find(n => !used.has(n)) || 'Bot';
    room.players.push({ id: 'b' + nextId++, bot: true, name, vehicle: vehicleIds[Math.floor(Math.random() * vehicleIds.length)],
                        skin: Math.floor(Math.random() * 4), outfit: outfitIds[Math.floor(Math.random() * outfitIds.length)],
                        speed: 6.2 + Math.random() * 2.8, v: 0, x: 0, y: 0, a: 0, d: 0, stall: 0,
                        // computer racers make mistakes too: 0-2 crashes somewhere on the track
                        crashes: [0, 1].filter(() => Math.random() < 0.45).map(() => 120 + Math.random() * 800).sort((a, b) => a - b) });
  }
  room.seed = Math.floor(Math.random() * 2147483647);
  room.track = new RR.TerrainMath(STAGES.find(s => s.id === room.stage) || STAGES[0], room.seed, {});
  room.startAt = Date.now() + START_DELAY;
  room.order = [];
  for (const p of room.players) { p.finished = 0; p.time = 0; p.dnf = false; p.d = 0; p.x = 0; p.lastSeen = Date.now(); p.lastMove = 0; p.cheats = 0; }
  for (const b of room.players.filter(x => x.bot)) {
    const v = VEHICLES.find(vv => vv.id === b.vehicle);
    b.lift = -Math.min(...v.wheels.map(w => w.y - w.r)) + 0.05;
    b.y = room.track.surface(0) + b.lift;
  }
  broadcast(room, { t: 'start', seed: room.seed, stage: room.stage, distance: RACE_DISTANCE, startIn: START_DELAY,
                    players: room.players.map(publicPlayer) });
  ensureTimer(room);
}

function finish(room, p, time) {
  if (p.finished || p.dnf) return;
  room.order.push(p);
  p.finished = room.order.length;
  p.time = time;
  broadcast(room, { t: 'rank', id: p.id, rank: p.finished, time });
  checkRaceEnd(room);
}

function checkRaceEnd(room) {
  if (room.phase !== 'race') return;
  const active = room.players.filter(p => !p.bot && !p.left);
  const humansDone = active.every(p => p.finished || p.dnf);
  const timeUp = Date.now() - room.startAt > RACE_TIMEOUT;
  if (humansDone && active.length) {
    // every human is done: finish the computer racers at their projected times, slowest last
    const now = (Date.now() - room.startAt) / 1000;
    room.players.filter(b => b.bot && !b.finished)
      .map(b => ({ b, t: now + b.stall + b.crashes.length * 3.2 + Math.max(0, RACE_DISTANCE - b.x) / Math.max(1, b.v || b.speed) }))
      .sort((p, q) => p.t - q.t)
      .forEach(o => { o.b.d = RACE_DISTANCE; finish(room, o.b, +o.t.toFixed(1)); });
  }
  if (!active.length || timeUp || room.players.every(p => p.finished || p.dnf)) return endRace(room);
}

function endRace(room) {
  room.phase = 'results';
  const list = room.players.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finished - b.finished;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.d - a.d;
  }).map(p => ({ id: p.id, name: p.name, bot: !!p.bot, dist: Math.floor(Math.min(p.d, RACE_DISTANCE)), time: p.time || 0, dnf: !p.finished }));
  broadcast(room, { t: 'results', list });
  // signed-in players earn their race reward on the server (it decides the ranks, so it can't be faked)
  if (web3.enabled) list.forEach((r, i) => {
    const p = room.players.find(x => x.id === r.id);
    if (p && !p.bot && p.auth) web3.raceReward(p.auth, r.dnf ? DNF_REWARD : (RANK_REWARD[i] || DNF_REWARD));
  });
  closeRoom(room);
}

function tick(room) {
  const now = Date.now();
  if (room.phase === 'lobby') {
    if (room.waitUntil && now >= room.waitUntil) startRace(room);
    else if (!room.private) lobbyUpdate(room, true);
    return;
  }
  if (room.phase !== 'race') return;
  const dt = TICK / 1000;
  if (now >= room.startAt) {
    for (const b of room.players) {
      if (!b.bot || b.finished) continue;
      const tr = room.track, slope = (tr.surface(b.x + 1) - tr.surface(b.x - 1)) / 2;
      if (b.stall > 0) {   // crashed: tipped over for a few seconds, then back on the wheels
        b.stall -= dt; b.v = 0;
        b.a = b.stall > 1 ? Math.atan(slope) + 1.9 : Math.atan(slope);
        b.y = tr.surface(b.x) + b.lift;
        continue;
      }
      if (b.crashes.length && b.x >= b.crashes[0]) { b.crashes.shift(); b.stall = 2.6 + Math.random() * 1.4; b.x = Math.max(0, b.x - 2); b.d = b.x; continue; }
      const target = b.speed * (1 - Math.max(-0.35, Math.min(0.6, slope * 1.4))) * (0.92 + 0.16 * Math.sin(now / 1700 + b.speed));
      b.v += (target - b.v) * Math.min(1, dt * 1.5);
      b.x += b.v * dt; b.d = b.x;
      b.y = tr.surface(b.x) + b.lift;
      b.a = Math.atan(slope);
      if (b.x >= RACE_DISTANCE) finish(room, b, (now - room.startAt) / 1000);
    }
  }
  // humans who vanished without a goodbye
  for (const p of room.players) if (!p.bot && !p.left && !p.finished && !p.dnf && now - p.lastSeen > 15000) { p.dnf = true; }
  const states = room.players.map(p => ({ id: p.id, x: +(+p.x).toFixed(2), y: +(+p.y).toFixed(2), a: +(+p.a).toFixed(3), d: Math.floor(p.d) }));
  broadcast(room, { t: 's', p: states });
  checkRaceEnd(room);
}

// ---- messages ----
function onMessage(p, m) {
  if (m.t.startsWith('sky_')) { sky.handle(p, m); return; }
  switch (m.t) {
    case 'quick': case 'create': case 'join': {
      p.name = clean(m.name, 14) || 'Racer';
      p.vehicle = pick(m.vehicle, vehicleIds, 'jeep');
      p.skin = Math.floor(num(m.skin, 0, 3));
      p.outfit = pick(m.outfit, outfitIds, 'classic');
      p.stage = pick(m.stage, stageIds, 'meadow');
      p.auth = typeof m.auth === 'string' ? m.auth.slice(0, 64) : null;
      if (m.t === 'quick') join(findQuickRoom(p), p);
      else if (m.t === 'create') { leave(p); const r = createRoom(true, p); join(r, p); r.hostId = p.id; lobbyUpdate(r); ensureTimer(r); }
      else {
        const r = rooms.get(clean(m.code, 4).toUpperCase());
        if (!r || !r.private) return send(p, { t: 'error', code: 'no_room' });
        if (r.phase !== 'lobby' || r.players.length >= MAX_PLAYERS) return send(p, { t: 'error', code: 'room_full' });
        join(r, p);
      }
      break;
    }
    case 'start':
      if (p.room && p.room.private && p.room.hostId === p.id && p.room.phase === 'lobby') startRace(p.room);
      break;
    case 'leave': leave(p); break;
    case 'rtc': {
      // voice chat signalling: relay WebRTC offers/answers/candidates between humans in the same room
      const room = p.room;
      if (!room || typeof m.to !== 'string' || !m.data || JSON.stringify(m.data).length > 12000) break;
      const to = room.players.find(x => x.id === m.to && !x.bot && !x.left);
      if (to) send(to, { t: 'rtc', from: p.id, data: m.data });
      break;
    }
    case 'mic':
      p.mic = !!m.on;
      if (p.room && p.room.phase === 'lobby') lobbyUpdate(p.room);
      else if (p.room) broadcast(p.room, { t: 'mic', id: p.id, on: p.mic });
      break;
    case 's':
      if (p.room && p.room.phase === 'race' && !p.finished && !p.dnf) {
        const now = Date.now(), room = p.room;
        // nobody moves before GO, and nobody moves faster than MAX_SPEED (plus a little for network lag)
        const since = Math.max(0, (now - Math.max(room.startAt, p.lastMove || room.startAt)) / 1000);
        const allowed = now < room.startAt ? 1 : MAX_SPEED * since + 6;
        let d = num(m.d, 0, 5000), x = num(m.x, -50, 5000);
        if (d > p.d + allowed) { d = p.d + allowed; p.cheats++; }
        if (x > p.x + allowed) x = p.x + allowed;
        p.x = x; p.y = num(m.y, -2000, 2000); p.a = num(m.a, -1e4, 1e4); p.d = Math.max(p.d, d);
        p.lastSeen = p.lastMove = now;
      }
      break;
    case 'finish':
      // the server's own clock decides the finish time, so it can't be faked
      if (p.room && p.room.phase === 'race' && p.d >= RACE_DISTANCE * 0.97) finish(p.room, p, +((Date.now() - p.room.startAt) / 1000).toFixed(2));
      break;
    case 'dnf':
      if (p.room && p.room.phase === 'race' && !p.finished) { p.dnf = true; p.d = Math.max(p.d, Math.min(num(m.d, 0, 5000), p.d + 10)); checkRaceEnd(p.room); }
      break;
  }
}

// ---- HTTP (+ optional static files) and WebSocket ----
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok ' + rooms.size); }
  if (req.url === '/api/sky') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ pilots: sky.count() })); }
  if (req.url.startsWith('/api/')) {
    return Promise.resolve(community.handle(req, res, req.url)).then(handled => {
      if (handled !== null && handled !== undefined) return;
      if (web3.enabled) return web3.handle(req, res, req.url);
      res.writeHead(req.url === '/api/config' ? 200 : 404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ enabled: false }));
    }).catch(e => { console.error('[api]', e.message); if (!res.headersSent) { res.writeHead(500); res.end('{}'); } });
  }
  if (!process.env.STATIC) { res.writeHead(404); return res.end(); }
  let rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(WEB, rel));
  if (!file.startsWith(WEB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16384 });
wss.on('connection', ws => {
  const p = { id: 'p' + nextId++, ws, name: 'Racer', room: null, lastSeen: Date.now() };
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', data => { let m; try { m = JSON.parse(data); } catch (e) { return; } if (m && typeof m.t === 'string') onMessage(p, m); });
  ws.on('close', () => { leave(p); sky.leave(p); });
  send(p, { t: 'welcome', id: p.id });
});
setInterval(() => wss.clients.forEach(ws => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; ws.ping(); }), 30000);

server.listen(PORT, () => console.log('Ridge Rush race server on :' + PORT + (process.env.STATIC ? ' (serving web/)' : '')));
