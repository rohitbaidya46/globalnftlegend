// Ridge Rush (web): game flow, rendering and UI.
(function () {
  'use strict';
  var RR = window.RR, T = RR.T, Art = RR.Art, W = RR.World, pl = window.planck, Meta = RR.Meta;
  var STEP = 1 / 60, DEG = Math.PI / 180;
  var VEH = window.RR_VEHICLES, STG = window.RR_STAGES, OUT = window.RR_OUTFITS;
  var $ = function (id) { return document.getElementById(id); };
  var byId = function (list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0]; };

  RR.Save.load();
  RR.Loc.init();

  var canvas = $('game'), g = canvas.getContext('2d');
  var dpr = 1, CW = 0, CH = 0;
  function resize() {
    var mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    CW = canvas.width = Math.round(window.innerWidth * dpr);
    CH = canvas.height = Math.round(window.innerHeight * dpr);
    skyCache = null;
  }
  window.addEventListener('resize', resize);

  // ================================================================== state
  var G = {
    state: 'menu', world: null, terrain: null, veh: null, parts: new W.Particles(),
    pickups: [], signs: [], flag: null, s: null, timeScale: 1, acc: 0,
    cam: { x: 0, y: 3, size: 7.5, st: {}, look: 0, shake: 0, attract: true },
    stage: byId(STG, RR.Save.data.selectedStage), dust: [], flipTimer: 0, beep: 0
  };
  var input = { gasKeys: false, brakeKeys: false, gasPtr: {}, brakePtr: {} };
  function gasDown() { return input.gasKeys || Object.keys(input.gasPtr).length > 0; }
  function brakeDown() { return input.brakeKeys || Object.keys(input.brakePtr).length > 0; }

  function save() { RR.Save.save(); }
  function D() { return RR.Save.data; }
  function unlocked(list, id) { return list.indexOf(id) >= 0; }
  function stageUnlocked(s) { return s.unlockCost <= 0 || unlocked(D().unlockedStages, s.id); }
  function vehUnlocked(v) { return v.unlockCost <= 0 || unlocked(D().unlockedVehicles, v.id); }
  function outfitUnlocked(o) { return o.cost <= 0 || unlocked(D().unlockedOutfits, o.id); }
  function spend(n) { if (D().coins < n) return false; D().coins -= n; save(); return true; }
  function addCoins(n) { D().coins += n; D().totalCoinsEarned += n; }

  // ================================================================== menu world (attract mode)
  function enterMenuWorld(stage) {
    G.stage = stage;
    if (G.terrain) G.terrain.clear();
    G.world = null;
    G.terrain = new W.Terrain(null);
    G.terrain.begin(stage, 424242);
    G.terrain.onChunk = null;
    G.cam.attract = true; G.cam.x = 0; G.cam.y = G.terrain.surface(0) + 3; G.cam.size = 7.5;
    G.pickups = []; G.signs = []; G.flag = null; G.parts.list.length = 0;
    RR.Audio.playMusic(stage);
  }

  // ================================================================== run
  // opts: { mode: 'endless'|'level'|'race'|'event', stage, seed, level, finish, diffBoost, fuelMul, reward, coinMul, event, forceNight }
  function startRun(opts) {
    opts = opts || {};
    G.lastOpts = opts;
    var stage = opts.stage || byId(STG, D().selectedStage); if (!opts.stage && !stageUnlocked(stage)) stage = STG[0];
    var base = byId(VEH, D().selectedVehicle); if (!vehUnlocked(base)) base = VEH[0];
    var vdef = RR.skinned(base, RR.Save.skin(base.id).sel);
    var outfit = byId(OUT, D().selectedOutfit);
    cleanupRun();
    G.stage = stage; G.timeScale = 1; G.acc = 0; G.flipTimer = 0;
    G.world = new pl.World({ gravity: pl.Vec2(0, -9.81 * stage.gravity) });
    G.terrain = new W.Terrain(G.world);
    var seed = opts.seed !== undefined ? opts.seed : (Math.random() * 2147483647) | 0;
    G.terrain.begin(stage, seed, { diffBoost: opts.diffBoost || 0 });
    G.s = {
      stage: stage, vdef: vdef, seed: seed, startX: 0, dist: 0, best: RR.Save.best(stage.id), bestAfter: 0,
      coins: 0, bonus: 0, committed: 0, distCommitted: 0, continued: false, doubled: false, doubledAmount: 0,
      newBest: false, passedBest: false, flips: 0, nextMilestone: 1, reason: null,
      rng: RR.rng(seed ^ 0x5f3759df), nextCoin: 24, nextFuel: firstFuel(stage, opts), lastFuel: -1000, nextSign: 1,
      mode: opts.mode || 'endless', level: opts.level || 0, finish: opts.finish || 0, fuelMul: opts.fuelMul || 1,
      reward: opts.reward || 0, finished: false, t: 0,
      coinMul: opts.coinMul || 1, event: opts.event || null, forceNight: !!opts.forceNight, combo: 0, comboUntil: 0
    };
    // your best run on this exact track (levels and the weekly event) races along as a ghost
    var gk = G.s.mode === 'level' ? 'lvl:' + stage.id + ':' + G.s.level : (G.s.mode === 'event' ? 'evt:' + G.s.event.week : null);
    G.s.ghostKey = gk; G.s.ghost = gk ? Meta.ghost(gk) : null;
    if (G.s.ghost) G.s.ghost.vdef = RR.skinned(byId(VEH, G.s.ghost.v), G.s.ghost.skin || 0);
    G.s.rec = gk ? { next: 0, f: [] } : null;
    // first ever run: short hints while driving instead of a page of text
    G.coach = !D().seenHelp && G.s.mode !== 'race' ? { step: 0, until: 0, msg: '' } : null;
    G.pickups = []; G.signs = []; G.parts.list.length = 0;
    G.flag = G.s.mode === 'endless' && G.s.best > 20 ? { x: G.s.best, y: 0 } : null;
    G.terrain.onChunk = onChunk;
    G.terrain.update(0);
    if (G.flag) G.flag.y = G.terrain.surface(G.flag.x) - 0.1;
    var low = Math.min.apply(null, vdef.wheels.map(function (w) { return w.y - w.r; }));
    var sy = G.terrain.surface(0) - low + 0.25;
    G.veh = new W.Vehicle(G.world, vdef, outfit, 0, sy);
    G.dust = vdef.wheels.map(function () { return 0; });
    G.cam.attract = false; G.cam.x = 3.2; G.cam.y = sy + 1.4; G.cam.size = 6.5; G.cam.look = 0;
    D().totalRuns++;
    RR.Audio.playMusic(stage);
    RR.Audio.startEngine(vdef);
    G.state = 'playing';
    clearToasts();
    showHud();
    hideOverlay();
    showScreen(null);
  }

  function cleanupRun() {
    if (G.crashTimer) { clearTimeout(G.crashTimer); G.crashTimer = null; }
    if (G.veh && G.world) G.veh.destroy();
    G.veh = null; G.s = null;
    RR.Audio.stopEngine();
    input.gasPtr = {}; input.brakePtr = {};
  }

  // first fuel can: on flat ground after the teaching jumps (never on a ramp where you'd fly over it)
  function firstFuel(stage, opts) {
    var x = Math.max(90, stage.fuel[0] * 0.75);
    if (stage.intro && !(opts.diffBoost > 0)) { var e = stage.intro[stage.intro.length - 1]; x = e.x + (e.w || 0) * 2 + 12; }
    return x;
  }
  function fuelSpacing(x) { var f = G.s.stage.fuel; return Math.min(f[2] * G.s.fuelMul, (f[0] + f[1] * x / 1000) * G.s.fuelMul); }
  function onChunk(from, to) {
    var s = G.s;
    if (!s || to <= 0) return;
    while (s.nextFuel < to) {
      s.lastFuel = s.nextFuel;
      G.pickups.push({ kind: 'fuel', x: s.nextFuel, y: G.terrain.surface(s.nextFuel) + 0.95, ph: s.rng() * 6 });
      s.nextFuel += fuelSpacing(s.nextFuel) * RR.lerp(0.9, 1.1, s.rng());
    }
    while (s.nextCoin < to) {
      var x = s.nextCoin;
      if (!(x + 9 > s.lastFuel && x < s.lastFuel + 3)) {
        var count = 5 + Math.floor(s.rng() * 5), km = x / 1000, roll = s.rng(), tier = 0;
        if (roll < RR.clamp01(0.04 + km * 0.08)) tier = 2; else if (roll < RR.clamp01(0.2 + km * 0.15)) tier = 1;
        var arc = s.rng() < 0.3, value = [5, 25, 100][tier] * s.coinMul;
        for (var i = 0; i < count; i++) {
          var cx = x + i * 0.9, lift = 1 + (arc ? Math.sin(i / (count - 1) * Math.PI) * 1.4 : 0);
          G.pickups.push({ kind: 'coin', tier: tier, value: value, x: cx, y: G.terrain.surface(cx) + lift, ph: i * 0.25 });
        }
      }
      s.nextCoin += s.stage.coinSpacing * RR.lerp(0.7, 1.4, s.rng());
    }
    while (s.nextSign * 100 < to) {
      var sx = s.nextSign * 100;
      G.signs.push({ x: sx, y: G.terrain.surface(sx) - 0.1, label: (s.nextSign * 100) + ' m' });
      s.nextSign++;
    }
  }

  function physicsStep(h) {
    var v = G.veh, s = G.s, ev = {};
    v.step(h, gasDown(), brakeDown(), ev);
    G.world.step(h, 8, 3);
    // dust from wheels
    for (var i = 0; i < v.wheels.length; i++) {
      var wb = v.wheels[i], wd = v.v.wheels[i], touching = false;
      for (var ce = wb.getContactList(); ce; ce = ce.next) if (ce.contact.isTouching()) { touching = true; break; }
      if (!touching) continue;
      var vel = wb.getLinearVelocity(), surf = Math.abs(wb.getAngularVelocity() * wd.r), body = vel.length();
      var rate = body * 1.2 + Math.abs(surf - body) * 4;
      if (rate < 2) continue;
      G.dust[i] += rate * h;
      var p = wb.getPosition(), back = wb.getAngularVelocity() < 0 ? -1 : 1;
      while (G.dust[i] >= 1) {
        G.dust[i] -= 1;
        G.parts.dust(p.x, p.y - wd.r, back * (0.5 + Math.random() * 2), 0.6 + Math.random() * 1.4, s.stage.particles, s.stage.particleColor);
      }
    }
    if (ev.landed !== undefined) onLanded(ev.landed);
    if (ev.scrape) G.parts.sparks(ev.scrape.x, ev.scrape.y, Math.min(8, Math.max(2, Math.round(ev.scrape.s))));
    if (ev.tricks) ev.tricks.forEach(onTrick);
    if (ev.crash) onCrash(ev.crash);

    // pickups
    var cp = v.body.getPosition();
    for (var k = G.pickups.length - 1; k >= 0; k--) {
      var pk = G.pickups[k], hit = false;
      if (Math.abs(pk.x - cp.x) > 4) continue;
      var dx = pk.x - cp.x, dy = pk.y - cp.y;
      if (dx * dx + dy * dy < 1.1) hit = true;
      for (var w = 0; w < v.wheels.length && !hit; w++) {
        var wp = v.wheels[w].getPosition(), rr = v.v.wheels[w].r + 0.35;
        dx = pk.x - wp.x; dy = pk.y - wp.y;
        if (dx * dx + dy * dy < rr * rr) hit = true;
      }
      if (hit && G.state === 'playing') { collect(pk); G.pickups.splice(k, 1); }
    }
  }

  function collect(pk) {
    if (pk.kind === 'coin') {
      G.s.coins += pk.value;
      RR.Audio.play('coin', 0.8);
      G.parts.sparkle(pk.x, pk.y, ['#FFD23F', '#4FD1A5', '#FF6B6B'][pk.tier]);
    } else {
      G.veh.fuel = G.veh.eff.fuel; G.veh.timeEmpty = 0;
      RR.Audio.play('fuel'); RR.vibrate(30);
      mission('fuel', 1);
      toast(T('refueled'), '#4CC264');
    }
  }

  function onLanded(impact) {
    var k = RR.clamp01(impact / 12), v = G.veh;
    RR.vibrate(Math.round(RR.lerp(15, 60, k)));
    if (impact > 3) RR.Audio.play('land', RR.lerp(0.4, 1, k));
    G.cam.shake = Math.max(G.cam.shake, k * 0.18);
    for (var i = 0; i < v.wheels.length; i++) {
      var p = v.wheels[i].getPosition();
      G.parts.burst(p.x, p.y - v.v.wheels[i].r, G.s.stage.particles, G.s.stage.particleColor, Math.round(RR.lerp(3, 10, k)), 2.5);
    }
  }

  function onTrick(t) {
    if (G.state !== 'playing' || t.coins <= 0) return;
    var s = G.s;
    // stunts chained within 4 seconds build a combo: x1.5, x2, x2.5, up to x3
    s.combo = s.t < s.comboUntil ? s.combo + 1 : 1;
    s.comboUntil = s.t + 4;
    var mul = Math.min(3, 1 + 0.5 * (s.combo - 1)), coins = Math.round(t.coins * mul * s.coinMul);
    s.bonus += coins;
    var label;
    if (t.type === 'air_time') { label = T('air_time', t.n); mission('air', t.n); }
    else if (t.type === 'close_call') label = T('close_call');
    else if (t.type === 'perfect_landing') label = T('perfect_landing');
    else { label = T(t.type) + (t.n > 1 ? ' x' + t.n : ''); s.flips += t.n; mission('flips', t.n); }
    if (s.combo > 1) label += '  ' + T('combo', mul);
    toast(label + '  +' + coins, t.type === 'close_call' ? '#F5A623' : (t.type === 'perfect_landing' ? '#4FD1A5' : '#FFD23F'));
    RR.Audio.play('bonus', 0.8);
  }

  function onCrash(p) {
    if (G.state !== 'playing') return;
    G.state = 'crashing';
    RR.Audio.play('crash'); RR.vibrate([60, 40, 120]);
    G.cam.shake = 0.35;
    var st = G.s.stage;
    for (var i = 0; i < 18; i++) {
      var a = 0.1 + Math.random() * (Math.PI - 0.2), sp = 2 + Math.random() * 3;
      G.parts.emit(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.12 + Math.random() * 0.18, 0.6 + Math.random() * 0.5, i % 3 ? G.s.vdef.body : '#FFFFFF', 1, false);
    }
    G.parts.burst(p.x, p.y, st.particles, st.particleColor, 20, 3);
    G.parts.sparks(p.x, p.y, 14);
    G.timeScale = 0.35;
    G.crashTimer = setTimeout(function () {
      G.timeScale = 1;
      G.crashTimer = setTimeout(function () {
        G.crashTimer = null;
        if (G.s && G.s.mode === 'race') respawn(); else endRun('driver_down');
      }, 300);
    }, 900);
  }

  // Online race: a crash costs time, not the race.
  function respawn() {
    var v = G.veh;
    if (!v || !G.s) return;
    v.resetAt(Math.max(0, v.body.getPosition().x - 2), G.terrain);
    G.state = 'playing'; G.flipTimer = 0;
    toast(T('respawn'), '#F5A623');
  }

  function checkEnd(dt) {
    var v = G.veh;
    if (v.fuel <= 0) {
      var stopped = v.speed() < 0.4 && v.grounded > 0;
      if ((stopped && v.timeEmpty > 1.2) || v.timeEmpty > 8) { endRun('out_of_fuel'); return; }
    }
    if (v.tilt() > 110 && v.speed() < 1.2) {
      G.flipTimer += dt;
      if (G.flipTimer > 2.5) { if (G.s.mode === 'race') respawn(); else endRun('flipped'); }
    }
    else G.flipTimer = 0;
  }

  function finalize() {
    var s = G.s;
    if (!s) return;
    var pending = s.coins + s.bonus - s.committed;
    if (pending > 0) { addCoins(pending); Web3.earn(pending); }
    s.committed = s.coins + s.bonus;
    if (s.mode === 'endless' && RR.Save.submit(s.stage.id, Math.floor(s.dist))) s.newBest = true;
    s.bestAfter = Math.max(s.best, s.dist);
    var newDist = Math.max(0, s.dist - s.distCommitted);
    D().totalDistance += newDist; s.distCommitted = s.dist;
    D().totalFlips += s.flips; s.flips = 0;
    mission('dist_total', Math.floor(newDist));
    if (s.mode !== 'race') { mission('dist_run', Math.floor(s.dist), true); mission('points_run', s.coins + s.bonus, true); }
    if (s.mode === 'event') finalizeEvent(s);
    if (G.coach) { D().seenHelp = true; }
    save();
    Meta.Cloud.autosync();
  }
  function finalizeEvent(s) {
    var ev = s.event, eb = D().eventBest;
    if (!eb || eb.week !== ev.week) eb = D().eventBest = { week: ev.week, dist: 0 };
    if (!s.eventCounted) { s.eventCounted = true; mission('event', 1); }
    if (s.dist > eb.dist) {
      eb.dist = Math.floor(s.dist); s.eventBest = true;
      if (s.rec) Meta.saveGhost(s.ghostKey, { v: s.vdef.baseId || s.vdef.id, skin: RR.Save.skin(s.vdef.baseId || s.vdef.id).sel, o: D().selectedOutfit, dist: eb.dist, f: s.rec.f });
    }
    Meta.Board.submit(s.dist, s.t, function () { if (G.s === s && ov.dataset.name === 'over') showOverlay('over'); });
  }
  // daily missions: count progress, and say so the moment one is done
  function mission(type, amount, isMax) {
    if (!(amount > 0)) return;
    var done = Meta.track(type, amount, isMax);
    if (done.length) { toast('✅ ' + T('mission_done'), '#4CC264'); RR.Audio.play('bonus', 0.7); }
  }

  function endRun(reason) {
    if (!G.s || G.state === 'over') return;
    if (G.s.mode === 'race') { Net.dnf(reason); return; }
    G.s.reason = reason;
    G.state = 'over';
    G.timeScale = 1;
    G.veh.input = false; G.veh.draining = false;
    input.gasPtr = {}; input.brakePtr = {};
    finalize();
    RR.Audio.stopEngine();
    showOverlay('over');
  }

  function continueRun() {
    var s = G.s, v = G.veh;
    if (s.mode === 'event') return;
    s.continued = true; s.reason = null;
    v.fuel = v.eff.fuel; v.timeEmpty = 0; v.draining = true;
    if (v.crashed || v.tilt() > 60) v.resetAt(v.body.getPosition().x, G.terrain);
    v.input = true; G.flipTimer = 0;
    G.state = 'playing';
    RR.Audio.startEngine(s.vdef);
    hideOverlay();
    toast(T('refueled'), '#4CC264');
  }

  function doubleCoins() {
    var s = G.s;
    if (!s || s.doubled) return;
    s.doubled = true; s.doubledAmount = s.coins + s.bonus;
    addCoins(s.doubledAmount); save();   // game points only: never reported for token claims
    RR.Audio.play('purchase');
    toast(T('doubled'), '#FFD23F');
    showOverlay('over');
  }

  function pause() {
    if (G.s && G.s.mode === 'race') { if (G.state !== 'over') showOverlay('racePause'); return; }
    if (G.state !== 'playing') return;
    G.state = 'paused';
    input.gasPtr = {}; input.brakePtr = {};
    RR.Audio.updateEngine(0, 0, false);
    showOverlay('pause');
  }
  function resume() { if (G.state !== 'paused') return; G.state = 'playing'; hideOverlay(); }
  function restart() { if (G.state === 'playing' || G.state === 'paused' || G.state === 'crashing') finalize(); startRun(G.lastOpts); }
  function leaveRun(screen) {
    if (G.s && G.s.mode === 'race') Net.leave();
    if (G.state === 'playing' || G.state === 'paused' || G.state === 'crashing') finalize();
    var st = G.s ? G.s.stage : G.stage;
    cleanupRun();
    G.state = 'menu';
    hideHud(); hideOverlay(); clearToasts();
    enterMenuWorld(st);
    showScreen(screen);
  }

  // ================================================================== loop
  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.1, Math.max(0, (ts - last) / 1000)); last = ts;
    if (G.veh && (G.state === 'playing' || G.state === 'crashing' || G.state === 'over')) {
      G.acc += dt * G.timeScale;
      var n = 0;
      while (G.acc >= STEP && n < 5) { physicsStep(STEP); G.acc -= STEP; n++; }
      if (n === 5) G.acc = 0;
      var x = G.veh.body.getPosition().x;
      G.terrain.update(x);
      var left = G.cam.x - G.cam.size * CW / CH - 12;
      G.pickups = G.pickups.filter(function (p) { return p.x > left; });
      G.signs = G.signs.filter(function (p) { return p.x > left; });
      if (x - G.s.startX > G.s.dist) G.s.dist = x - G.s.startX;
      if (G.state === 'playing' || G.state === 'crashing') {
        G.s.t += dt;
        var rec = G.s.rec;
        if (rec && G.s.t >= rec.next && rec.f.length < 18000) {
          var bp = G.veh.body.getPosition();
          rec.f.push(+bp.x.toFixed(2), +bp.y.toFixed(2), +G.veh.body.getAngle().toFixed(2));
          rec.next += 0.1;
        }
      }
      if (G.state === 'playing' && G.s.finish && G.s.dist >= G.s.finish && !G.s.finished) reachFinish();
      if (G.state === 'playing') { milestones(); checkEnd(dt); }
      RR.Audio.updateEngine(G.veh.rpm, G.veh.throttle, G.state !== 'over' && G.veh.fuel > 0 && !G.veh.crashed);
    } else if (G.state === 'menu') {
      G.terrain.update(G.cam.x);
    }
    Net.tick();
    G.parts.update(dt * G.timeScale, G.stage.gravity);
    updateCamera(dt);
    render(ts / 1000);
    updateHud(dt);
    requestAnimationFrame(frame);
  }

  function reachFinish() {
    var s = G.s, v = G.veh;
    s.finished = true;
    var p = v.body.getPosition();
    for (var i = 0; i < 40; i++) {
      var a = Math.random() * Math.PI, sp = 3 + Math.random() * 4;
      G.parts.emit(p.x, p.y + 1, Math.cos(a) * sp, Math.sin(a) * sp, 0.15 + Math.random() * 0.15, 1 + Math.random(), ['#FFD23F', '#E5484D', '#4CC264', '#3D8BFD', '#FFFFFF'][i % 5], 0.6, false);
    }
    RR.Audio.play('purchase'); RR.vibrate([40, 30, 40]);
    if (s.mode === 'race') { Net.finished(s.t); return; }
    // level complete
    G.state = 'over';
    v.input = false; v.draining = false;
    input.gasPtr = {}; input.brakePtr = {};
    var lv = D().levels[s.stage.id] || 0;
    s.firstClear = s.level > lv;
    if (s.firstClear) D().levels[s.stage.id] = s.level;
    s.rewardGiven = s.firstClear ? s.reward : Math.round(s.reward / 4);
    mission('level', 1);
    s.prevBestTime = s.ghost ? s.ghost.t : 0;
    if (!s.ghost || s.t < s.ghost.t) {
      s.newBestTime = !!s.ghost;
      Meta.saveGhost(s.ghostKey, { v: s.vdef.baseId || s.vdef.id, skin: RR.Save.skin(s.vdef.baseId || s.vdef.id).sel, o: D().selectedOutfit, t: +s.t.toFixed(2), f: s.rec.f });
    }
    addCoins(s.rewardGiven); Web3.earn(s.rewardGiven);
    finalize();
    RR.Audio.stopEngine();
    setTimeout(function () { if (G.s === s) showOverlay('levelDone'); }, 700);
  }

  function milestones() {
    var s = G.s;
    if (s.mode === 'race') {
      if (s.dist >= s.nextMilestone * 250 && s.nextMilestone < 4) {
        toast(T('checkpoint', s.nextMilestone * 250) + '  #' + Net.myRank(), '#FFD23F'); RR.Audio.play('bonus', 0.6); s.nextMilestone++;
      }
      return;
    }
    if (s.dist >= s.nextMilestone * 100) { toast((s.nextMilestone * 100) + ' m', '#FFFFFF'); s.nextMilestone++; }
    if (!s.passedBest && s.best > 20 && s.dist > s.best) {
      s.passedBest = true; toast(T('passed_best'), '#FFD23F'); RR.Audio.play('bonus'); RR.vibrate(40);
    }
  }

  function updateCamera(dt) {
    var c = G.cam, aspect = CW / Math.max(1, CH);
    var minSize = aspect < 1.2 ? 9 : 6.5, maxSize = minSize + 4;
    if (c.attract || !G.veh) {
      c.x += 3 * dt;
      var h = (G.terrain.surface(c.x - 6) + G.terrain.surface(c.x) + G.terrain.surface(c.x + 6)) / 3;
      c.y = RR.smoothDamp(c.y, h + 3, c.st, 'vy', 0.8, dt);
      c.size = RR.smoothDamp(c.size, minSize + 1, c.st, 'vs', 0.6, dt);
    } else {
      var b = G.veh.body, p = b.getPosition(), v = b.getLinearVelocity();
      c.look = RR.smoothDamp(c.look, RR.clamp(v.x * 0.35, -2.5, 5), c.st, 'vl', 0.5, dt);
      c.x = RR.smoothDamp(c.x, p.x + 3.2 + c.look, c.st, 'vx', 0.16, dt);
      c.y = RR.smoothDamp(c.y, p.y + 1.4, c.st, 'vy', 0.16, dt);
      c.size = RR.smoothDamp(c.size, RR.lerp(minSize, maxSize, RR.clamp01(v.length() / 22)), c.st, 'vs', 0.6, dt);
    }
    c.shake = Math.max(0, c.shake - dt * 2.5);
  }

  // ================================================================== rendering
  var skyCache = null, stars = null;
  function render(t) {
    var st = G.stage, c = G.cam;
    g.setTransform(1, 0, 0, 1, 0, 0);
    var night = isNight();
    if (!skyCache || skyCache.id !== st.id + night) {
      var grd = g.createLinearGradient(0, 0, 0, CH);
      grd.addColorStop(0, night ? RR.mix(st.sky[0], '#060A1C', 0.85) : st.sky[0]);
      grd.addColorStop(1, night ? RR.mix(st.sky[1], '#1B2350', 0.8) : st.sky[1]);
      skyCache = { id: st.id + night, grd: grd };
      var r = RR.rng(7); stars = []; for (var i = 0; i < 90; i++) stars.push([r(), r() * 0.7, 0.4 + r() * 0.6]);
    }
    g.fillStyle = skyCache.grd; g.fillRect(0, 0, CW, CH);
    if (st.stars || night) { for (var s = 0; s < stars.length; s++) { g.globalAlpha = stars[s][2]; g.fillStyle = '#FFF'; g.fillRect(stars[s][0] * CW, stars[s][1] * CH, 2 * dpr, 2 * dpr); } g.globalAlpha = 1; }
    if (night && st.skyBody !== 'planet') drawMoon(CW * 0.82, CH * 0.2, CH * 0.06); else drawSkyBody(st, CW * 0.82, CH * 0.2, CH * 0.075);
    drawHills(night ? RR.mix(st.hills[0], '#0E1630', 0.62) : st.hills[0], 0.1, 0.58, 0.12, 1.3, 0.6, c);
    drawHills(night ? RR.mix(st.hills[1], '#0E1630', 0.55) : st.hills[1], 0.25, 0.7, 0.1, 2.2, 1.0, c);

    var sx = c.shake > 0 ? (Math.random() - 0.5) * c.shake * 2 : 0, sy = c.shake > 0 ? (Math.random() - 0.5) * c.shake * 2 : 0;
    var ppm = CH / (2 * c.size), cx = c.x + sx, cy = c.y + sy;
    g.setTransform(ppm, 0, 0, -ppm, CW / 2 - cx * ppm, CH / 2 + cy * ppm);
    var halfW = CW / 2 / ppm, x0 = cx - halfW - 3, x1 = cx + halfW + 3, bottom = cy - c.size - 3;

    // decorations (behind the ground)
    var chunks = G.terrain.chunks, keys = Object.keys(chunks).map(Number).sort(function (a, b) { return a - b; });
    keys.forEach(function (k) {
      chunks[k].deco.forEach(function (d) {
        if (d.x < x0 - 3 || d.x > x1 + 3) return;
        RR.drawSprite(g, Art.deco(st.deco, d.v, st.decoColor), d.x, d.y, 0, d.flip ? -d.s : d.s, d.s);
      });
    });
    // ground: one Path2D filled three times, shifted down, for the surface band, edge band and depth gradient
    var path = new Path2D(), first = true;
    keys.forEach(function (k) {
      var pts = chunks[k].pts;
      for (var i = 0; i < pts.length; i += 2) {
        if (pts[i] < x0 || pts[i] > x1) continue;
        if (first) { path.moveTo(pts[i], pts[i + 1]); first = false; } else path.lineTo(pts[i], pts[i + 1]);
      }
    });
    if (!first) {
      path.lineTo(x1, bottom - 30); path.lineTo(x0, bottom - 30); path.closePath();
      g.fillStyle = st.ground.surface; g.fill(path);
      g.save(); g.translate(0, -0.35); g.fillStyle = st.ground.edge; g.fill(path); g.restore();
      g.save(); g.translate(0, -0.47);
      var gg = g.createLinearGradient(0, cy + c.size, 0, cy - c.size);
      gg.addColorStop(0, st.ground.fill); gg.addColorStop(1, st.ground.deep);
      g.fillStyle = gg; g.fill(path); g.restore();
    }
    drawBridges(st, x0, x1);
    if (G.s && G.s.finish) drawFinish(G.s.finish);
    // markers
    G.signs.forEach(function (s) {
      if (s.x < x0 || s.x > x1) return;
      RR.drawSprite(g, Art.sign(), s.x, s.y);
      W.worldText(g, s.label, s.x, s.y + 1.78, 0.42, '#212935');
    });
    if (G.flag && G.flag.x > x0 && G.flag.x < x1) {
      RR.drawSprite(g, Art.flag(), G.flag.x, G.flag.y);
      W.worldText(g, T('best'), G.flag.x + 0.6, G.flag.y + 2.28, 0.26, '#212935');
    }
    // pickups
    G.pickups.forEach(function (p) {
      if (p.x < x0 || p.x > x1) return;
      if (p.kind === 'coin') RR.drawSprite(g, Art.coin(p.tier), p.x, p.y + Math.sin(t * 3 + p.ph) * 0.05, 0, Math.max(0.2, Math.abs(Math.cos(t * 2.6 + p.ph))), 1);
      else RR.drawSprite(g, Art.fuelCan(), p.x, p.y + Math.sin(t * 2.2 + p.ph) * 0.12, Math.sin(t * 1.7 + p.ph) * 8 * DEG);
    });
    // other racers (online), then you
    if (G.s && G.s.mode === 'race') Net.drawGhosts(g, x0, x1, t);
    if (G.s && G.s.ghost && G.state !== 'menu') drawBestGhost(x0, x1);
    if (G.veh) drawVehicle(G.veh);
    if (G.veh && G.s && G.s.mode === 'race') {
      var vp = G.veh.body.getPosition();
      nameTag(Net.myName(), vp.x, vp.y + 2.1, '#FFD23F');
    }
    G.parts.draw(g);
    if (night) drawNightLighting(ppm, cx, cy);
    if (G.s && G.s.event && G.s.event.mod === 'rain') drawRain(t);
  }

  function drawCar(gc, v, outfit, x, y, a, alpha) {
    gc.save(); gc.globalAlpha = alpha;
    gc.translate(x, y); gc.rotate(a);
    if (!v.driverFront) RR.drawSprite(gc, Art.torso(v, outfit), 0, 0);
    RR.drawSprite(gc, Art.body(v), 0, 0);
    if (v.driverFront) RR.drawSprite(gc, Art.torso(v, outfit), 0, 0);
    RR.drawSprite(gc, Art.head(outfit, v.headR, false), v.head[0], v.head[1]);
    v.wheels.forEach(function (w) { RR.drawSprite(gc, Art.wheel(v, w.r), w.x, w.y, -x / w.r); });
    gc.restore();
  }
  function drawBestGhost(x0, x1) {
    var gh = G.s.ghost, f = gh.f, n = f.length / 3;
    if (n < 2) return;
    var u = G.s.t / 0.1, i = Math.min(n - 2, Math.floor(u)), k = Math.min(1, u - i);
    if (u >= n - 1) { i = n - 2; k = 1; }
    var x = RR.lerp(f[i * 3], f[i * 3 + 3], k), y = RR.lerp(f[i * 3 + 1], f[i * 3 + 4], k), a = RR.lerp(f[i * 3 + 2], f[i * 3 + 5], k);
    if (x < x0 - 4 || x > x1 + 4) return;
    drawCar(g, gh.vdef, byId(OUT, gh.o), x, y, a, 0.4);
    nameTag('👻 ' + T('your_best'), x, y + 2.1, '#BFE7FF');
  }
  function drawRain(t) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = 'rgba(200,220,255,0.45)'; g.lineWidth = 1.5 * dpr; g.beginPath();
    for (var i = 0; i < 90; i++) {
      var sx = ((i * 97.3 + t * 260) % (CW + 100)) - 50, sy = ((i * 53.7 + t * 900 * (0.8 + (i % 5) * 0.1)) % (CH + 60)) - 30;
      g.moveTo(sx, sy); g.lineTo(sx - 6 * dpr, sy + 22 * dpr);
    }
    g.stroke();
    g.fillStyle = 'rgba(40,60,90,0.12)'; g.fillRect(0, 0, CW, CH);
  }

  function drawBridges(st, x0, x1) {
    var metal = st.id === 'moonbase';
    var plank = metal ? '#AEB6C4' : '#B07A4F', plankDark = metal ? '#6B7380' : '#6E4428', rope = metal ? '#8D95A3' : '#D9C59A';
    G.terrain.bridgesBetween(x0, x1).forEach(function (b) {
      var m = G.terrain.math;
      // posts at both ends
      [b.a, b.b].forEach(function (px) {
        var py = m.deck(b, px);
        g.fillStyle = plankDark; g.fillRect(px - 0.12, py - 1.6, 0.24, 2.7);
        g.fillStyle = plank; g.fillRect(px - 0.08, py - 1.6, 0.16, 2.65);
      });
      // rope / rail (sags a bit more than the deck)
      g.strokeStyle = rope; g.lineWidth = 0.07; g.beginPath();
      for (var x = b.a; x <= b.b + 0.01; x += 0.5) {
        var t = (x - b.a) / b.span, y = RR.lerp(b.ya, b.yb, t) + 1.0 - (b.sag + 0.35) * Math.sin(Math.PI * t);
        if (x === b.a) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
      // planks
      for (var px2 = b.a; px2 < b.b; px2 += 0.5) {
        var y1 = m.deck(b, px2), y2 = m.deck(b, Math.min(b.b, px2 + 0.5));
        g.save(); g.translate(px2 + 0.25, (y1 + y2) / 2); g.rotate(Math.atan2(y2 - y1, 0.5));
        g.fillStyle = plankDark; g.fillRect(-0.26, -0.22, 0.52, 0.24);
        g.fillStyle = plank; g.fillRect(-0.22, -0.18, 0.44, 0.17);
        g.restore();
        // hanger ropes from rail to deck
        if (!metal && Math.round((px2 - b.a) / 0.5) % 3 === 0) {
          var t2 = (px2 - b.a) / b.span;
          g.strokeStyle = rope; g.lineWidth = 0.04; g.beginPath();
          g.moveTo(px2, y1); g.lineTo(px2, RR.lerp(b.ya, b.yb, t2) + 1.0 - (b.sag + 0.35) * Math.sin(Math.PI * t2)); g.stroke();
        }
      }
    });
  }

  function drawFinish(fx) {
    var y = G.terrain.surface(fx), h = 4.2, w = 0.5;
    g.fillStyle = '#212935'; g.fillRect(fx - 0.15, y - 0.2, 0.3, h + 0.2); g.fillRect(fx + 3.85, y - 0.2, 0.3, h + 0.2);
    g.fillStyle = '#FFFFFF'; g.fillRect(fx - 0.1, y - 0.2, 0.2, h + 0.15); g.fillRect(fx + 3.9, y - 0.2, 0.2, h + 0.15);
    for (var i = 0; i < 8; i++) for (var j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? '#212935' : '#FFFFFF';
      g.fillRect(fx + i * w, y + h - (j + 1) * w, w, w);
    }
    W.worldText(g, T('finish'), fx + 2, y + h + 0.45, 0.5, '#FFD23F');
  }

  function nameTag(name, x, y, color) {
    g.save(); g.translate(x, y); g.scale(1 / 40 * 0.42, -1 / 40 * 0.42);
    g.font = '800 40px system-ui, -apple-system, Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var w = g.measureText(name).width + 24;
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect ? g.roundRect(-w / 2, -26, w, 52, 18) : g.rect(-w / 2, -26, w, 52); g.fill();
    g.fillStyle = color; g.fillText(name, 0, 2);
    g.restore();
  }
  RR.nameTag = nameTag;

  function drawVehicle(v) {
    var b = v.body, p = b.getPosition(), a = b.getAngle(), d = v.v, o = v.o;
    g.save(); g.translate(p.x, p.y); g.rotate(a);
    if (!d.driverFront) RR.drawSprite(g, Art.torso(d, o), 0, 0);
    RR.drawSprite(g, Art.body(d), 0, 0);
    if (d.driverFront) RR.drawSprite(g, Art.torso(d, o), 0, 0);
    RR.drawSprite(g, Art.head(o, d.headR, v.crashed), d.head[0], d.head[1]);
    g.restore();
    for (var i = 0; i < v.wheels.length; i++) {
      var w = v.wheels[i], wp = w.getPosition();
      RR.drawSprite(g, Art.wheel(d, d.wheels[i].r), wp.x, wp.y, w.getAngle());
    }
  }

  // ---- day / night
  function isNight() {
    if (G.s && G.s.forceNight && G.state !== 'menu') return true;
    var m = D().settings.time || 'auto';
    if (m === 'night') return true;
    if (m === 'day') return false;
    var h = new Date().getHours();
    return h >= 19 || h < 6;
  }
  function drawMoon(x, y, r) {
    g.fillStyle = 'rgba(255,250,220,0.12)'; g.beginPath(); g.arc(x, y, r * 1.8, 0, 7); g.fill();
    g.fillStyle = '#F4EFD6'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(180,175,150,0.45)';
    [[-0.3, -0.2, 0.22], [0.35, 0.1, 0.16], [-0.05, 0.4, 0.12]].forEach(function (k) { g.beginPath(); g.arc(x + k[0] * r, y + k[1] * r, k[2] * r, 0, 7); g.fill(); });
  }
  // Darken the world, then add the headlight beam and glows with additive light.
  function drawNightLighting(ppm, cx, cy) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = 'rgba(6,10,32,0.48)'; g.fillRect(0, 0, CW, CH);
    var toScreen = function (x, y) { return [CW / 2 + (x - cx) * ppm, CH / 2 - (y - cy) * ppm]; };
    g.save(); g.globalCompositeOperation = 'lighter';
    var cars = [];
    if (G.veh) { var b = G.veh.body, p = b.getPosition(); cars.push({ x: p.x, y: p.y, a: b.getAngle(), v: G.veh.v, on: G.veh.fuel > 0 && !G.veh.crashed }); }
    if (G.s && G.s.mode === 'race') for (var k in Net.ghosts) { var gh = Net.ghosts[k]; if (gh.seen) cars.push({ x: gh.x, y: gh.y, a: gh.a, v: gh.vdef, on: true }); }
    cars.forEach(function (car) {
      if (!car.on) return;
      var fx = Math.max.apply(null, car.v.outline.map(function (q) { return q[0]; })) - 0.05, fy = 0.05;
      var ca = Math.cos(car.a), sa = Math.sin(car.a);
      var o = toScreen(car.x + fx * ca - fy * sa, car.y + fx * sa + fy * ca);
      var len = 11 * ppm, spread = 0.32, dir = -car.a;
      var grd = g.createRadialGradient(o[0], o[1], 0, o[0], o[1], len);
      grd.addColorStop(0, 'rgba(255,240,180,0.55)'); grd.addColorStop(0.5, 'rgba(255,230,160,0.18)'); grd.addColorStop(1, 'rgba(255,230,160,0)');
      g.fillStyle = grd; g.beginPath(); g.moveTo(o[0], o[1]);
      g.arc(o[0], o[1], len, dir - spread, dir + spread); g.closePath(); g.fill();
      var glow = g.createRadialGradient(o[0], o[1], 0, o[0], o[1], 0.6 * ppm);
      glow.addColorStop(0, 'rgba(255,250,220,0.9)'); glow.addColorStop(1, 'rgba(255,250,220,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(o[0], o[1], 0.6 * ppm, 0, 7); g.fill();
    });
    // pickups glow a little so they can still be found
    G.pickups.forEach(function (pk) {
      var q = toScreen(pk.x, pk.y);
      if (q[0] < -50 || q[0] > CW + 50) return;
      var rad = (pk.kind === 'fuel' ? 1.1 : 0.55) * ppm, gl = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], rad);
      gl.addColorStop(0, pk.kind === 'fuel' ? 'rgba(255,120,110,0.45)' : 'rgba(255,220,90,0.4)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(q[0], q[1], rad, 0, 7); g.fill();
    });
    g.restore();
  }

  function drawSkyBody(st, x, y, r) {
    if (st.skyBody === 'planet') {
      g.fillStyle = 'rgba(128,178,255,0.2)'; g.beginPath(); g.arc(x, y, r * 1.3, 0, 7); g.fill();
      g.fillStyle = '#3D7DD8'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = '#5FBF6A'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.25, r * 0.4, r * 0.27, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(x + r * 0.4, y + r * 0.3, r * 0.3, r * 0.2, 0, 0, 7); g.fill();
    } else {
      g.fillStyle = st.skyBody === 'paleSun' ? 'rgba(255,255,255,0.25)' : 'rgba(255,240,180,0.3)';
      g.beginPath(); g.arc(x, y, r * 1.45, 0, 7); g.fill();
      g.fillStyle = st.skyBody === 'paleSun' ? '#FFF8E1' : '#FFE27A'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }

  function drawHills(color, factor, base, amp, freq, rough, c) {
    var off = c.x * factor * 60 * dpr, yShift = -(c.y - 3) * 2 * dpr * factor;
    g.fillStyle = color; g.beginPath(); g.moveTo(0, CH);
    var span = CW * 1.2;
    for (var x = 0; x <= CW + 8; x += 8 * dpr) {
      var u = (x + off) / span * Math.PI * 2;
      var y = CH * base - CH * amp * (Math.sin(u * freq) + 0.5 * Math.sin(u * freq * 2.3 + 1.7) * rough + 0.25 * Math.sin(u * freq * 5.1 + 0.4) * rough) + yShift;
      g.lineTo(x, y);
    }
    g.lineTo(CW, CH); g.closePath(); g.fill();
  }

  // ================================================================== UI helpers
  var ui = $('ui'), ov = $('overlay'), hud = $('hud'), toasts = $('toasts');
  var current = null;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function coinBadge() { return '<div class="coins"><img alt="" src="' + Art.coinIcon() + '"><span class="coinval">' + RR.fmt(D().coins) + '</span><small class="unit">' + esc(T('pts_unit')) + '</small></div>'; }
  function toast(text, color) {
    var el = document.createElement('div');
    el.className = 'toast'; el.textContent = text; el.style.color = color || '#fff';
    el.style.top = (30 + (toasts.children.length % 3) * 7) + '%';
    toasts.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1450);
  }
  function clearToasts() { toasts.innerHTML = ''; }
  function stageName(s) { return RR.Loc.or('stage.' + s.id, s.name); }
  function nice(v) { var step = v < 1000 ? 10 : (v < 10000 ? 50 : 250); return Math.max(step, Math.round(v / step) * step); }
  var UPG = [['engine', 'engine', 1.2, '⚙️'], ['suspension', 'suspension', 0.9, '🌀'], ['tires', 'tires', 1.0, '🛞'], ['fuelTank', 'fuel_tank', 0.8, '⛽']];
  function upgCost(v, i, lvl) { return nice(v.upgradeBase * UPG[i][2] * Math.pow(v.up.growth, lvl)); }

  // ================================================================== screens
  function showScreen(name) {
    var same = name === current;
    current = name;
    if (!name) { ui.innerHTML = ''; return; }
    ui.innerHTML = SCREENS[name]();
    if (same && ui.firstChild && ui.firstChild.classList) ui.firstChild.classList.add('noanim'); // refresh, not a new screen
  }
  function refresh() { if (current) showScreen(current); if (ov.dataset.name) showOverlay(ov.dataset.name); }

  var SCREENS = {
    menu: function () {
      var st = byId(STG, D().selectedStage), v = byId(VEH, D().selectedVehicle), best = RR.Save.best(st.id);
      return '<div class="screen">' +
        '<div class="topbar"><div class="row" style="justify-content:flex-start"><button class="btn grey" data-a="howto" aria-label="' + esc(T('how_to_play')) + '">❓ ' + esc(T('help')) + '</button>' +
        '<button class="btn gold badged" data-a="daily">📅 ' + esc(T('daily')) + (Meta.pending() ? '<i class="badge">' + Meta.pending() + '</i>' : '') + '</button>' +
        (RR.isApp ? '' : '<button class="btn green" data-a="getapp">📱 ' + esc(T('get_app')) + '</button>') + '</div>' + coinBadge() + '</div>' +
        '<div class="center">' +
        '<h1 class="title">RIDGE RUSH</h1><p class="tag outline">' + esc(T('tagline')) + '</p>' +
        '<div class="row"><button class="btn big green" data-a="play">▶ ' + esc(T('play')) + '</button></div>' +
        '<div class="row"><button class="btn orange" style="font-size:2.6rem" data-a="levels">🏁 ' + esc(T('levels')) + '</button>' +
        '<button class="btn red" style="font-size:2.6rem" data-a="online">🌐 ' + esc(T('race_online')) + '</button>' +
        '<button class="btn purple" style="font-size:2.6rem" data-a="event">🏆 ' + esc(T('event')) + '</button></div>' +
        '<p class="summary outline">' + esc(stageName(st)) + '  •  ' + esc(v.name) + (best > 0 ? '  •  ' + esc(T('best_m', RR.fmt(best))) : '') + '</p>' +
        '</div>' +
        '<div class="row menurow">' +
        '<button class="btn blue" data-a="garage">🚙 ' + esc(T('choose_vehicle')) + '</button>' +
        '<button class="btn purple" data-a="driver">⭐ ' + esc(T('characters')) + '</button>' +
        '<button class="btn grey" data-a="settings">⚙ ' + esc(T('settings')) + '</button>' +
        '<button class="btn card" data-a="moregames">🎮 ' + esc(T('more_games')) + '</button>' +
        (Web3.cfg ? '<button class="btn orange" data-a="web3">🔗 WEB3</button>' : '') +
        '</div></div>';
    },
    stages: function () {
      var sel = D().selectedStage, h = '';
      STG.forEach(function (s) {
        var un = stageUnlocked(s), best = RR.Save.best(s.id);
        h += '<div class="scard' + (s.id === sel ? ' sel' : '') + (un ? '' : ' locked') + '" data-a="pickstage" data-id="' + s.id + '">' +
          '<img alt="" src="' + Art.stagePreview(s) + '">' + (un ? '' : '<div class="lock">🔒</div>') +
          '<div class="nm">' + esc(stageName(s)) + '</div>' +
          (s.recommend ? '<div class="rec">👍 ' + esc(T('best_with', byId(VEH, s.recommend).name)) + '</div>' : '') +
          (un ? '<div class="ds">' + esc(RR.Loc.or('stage.' + s.id + '.desc', '')) + '</div><div class="bt">' + (best > 0 ? esc(T('best_m', RR.fmt(best))) : esc(T('no_record'))) + '</div>'
              : '<div class="ds"></div><button class="btn orange" data-a="buystage" data-id="' + s.id + '"' + (D().coins >= s.unlockCost ? '' : ' disabled') + '>' + esc(T('unlock')) + ' ' + RR.fmt(s.unlockCost) + '</button>') +
          '</div>';
      });
      var cur = byId(STG, sel);
      return '<div class="screen dim">' +
        '<div class="topbar"><button class="btn grey" data-a="back" data-to="menu">◀ ' + esc(T('back')) + '</button>' + coinBadge() + '</div>' +
        '<h2 class="header outline">' + esc(T('choose_stage')) + '</h2>' +
        '<div class="cards">' + h + '</div>' +
        '<div class="bottom"><button class="btn green" data-a="go" data-to="garage"' + (stageUnlocked(cur) ? '' : ' disabled') + '>' + esc(T('next')) + ' ▶</button></div></div>';
    },
    garage: function () {
      var sel = byId(VEH, D().selectedVehicle), un = vehUnlocked(sel), outfit = byId(OUT, D().selectedOutfit), list = '';
      VEH.forEach(function (v) {
        var lv = RR.Save.upgrades(v.id), tot = lv.engine + lv.suspension + lv.tires + lv.fuelTank;
        list += '<button class="btn ' + (v === sel ? 'gold' : 'card') + '" data-a="pickveh" data-id="' + v.id + '"><span>' + esc(v.name) + '</span><span>' +
          (vehUnlocked(v) ? (tot ? '+' + tot : '') : '🔒') + '</span></button>';
      });
      var e = RR.effective(sel), power = 0, maxR = 0.4;
      sel.wheels.forEach(function (w) { if (w.driven) { power += e.torque * w.share / Math.max(0.2, w.r); maxR = Math.max(maxR, w.r); } });
      var stats = [[T('stat_power'), power / 40, '#E5484D'], [T('stat_speed'), e.wheelSpeed * DEG * maxR / 32, '#3D8BFD'], [T('stat_grip'), e.grip / 1.9, '#4CC264'], [T('stat_fuel'), e.fuel / 75, '#F5A623']];
      var statsH = stats.map(function (s) { return '<div class="stat"><span>' + esc(s[0]) + '</span><div class="bar"><i style="width:' + Math.round(RR.clamp(s[1], 0.05, 1) * 100) + '%;background:' + s[2] + '"></i></div></div>'; }).join('');
      var right;
      if (un) {
        var u = RR.Save.upgrades(sel.id);
        right = '<div class="uptitle">' + esc(T('upgrades')) + '</div>' + UPG.map(function (k, i) {
          var lvl = u[k[0]], pips = '', cost = lvl >= 10 ? -1 : upgCost(sel, i, lvl);
          for (var p = 0; p < 10; p++) pips += '<i' + (p < lvl ? ' class="on"' : '') + '></i>';
          return '<div class="upg"><div><span class="nm">' + k[3] + ' ' + esc(T(k[1])) + '</span><span class="lv">' + esc(T('level_short', lvl, 10)) + '</span></div>' +
            (cost < 0 ? '<button class="btn grey" disabled>' + esc(T('max')) + '</button>' : '<button class="btn green" data-a="upgrade" data-i="' + i + '"' + (D().coins >= cost ? '' : ' disabled') + '>⬆ ' + RR.fmt(cost) + '</button>') +
            '<div class="pips">' + pips + '</div></div>';
        }).join('');
      } else {
        right = '<div class="center"><div style="font-size:6rem">🔒</div><button class="btn orange" data-a="buyveh" data-id="' + sel.id + '"' + (D().coins >= sel.unlockCost ? '' : ' disabled') + '>' + esc(T('unlock')) + ' ' + RR.fmt(sel.unlockCost) + '</button></div>';
      }
      var stage = byId(STG, D().selectedStage);
      return '<div class="screen dim">' +
        '<div class="topbar"><button class="btn grey" data-a="back" data-to="stages">◀ ' + esc(T('back')) + '</button>' + coinBadge() + '</div>' +
        '<h2 class="header outline">' + esc(T('choose_vehicle')) + '</h2>' +
        '<div class="garage"><div class="vlist">' + list + '</div>' +
        '<div class="panel"><div class="preview"><img alt="" src="' + Art.vehiclePreview(RR.skinned(sel, RR.Save.skin(sel.id).sel), outfit, 90, !un) + '"></div>' +
        '<div class="vname">' + esc(sel.name) + '</div><div class="vdesc">' + esc(RR.Loc.or('veh.' + sel.id + '.desc', '')) + '</div>' +
        (un ? skinRow(sel) : '') + statsH + '</div>' +
        '<div class="panel">' + right + '<div style="flex:1"></div><button class="btn green" style="font-size:2.6rem" data-a="drive"' + (un && stageUnlocked(stage) ? '' : ' disabled') + '>▶ ' + esc(T('drive')) + '</button></div>' +
        '</div></div>';
    },
    driver: function () {
      var cur = byId(OUT, D().selectedOutfit), cards = '';
      OUT.forEach(function (o) {
        var un = outfitUnlocked(o), wearing = o.id === cur.id;
        cards += '<div class="ocard' + (wearing ? ' sel' : '') + (un ? '' : ' locked') + '"><img alt="" src="' + Art.headPreview(o, 220) + '"><div class="nm">' + esc(charName(o)) + '</div>' +
          (wearing ? '<button class="btn grey" disabled>✔ ' + esc(T('equipped')) + '</button>'
            : un ? '<button class="btn blue" data-a="wear" data-id="' + o.id + '">' + esc(T('equip')) + '</button>'
              : '<button class="btn orange" data-a="buyoutfit" data-id="' + o.id + '"' + (D().coins >= o.cost ? '' : ' disabled') + '>🔒 ' + RR.fmt(o.cost) + '</button>') + '</div>';
      });
      return '<div class="screen dim">' +
        '<div class="topbar"><button class="btn grey" data-a="back" data-to="menu">◀ ' + esc(T('back')) + '</button>' + coinBadge() + '</div>' +
        '<h2 class="header outline">' + esc(T('characters')) + '</h2>' +
        '<div class="driver"><div class="panel"><div class="bighead"><img alt="" src="' + Art.headPreview(cur, 360) + '"></div>' +
        '<div class="vname" style="color:var(--gold)">' + esc(charName(cur)) + '</div><div class="vdesc">' + esc(cur.character ? T('bio.' + cur.id) : T('driver_bio')) + '</div></div>' +
        '<div class="ogrid chars">' + cards + '</div></div></div>';
    },
    web3: function () {
      var c = Web3.cfg, m = Web3.me, body;
      if (!c) body = '<div class="center"><p class="summary">' + esc(T('w3_off')) + '</p></div>';
      else if (!Web3.provider()) {
        var here = location.host + location.pathname;
        body = '<div class="center"><div class="modal" style="max-width:70rem"><p class="summary">' + esc(T('w3_no_wallet')) + '</p>' +
          '<div class="row"><a class="btn orange" href="https://metamask.app.link/dapp/' + esc(here) + '">🦊 MetaMask</a>' +
          '<a class="btn blue" href="https://go.cb-w.com/dapp?cb_url=' + encodeURIComponent(location.href) + '">🔵 Coinbase Wallet</a></div></div></div>';
      } else if (!m) {
        body = '<div class="center"><div class="modal" style="max-width:66rem"><p class="summary">' + esc(T('w3_intro', c.nlt.symbol)) + '</p>' + w3Explain(c) +
          '<button class="btn green" style="font-size:2.8rem" data-a="w3connect"' + (Web3.busy ? ' disabled' : '') + '>🔗 ' + esc(T('w3_connect')) + '</button>' +
          '<p class="credits">' + esc(Web3.busy || T('w3_free_sign')) + '</p></div></div>';
      } else {
        var cl = c.claim, canClaim = c.claims && m.claimableTokens >= cl.min && !Web3.busy;
        var claims = (m.claims || []).slice().reverse().map(function (k) {
          return '<div class="line"><span>' + new Date(k.at).toLocaleDateString() + ' · ' + k.tokens + ' ' + esc(c.nlt.symbol) + '</span><b>' +
            (k.hash && c.explorer ? '<a href="' + esc(c.explorer + '/tx/' + k.hash) + '" target="_blank" rel="noopener">' + esc(k.status) + ' ↗</a>' : esc(k.status)) + '</b></div>';
        }).join('');
        var owned = m.purchases || [];
        var shop = (c.shop || []).map(function (it) {
          var has = owned.indexOf(it.id) >= 0;
          return '<div class="shopit"><span>' + { vehicle: '🚙', character: '⭐', skins: '🎨', stage: '🗺️' }[it.kind] + ' ' + esc(shopName(it)) + '</span>' +
            (has ? '<button class="btn grey mini" disabled>✔ ' + esc(T('owned')) + '</button>'
                 : '<button class="btn orange mini" data-a="w3buy" data-id="' + esc(it.id) + '"' + (Web3.busy ? ' disabled' : '') + '>' + esc(it.priceEth) + ' ETH</button>') + '</div>';
        }).join('');
        body = '<div class="w3grid"><div class="panel">' +
          '<div class="line"><span>' + esc(T('w3_wallet')) + '</span><b>' + esc(Web3.short(m.address)) + '</b></div>' +
          '<div class="line"><span>' + esc(T('w3_onchain', c.nlt.symbol)) + '</span><b>' + (m.nltBalance === null || m.nltBalance === undefined ? '…' : esc(Number(m.nltBalance).toLocaleString())) + '</b></div>' +
          '<div class="line"><span>' + esc(T('w3_earned')) + '</span><b>' + RR.fmt(m.earned) + '</b></div>' +
          '<div class="line total"><span>' + esc(T('w3_claimable', c.nlt.symbol)) + '</span><b>' + m.claimableTokens + '</b></div>' +
          w3Explain(c) +
          (c.claims ? '<button class="btn green" style="font-size:2.4rem" data-a="w3claim"' + (canClaim ? '' : ' disabled') + '>🪂 ' + esc(T('w3_claim')) + '</button>' : '<p class="credits">' + esc(T('w3_claims_off')) + '</p>') +
          (Web3.busy ? '<p class="summary">⏳ ' + esc(Web3.busy) + '</p>' : '') + claims +
          '<div style="flex:1"></div><button class="btn grey mini" data-a="w3disconnect">' + esc(T('w3_disconnect')) + '</button></div>' +
          '<div class="panel"><div class="uptitle">🛒 ' + esc(T('w3_shop')) + '</div><p class="credits">' + esc(T('w3_shop_hint', c.chainName)) + '</p><div class="shop">' + shop + '</div></div></div>';
      }
      return '<div class="screen dim">' +
        '<div class="topbar"><button class="btn grey" data-a="back" data-to="menu">◀ ' + esc(T('back')) + '</button>' + coinBadge() + '</div>' +
        '<h2 class="header outline">🔗 WEB3' + (c ? ' · ' + esc(c.chainName) : '') + '</h2>' + body + '</div>';
    },
    event: function () {
      var ev = Meta.event(), st = byId(STG, ev.stageId), b = Meta.Board.data, eb = D().eventBest;
      var mine = eb && eb.week === ev.week ? eb.dist : 0, days = Math.max(0, (ev.endsAt - Date.now()) / 86400000);
      var left = days >= 1 ? T('ends_days', Math.ceil(days)) : T('ends_hours', Math.max(1, Math.ceil(days * 24)));
      var rows = '';
      if (b && b.top.length) rows = b.top.map(function (r, i) {
        return '<div class="line' + (r.me ? ' total' : '') + '"><span>' + (['🥇', '🥈', '🥉'][i] || '#' + (i + 1)) + ' ' + esc(r.name) + '</span><b>' + RR.fmt(r.dist) + ' m</b></div>';
      }).join('') + (b.mine && b.mine.rank > b.top.length ? '<div class="line total"><span>#' + b.mine.rank + ' ' + esc(D().playerName || 'Pip') + '</span><b>' + RR.fmt(b.mine.dist) + ' m</b></div>' : '');
      else rows = '<p class="credits">' + esc(Meta.Board.loading ? T('loading') : (b ? T('lb_empty') : T('lb_offline'))) + '</p>';
      return '<div class="screen dim">' +
        '<div class="topbar"><button class="btn grey" data-a="back" data-to="menu">◀ ' + esc(T('back')) + '</button>' + coinBadge() + '</div>' +
        '<h2 class="header outline">🏆 ' + esc(T('weekly_event')) + '</h2>' +
        '<div class="w3grid"><div class="panel">' +
        '<div class="preview"><img alt="" src="' + Art.stagePreview(st) + '"></div>' +
        '<div class="vname">' + esc(stageName(st)) + '</div>' +
        '<div class="vdesc"><b>' + esc(T('mod_' + ev.mod)) + '</b><br>' + esc(T('mod_' + ev.mod + '_d')) + '</div>' +
        '<div class="line"><span>' + esc(T('your_best')) + '</span><b>' + (mine ? RR.fmt(mine) + ' m' : '—') + '</b></div>' +
        '<p class="credits">' + esc(T('event_rules')) + ' · ' + esc(left) + '</p>' +
        '<label class="fld">' + esc(T('your_name')) + '<input id="pname" maxlength="14" autocomplete="nickname" value="' + esc(D().playerName || '') + '" placeholder="Pip"></label>' +
        '<div style="flex:1"></div><button class="btn green" style="font-size:2.6rem" data-a="playevent">▶ ' + esc(T('play')) + '</button></div>' +
        '<div class="panel"><div class="uptitle">' + esc(T('leaderboard')) + (b && b.players ? ' · ' + esc(T('n_players', b.players)) : '') + '</div>' +
        (b && b.prize ? '<p class="credits" style="color:var(--gold)">🎁 ' + esc(b.prize) + '</p>' : '') + rows + '</div></div></div>';
    },
    levels: function () {
      var st = byId(STG, D().selectedStage); if (!stageUnlocked(st)) st = STG[0];
      var done = D().levels[st.id] || 0, tabs = '', grid = '';
      STG.forEach(function (s) {
        var un = stageUnlocked(s);
        tabs += '<button class="btn ' + (s.id === st.id ? 'gold' : 'card') + '" data-a="levelstage" data-id="' + s.id + '"' + (un ? '' : ' disabled') + '>' + (un ? '' : '🔒 ') + esc(stageName(s)) + '</button>';
      });
      for (var n = 1; n <= LEVELS; n++) {
        var lo = levelOpts(st, n), open = n <= done + 1, cleared = n <= done;
        grid += '<button class="btn ' + (cleared ? 'green' : (open ? 'blue' : 'grey')) + ' lvl" data-a="playlevel" data-n="' + n + '"' + (open ? '' : ' disabled') + '>' +
          '<b>' + (open ? n : '🔒') + '</b><small>' + RR.fmt(lo.finish) + ' m</small><small>' + (cleared ? '★' : '+' + RR.fmt(lo.reward)) + '</small></button>';
      }
      return '<div class="screen dim">' +
        '<div class="topbar"><button class="btn grey" data-a="back" data-to="menu">◀ ' + esc(T('back')) + '</button>' + coinBadge() + '</div>' +
        '<h2 class="header outline">' + esc(T('levels')) + '</h2>' +
        '<div class="row tabs">' + tabs + '</div>' +
        '<div class="lgrid">' + grid + '</div>' +
        '<p class="summary outline">' + esc(T('levels_hint')) + '</p></div>';
    },
    online: function () {
      var n = esc(D().playerName || '');
      return '<div class="screen dim">' +
        '<div class="topbar"><button class="btn grey" data-a="back" data-to="menu">◀ ' + esc(T('back')) + '</button>' + coinBadge() + '</div>' +
        '<h2 class="header outline">🌐 ' + esc(T('race_online')) + '</h2>' +
        '<div class="center"><div class="modal" style="min-width:56rem">' +
        '<label class="fld">' + esc(T('your_name')) + '<input id="pname" maxlength="14" autocomplete="nickname" value="' + n + '" placeholder="Pip"></label>' +
        '<button class="btn green" style="font-size:2.8rem" data-a="quickrace">⚡ ' + esc(T('quick_race')) + '</button>' +
        '<p class="credits">' + esc(T('quick_hint')) + '</p>' +
        '<div class="row"><button class="btn blue" data-a="createroom">➕ ' + esc(T('create_room')) + '</button>' +
        '<input id="pcode" class="code" maxlength="4" placeholder="' + esc(T('code')) + '" autocapitalize="characters">' +
        '<button class="btn purple" data-a="joinroom">' + esc(T('join')) + '</button></div>' +
        '<p class="credits" id="netstatus">' + esc(Net.status || '') + '</p>' +
        '</div></div></div>';
    },
    lobby: function () {
      var r = Net.room;
      if (!r) return SCREENS.online();
      var slots = '';
      for (var i = 0; i < 4; i++) {
        var p = r.players[i];
        if (p) {
          var o = byId(OUT, p.outfit), v = byId(VEH, p.vehicle);
          var voice = '';
          if (p.id === Net.id) voice = '<small>' + (Voice.on ? '🎤 ' + esc(T('mic_on')) : '🔇 ' + esc(T('mic_off'))) + '</small>';
          else if (!p.bot) voice = '<button class="btn ' + (Voice.muted[p.id] ? 'red' : 'card') + ' mini" data-a="mute" data-id="' + p.id + '">' + (Voice.muted[p.id] ? '🔇 ' + esc(T('unmute')) : '🔊 ' + esc(T('mute'))) + '</button>' + (p.mic ? '<small>🎤</small>' : '');
          slots += '<div class="slot' + (p.id === Net.id ? ' me' : '') + '"><img alt="" src="' + Art.headPreview(o, 120) + '"><b>' + esc(p.name) + (p.bot ? ' 🤖' : '') + (p.id === r.hostId && r.private ? ' 👑' : '') + '</b><small>' + esc(v.name) + '</small>' + voice + '</div>';
        } else slots += '<div class="slot empty"><b>…</b><small>' + esc(T('waiting')) + '</small></div>';
      }
      var info = r.private ? T('room_code') + ': <b class="bigcode">' + esc(r.code) + '</b>' : esc(T('quick_race'));
      var status = r.startsIn > 0 ? T('starts_in', r.startsIn) : (r.private ? (r.hostId === Net.id ? T('host_start') : T('wait_host')) : T('waiting'));
      return '<div class="screen dim">' +
        '<div class="topbar"><button class="btn grey" data-a="leaveroom">◀ ' + esc(T('leave')) + '</button>' + coinBadge() + '</div>' +
        '<h2 class="header outline">' + info + '</h2>' +
        '<div class="slots">' + slots + '</div>' +
        '<p class="summary outline">' + esc(stageName(byId(STG, r.stage))) + ' • 1,000 m • ' + esc(status) + '</p>' +
        '<div class="bottom"><button class="btn ' + (Voice.on ? 'green' : 'grey') + '" data-a="mic">' + (Voice.on ? '🎤 ' + esc(T('mic_on')) : '🔇 ' + esc(T('mic_off'))) + '</button>' +
        (r.private && r.hostId === Net.id ? '<button class="btn green" style="font-size:2.6rem" data-a="startroom">▶ ' + esc(T('start')) + '</button>' : '') + '</div></div>';
    }
  };

  var LEVELS = 10;
  function levelOpts(stage, n) {
    var h = 0; for (var i = 0; i < stage.id.length; i++) h = (h * 31 + stage.id.charCodeAt(i)) | 0;
    return { mode: 'level', stage: stage, level: n, seed: Math.abs(h) * 100 + n, finish: 400 + 150 * (n - 1),
             diffBoost: 0.12 * (n - 1), fuelMul: 1 + 0.02 * (n - 1), reward: 100 * n };
  }
  function w3Explain(c) {
    var r = c.claim.rate;
    return '<div class="explain"><b>❔ ' + esc(T('w3_what')) + '</b><span>' + esc(T('w3_explain', RR.fmt(100), RR.fmt(Math.round(100 * r * 100) / 100), c.nlt.symbol, RR.fmt(c.claim.dailyCap), RR.fmt(c.claim.min))) + '</span></div>';
  }
  function missionText(m) { return T(m.key, RR.fmt(m.target)); }
  function shopName(it) {
    if (it.kind === 'vehicle') return byId(VEH, it.ref).name;
    if (it.kind === 'character') return charName(byId(OUT, it.ref));
    if (it.kind === 'skins') return byId(VEH, it.ref).name + ' · ' + T('skins');
    if (it.kind === 'stage') return stageName(byId(STG, it.ref));
    return it.name;
  }
  function charName(o) { return o.character ? T('outfit.' + o.id) : 'Pip — ' + T('outfit.' + o.id); }
  function skinRow(v) {
    var k = RR.Save.skin(v.id), h = '<div class="skins"><span>' + esc(T('skins')) + '</span>';
    for (var i = 0; i < window.RR_SKINS.length; i++) {
      var sk = window.RR_SKINS[i], col = sk ? sk.body : v.body, acc = sk ? sk.accent : v.accent, owned = k.owned.indexOf(i) >= 0;
      h += '<button class="sw' + (k.sel === i ? ' on' : '') + '" data-a="skin" data-i="' + i + '" style="background:linear-gradient(135deg,' + col + ' 60%,' + acc + ' 60%)">' +
        (owned ? '' : '<small>' + RR.fmt(sk.cost) + '</small>') + '</button>';
    }
    return h + '</div>';
  }

  var OVERLAYS = {
    daily: function () {
      var dl = Meta.daily(), ready = Meta.giftReady(), claimed = ready ? Meta.nextStreak() - 1 : dl.streak, today = Meta.nextStreak(), cells = '';
      for (var i = 1; i <= 7; i++) {
        var isDone = i <= Math.min(claimed, 7) && !(ready && claimed >= 7), isToday = ready && i === Math.min(today, 7);
        cells += '<div class="day' + (isDone ? ' done' : '') + (isToday ? ' today' : '') + '"><small>' + esc(T('day_n', i)) + '</small><b>' + (isDone ? '✔' : '🎁') + '</b><span>' + RR.fmt(Meta.GIFTS[i - 1]) + '</span></div>';
      }
      var ms = dl.missions.map(function (m, i) {
        var pct = Math.round(Math.min(1, m.progress / m.target) * 100), ok = Meta.missionDone(m);
        return '<div class="mission' + (m.claimed ? ' claimed' : '') + '"><div class="mt"><span>' + esc(missionText(m)) + '</span><small>' + RR.fmt(Math.floor(m.progress)) + ' / ' + RR.fmt(m.target) + '</small></div>' +
          '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
          (m.claimed ? '<button class="btn grey mini" disabled>✔</button>' : '<button class="btn ' + (ok ? 'green' : 'card') + ' mini" data-a="claimmission" data-i="' + i + '"' + (ok ? '' : ' disabled') + '>+' + RR.fmt(m.reward) + '</button>') + '</div>';
      }).join('');
      return '<div class="screen dim"><div class="modal daily" style="min-width:60rem;max-width:80rem">' +
        '<h2>📅 ' + esc(T('daily_title')) + '</h2>' +
        '<div class="streak">' + cells + '</div>' +
        (ready ? '<button class="btn green" style="font-size:2.4rem" data-a="claimgift">🎁 ' + esc(T('claim_gift', RR.fmt(Meta.giftAmount(today)))) + '</button>'
               : '<p class="credits">' + esc(T('gift_tomorrow', dl.streak)) + '</p>') +
        '<div class="uptitle">' + esc(T('missions')) + '</div>' + ms +
        '<p class="credits">' + esc(T('missions_reset')) + '</p>' +
        '<button class="btn grey" data-a="closeov">◀ ' + esc(T('back')) + '</button></div></div>';
    },
    cloud: function () {
      var d = D();
      return '<div class="screen dim"><div class="modal" style="min-width:52rem;max-width:72rem">' +
        '<h2>☁️ ' + esc(T('cloud_save')) + '</h2>' +
        '<p class="credits">' + esc(T('cloud_intro')) + '</p>' +
        (d.cloudCode ? '<div class="bigcode">' + esc(d.cloudCode) + '</div><p class="credits">' + esc(T('cloud_keep')) + (d.cloudAt ? ' · ' + esc(T('cloud_saved_at', new Date(d.cloudAt).toLocaleString())) : '') + '</p>' : '') +
        '<button class="btn green" data-a="cloudsave"' + (Meta.Cloud.busy ? ' disabled' : '') + '>⬆ ' + esc(T(d.cloudCode ? 'cloud_save_now' : 'cloud_turn_on')) + '</button>' +
        '<div class="row"><input id="ccode" class="code" style="width:22rem" maxlength="12" placeholder="' + esc(T('code')) + '" autocapitalize="characters">' +
        '<button class="btn orange" data-a="cloudload"' + (Meta.Cloud.busy ? ' disabled' : '') + '>⬇ ' + esc(T('cloud_load')) + '</button></div>' +
        '<p class="credits">' + esc(T('cloud_load_warn')) + '</p>' +
        '<button class="btn grey" data-a="closecloud">◀ ' + esc(T('back')) + '</button></div></div>';
    },
    getApp: function () {
      return '<div class="screen dim"><div class="modal howto" style="min-width:56rem;max-width:72rem">' +
        '<h2>📱 ' + esc(T('get_app')) + '</h2>' +
        '<a class="btn green" style="font-size:2.6rem" href="/downloads/ridge-rush.apk" download="ridge-rush.apk">🤖 ' + esc(T('apk_download')) + '</a>' +
        '<p class="credits">' + esc(T('apk_steps')) + '</p>' +
        '<div class="row"><span class="store">▶ Google Play · ' + esc(T('soon')) + '</span><span class="store">🍎 App Store · ' + esc(T('soon')) + '</span></div>' +
        '<p class="credits">' + esc(T('ios_note')) + '</p>' +
        '<button class="btn grey" data-a="closeov">◀ ' + esc(T('back')) + '</button></div></div>';
    },
    moreGames: function () {
      var game = function (icon, name, key) { return '<div class="tip"><div class="ti">' + icon + '</div><div><b>' + esc(name) + ' <small class="soon">' + esc(T('soon')) + '</small></b><span>' + esc(T(key)) + '</span></div></div>'; };
      return '<div class="screen dim"><div class="modal howto" style="min-width:56rem">' +
        '<h2>🎮 ' + esc(T('more_games')) + '</h2>' +
        '<p class="summary">' + esc(T('more_games_intro')) + '</p>' +
        '<div class="tips" style="grid-template-columns:1fr">' +
        // live now: Sky Legend Flight (flight simulator)
        '<div class="tip"><div class="ti">✈️</div><div style="flex:1"><b>Sky Legend Flight <small class="soon" style="background:var(--green);color:#fff">' + esc(T('new_tag')) + '</small></b>' +
        '<span>' + esc(T('game_flight')) + '</span></div>' +
        '<a class="btn green mini" style="align-self:center;font-size:1.6rem;padding:.6rem 1.4rem" href="/flight/"' + (RR.isApp ? '' : ' target="_blank" rel="noopener"') + '>▶ ' + esc(T('play')) + '</a></div>' +
        // live now: SkyControl Academy (ATC game + aviation training)
        '<div class="tip"><div class="ti">🗼</div><div style="flex:1"><b>SkyControl Academy <small class="soon" style="background:var(--green);color:#fff">' + esc(T('new_tag')) + '</small></b>' +
        '<span>' + esc(T('game_atc')) + '</span></div>' +
        '<a class="btn green mini" style="align-self:center;font-size:1.6rem;padding:.6rem 1.4rem" href="https://atc.globalnftlegend.net/"' + (RR.isApp ? '' : ' target="_blank" rel="noopener"') + '>▶ ' + esc(T('play')) + '</a></div>' +
        // early demo: Indian Fire (battle royale shooter, in development)
        '<div class="tip"><div class="ti">🎯</div><div style="flex:1"><b>Indian Fire <small class="soon" style="background:var(--orange);color:#fff">' + esc(T('demo_tag')) + '</small></b>' +
        '<span>' + esc(T('game_battle')) + '</span></div>' +
        '<a class="btn green mini" style="align-self:center;font-size:1.6rem;padding:.6rem 1.4rem" href="/indian-fire/"' + (RR.isApp ? '' : ' target="_blank" rel="noopener"') + '>▶ ' + esc(T('play')) + '</a></div>' +
        game('🪂', 'Sky Ridge Gliders', 'game_gliders') + game('🏎️', 'NLT Kart Clash', 'game_kart') + game('🗡️', 'Legend Quest', 'game_quest') +
        '</div>' +
        '<div class="row"><a class="btn blue" href="/about.html" target="_blank" rel="noopener">ℹ ' + esc(T('about_game')) + '</a>' +
        '<button class="btn green" data-a="closeov">✔ ' + esc(T('back')) + '</button></div></div></div>';
    },
    howto: function () {
      var tip = function (icon, title, text) { return '<div class="tip"><div class="ti">' + icon + '</div><div><b>' + esc(T(title)) + '</b><span>' + esc(T(text)) + '</span></div></div>'; };
      return '<div class="screen dim"><div class="modal howto" style="min-width:60rem">' +
        '<h2>' + esc(T('how_to_play')) + '</h2>' +
        '<div class="tips">' +
        tip('🟩', 'help_gas_t', 'help_gas') + tip('🟥', 'help_brake_t', 'help_brake') +
        tip('🔄', 'help_air_t', 'help_air') + tip('⛽', 'help_fuel_t', 'help_fuel') +
        tip('🪙', 'help_coins_t', 'help_coins') + tip('⚠️', 'help_head_t', 'help_head') +
        '</div>' +
        '<button class="btn green" style="font-size:2.6rem" data-a="gotit">✔ ' + esc(T('got_it')) + '</button></div></div>';
    },
    levelDone: function () {
      var s = G.s;
      return '<div class="screen dim"><div class="modal result" style="min-width:50rem">' +
        '<h2 style="color:var(--gold)">' + esc(T('level_complete', s.level)) + '</h2>' +
        '<div class="dist">🏁 ' + RR.fmt(s.finish) + ' m</div>' +
        '<div class="' + (s.newBestTime ? 'nb' : 'best') + '">⏱ ' + fmtTime(s.t) + (s.newBestTime ? '  ' + esc(T('new_best_time')) : (s.prevBestTime ? '  ·  ' + esc(T('best')) + ' ' + fmtTime(Math.min(s.prevBestTime, s.t)) : '')) + '</div>' +
        '<div class="line"><span>' + esc(T('coins_collected')) + '</span><b>' + RR.fmt(s.coins) + '</b></div>' +
        '<div class="line"><span>' + esc(T('trick_bonus')) + '</span><b>' + RR.fmt(s.bonus) + '</b></div>' +
        '<div class="line"><span>' + esc(T('reward')) + (s.firstClear ? '' : ' (' + esc(T('replay')) + ')') + '</span><b>+' + RR.fmt(s.rewardGiven) + '</b></div>' +
        '<div class="line total"><span>' + esc(T('total')) + '</span><b>' + RR.fmt(s.coins + s.bonus + s.rewardGiven) + '</b></div>' +
        '<div class="row">' + (s.level < LEVELS ? '<button class="btn green" data-a="nextlevel">▶ ' + esc(T('next_level')) + '</button>' : '') +
        '<button class="btn blue" data-a="restart">↻ ' + esc(T('retry')) + '</button>' +
        '<button class="btn grey" data-a="tolevels">' + esc(T('levels')) + '</button></div></div></div>';
    },
    racePause: function () {
      return '<div class="screen dim"><div class="modal" style="min-width:34rem">' +
        '<h2>' + esc(T('paused')) + '</h2><p class="credits">' + esc(T('race_live')) + '</p>' +
        '<button class="btn ' + (Voice.on ? 'green' : 'grey') + '" data-a="mic">' + (Voice.on ? '🎤 ' + esc(T('mic_on')) : '🔇 ' + esc(T('mic_off'))) + '</button>' +
        Object.keys(Net.ghosts).filter(function (k) { return !Net.ghosts[k].bot; }).map(function (k) {
          var gh = Net.ghosts[k];
          return '<div class="srow"><span>' + (gh.mic ? '🎤 ' : '') + esc(gh.name) + '</span><button class="btn ' + (Voice.muted[k] ? 'red' : 'card') + '" data-a="mute" data-id="' + k + '">' +
            (Voice.muted[k] ? '🔇 ' + esc(T('unmute')) : '🔊 ' + esc(T('mute'))) + '</button></div>';
        }).join('') +
        '<button class="btn green" data-a="closeov">▶ ' + esc(T('resume')) + '</button>' +
        '<button class="btn red" data-a="quit">' + esc(T('leave_race')) + '</button></div></div>';
    },
    raceWait: function () {
      return '<div class="screen"><div class="modal" style="min-width:40rem">' +
        (Net.dnfReason ? '<h2 style="color:var(--red)">' + esc(T(Net.dnfReason)) + '</h2>'
          : '<h2 style="color:var(--gold)">🏁 ' + esc(T('finished')) + (Net.myFinishRank ? ' #' + Net.myFinishRank : '') + '</h2>') +
        '<p class="summary">' + esc(T('waiting_others')) + '</p>' +
        '<button class="btn grey" data-a="quit">' + esc(T('quit_menu')) + '</button></div></div>';
    },
    raceResults: function () {
      var rows = (Net.results || []).map(function (r, i) {
        var me = r.id === Net.id, medal = ['🥇', '🥈', '🥉', '4️⃣'][i] || '';
        return '<div class="line' + (me ? ' total' : '') + '"><span>' + medal + ' ' + esc(r.name) + (r.bot ? ' 🤖' : '') + '</span><b>' +
          (r.dnf || !r.time ? 'DNF · ' + RR.fmt(r.dist) + ' m' : fmtTime(r.time)) + '</b></div>';
      }).join('');
      return '<div class="screen dim"><div class="modal result" style="min-width:52rem">' +
        '<h2 style="color:var(--gold)">' + esc(T('race_results')) + '</h2>' + rows +
        '<div class="line"><span>' + esc(T('reward')) + ' (#' + (Net.myRankFinal || '-') + ')</span><b>+' + RR.fmt(Net.rewardGiven || 0) + '</b></div>' +
        '<div class="line"><span>' + esc(T('coins_collected')) + '</span><b>' + RR.fmt(G.s ? G.s.coins + G.s.bonus : 0) + '</b></div>' +
        '<div class="row"><button class="btn green" data-a="raceagain">⚡ ' + esc(T('race_again')) + '</button>' +
        '<button class="btn grey" data-a="quit">' + esc(T('quit_menu')) + '</button></div></div></div>';
    },
    pause: function () {
      return '<div class="screen dim"><div class="modal" style="min-width:34rem">' +
        '<h2>' + esc(T('paused')) + '</h2>' +
        '<button class="btn green" data-a="resume">▶ ' + esc(T('resume')) + '</button>' +
        '<button class="btn blue" data-a="restart">↻ ' + esc(T('restart')) + '</button>' +
        '<button class="btn grey" data-a="settings">⚙ ' + esc(T('settings')) + '</button>' +
        '<button class="btn card" data-a="moregames">🎮 ' + esc(T('more_games')) + '</button>' +
        '<button class="btn red" data-a="quit">' + esc(T('quit_menu')) + '</button></div></div>';
    },
    over: function () {
      var s = G.s, key = { out_of_fuel: 'out_of_fuel', driver_down: 'driver_down', flipped: 'flipped' }[s.reason] || 'run_quit';
      var total = s.coins + s.bonus + s.doubledAmount;
      var tip = s.reason === 'out_of_fuel' ? T('tip_fuel') : (s.reason === 'flipped' || s.reason === 'driver_down' ? T('tip_air') : '');
      var chase = s.mode === 'endless' && !s.newBest && s.bestAfter > s.dist ? Math.ceil(s.bestAfter - s.dist) : 0;
      var canContinue = !s.continued && s.mode !== 'event', b = Meta.Board.data;
      var evLine = s.mode === 'event' ? '<div class="' + (s.eventBest ? 'nb' : 'best') + '">🏆 ' + esc(s.eventBest ? T('event_new_best') : T('your_best') + ' ' + RR.fmt((D().eventBest || {}).dist || 0) + ' m') +
        (b && b.mine ? '  ·  ' + esc(T('weekly_rank', b.mine.rank)) : '') + '</div>' : '';
      return '<div class="screen dim"><div class="modal result" style="min-width:52rem">' +
        '<h2 style="color:' + (s.reason === 'out_of_fuel' ? 'var(--orange)' : 'var(--red)') + '">' + esc(T(key)) + '</h2>' +
        '<div class="dist">' + RR.fmt(s.dist) + ' m</div>' +
        (s.mode === 'event' ? evLine : s.newBest ? '<div class="nb">' + esc(T('new_best')) + '</div>' : '<div class="best">' + esc(T('best_m', RR.fmt(s.bestAfter))) + (chase ? '  ·  🎯 ' + esc(T('to_beat', RR.fmt(chase))) : '') + '</div>') +
        '<div class="line"><span>' + esc(T('coins_collected')) + '</span><b>' + RR.fmt(s.coins) + '</b></div>' +
        '<div class="line"><span>' + esc(T('trick_bonus')) + '</span><b>' + RR.fmt(s.bonus) + '</b></div>' +
        '<div class="line total"><span>' + esc(T('total')) + (s.doubled ? ' (x2)' : '') + '</span><b>' + RR.fmt(total) + '</b></div>' +
        '<div class="row">' +
        (canContinue ? '<button class="btn purple" data-a="continue">⛽ ' + esc(T('continue_fuel')) + '</button>' : '') +
        (!s.doubled && s.coins + s.bonus > 0 ? '<button class="btn orange" data-a="double">⭐ ' + esc(T('double_coins')) + '</button>' : '') +
        '</div>' +
        (canContinue || !s.doubled ? '<div class="credits">' + esc(T('free_reward')) + (canContinue ? ' • ' + esc(T('continue_desc')) : '') + (Web3.cfg && !s.doubled ? ' • ' + esc(T('x2_note')) : '') + '</div>' : '') +
        (tip ? '<div class="tipline">💡 ' + esc(tip) + '</div>' : '') +
        '<div class="row"><button class="btn green" data-a="restart">↻ ' + esc(chase ? T('beat_it') : T('retry')) + '</button>' +
        '<button class="btn blue' + (s.reason === 'out_of_fuel' ? ' pulse' : '') + '" data-a="garagefromrun">⬆ ' + esc(T('upgrade_btn')) + '</button>' +
        '<button class="btn grey" data-a="quit">' + esc(T('quit_menu')) + '</button></div></div></div>';
    },
    settings: function () {
      var st = D().settings;
      var tog = function (k, label) { return '<div class="srow"><span>' + esc(T(label)) + '</span><button class="btn ' + (st[k] ? 'green' : 'grey') + '" data-a="toggle" data-k="' + k + '">' + esc(T(st[k] ? 'on' : 'off')) + '</button></div>'; };
      return '<div class="screen dim"><div class="modal" style="min-width:48rem">' +
        '<h2>' + esc(T('settings')) + '</h2>' +
        tog('sound', 'sound') + tog('music', 'music') + tog('vibration', 'vibration') +
        '<div class="srow"><span>' + esc(T('language')) + '</span><button class="btn blue" data-a="lang">' + esc(RR.Loc.names[RR.Loc.current]) + '</button></div>' +
        '<div class="srow"><span>' + esc(T('time_of_day')) + '</span><button class="btn purple" data-a="timeofday">' + { auto: '🕒 ', day: '☀️ ', night: '🌙 ' }[st.time || 'auto'] + esc(T('time_' + (st.time || 'auto'))) + '</button></div>' +
        '<div class="srow"><span>☁️ ' + esc(T('cloud_save')) + '</span><button class="btn blue" data-a="cloud">' + esc(D().cloudCode ? T('on') : T('off')) + '</button></div>' +
        '<button class="btn blue" data-a="howto" style="font-size:1.6rem">❓ ' + esc(T('how_to_play')) + '</button>' +
        '<button class="btn red" data-a="reset" style="font-size:1.6rem">' + esc(T('reset_progress')) + '</button>' +
        '<div class="credits">' + esc(T('credits')) + '</div>' +
        '<button class="btn green" data-a="closesettings">◀ ' + esc(T('back')) + '</button></div></div>';
    }
  };

  var settingsReturn = null, resetArmed = 0;
  function showOverlay(name) { ov.dataset.name = name; ov.innerHTML = OVERLAYS[name](); }
  function fmtTime(t) { var m = Math.floor(t / 60), s2 = t - m * 60; return m + ':' + (s2 < 10 ? '0' : '') + s2.toFixed(1); }
  function hideOverlay() { ov.dataset.name = ''; ov.innerHTML = ''; }

  // ================================================================== HUD
  var hudEls = null, hudCache = {};
  function showHud() {
    hud.innerHTML =
      '<div class="tl"><div class="fuel"><img alt="" src="' + Art.fuelIcon() + '"><div class="bar"><i id="fuelbar"></i></div></div>' +
      '<div class="lowfuel" id="lowfuel">' + esc(T('low_fuel')) + '</div>' +
      '<div class="hudcoins"><img alt="" src="' + Art.coinIcon() + '"><span id="hudcoins">0</span><small class="unit">' + esc(T('pts_unit')) + '</small></div></div>' +
      '<div class="dist outline"><b id="huddist">0 m</b><span id="hudbest"></span><em id="hudrace"></em></div>' +
      '<div id="countdown" class="countdown outline"></div>' +
      '<div id="coach" class="coach"></div>' +
      '<button id="pause" data-a="pause" aria-label="Pause">❚❚</button>' +
      (G.s && G.s.mode === 'race' ? '<button id="micbtn" class="' + (Voice.on ? 'on' : '') + '" data-a="mic" aria-label="Microphone">' + (Voice.on ? '🎤' : '🔇') + '</button>' : '') +
      '<div class="pedal" id="brake">' + esc(T('brake')) + '</div><div class="pedal" id="gas">' + esc(T('gas')) + '</div>';
    hudEls = { fuel: $('fuelbar'), low: $('lowfuel'), coins: $('hudcoins'), dist: $('huddist'), best: $('hudbest'), race: $('hudrace'), cd: $('countdown'), coach: $('coach') };
    hudCache = { shown: 0 };
    bindPedal($('gas'), input.gasPtr);
    bindPedal($('brake'), input.brakePtr);
  }
  function hideHud() { hud.innerHTML = ''; hudEls = null; }
  // first-run hints, shown while driving
  function coach(dt) {
    var c = G.coach, v = G.veh, msg = '';
    if (!c || !hudEls) return;
    var now = G.s.t;
    if (G.state !== 'playing') msg = '';
    else if (c.step === 0) { msg = T('coach_gas'); if (G.s.dist > 15) c.step = 1; }
    else if (c.step === 1) { if (v.grounded === 0 && v.trick.time > 0.25) { c.step = 2; c.until = now + 5; } }
    else if (c.step === 2) { msg = T('coach_air'); if (now > c.until) c.step = 3; }
    else if (c.step === 3) { if (v.fuel / v.eff.fuel < 0.55) { c.step = 4; c.until = now + 5; } }
    else if (c.step === 4) { msg = T('coach_fuel'); if (now > c.until) c.step = 5; }
    if (c.msg !== msg) { c.msg = msg; hudEls.coach.textContent = msg; hudEls.coach.style.display = msg ? 'block' : 'none'; }
  }
  function bindPedal(el, set) {
    var down = function (e) { e.preventDefault(); RR.Audio.ensure(); set[e.pointerId] = 1; el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (x) { } };
    var up = function (e) { delete set[e.pointerId]; if (!Object.keys(set).length) el.classList.remove('down'); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  function updateHud(dt) {
    if (!hudEls || !G.s || !G.veh) return;
    var v = G.veh, s = G.s, f = RR.clamp01(v.fuel / v.eff.fuel);
    hudEls.fuel.style.width = (f * 100).toFixed(1) + '%';
    hudEls.fuel.style.background = f > 0.5 ? RR.mix('#F5A623', '#4CC264', (f - 0.5) * 2) : RR.mix('#E5484D', '#F5A623', f * 2);
    var low = f < 0.25 && G.state === 'playing';
    hudEls.low.style.visibility = low && (performance.now() % 800) < 500 ? 'visible' : 'hidden';
    if (f < 0.15 && f > 0 && G.state === 'playing') { G.beep -= dt; if (G.beep <= 0) { G.beep = 1; RR.Audio.play('beep', 0.6); } }
    var target = s.coins + s.bonus;
    hudCache.shown = hudCache.shown < target ? Math.min(target, hudCache.shown + Math.max(1, Math.ceil((target - hudCache.shown) * dt * 10))) : target;
    if (hudCache.c !== hudCache.shown) { hudCache.c = hudCache.shown; hudEls.coins.textContent = RR.fmt(hudCache.shown); }
    var d = Math.floor(s.dist);
    if (hudCache.d !== d) { hudCache.d = d; hudEls.dist.textContent = RR.fmt(d) + ' m'; }
    var b = s.mode === 'endless' && s.best > 0 ? Math.floor(Math.max(s.best, s.dist)) : 0;
    if (hudCache.b !== b) { hudCache.b = b; hudEls.best.textContent = b > 0 ? T('best_m', RR.fmt(b)) : ''; }
    var extra = '';
    if (s.mode === 'level') extra = T('level_n', s.level) + ' · 🏁 ' + RR.fmt(Math.max(0, s.finish - d)) + ' m';
    else if (s.mode === 'race') extra = '#' + Net.myRank() + '/' + Net.count() + ' · 🏁 ' + RR.fmt(Math.max(0, s.finish - d)) + ' m';
    if (s.mode === 'event' && !extra) extra = '🏆 ' + T('mod_' + s.event.mod) + (s.ghost ? ' · 👻 ' + RR.fmt(s.ghost.dist) + ' m' : '');
    if (s.mode === 'level' && s.ghost) extra += ' · 👻 ' + fmtTime(s.ghost.t);
    if (hudCache.x !== extra) { hudCache.x = extra; hudEls.race.textContent = extra; }
    coach(dt);
    var cd = Net.countdownText();
    if (hudCache.cd !== cd) { hudCache.cd = cd; hudEls.cd.textContent = cd; hudEls.cd.style.display = cd ? 'block' : 'none'; }
  }

  // ================================================================== input & actions
  function action(a, el) {
    RR.Audio.ensure();
    var id = el.dataset.id;
    if (a !== 'pickstage' && a !== 'pickveh') RR.Audio.play('click', 0.6);
    switch (a) {
      case 'play':
        // very first time: straight into a drive on the first stage with the starter Jeep
        if (!D().totalRuns) { D().selectedStage = 'meadow'; D().selectedVehicle = 'jeep'; save(); startRun({ mode: 'endless' }); }
        else showScreen('stages');
        break;
      case 'daily': showOverlay('daily'); break;
      case 'claimgift':
        var gift = Meta.claimGift();
        if (gift) { addCoins(gift); save(); RR.Audio.play('purchase'); toast('🎁 +' + RR.fmt(gift), '#FFD23F'); }
        showOverlay('daily'); if (current === 'menu') showScreen('menu'); break;
      case 'claimmission':
        var mr = Meta.claimMission(+el.dataset.i);
        if (mr) { addCoins(mr); save(); Web3.earn(mr); RR.Audio.play('purchase'); toast('✅ +' + RR.fmt(mr), '#4CC264'); }
        showOverlay('daily'); if (current === 'menu') showScreen('menu'); break;
      case 'event': if (G.state === 'menu') enterMenuWorld(byId(STG, Meta.event().stageId)); showScreen('event'); Meta.Board.load(function () { if (current === 'event') showScreen('event'); }); break;
      case 'playevent':
        var en = ($('pname') && $('pname').value || '').trim().replace(/[<>]/g, '').slice(0, 14);
        if (en) { D().playerName = en; save(); }
        startRun(Meta.eventOpts(Meta.event())); break;
      case 'cloud': settingsReturn = ov.dataset.name || null; showOverlay('cloud'); break;
      case 'closecloud': if (settingsReturn) { showOverlay(settingsReturn); settingsReturn = null; } else hideOverlay(); break;
      case 'cloudsave':
        Meta.Cloud.busy = true; showOverlay('cloud');
        Meta.Cloud.upload().then(function (j) {
          Meta.Cloud.busy = false;
          toast(j.code ? '☁️ ' + T('cloud_saved') : T('net_error'), j.code ? '#4CC264' : '#E5484D');
          if (ov.dataset.name === 'cloud') showOverlay('cloud');
        }).catch(function () { Meta.Cloud.busy = false; toast(T('net_error'), '#E5484D'); if (ov.dataset.name === 'cloud') showOverlay('cloud'); });
        break;
      case 'cloudload':
        var cc = ($('ccode') && $('ccode').value || '').trim();
        if (cc.replace(/[^A-Za-z0-9]/g, '').length !== 10) { toast(T('enter_code'), '#E5484D'); break; }
        if (performance.now() > resetArmed) { resetArmed = performance.now() + 4000; toast(T('cloud_confirm'), '#F5A623'); break; }
        resetArmed = 0; Meta.Cloud.busy = true; showOverlay('cloud'); $('ccode') && ($('ccode').value = cc);
        Meta.Cloud.download(cc).then(function (j) {
          Meta.Cloud.busy = false;
          if (j.ok) { RR.Loc.init(); toast('☁️ ' + T('cloud_loaded'), '#4CC264'); hideOverlay(); settingsReturn = null; leaveRun('menu'); }
          else { toast(T(j.error === 'no_save' ? 'cloud_not_found' : 'net_error'), '#E5484D'); showOverlay('cloud'); }
        }).catch(function () { Meta.Cloud.busy = false; toast(T('net_error'), '#E5484D'); showOverlay('cloud'); });
        break;
      case 'garage': showScreen('garage'); break;
      case 'driver': showScreen('driver'); break;
      case 'back': case 'go':
        if (current === 'event' && G.state === 'menu') enterMenuWorld(byId(STG, D().selectedStage));
        showScreen(el.dataset.to); break;
      case 'settings': settingsReturn = ov.dataset.name || null; showOverlay('settings'); break;
      case 'closesettings': if (settingsReturn) showOverlay(settingsReturn); else hideOverlay(); refresh(); break;
      case 'pickstage':
        RR.Audio.play('click', 0.6);
        D().selectedStage = id;
        if (stageUnlocked(byId(STG, id))) save();
        if (G.state === 'menu' && G.stage.id !== id) enterMenuWorld(byId(STG, id));
        showScreen('stages'); break;
      case 'buystage':
        var s = byId(STG, id);
        if (spend(s.unlockCost)) { D().unlockedStages.push(id); D().selectedStage = id; save(); RR.Audio.play('purchase'); toast(T('unlocked_toast'), '#FFD23F'); enterMenuWorld(s); }
        else toast(T('not_enough_coins'), '#E5484D');
        showScreen('stages'); break;
      case 'pickveh':
        RR.Audio.play('click', 0.6);
        D().selectedVehicle = id; if (vehUnlocked(byId(VEH, id))) save(); showScreen('garage'); break;
      case 'buyveh':
        var v = byId(VEH, id);
        if (spend(v.unlockCost)) { D().unlockedVehicles.push(id); save(); RR.Audio.play('purchase'); toast(T('unlocked_toast'), '#FFD23F'); }
        else toast(T('not_enough_coins'), '#E5484D');
        showScreen('garage'); break;
      case 'upgrade':
        var veh = byId(VEH, D().selectedVehicle), i = +el.dataset.i, u = RR.Save.upgrades(veh.id), k = UPG[i][0];
        if (u[k] < 10 && spend(upgCost(veh, i, u[k]))) { u[k]++; save(); RR.Audio.play('purchase', 0.8); toast(T('upgraded_toast'), '#4CC264'); }
        else toast(T('not_enough_coins'), '#E5484D');
        showScreen('garage'); break;
      case 'wear': D().selectedOutfit = id; save(); showScreen('driver'); break;
      case 'buyoutfit':
        var o = byId(OUT, id);
        if (spend(o.cost)) { D().unlockedOutfits.push(id); D().selectedOutfit = id; save(); RR.Audio.play('purchase'); toast(T('unlocked_toast'), '#FFD23F'); }
        else toast(T('not_enough_coins'), '#E5484D');
        showScreen('driver'); break;
      case 'drive': startRun({ mode: 'endless' }); break;
      case 'levels': showScreen('levels'); break;
      case 'levelstage': D().selectedStage = id; save(); if (G.stage.id !== id) enterMenuWorld(byId(STG, id)); showScreen('levels'); break;
      case 'playlevel': startRun(levelOpts(byId(STG, D().selectedStage), +el.dataset.n)); break;
      case 'nextlevel': startRun(levelOpts(G.s.stage, G.s.level + 1)); break;
      case 'tolevels': leaveRun('levels'); break;
      case 'skin':
        var sv = byId(VEH, D().selectedVehicle), sk = RR.Save.skin(sv.id), si = +el.dataset.i;
        if (sk.owned.indexOf(si) < 0) {
          if (spend(window.RR_SKINS[si].cost)) { sk.owned.push(si); RR.Audio.play('purchase'); toast(T('unlocked_toast'), '#FFD23F'); }
          else { toast(T('not_enough_coins'), '#E5484D'); break; }
        }
        sk.sel = si; save(); showScreen('garage'); break;
      case 'online': showScreen('online'); break;
      case 'quickrace': case 'createroom': case 'joinroom':
        var nm = ($('pname') && $('pname').value || '').trim().replace(/[<>]/g, '').slice(0, 14);
        if (!nm) { toast(T('enter_name'), '#E5484D'); if ($('pname')) $('pname').focus(); break; }
        D().playerName = nm; save();
        if (a === 'joinroom') {
          var code = ($('pcode') && $('pcode').value || '').trim().toUpperCase();
          if (code.length !== 4) { toast(T('enter_code'), '#E5484D'); break; }
          Net.request('join', { code: code });
        } else Net.request(a === 'quickrace' ? 'quick' : 'create', {});
        break;
      case 'startroom': Net.send({ t: 'start' }); break;
      case 'leaveroom': Net.leave(); showScreen('online'); break;
      case 'raceagain': leaveRun(null); Net.request('quick', {}); break;
      case 'closeov': hideOverlay(); break;
      case 'mic': Voice.toggleMic(); break;
      case 'moregames': showOverlay('moreGames'); break;
      case 'getapp': showOverlay('getApp'); break;
      case 'web3': showScreen('web3'); if (Web3.token) Web3.refresh(); break;
      case 'w3connect': Web3.connect(); break;
      case 'w3disconnect': Web3.disconnect(); break;
      case 'w3claim': Web3.claim(); break;
      case 'w3buy': Web3.buy(id); break;
      case 'howto': settingsReturn = ov.dataset.name || null; showOverlay('howto'); break;
      case 'gotit':
        D().seenHelp = true; save();
        if (settingsReturn) { showOverlay(settingsReturn); settingsReturn = null; }
        else { hideOverlay(); if (G.state === 'paused' && G.veh) G.state = 'playing'; }
        break;
      case 'timeofday':
        var order = ['auto', 'day', 'night'], cur2 = D().settings.time || 'auto';
        D().settings.time = order[(order.indexOf(cur2) + 1) % 3]; save(); skyCache = null;
        showOverlay('settings'); break;
      case 'mute': Voice.toggleMute(id); break;
      case 'pause': pause(); break;
      case 'resume': resume(); break;
      case 'restart': restart(); break;
      case 'quit': leaveRun('menu'); break;
      case 'garagefromrun': leaveRun('garage'); break;
      case 'continue': continueRun(); break;
      case 'double': doubleCoins(); break;
      case 'toggle':
        var key = el.dataset.k; D().settings[key] = !D().settings[key]; save(); RR.Audio.applySettings();
        if (key === 'vibration' && D().settings.vibration) RR.vibrate(40);
        showOverlay('settings'); break;
      case 'lang': RR.Loc.cycle(); document.documentElement.lang = ['en', 'es', 'fr', 'de', 'pt'][RR.Loc.current]; refresh(); if (hudEls) showHud(); break;
      case 'reset':
        if (performance.now() > resetArmed) { resetArmed = performance.now() + 3000; toast(T('reset_confirm'), '#E5484D'); break; }
        RR.Save.reset(); RR.Loc.init(); RR.Audio.applySettings();
        cleanupRun(); G.state = 'menu'; hideHud(); hideOverlay(); enterMenuWorld(STG[0]); showScreen('menu'); break;
    }
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-a]');
    if (el && !el.disabled) action(el.dataset.a, el);
  });
  document.addEventListener('pointerdown', function () { RR.Audio.ensure(); }, { passive: true });

  var GAS = { ArrowRight: 1, KeyD: 1, ArrowUp: 1 }, BRAKE = { ArrowLeft: 1, KeyA: 1, ArrowDown: 1 };
  document.addEventListener('keydown', function (e) {
    RR.Audio.ensure();
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      if (e.key === 'Enter' && e.target.id === 'pcode') action('joinroom', e.target);
      return;
    }
    if (GAS[e.code]) { input.gasKeys = true; e.preventDefault(); }
    if (BRAKE[e.code]) { input.brakeKeys = true; e.preventDefault(); }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (G.state === 'playing') pause();
      else if (G.state === 'paused' && ov.dataset.name === 'pause') resume();
      else if (ov.dataset.name === 'settings') action('closesettings', document.body);
      else if (current && current !== 'menu') showScreen(current === 'garage' ? 'stages' : 'menu');
    }
  });
  document.addEventListener('keyup', function (e) {
    if (GAS[e.code]) input.gasKeys = false;
    if (BRAKE[e.code]) input.brakeKeys = false;
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (G.state === 'playing') pause(); save(); RR.Audio.setSuspended(true); }
    else RR.Audio.setSuspended(false);
  });
  window.addEventListener('blur', function () { input.gasKeys = input.brakeKeys = false; });

  // ================================================================== web3 (wallet sign-in, creator shop, NLT claims)
  var Web3 = {
    cfg: null, me: null, busy: '', pending: 0, flushTimer: null,
    get token() { return D().web3Token || null; },
    provider: function () {
      var e = window.ethereum;
      if (e && e.providers && e.providers.length) e = e.providers.find(function (p) { return p.isMetaMask; }) || e.providers[0];
      return e || null;
    },
    init: function () {
      var self = this;
      fetch('/api/config').then(function (r) { return r.json(); }).then(function (c) {
        self.cfg = c && c.enabled ? c : null;
        if (self.cfg && self.token) self.refresh();
        if (current === 'menu') showScreen('menu');
      }).catch(function () { self.cfg = null; });
    },
    api: function (path, body) {
      return fetch(path, {
        method: body ? 'POST' : 'GET',
        headers: Object.assign({ 'content-type': 'application/json' }, this.token ? { authorization: 'Bearer ' + this.token } : {}),
        body: body ? JSON.stringify(body) : undefined
      }).then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); });
    },
    short: function (a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; },
    ensureChain: function () {
      var eth = this.provider(), id = '0x' + this.cfg.chainId.toString(16), cfg = this.cfg;
      return eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: id }] }).catch(function (e) {
        if (e && (e.code === 4902 || (e.data && e.data.originalError && e.data.originalError.code === 4902))) {
          return eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: id, chainName: cfg.chainName,
            nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [cfg.rpcUrl], blockExplorerUrls: cfg.explorer ? [cfg.explorer] : [] }] });
        }
        if (e && e.code === 4001) throw e;
      });
    },
    connect: function () {
      var self = this, eth = this.provider(), addr;
      if (!eth) { toast(T('w3_no_wallet'), '#E5484D'); return; }
      this.setBusy(T('w3_check_wallet'));
      eth.request({ method: 'eth_requestAccounts' }).then(function (acc) {
        addr = (acc[0] || '').toLowerCase();
        return self.ensureChain();
      }).then(function () { return self.api('/api/nonce?address=' + addr); })
        .then(function (n) { return eth.request({ method: 'personal_sign', params: [n.message, addr] }); })
        .then(function (sig) { return self.api('/api/login', { address: addr, signature: sig }); })
        .then(function (r) {
          if (!r.token) throw new Error(r.error || 'login');
          D().web3Token = r.token; save();
          self.me = r.me; self.applyPurchases();
          self.setBusy(''); toast(T('w3_connected'), '#4CC264'); self.refresh();
        }).catch(function (e) { self.setBusy(''); toast(e && e.code === 4001 ? T('w3_cancelled') : T('w3_failed'), '#E5484D'); });
    },
    disconnect: function () { D().web3Token = null; save(); this.me = null; showScreen('web3'); },
    refresh: function () {
      var self = this;
      return this.api('/api/me').then(function (m) {
        if (m._status === 401) { D().web3Token = null; save(); self.me = null; }
        else { self.me = m; self.applyPurchases(); }
        if (current === 'web3') showScreen('web3');
      }).catch(function () { });
    },
    applyPurchases: function () {
      if (!this.me) return;
      var d = D(), changed = false;
      var add = function (list, id) { if (list.indexOf(id) < 0) { list.push(id); changed = true; } };
      (this.me.purchases || []).forEach(function (pid) {
        var k = pid.split(':'), ref = k[1];
        if (k[0] === 'veh') add(d.unlockedVehicles, ref);
        else if (k[0] === 'char' || k[0] === 'outfit') add(d.unlockedOutfits, ref);
        else if (k[0] === 'stage') add(d.unlockedStages, ref);
        else if (k[0] === 'skins') { var sk = RR.Save.skin(ref); [1, 2, 3].forEach(function (i) { add(sk.owned, i); }); }
      });
      if (changed) save();
    },
    // NLT Points earned while signed in are reported in batches (the server caps them per day)
    earn: function (points) {
      if (!this.cfg || !this.token || !(points > 0)) return;
      this.pending += points;
      var self = this;
      if (!this.flushTimer) this.flushTimer = setTimeout(function () { self.flushTimer = null; self.flush(); }, 1500);
    },
    flush: function () {
      var self = this, pts = this.pending;
      if (!pts) return;
      this.pending = 0;
      this.api('/api/earn', { points: pts, source: 'game' }).then(function (r) {
        if (r._status === 429) { self.pending += pts; self.flushTimer = setTimeout(function () { self.flushTimer = null; self.flush(); }, 16000); }
        else if (r.me) { self.me = Object.assign(self.me || {}, r.me); }
      }).catch(function () { self.pending += pts; });
    },
    buy: function (itemId) {
      var self = this, eth = this.provider(), item = (this.cfg.shop || []).find(function (i) { return i.id === itemId; });
      if (!item || !this.me) return;
      if (!eth) { toast(T('w3_no_wallet'), '#E5484D'); return; }
      this.setBusy(T('w3_confirm_pay', item.priceEth));
      this.ensureChain().then(function () {
        return eth.request({ method: 'eth_sendTransaction', params: [{ from: self.me.address, to: self.cfg.creator, value: '0x' + BigInt(item.priceWei).toString(16) }] });
      }).then(function (hash) {
        self.setBusy(T('w3_waiting_tx'));
        var tries = 0;
        var poll = function () {
          self.api('/api/purchase', { itemId: itemId, txHash: hash }).then(function (r) {
            if (r.ok) { self.me = r.me; self.applyPurchases(); self.setBusy(''); RR.Audio.play('purchase'); toast(T('w3_bought', shopName(item)), '#FFD23F'); self.refresh(); }
            else if (r.pending && tries++ < 60) setTimeout(poll, 4000);
            else { self.setBusy(''); toast(T('w3_pay_failed') + (r.error ? ' (' + r.error + ')' : ''), '#E5484D'); }
          }).catch(function () { if (tries++ < 60) setTimeout(poll, 4000); else self.setBusy(''); });
        };
        poll();
      }).catch(function (e) { self.setBusy(''); toast(e && e.code === 4001 ? T('w3_cancelled') : T('w3_pay_failed'), '#E5484D'); });
    },
    claim: function () {
      var self = this;
      this.flush();
      this.setBusy(T('w3_claiming'));
      setTimeout(function () {
        self.api('/api/claim', {}).then(function (r) {
          self.setBusy('');
          if (r.hash) { self.me = r.me; self.lastClaim = r; RR.Audio.play('purchase'); toast(T('w3_claimed', r.tokens, self.cfg.nlt.symbol), '#FFD23F'); self.refresh(); }
          else toast(RR.Loc.or('w3_err_' + r.error, T('w3_failed')), '#E5484D');
          showScreen('web3');
        }).catch(function () { self.setBusy(''); toast(T('w3_failed'), '#E5484D'); });
      }, 400);
    },
    setBusy: function (txt) { this.busy = txt; if (current === 'web3') showScreen('web3'); }
  };
  RR.Web3 = Web3;

  // ================================================================== voice chat (WebRTC, peer-to-peer between human racers)
  var Voice = {
    stream: null, on: false, peers: {}, muted: {},
    ice: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
    supported: function () { return !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); },
    toggleMic: function () {
      var self = this;
      if (!this.supported()) { toast(T('mic_unsupported'), '#E5484D'); return; }
      if (this.on) {
        this.on = false;
        if (this.stream) { this.stream.getTracks().forEach(function (t) { t.stop(); }); this.stream = null; }
        this.applyTrack(); Net.send({ t: 'mic', on: false }); this.refreshUi();
        return;
      }
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (st) {
        self.stream = st; self.on = true;
        self.applyTrack(); Net.send({ t: 'mic', on: true }); self.refreshUi();
        toast(T('mic_on'), '#4CC264');
      }).catch(function () { toast(T('mic_denied'), '#E5484D'); });
    },
    applyTrack: function () {
      var tr = this.stream ? this.stream.getAudioTracks()[0] : null;
      for (var k in this.peers) if (this.peers[k].sender) this.peers[k].sender.replaceTrack(tr).catch(function () { });
    },
    // keep one connection per other human in the room
    sync: function (players) {
      var ids = {}, k;
      players.forEach(function (p) { if (!p.bot && p.id !== Net.id) ids[p.id] = 1; });
      for (k in this.peers) if (!ids[k]) this.close(k);
      if (!window.RTCPeerConnection) return;
      for (k in ids) if (!this.peers[k] && num(Net.id) < num(k)) this.create(k, true);
    },
    create: function (id, initiator) {
      var self = this, pc = new RTCPeerConnection({ iceServers: this.ice }), peer = { pc: pc, audio: null, sender: null, pending: [] };
      this.peers[id] = peer;
      if (initiator) {
        peer.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
        if (this.stream) peer.sender.replaceTrack(this.stream.getAudioTracks()[0]);
      }
      pc.onicecandidate = function (e) { if (e.candidate) Net.send({ t: 'rtc', to: id, data: { c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate } }); };
      pc.ontrack = function (e) {
        if (!peer.audio) { peer.audio = new Audio(); peer.audio.autoplay = true; peer.audio.setAttribute('playsinline', ''); }
        peer.audio.srcObject = e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track]);
        peer.audio.muted = !!self.muted[id];
        var pr = peer.audio.play(); if (pr && pr.catch) pr.catch(function () { });
      };
      if (initiator) {
        pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
          .then(function () { Net.send({ t: 'rtc', to: id, data: { sdp: pc.localDescription } }); }).catch(function () { });
      }
      return peer;
    },
    onSignal: function (from, data) {
      if (!window.RTCPeerConnection) return;
      var self = this, peer = this.peers[from] || this.create(from, false), pc = peer.pc;
      if (data.sdp) {
        pc.setRemoteDescription(data.sdp).then(function () {
          if (data.sdp.type !== 'offer') return;
          var tr = pc.getTransceivers()[0];
          if (tr) { tr.direction = 'sendrecv'; peer.sender = tr.sender; if (self.stream) tr.sender.replaceTrack(self.stream.getAudioTracks()[0]); }
          return pc.createAnswer().then(function (a) { return pc.setLocalDescription(a); })
            .then(function () { Net.send({ t: 'rtc', to: from, data: { sdp: pc.localDescription } }); });
        }).then(function () {
          peer.pending.forEach(function (c) { pc.addIceCandidate(c).catch(function () { }); }); peer.pending = [];
        }).catch(function () { });
      } else if (data.c) {
        if (pc.remoteDescription) pc.addIceCandidate(data.c).catch(function () { }); else peer.pending.push(data.c);
      }
    },
    toggleMute: function (id) {
      this.muted[id] = !this.muted[id];
      var peer = this.peers[id];
      if (peer && peer.audio) peer.audio.muted = this.muted[id];
      toast(T(this.muted[id] ? 'muted' : 'unmuted'), '#FFFFFF');
      this.refreshUi();
    },
    close: function (id) {
      var peer = this.peers[id];
      if (!peer) return;
      try { peer.pc.close(); } catch (e) { }
      if (peer.audio) { peer.audio.srcObject = null; }
      delete this.peers[id];
    },
    closeAll: function (stopMic) {
      for (var k in this.peers) this.close(k);
      if (stopMic && this.on) { this.on = false; if (this.stream) this.stream.getTracks().forEach(function (t) { t.stop(); }); this.stream = null; }
    },
    connected: function (id) { var p = this.peers[id]; return !!(p && p.pc && (p.pc.connectionState === 'connected' || p.pc.iceConnectionState === 'connected' || p.pc.iceConnectionState === 'completed')); },
    refreshUi: function () {
      if (current === 'lobby') showScreen('lobby');
      if (ov.dataset.name === 'racePause') showOverlay('racePause');
      var b = $('micbtn'); if (b) { b.textContent = this.on ? '🎤' : '🔇'; b.classList.toggle('on', this.on); }
    }
  };
  function num(id) { return parseInt(String(id).replace(/\D/g, ''), 10) || 0; }
  RR.Voice = Voice;

  // ================================================================== online racing (client)
  var RANK_REWARD = [300, 200, 120, 80], DNF_REWARD = 40;
  var Net = {
    ws: null, id: null, room: null, status: '', race: null, ghosts: {}, results: null, queue: [],
    goAt: 0, goShown: 0, myFinishRank: 0, myRankFinal: 0, rewardGiven: 0, dnfReason: null, sendTimer: null,

    url: function () { return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'; },
    setStatus: function (txt) { this.status = txt; var el = $('netstatus'); if (el) el.textContent = txt; },
    connect: function () {
      var self = this;
      if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
      this.setStatus(T('connecting'));
      var ws;
      try { ws = new WebSocket(this.url()); } catch (e) { this.setStatus(T('net_error')); return; }
      this.ws = ws;
      ws.onopen = function () {
        self.setStatus('');
        var q = self.queue; self.queue = [];
        q.forEach(function (m) { self.send(m); });
      };
      ws.onmessage = function (ev) { var m; try { m = JSON.parse(ev.data); } catch (e) { return; } self.onMessage(m); };
      ws.onerror = function () { self.setStatus(T('net_error')); };
      ws.onclose = function () {
        if (self.ws !== ws) return;
        self.ws = null;
        if (self.race && !self.results) { toast(T('net_lost'), '#E5484D'); self.results = self.localResults(); self.showResults(); }
        else if (self.room) { self.room = null; if (current === 'lobby') showScreen('online'); }
        self.setStatus(T('net_error'));
      };
    },
    send: function (m) {
      if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
      else { this.queue.push(m); this.connect(); }
    },
    request: function (type, extra) {
      var v = byId(VEH, D().selectedVehicle); if (!vehUnlocked(v)) v = VEH[0];
      var st = byId(STG, D().selectedStage); if (!stageUnlocked(st)) st = STG[0];
      var m = { t: type, name: D().playerName || 'Pip', vehicle: v.id, skin: RR.Save.skin(v.id).sel, outfit: D().selectedOutfit, stage: st.id, auth: Web3.token || undefined };
      for (var k in extra) m[k] = extra[k];
      this.send(m);
    },
    leave: function () {
      this.send({ t: 'leave' });
      this.room = null; this.race = null; this.ghosts = {}; this.goAt = 0;
      Voice.closeAll(true);
      if (this.sendTimer) { clearInterval(this.sendTimer); this.sendTimer = null; }
    },

    onMessage: function (m) {
      var self = this;
      switch (m.t) {
        case 'welcome': this.id = m.id; break;
        case 'error': toast(RR.Loc.or('net.' + m.code, m.code), '#E5484D'); this.setStatus(RR.Loc.or('net.' + m.code, m.code)); break;
        case 'rtc': Voice.onSignal(m.from, m.data); break;
        case 'mic': for (var gk in this.ghosts) if (gk === m.id) this.ghosts[gk].mic = m.on; if (ov.dataset.name === 'racePause') showOverlay('racePause'); break;
        case 'lobby':
          this.room = m.room;
          Voice.sync(m.room.players);
          if (G.state === 'menu' && !ov.dataset.name) showScreen('lobby');
          break;
        case 'start': this.startRace(m); break;
        case 's':
          m.p.forEach(function (p) {
            var gh = self.ghosts[p.id];
            if (!gh) return;
            gh.tx = p.x; gh.ty = p.y; gh.ta = p.a; gh.d = p.d;
            if (!gh.seen) { gh.x = p.x; gh.y = p.y; gh.a = p.a; gh.seen = true; }
          });
          break;
        case 'rank':
          if (m.id === this.id) { this.myFinishRank = m.rank; if (ov.dataset.name === 'raceWait') showOverlay('raceWait'); }
          else if (this.ghosts[m.id]) { this.ghosts[m.id].finished = m.rank; toast(T('player_finished', this.ghosts[m.id].name, m.rank), '#FFFFFF'); }
          break;
        case 'results': this.results = m.list; this.showResults(); break;
      }
    },

    startRace: function (m) {
      var self = this;
      Voice.sync(m.players);
      this.race = m; this.results = null; this.myFinishRank = 0; this.myRankFinal = 0; this.rewardGiven = 0; this.dnfReason = null;
      this.ghosts = {};
      m.players.forEach(function (p) {
        if (p.id === self.id) return;
        var base = byId(VEH, p.vehicle);
        self.ghosts[p.id] = { id: p.id, mic: p.mic, name: p.name, bot: p.bot, vdef: RR.skinned(base, p.skin || 0), outfit: byId(OUT, p.outfit),
                              x: 0, y: 0, a: 0, tx: 0, ty: 0, ta: 0, d: 0, finished: 0, seen: false };
      });
      hideOverlay();
      startRun({ mode: 'race', stage: byId(STG, m.stage), seed: m.seed, finish: m.distance });
      G.veh.input = false; G.veh.draining = false;
      this.goAt = performance.now() + m.startIn;
      if (this.sendTimer) clearInterval(this.sendTimer);
      this.sendTimer = setInterval(function () { self.sendState(); }, 100);
    },
    tick: function () {
      if (this.goAt && performance.now() >= this.goAt && G.veh) {
        this.goAt = 0; this.goShown = performance.now() + 800;
        G.veh.input = true; G.veh.draining = true;
        RR.Audio.play('bonus');
      }
    },
    countdownText: function () {
      if (!this.race) return '';
      if (this.goAt) return String(Math.max(1, Math.ceil((this.goAt - performance.now()) / 1000)));
      return performance.now() < this.goShown ? T('go') : '';
    },
    sendState: function () {
      if (!this.race || !G.veh || !G.s) return;
      var p = G.veh.body.getPosition();
      this.send({ t: 's', x: +p.x.toFixed(2), y: +p.y.toFixed(2), a: +G.veh.body.getAngle().toFixed(3), d: Math.floor(G.s.dist) });
    },
    finished: function (time) {
      this.send({ t: 'finish', time: +time.toFixed(2) });
      G.state = 'over'; G.veh.input = false; G.veh.draining = false;
      input.gasPtr = {}; input.brakePtr = {};
      finalize();
      RR.Audio.stopEngine();
      setTimeout(function () { if (!Net.results) showOverlay('raceWait'); }, 900);
    },
    dnf: function (reason) {
      this.dnfReason = reason;
      this.send({ t: 'dnf', d: Math.floor(G.s.dist) });
      G.state = 'over'; G.veh.input = false; G.veh.draining = false;
      finalize();
      RR.Audio.stopEngine();
      showOverlay('raceWait');
    },
    localResults: function () {
      var list = [{ id: this.id, name: this.myName(), dist: G.s ? Math.floor(G.s.dist) : 0, time: G.s && G.s.finished ? G.s.t : 0, dnf: !(G.s && G.s.finished) }];
      for (var k in this.ghosts) list.push({ id: k, name: this.ghosts[k].name, bot: this.ghosts[k].bot, dist: Math.floor(this.ghosts[k].d), time: 0, dnf: true });
      return list.sort(function (a, b) { return b.dist - a.dist; });
    },
    showResults: function () {
      if (this.sendTimer) { clearInterval(this.sendTimer); this.sendTimer = null; }
      var me = -1, list = this.results || [];
      for (var i = 0; i < list.length; i++) if (list[i].id === this.id) me = i;
      var finished = me >= 0 && !list[me].dnf && list[me].time;
      this.myRankFinal = me >= 0 ? me + 1 : 0;
      this.rewardGiven = finished ? (RANK_REWARD[me] || DNF_REWARD) : DNF_REWARD;
      addCoins(this.rewardGiven);
      if (finished) mission('race', 1);
      save();
      if (finished && me === 0) RR.Audio.play('purchase');
      this.room = null;
      Voice.closeAll(true);
      clearToasts();
      showOverlay('raceResults');
      if (finished && me === 0) setTimeout(function () { toast('🏆 ' + T('you_win'), '#FFD23F'); }, 50);
    },

    myName: function () { return D().playerName || 'Pip'; },
    count: function () { return 1 + Object.keys(this.ghosts).length; },
    myRank: function () {
      if (this.myFinishRank) return this.myFinishRank;
      var d = G.s ? G.s.dist : 0, r = 1;
      for (var k in this.ghosts) { var gh = this.ghosts[k]; if (gh.finished || gh.d > d) r++; }
      return r;
    },
    drawGhosts: function (gc, x0, x1) {
      for (var k in this.ghosts) {
        var gh = this.ghosts[k];
        if (!gh.seen) continue;
        gh.x += (gh.tx - gh.x) * 0.2; gh.y += (gh.ty - gh.y) * 0.2;
        var da = gh.ta - gh.a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        gh.a += da * 0.2;
        if (gh.x < x0 - 4 || gh.x > x1 + 4) continue;
        var v = gh.vdef;
        drawCar(gc, v, gh.outfit, gh.x, gh.y, gh.a, 0.6);
        nameTag((gh.bot ? '🤖 ' : '') + gh.name + (gh.finished ? ' 🏁' + gh.finished : ''), gh.x, gh.y + 2.1, gh.bot ? '#C9D3E0' : '#FFFFFF');
      }
    }
  };
  RR.Net = Net;

  // ================================================================== boot
  resize();
  document.documentElement.lang = ['en', 'es', 'fr', 'de', 'pt'][RR.Loc.current];
  $('splash-sub').textContent = T('tagline');
  $('rotate-text').textContent = T('rotate');
  enterMenuWorld(G.stage);
  Web3.init();
  Meta.ice(function (list) { Voice.ice = list; });
  requestAnimationFrame(function (ts) { last = ts; requestAnimationFrame(frame); });
  setTimeout(function () {
    var sp = $('splash'); sp.style.opacity = '0'; sp.style.pointerEvents = 'none';   // never block taps while fading
    setTimeout(function () { sp.parentNode.removeChild(sp); }, 450);
    showScreen('menu');
    if (D().totalRuns > 0 && Meta.giftReady()) showOverlay('daily');
  }, 1800);

  // Android app Back button: returns true when the game handled it, false on the main menu (app goes to background)
  window.RidgeRushBack = function () {
    var o = ov.dataset.name;
    if (G.state === 'playing' && G.s) { pause(); return true; }
    if (o) {
      if (o === 'pause') resume();
      else if (o === 'settings') action('closesettings', document.body);
      else if (o === 'cloud') action('closecloud', document.body);
      else if (o === 'over' || o === 'levelDone' || o === 'raceResults' || o === 'raceWait') leaveRun('menu');
      else hideOverlay();
      return true;
    }
    if (current === 'lobby') { Net.leave(); showScreen('online'); return true; }
    if (current && current !== 'menu') { showScreen(current === 'garage' ? 'stages' : 'menu'); return true; }
    return false;
  };
  RR.isApp = /RidgeRushApp\//.test(navigator.userAgent);

  // test hook (used by automated checks; harmless in production)
  window.RidgeRush = { G: G, input: input, startRun: startRun, action: action, endRun: endRun, Net: Net, Voice: Voice, Web3: Web3, levelOpts: levelOpts };
})();
