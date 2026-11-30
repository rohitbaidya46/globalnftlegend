// Ridge Rush (web): helpers, noise, save data, localisation and audio.
(function () {
  'use strict';
  var RR = window.RR = window.RR || {};

  // ------------------------------------------------------------------ math
  RR.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  RR.clamp01 = function (v) { return v < 0 ? 0 : (v > 1 ? 1 : v); };
  RR.lerp = function (a, b, t) { return a + (b - a) * t; };
  RR.smooth01 = function (t) { t = RR.clamp01(t); return t * t * (3 - 2 * t); };
  RR.deltaAngle = function (a, b) { // degrees
    var d = (b - a) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d;
  };
  RR.hash01 = function (n, seed) {
    var h = (Math.imul(n | 0, 374761393) + Math.imul(seed | 0, 668265263) + 0x9E3779B9) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h & 0xFFFFFF) / 16777216;
  };
  RR.rng = function (seed) { // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  // Unity-style SmoothDamp (critically damped spring).
  RR.smoothDamp = function (cur, target, state, key, smoothTime, dt) {
    smoothTime = Math.max(0.0001, smoothTime);
    var omega = 2 / smoothTime, x = omega * dt;
    var exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    var change = cur - target, vel = state[key] || 0;
    var temp = (vel + omega * change) * dt;
    state[key] = (vel - omega * temp) * exp;
    return target + (change + temp) * exp;
  };

  // ------------------------------------------------------------------ colour
  RR.hex = function (h) {
    h = h.replace('#', '');
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  };
  RR.rgba = function (h, a) { var c = RR.hex(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a === undefined ? 1 : a) + ')'; };
  RR.shade = function (h, k) { var c = RR.hex(h); return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')'; };
  RR.mix = function (h1, h2, t) {
    var a = RR.hex(h1), b = RR.hex(h2);
    return 'rgb(' + Math.round(RR.lerp(a[0], b[0], t)) + ',' + Math.round(RR.lerp(a[1], b[1], t)) + ',' + Math.round(RR.lerp(a[2], b[2], t)) + ')';
  };
  RR.fmt = function (n) { return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); };

  // ------------------------------------------------------------------ Perlin noise (2D, [0,1])
  var perm = new Uint8Array(512);
  (function () {
    var p = [], r = RR.rng(1337), i;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
  })();
  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function grad(h, x, y) { h &= 3; var u = h < 2 ? x : y, v = h < 2 ? y : x; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
  RR.perlin = function (x, y) {
    var X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    var u = fade(x), v = fade(y), A = perm[X] + Y, B = perm[X + 1] + Y;
    var r = RR.lerp(RR.lerp(grad(perm[A], x, y), grad(perm[B], x - 1, y), u),
                    RR.lerp(grad(perm[A + 1], x, y - 1), grad(perm[B + 1], x - 1, y - 1), u), v);
    return r * 0.5 + 0.5;
  };

  // ------------------------------------------------------------------ save data (localStorage)
  var KEY = 'ridgerush.save', BAK = 'ridgerush.save.bak';
  function defaults() {
    return {
      version: 1, coins: 0, totalCoinsEarned: 0,
      unlockedVehicles: ['jeep'], unlockedStages: ['meadow'], unlockedOutfits: ['classic'],
      selectedVehicle: 'jeep', selectedStage: 'meadow', selectedOutfit: 'classic',
      upgrades: {}, records: {}, skins: {}, levels: {}, playerName: '',
      settings: { sound: true, music: true, vibration: true, language: -1 },
      totalRuns: 0, totalDistance: 0, totalFlips: 0, lastModified: 0
    };
  }
  function read(key) {
    try { var s = window.localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  RR.Save = {
    data: null,
    load: function () {
      var d = read(KEY) || read(BAK);
      var base = defaults();
      if (d && typeof d === 'object') {
        for (var k in base) if (d[k] === undefined) d[k] = base[k];
        for (var s in base.settings) if (d.settings[s] === undefined) d.settings[s] = base.settings[s];
      } else d = base;
      if (d.unlockedVehicles.indexOf('jeep') < 0) d.unlockedVehicles.push('jeep');
      if (d.unlockedStages.indexOf('meadow') < 0) d.unlockedStages.push('meadow');
      if (d.unlockedOutfits.indexOf('classic') < 0) d.unlockedOutfits.push('classic');
      if (d.unlockedVehicles.indexOf(d.selectedVehicle) < 0) d.selectedVehicle = 'jeep';
      if (d.unlockedOutfits.indexOf(d.selectedOutfit) < 0) d.selectedOutfit = 'classic';
      if (d.coins < 0 || !isFinite(d.coins)) d.coins = 0;
      this.data = d;
    },
    save: function () {
      try {
        this.data.lastModified = Date.now();
        var prev = window.localStorage.getItem(KEY);
        if (prev) window.localStorage.setItem(BAK, prev);
        window.localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (e) { /* storage blocked (private mode): game still works for this session */ }
    },
    reset: function () {
      try { window.localStorage.removeItem(KEY); window.localStorage.removeItem(BAK); } catch (e) { }
      this.data = defaults();
      this.save();
    },
    upgrades: function (vid) {
      var u = this.data.upgrades[vid];
      if (!u) u = this.data.upgrades[vid] = { engine: 0, suspension: 0, tires: 0, fuelTank: 0 };
      return u;
    },
    skin: function (vid) {
      var k = this.data.skins[vid];
      if (!k) k = this.data.skins[vid] = { owned: [0], sel: 0 };
      return k;
    },
    best: function (sid) { return this.data.records[sid] || 0; },
    submit: function (sid, dist) {
      if (dist > (this.data.records[sid] || 0)) { this.data.records[sid] = dist; return true; }
      return false;
    }
  };

  // A vehicle definition recoloured with one of the RR_SKINS (index 0 = original colours).
  RR.skinned = function (v, idx) {
    var k = window.RR_SKINS && window.RR_SKINS[idx];
    if (!k) return v;
    var c = {};
    for (var key in v) c[key] = v[key];
    c.id = v.id + '_s' + idx; c.baseId = v.id; c.body = k.body; c.accent = k.accent;
    return c;
  };

  // ------------------------------------------------------------------ localisation
  var LANGS = ['English', 'Español', 'Français', 'Deutsch', 'Português'];
  RR.Loc = {
    names: LANGS, current: 0,
    init: function () {
      var s = RR.Save.data.settings.language;
      if (s >= 0 && s < LANGS.length) { this.current = s; return; }
      var nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
      this.current = Math.max(0, ['en', 'es', 'fr', 'de', 'pt'].indexOf(nav));
    },
    cycle: function () {
      this.current = (this.current + 1) % LANGS.length;
      RR.Save.data.settings.language = this.current;
      RR.Save.save();
    },
    t: function (key) {
      var row = window.RR_LOC[key];
      var s = row ? (row[this.current] || row[0]) : key;
      var args = arguments;
      return s.replace(/\{(\d+)(?::([0#.]+))?\}/g, function (m, i, f) {
        var v = args[+i + 1];
        if (v === undefined) return m;
        if (f && typeof v === 'number') { var dec = (f.split('.')[1] || '').length; return v.toFixed(dec); }
        return String(v);
      });
    },
    or: function (key, fallback) { return window.RR_LOC[key] ? this.t(key) : fallback; }
  };
  RR.T = function () { return RR.Loc.t.apply(RR.Loc, arguments); };

  // ------------------------------------------------------------------ haptics
  RR.vibrate = function (ms) {
    if (!RR.Save.data.settings.vibration || !navigator.vibrate) return;
    try { navigator.vibrate(ms); } catch (e) { }
  };

  // ------------------------------------------------------------------ audio (Web Audio, all synthesised)
  var A = RR.Audio = {
    ctx: null, master: null, sfx: null, music: null, engine: null, noiseBuf: null,
    musicTimer: null, musicStage: null, nextStepTime: 0, step: 0,

    ensure: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain(); this.sfx.connect(this.master);
      this.music = this.ctx.createGain(); this.music.connect(this.master);
      // soft echo on the music bus
      this.mbus = this.ctx.createGain(); this.mbus.connect(this.music);
      var delay = this.ctx.createDelay(1.0), fb = this.ctx.createGain(), wet = this.ctx.createGain(), tone = this.ctx.createBiquadFilter();
      delay.delayTime.value = 0.36; fb.gain.value = 0.28; wet.gain.value = 0.22; tone.type = 'lowpass'; tone.frequency.value = 2600;
      this.mbus.connect(delay); delay.connect(tone); tone.connect(fb); fb.connect(delay); tone.connect(wet); wet.connect(this.music);
      var len = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.applySettings();
      if (this.musicStage) this.playMusic(this.musicStage, true);
      return true;
    },
    applySettings: function () {
      if (!this.ctx) return;
      var s = RR.Save.data.settings;
      this.sfx.gain.value = s.sound ? 0.8 : 0;
      this.music.gain.value = s.music ? 0.5 : 0;
    },
    setSuspended: function (on) {
      if (!this.ctx) return;
      if (on) this.ctx.suspend(); else this.ctx.resume();
    },

    tone: function (freq, dur, opts) {
      if (!this.ctx) return;
      opts = opts || {};
      var c = this.ctx, t = c.currentTime + (opts.delay || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = opts.type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
      var vol = opts.vol === undefined ? 0.3 : opts.vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + (opts.attack || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(opts.dest || this.sfx);
      o.start(t); o.stop(t + dur + 0.05);
      return o;
    },
    noise: function (dur, vol, cutoff, cutoffEnd) {
      if (!this.ctx) return;
      var c = this.ctx, t = c.currentTime;
      var s = c.createBufferSource(); s.buffer = this.noiseBuf;
      var f = c.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(cutoff, t);
      if (cutoffEnd) f.frequency.exponentialRampToValueAtTime(cutoffEnd, t + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.sfx);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    },

    play: function (name, vol) {
      if (!this.ctx) return;
      vol = vol === undefined ? 1 : vol;
      switch (name) {
        case 'coin':
          var p = 0.95 + Math.random() * 0.15;
          this.tone(1318.5 * p, 0.07, { type: 'square', vol: 0.08 * vol });
          this.tone(1975.5 * p, 0.16, { delay: 0.06, vol: 0.18 * vol });
          break;
        case 'fuel':
          var o = this.tone(280, 0.45, { to: 900, type: 'triangle', vol: 0.3 * vol });
          break;
        case 'crash':
          this.noise(0.7, 0.6 * vol, 3000, 200);
          this.tone(90, 0.35, { to: 40, vol: 0.5 * vol });
          break;
        case 'land':
          this.tone(110, 0.2, { to: 50, vol: 0.4 * vol });
          this.noise(0.12, 0.2 * vol, 800);
          break;
        case 'click':
          this.tone(1800, 0.04, { vol: 0.12 * vol });
          break;
        case 'bonus':
          [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { A.tone(f, 0.18, { delay: i * 0.08, vol: 0.18 * vol }); });
          break;
        case 'purchase':
          [523.25, 659.25, 783.99].forEach(function (f) { A.tone(f, 0.6, { vol: 0.12 * vol, attack: 0.02 }); });
          this.tone(2093, 0.12, { vol: 0.08 * vol });
          break;
        case 'beep':
          this.tone(880, 0.12, { type: 'square', vol: 0.07 * vol });
          break;
      }
    },

    // ---------------- engine: two oscillators through a low-pass, pitched by RPM
    startEngine: function (v) {
      if (!this.ctx) return;
      this.stopEngine();
      var c = this.ctx, e = {};
      e.o1 = c.createOscillator(); e.o1.type = 'sawtooth';
      e.o2 = c.createOscillator(); e.o2.type = 'square';
      e.f = c.createBiquadFilter(); e.f.type = 'lowpass'; e.f.frequency.value = 700; e.f.Q.value = 2;
      e.g = c.createGain(); e.g.gain.value = 0;
      e.o1.connect(e.f); e.o2.connect(e.f); e.f.connect(e.g); e.g.connect(this.sfx);
      e.v = v;
      e.o1.frequency.value = v.engineHz * v.pitchMin;
      e.o2.frequency.value = v.engineHz * v.pitchMin * 0.5;
      e.o1.start(); e.o2.start();
      this.engine = e;
    },
    updateEngine: function (rpm01, throttle, running) {
      var e = this.engine;
      if (!e) return;
      var t = this.ctx.currentTime, v = e.v;
      var f = v.engineHz * RR.lerp(v.pitchMin, v.pitchMax, rpm01) * 1.6;
      e.o1.frequency.setTargetAtTime(f, t, 0.05);
      e.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
      e.f.frequency.setTargetAtTime(500 + rpm01 * 1400, t, 0.08);
      var vol = running ? 0.05 + 0.07 * Math.abs(throttle) + 0.03 * rpm01 : 0;
      e.g.gain.setTargetAtTime(vol, t, 0.1);
    },
    stopEngine: function () {
      var e = this.engine;
      if (!e) return;
      var t = this.ctx.currentTime;
      e.g.gain.setTargetAtTime(0, t, 0.05);
      e.o1.stop(t + 0.3); e.o2.stop(t + 0.3);
      this.engine = null;
    },

    // ---------------- generative music (same design as the Unity MusicSynth)
    scales: {
      major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11]
    },
    playMusic: function (stage, force) {
      if (!force && this.musicStage === stage && this.musicTimer) return;
      this.musicStage = stage;
      if (!this.ctx) return; // starts on first user gesture
      this.stopMusicTimer();
      var m = stage.music, sc;
      var prog;
      switch (m.scale) {
        case 'minor': case 'minorPenta': sc = this.scales.minor; prog = [0, 5, 2, 6]; break;
        case 'dorian': sc = this.scales.dorian; prog = [0, 3, 0, 6]; break;
        case 'lydian': sc = this.scales.lydian; prog = [0, 1, 0, 4]; break;
        default: sc = this.scales.major; prog = [0, 4, 5, 3];
      }
      this.mus = {
        root: m.root, scale: sc, prog: prog, timbre: m.timbre, stepLen: 60 / m.tempo / 2,
        mel: m.scale === 'majorPenta' ? [0, 2, 4, 7, 9] : (m.scale === 'minorPenta' ? [0, 3, 5, 7, 10] : sc),
        seed: stage.id.length * 7919 + m.root
      };
      this.step = 0;
      this.nextStepTime = this.ctx.currentTime + 0.1;
      var self = this;
      this.musicTimer = setInterval(function () { self.schedule(); }, 50);
    },
    stopMusicTimer: function () { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; } },
    midi: function (n) { return 440 * Math.pow(2, (n - 69) / 12); },
    note: function (deg, oct) {
      var s = this.mus.scale, len = s.length, o = Math.floor(deg / len), d = ((deg % len) + len) % len;
      return this.midi(this.mus.root + s[d] + 12 * (o + oct));
    },
    voice: function (freq, t, dur, type, vol, attack) {
      var c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.mbus || this.music);
      o.start(t); o.stop(t + dur + 0.05);
    },
    pad: function (freq, t, dur, vol) {
      var c = this.ctx;
      [-5, 5].forEach(function (cents) {
        var o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle'; o.frequency.value = freq; o.detune.value = cents;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
        g.gain.setValueAtTime(vol, t + dur * 0.7);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(A.mbus || A.music);
        o.start(t); o.stop(t + dur + 0.05);
      });
    },
    kick: function (t, vol) {
      var c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.3);
    },
    hat: function (t, vol) {
      var c = this.ctx, s2 = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s2.buffer = this.noiseBuf; f.type = 'highpass'; f.frequency.value = 7000;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      s2.connect(f); f.connect(g); g.connect(this.music); s2.start(t, Math.random() * 0.5); s2.stop(t + 0.06);
    },
    schedule: function () {
      if (!this.ctx || !this.mus) return;
      var M = this.mus, arp = [0, 2, 4, 7, 4, 2, 4, 2];
      while (this.nextStepTime < this.ctx.currentTime + 0.25) {
        var step = this.step, t = this.nextStepTime, bar = Math.floor(step / 8), inBar = step % 8;
        var chord = M.prog[bar % M.prog.length], sl = M.stepLen;
        var r = function (salt) { return RR.hash01(step * 31 + salt, M.seed); };
        if (inBar === 0) {
          for (var k = 0; k < 3; k++) this.pad(this.note(chord + k * 2, 0), t, sl * 8, M.timbre === 'pad' ? 0.035 : 0.022);
        }
        // light groove (no drums on the Moon)
        if (M.timbre !== 'pad' && step >= 16) {
          if (inBar === 0 || inBar === 4) this.kick(t, 0.22);
          if (inBar % 2 === 1) this.hat(t, 0.035);
          if (inBar === 6 && r(5) < 0.5) this.kick(t, 0.12);
        }
        if (inBar === 0 || inBar === 4 || (inBar === 6 && r(1) < 0.4))
          this.voice(this.note(chord + (inBar === 6 ? 4 : 0), -2), t, sl * 3, 'sine', 0.12, 0.01);
        if (r(2) < 0.85) {
          var f = this.note(chord + arp[inBar], 1);
          if (M.timbre === 'pluck') this.voice(f, t, sl * 1.2, 'triangle', 0.07, 0.005);
          else if (M.timbre === 'bell') { this.voice(f, t, sl * 3, 'sine', 0.06, 0.005); this.voice(f * 2.76, t, sl, 'sine', 0.015, 0.005); }
          else if (M.timbre === 'pad') this.voice(f, t, sl * 3, 'sine', 0.03, 0.05);
          else this.voice(f, t, sl * 2, 'sine', 0.05, 0.005);
        }
        var variation = Math.floor(bar / 4) % 2 === 1 ? 100 : 0;
        if (inBar % 2 === 0 && RR.hash01((step % 32 + variation) * 31 + 3, M.seed) < 0.35) {
          var idx = Math.floor(RR.hash01((step % 32 + variation) * 31 + 4, M.seed) * M.mel.length);
          this.voice(this.midi(M.root + 12 + M.mel[Math.min(idx, M.mel.length - 1)]), t, sl * 4, 'sine', 0.05, 0.01);
        }
        this.step++;
        this.nextStepTime += sl;
      }
    }
  };
})();
