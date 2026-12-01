// Sky Legend Flight: live multiplayer (other pilots) and chat, through the game server's WebSocket.
(function () {
  'use strict';
  var FS = window.FS, U = FS.U;
  var Sky = FS.Sky = { ws: null, id: null, others: {}, n: 0, chat: [], name: '', ac: 'jet', onChat: null, onCount: null, queue: [], lastSend: 0 };

  Sky.url = function () { return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'; };
  Sky.connect = function (name, ac) {
    Sky.name = name; Sky.ac = ac;
    if (Sky.ws && Sky.ws.readyState <= 1) { Sky.send({ t: 'sky_join', name: name, ac: ac }); return; }
    var ws; try { ws = new WebSocket(Sky.url()); } catch (e) { return; }
    Sky.ws = ws;
    ws.onopen = function () { Sky.send({ t: 'sky_join', name: Sky.name, ac: Sky.ac }); var q = Sky.queue; Sky.queue = []; q.forEach(Sky.send); };
    ws.onmessage = function (ev) {
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'sky_hello') { Sky.id = m.id; Sky.name = m.name; Sky.chat = m.chat || []; Sky.onChat && Sky.onChat(); }
      else if (m.t === 'sky_state') {
        var now = performance.now(), seen = {};
        m.pilots.forEach(function (p) { p.rx = now; seen[p.id] = 1; Sky.others[p.id] = p; });
        for (var k in Sky.others) if (!seen[k]) delete Sky.others[k];
        Sky.n = m.n; Sky.onCount && Sky.onCount(m.n);
      } else if (m.t === 'sky_chat') { Sky.chat.push(m); if (Sky.chat.length > 40) Sky.chat.shift(); Sky.onChat && Sky.onChat(m); }
    };
    ws.onclose = function () { if (Sky.ws === ws) { Sky.ws = null; Sky.others = {}; setTimeout(function () { if (Sky.name && !Sky.ws) Sky.connect(Sky.name, Sky.ac); }, 5000); } };
  };
  Sky.send = function (m) { if (Sky.ws && Sky.ws.readyState === 1) Sky.ws.send(JSON.stringify(m)); else if (m.t === 'sky_chat') Sky.queue.push(m); };
  Sky.sendPos = function (s) {
    var now = performance.now(); if (now - Sky.lastSend < 1000 || !s) return; Sky.lastSend = now;
    Sky.send({ t: 'sky_pos', lat: +s.lat.toFixed(6), lon: +s.lon.toFixed(6), alt: Math.round(s.h), hdg: +(s.psi * U.R2D).toFixed(1), pit: +s.th.toFixed(3), rol: +s.ph.toFixed(3),
               gs: +(s.V * Math.cos(s.gam)).toFixed(1), spd: Math.round(s.ias), ac: s.ac.id });
  };
  Sky.say = function (text) { text = String(text || '').trim().slice(0, 140); if (text) Sky.send({ t: 'sky_chat', text: text }); };
  // where each other pilot is now (moved forward from their last report)
  Sky.list = function () {
    var now = performance.now(), out = [];
    for (var k in Sky.others) {
      var o = Sky.others[k], dt = Math.min(3, (now - o.rx) / 1000), p = FS.geo.offset(o.lat, o.lon, o.hdg, o.gs * dt);
      out.push({ id: o.id, name: o.name, ac: o.ac, lat: p[0], lon: p[1], alt: o.alt, hdg: o.hdg, pit: o.pit, rol: o.rol, spd: o.spd });
    }
    return out;
  };
})();
