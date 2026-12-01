// Sky Legend Flight multiplayer: who is flying where, plus a simple chat.
// Runs inside the race server (same WebSocket /ws). Every second each pilot gets the pilots near them.
'use strict';

const MAX_NEAR = 40;              // pilots sent to each player (the nearest)
const NEAR_DEG = 6;               // ~600 km box
const CHAT_KEEP = 25;
const BAD = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|nigg\w*|fag\w*|rape\w*|madarchod|behenchod|bhenchod|chutiya|randi)\b/gi;
const AIRCRAFT = ['trainer', 'turboprop', 'jet', 'bizjet', 'heavy', 'fighter', 'heli'];

function create() {
  const pilots = new Map();
  const chat = [];
  const clean = (s, n) => String(s || '').replace(/[<>\u0000-\u001f​-‏‪-‮]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
  const num = (v, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0; };
  const sendTo = (p, msg) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); };

  function handle(p, m) {
    if (m.t === 'sky_join') {
      const name = clean(m.name, 14).replace(BAD, '***') || 'PILOT-' + Math.floor(Math.random() * 900 + 100);
      pilots.set(p.id, { id: p.id, ws: p.ws, name, ac: AIRCRAFT.includes(m.ac) ? m.ac : 'jet', lat: 0, lon: 0, alt: 0, hdg: 0, pit: 0, rol: 0, spd: 0, gs: 0, at: 0, ready: false, lastChat: 0 });
      sendTo(p, { t: 'sky_hello', id: p.id, name, chat: chat.slice(-12) });
      return true;
    }
    const me = pilots.get(p.id);
    if (!me) return m.t && m.t.startsWith('sky_');
    if (m.t === 'sky_pos') {
      me.lat = num(m.lat, -90, 90); me.lon = num(m.lon, -180, 180); me.alt = num(m.alt, -500, 20000);
      me.hdg = num(m.hdg, -10, 370); me.pit = num(m.pit, -3.2, 3.2); me.rol = num(m.rol, -3.2, 3.2);
      me.gs = num(m.gs, 0, 600); me.spd = num(m.spd, 0, 1000); me.at = Date.now(); me.ready = true;
      if (m.ac && AIRCRAFT.includes(m.ac)) me.ac = m.ac;
      return true;
    }
    if (m.t === 'sky_chat') {
      const now = Date.now();
      if (now - me.lastChat < 1500) return true;          // max one message every 1.5 s
      const text = clean(m.text, 140).replace(BAD, '***');
      if (!text) return true;
      me.lastChat = now;
      const msg = { t: 'sky_chat', name: me.name, text, at: now };
      chat.push(msg); if (chat.length > CHAT_KEEP) chat.shift();
      for (const o of pilots.values()) sendTo(o, msg);
      return true;
    }
    if (m.t === 'sky_leave') { pilots.delete(p.id); return true; }
    return false;
  }
  function leave(p) { pilots.delete(p.id); }

  setInterval(() => {
    const now = Date.now(), list = [];
    for (const [id, o] of pilots) { if (o.ws.readyState !== 1) pilots.delete(id); else if (o.ready && now - o.at < 15000) list.push(o); }
    for (const me of list) {
      const near = [];
      for (const o of list) {
        if (o === me) continue;
        const dlat = Math.abs(o.lat - me.lat), dlon = Math.abs(((o.lon - me.lon + 540) % 360) - 180);
        if (dlat < NEAR_DEG && dlon < NEAR_DEG / Math.max(0.2, Math.cos(me.lat * Math.PI / 180))) near.push([dlat * dlat + dlon * dlon, o]);
      }
      near.sort((a, b) => a[0] - b[0]);
      sendTo(me, { t: 'sky_state', n: list.length, pilots: near.slice(0, MAX_NEAR).map(([, o]) => ({ id: o.id, name: o.name, ac: o.ac, lat: o.lat, lon: o.lon, alt: o.alt, hdg: o.hdg, pit: o.pit, rol: o.rol, gs: o.gs, spd: o.spd })) });
    }
  }, 1000).unref();

  return { handle, leave, count: () => { let n = 0; for (const o of pilots.values()) if (o.ready) n++; return n; } };
}
module.exports = { create };
