// Ridge Rush: things that bring players back. Daily gift + login streak, daily missions,
// the weekly event (same track for everyone, with a leaderboard), best-run ghosts and cloud save.
// Pure logic + small server calls; game.js draws the UI.
(function () {
  'use strict';
  var RR = window.RR;
  function D() { return RR.Save.data; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ------------------------------------------------------------------ daily gift + missions
  var GIFTS = [100, 150, 200, 300, 400, 500, 1000];
  var MISSIONS = [
    { type: 'dist_total', key: 'm_dist_total', targets: [1500, 2500, 4000] },
    { type: 'dist_run', key: 'm_dist_run', targets: [400, 700, 1100] },
    { type: 'flips', key: 'm_flips', targets: [2, 4, 7] },
    { type: 'points_run', key: 'm_points_run', targets: [300, 600, 1000] },
    { type: 'fuel', key: 'm_fuel', targets: [4, 7, 10] },
    { type: 'air', key: 'm_air', targets: [8, 15, 25] },
    { type: 'level', key: 'm_level', targets: [1, 2, 3] },
    { type: 'race', key: 'm_race', targets: [1, 1, 2] },
    { type: 'event', key: 'm_event', targets: [1, 2, 3] }
  ];
  var REWARD = [150, 250, 400];

  function daily() {
    var d = D(), today = dayKey();
    if (!d.daily || d.daily.day !== today) {
      var old = d.daily || {};
      var r = RR.rng(hashStr(today + ':' + (d.pid || '')));
      var pool = MISSIONS.slice(), list = [];
      for (var i = 0; i < 3; i++) {
        var m = pool.splice(Math.floor(r() * pool.length), 1)[0];
        list.push({ type: m.type, key: m.key, target: m.targets[i], reward: REWARD[i], progress: 0, claimed: false });
      }
      d.daily = { day: today, missions: list, giftDay: old.giftDay || '', streak: old.streak || 0 };
      RR.Save.save();
    }
    return d.daily;
  }
  function yesterday() { var t = new Date(); t.setDate(t.getDate() - 1); return dayKey(t); }
  function giftReady() { return daily().giftDay !== dayKey(); }
  // the streak you would be on if you claimed today
  function nextStreak() { var dl = daily(); return dl.giftDay === yesterday() ? dl.streak + 1 : 1; }
  function giftAmount(streak) { return GIFTS[Math.min(streak, GIFTS.length) - 1]; }
  function claimGift() {
    if (!giftReady()) return 0;
    var dl = daily(), s = nextStreak(), amt = giftAmount(s);
    dl.streak = s; dl.giftDay = dayKey();
    return amt;
  }
  function done(m) { return m.progress >= m.target; }
  // returns the missions that became complete with this update
  function track(type, amount, isMax) {
    var out = [];
    daily().missions.forEach(function (m) {
      if (m.type !== type || m.claimed || done(m)) return;
      m.progress = isMax ? Math.max(m.progress, amount) : m.progress + amount;
      if (done(m)) { m.progress = m.target; out.push(m); }
    });
    return out;
  }
  function claimMission(i) {
    var m = daily().missions[i];
    if (!m || m.claimed || !done(m)) return 0;
    m.claimed = true;
    return m.reward;
  }
  function pending() {
    var n = giftReady() ? 1 : 0;
    daily().missions.forEach(function (m) { if (done(m) && !m.claimed) n++; });
    return n;
  }

  // ------------------------------------------------------------------ weekly event
  // Week number since 2024-01-01 (a Monday), in UTC so every player has the same event.
  var EPOCH = Date.UTC(2024, 0, 1);
  function weekIndex(t) { return Math.floor(((t || Date.now()) - EPOCH) / (7 * 86400000)); }
  var MODS = ['rain', 'lowgrav', 'goldrush', 'bigair', 'nightrun'];
  function event(t) {
    var w = weekIndex(t), stages = window.RR_STAGES;
    var stage = stages[w % stages.length], mod = MODS[(w * 3 + 1) % MODS.length];
    var ends = EPOCH + (w + 1) * 7 * 86400000;
    return { week: w, stageId: stage.id, mod: mod, seed: (w * 7919 + 17) % 2147483647, endsAt: ends };
  }
  // the event's run options for startRun()
  function eventOpts(ev) {
    var base = null;
    window.RR_STAGES.forEach(function (s) { if (s.id === ev.stageId) base = s; });
    var st = Object.assign({}, base), o = { mode: 'event', seed: ev.seed, event: ev, coinMul: 1, diffBoost: 0, forceNight: false };
    if (ev.mod === 'rain') st.friction = base.friction * 0.6;
    if (ev.mod === 'lowgrav') st.gravity = base.gravity * 0.55;
    if (ev.mod === 'goldrush') o.coinMul = 2;
    if (ev.mod === 'bigair') o.diffBoost = 0.35;
    if (ev.mod === 'nightrun') o.forceNight = true;
    o.stage = st;
    return o;
  }

  // ------------------------------------------------------------------ ghosts (your best run on a fixed track)
  var GKEY = 'ridgerush.ghosts';
  function ghosts() { try { return JSON.parse(localStorage.getItem(GKEY)) || {}; } catch (e) { return {}; } }
  function ghost(key) { return ghosts()[key] || null; }
  function saveGhost(key, g) {
    var all = ghosts();
    g.saved = Date.now();
    all[key] = g;
    var keys = Object.keys(all).sort(function (a, b) { return all[b].saved - all[a].saved; });
    keys.slice(24).forEach(function (k) { delete all[k]; });   // keep the 24 most recent
    try { localStorage.setItem(GKEY, JSON.stringify(all)); } catch (e) { }
  }

  // ------------------------------------------------------------------ server calls (leaderboard, cloud save, voice relay)
  function api(path, body) {
    return fetch(path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); });
  }
  function pid() {
    var d = D();
    if (!d.pid) { d.pid = Array.from(crypto.getRandomValues(new Uint8Array(12)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); RR.Save.save(); }
    return d.pid;
  }
  var Board = {
    data: null, loading: false,
    load: function (cb) {
      var self = this; this.loading = true;
      api('/api/lb?pid=' + pid()).then(function (j) { self.data = j && j.top ? j : null; self.loading = false; cb && cb(); })
        .catch(function () { self.loading = false; self.data = null; cb && cb(); });
    },
    submit: function (dist, time, cb) {
      var d = D(), ev = event();
      if (dist < 10) return;
      api('/api/lb', { pid: pid(), name: d.playerName || 'Pip', week: ev.week, dist: Math.floor(dist), time: +time.toFixed(1) })
        .then(function (j) { if (j && j.top) Board.data = j; cb && cb(j); }).catch(function () { });
    }
  };
  var Cloud = {
    busy: false,
    clean: function () { var c = JSON.parse(JSON.stringify(D())); delete c.web3Token; return c; },
    upload: function () {
      var d = D();
      return api('/api/save', { code: d.cloudCode || undefined, data: this.clean() }).then(function (j) {
        if (j.code) { d.cloudCode = j.code; d.cloudAt = Date.now(); RR.Save.save(); }
        return j;
      });
    },
    download: function (code) {
      code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      return api('/api/save?code=' + code).then(function (j) {
        if (!j.data) return j;
        var keep = { web3Token: D().web3Token, settings: D().settings };
        try { localStorage.setItem('ridgerush.save', JSON.stringify(j.data)); } catch (e) { }
        RR.Save.load();
        var d = D(); d.web3Token = keep.web3Token; d.settings = keep.settings; d.cloudCode = code; d.cloudAt = Date.now();
        RR.Save.save();
        return { ok: true };
      });
    },
    // keep the cloud copy fresh after runs (only once the player has turned cloud save on)
    autosync: function () {
      var self = this, d = D();
      if (!d.cloudCode || this.busy || Date.now() - (this.lastAuto || 0) < 20000) return;
      this.busy = true; this.lastAuto = Date.now();
      this.upload().catch(function () { }).then(function () { self.busy = false; });
    }
  };
  function ice(cb) {
    api('/api/ice').then(function (j) { if (j && j.iceServers && j.iceServers.length) cb(j.iceServers); }).catch(function () { });
  }

  RR.Meta = {
    dayKey: dayKey, daily: daily, giftReady: giftReady, nextStreak: nextStreak, giftAmount: giftAmount, GIFTS: GIFTS,
    claimGift: claimGift, track: track, claimMission: claimMission, pending: pending, missionDone: done,
    weekIndex: weekIndex, event: event, eventOpts: eventOpts,
    ghost: ghost, saveGhost: saveGhost, Board: Board, Cloud: Cloud, ice: ice, pid: pid
  };
})();
