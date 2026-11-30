// Ridge Rush (web): game flow, rendering and UI.
(function () {
  'use strict';
  var RR = window.RR, T = RR.T, Art = RR.Art, W = RR.World, pl = window.planck;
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
    G.cam.attract = true; G.cam.x = 0; G.cam.y = G.terrain.height(0) + 3; G.cam.size = 7.5;
    G.pickups = []; G.signs = []; G.flag = null; G.parts.list.length = 0;
    RR.Audio.playMusic(stage);
  }

  // ================================================================== run
  function startRun() {
    var stage = byId(STG, D().selectedStage); if (!stageUnlocked(stage)) stage = STG[0];
    var vdef = byId(VEH, D().selectedVehicle); if (!vehUnlocked(vdef)) vdef = VEH[0];
    var outfit = byId(OUT, D().selectedOutfit);
    cleanupRun();
    G.stage = stage; G.timeScale = 1; G.acc = 0; G.flipTimer = 0;
    G.world = new pl.World({ gravity: pl.Vec2(0, -9.81 * stage.gravity) });
    G.terrain = new W.Terrain(G.world);
    var seed = (Math.random() * 2147483647) | 0;
    G.terrain.begin(stage, seed);
    G.s = {
      stage: stage, vdef: vdef, seed: seed, startX: 0, dist: 0, best: RR.Save.best(stage.id), bestAfter: 0,
      coins: 0, bonus: 0, committed: 0, distCommitted: 0, continued: false, doubled: false, doubledAmount: 0,
      newBest: false, passedBest: false, flips: 0, nextMilestone: 1, reason: null,
      rng: RR.rng(seed ^ 0x5f3759df), nextCoin: 24, nextFuel: Math.max(90, stage.fuel[0] * 0.75), lastFuel: -1000, nextSign: 1
    };
    G.pickups = []; G.signs = []; G.parts.list.length = 0;
    G.flag = G.s.best > 20 ? { x: G.s.best, y: 0 } : null;
    G.terrain.onChunk = onChunk;
    G.terrain.update(0);
    if (G.flag) G.flag.y = G.terrain.height(G.flag.x) - 0.1;
    var low = Math.min.apply(null, vdef.wheels.map(function (w) { return w.y - w.r; }));
    var sy = G.terrain.height(0) - low + 0.25;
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

  function fuelSpacing(x) { var f = G.s.stage.fuel; return Math.min(f[2], f[0] + f[1] * x / 1000); }
  function onChunk(from, to) {
    var s = G.s;
    if (!s || to <= 0) return;
    while (s.nextFuel < to) {
      s.lastFuel = s.nextFuel;
      G.pickups.push({ kind: 'fuel', x: s.nextFuel, y: G.terrain.height(s.nextFuel) + 0.95, ph: s.rng() * 6 });
      s.nextFuel += fuelSpacing(s.nextFuel) * RR.lerp(0.9, 1.1, s.rng());
    }
    while (s.nextCoin < to) {
      var x = s.nextCoin;
      if (!(x + 9 > s.lastFuel && x < s.lastFuel + 3)) {
        var count = 5 + Math.floor(s.rng() * 5), km = x / 1000, roll = s.rng(), tier = 0;
        if (roll < RR.clamp01(0.04 + km * 0.08)) tier = 2; else if (roll < RR.clamp01(0.2 + km * 0.15)) tier = 1;
        var arc = s.rng() < 0.3, value = [5, 25, 100][tier];
        for (var i = 0; i < count; i++) {
          var cx = x + i * 0.9, lift = 1 + (arc ? Math.sin(i / (count - 1) * Math.PI) * 1.4 : 0);
          G.pickups.push({ kind: 'coin', tier: tier, value: value, x: cx, y: G.terrain.height(cx) + lift, ph: i * 0.25 });
        }
      }
      s.nextCoin += s.stage.coinSpacing * RR.lerp(0.7, 1.4, s.rng());
    }
    while (s.nextSign * 100 < to) {
      var sx = s.nextSign * 100;
      G.signs.push({ x: sx, y: G.terrain.height(sx) - 0.1, label: (s.nextSign * 100) + ' m' });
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
    G.s.bonus += t.coins;
    var label;
    if (t.type === 'air_time') label = T('air_time', t.n);
    else if (t.type === 'close_call') label = T('close_call');
    else { label = T(t.type) + (t.n > 1 ? ' x' + t.n : ''); G.s.flips += t.n; }
    toast(label + '  +' + t.coins, t.type === 'close_call' ? '#F5A623' : '#FFD23F');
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
      G.crashTimer = setTimeout(function () { G.crashTimer = null; endRun('driver_down'); }, 300);
    }, 900);
  }

  function checkEnd(dt) {
    var v = G.veh;
    if (v.fuel <= 0) {
      var stopped = v.speed() < 0.4 && v.grounded > 0;
      if ((stopped && v.timeEmpty > 1.2) || v.timeEmpty > 8) { endRun('out_of_fuel'); return; }
    }
    if (v.tilt() > 110 && v.speed() < 1.2) { G.flipTimer += dt; if (G.flipTimer > 2.5) endRun('flipped'); }
    else G.flipTimer = 0;
  }

  function finalize() {
    var s = G.s;
    if (!s) return;
    var pending = s.coins + s.bonus - s.committed;
    if (pending > 0) addCoins(pending);
    s.committed = s.coins + s.bonus;
    if (RR.Save.submit(s.stage.id, Math.floor(s.dist))) s.newBest = true;
    s.bestAfter = Math.max(s.best, s.dist);
    D().totalDistance += Math.max(0, s.dist - s.distCommitted); s.distCommitted = s.dist;
    D().totalFlips += s.flips; s.flips = 0;
    save();
  }

  function endRun(reason) {
    if (!G.s || G.state === 'over') return;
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
    addCoins(s.doubledAmount); save();
    RR.Audio.play('purchase');
    toast(T('doubled'), '#FFD23F');
    showOverlay('over');
  }

  function pause() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    input.gasPtr = {}; input.brakePtr = {};
    RR.Audio.updateEngine(0, 0, false);
    showOverlay('pause');
  }
  function resume() { if (G.state !== 'paused') return; G.state = 'playing'; hideOverlay(); }
  function restart() { if (G.state === 'playing' || G.state === 'paused' || G.state === 'crashing') finalize(); startRun(); }
  function leaveRun(screen) {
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
      if (G.state === 'playing') { milestones(); checkEnd(dt); }
      RR.Audio.updateEngine(G.veh.rpm, G.veh.throttle, G.state !== 'over' && G.veh.fuel > 0 && !G.veh.crashed);
    } else if (G.state === 'menu') {
      G.terrain.update(G.cam.x);
    }
    G.parts.update(dt * G.timeScale, G.stage.gravity);
    updateCamera(dt);
    render(ts / 1000);
    updateHud(dt);
    requestAnimationFrame(frame);
  }

  function milestones() {
    var s = G.s;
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
      var h = (G.terrain.height(c.x - 6) + G.terrain.height(c.x) + G.terrain.height(c.x + 6)) / 3;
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
    if (!skyCache || skyCache.id !== st.id) {
      var grd = g.createLinearGradient(0, 0, 0, CH); grd.addColorStop(0, st.sky[0]); grd.addColorStop(1, st.sky[1]);
      skyCache = { id: st.id, grd: grd };
      var r = RR.rng(7); stars = []; for (var i = 0; i < 90; i++) stars.push([r(), r() * 0.7, 0.4 + r() * 0.6]);
    }
    g.fillStyle = skyCache.grd; g.fillRect(0, 0, CW, CH);
    if (st.stars) { for (var s = 0; s < stars.length; s++) { g.globalAlpha = stars[s][2]; g.fillStyle = '#FFF'; g.fillRect(stars[s][0] * CW, stars[s][1] * CH, 2 * dpr, 2 * dpr); } g.globalAlpha = 1; }
    drawSkyBody(st, CW * 0.82, CH * 0.2, CH * 0.075);
    drawHills(st.hills[0], 0.1, 0.58, 0.12, 1.3, 0.6, c);
    drawHills(st.hills[1], 0.25, 0.7, 0.1, 2.2, 1.0, c);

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
    // vehicle
    if (G.veh) drawVehicle(G.veh);
    G.parts.draw(g);
  }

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
  function coinBadge() { return '<div class="coins"><img alt="" src="' + Art.coinIcon() + '"><span class="coinval">' + RR.fmt(D().coins) + '</span><small class="unit">NLT</small></div>'; }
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
    current = name;
    if (!name) { ui.innerHTML = ''; return; }
    ui.innerHTML = SCREENS[name]();
  }
  function refresh() { if (current) showScreen(current); if (ov.dataset.name) showOverlay(ov.dataset.name); }

  var SCREENS = {
    menu: function () {
      var st = byId(STG, D().selectedStage), v = byId(VEH, D().selectedVehicle), best = RR.Save.best(st.id);
      return '<div class="screen">' +
        '<div class="topbar"><span></span>' + coinBadge() + '</div>' +
        '<div class="center">' +
        '<h1 class="title">RIDGE RUSH</h1><p class="tag outline">' + esc(T('tagline')) + '</p>' +
        '<button class="btn big green" data-a="play">▶ ' + esc(T('play')) + '</button>' +
        '<p class="summary outline">' + esc(stageName(st)) + '  •  ' + esc(v.name) + (best > 0 ? '  •  ' + esc(T('best_m', RR.fmt(best))) : '') + '</p>' +
        '</div>' +
        '<div class="row">' +
        '<button class="btn blue" data-a="garage">🚙 ' + esc(T('choose_vehicle')) + '</button>' +
        '<button class="btn purple" data-a="driver">⭐ ' + esc(T('driver')) + '</button>' +
        '<button class="btn grey" data-a="settings">⚙ ' + esc(T('settings')) + '</button>' +
        '</div></div>';
    },
    stages: function () {
      var sel = D().selectedStage, h = '';
      STG.forEach(function (s) {
        var un = stageUnlocked(s), best = RR.Save.best(s.id);
        h += '<div class="scard' + (s.id === sel ? ' sel' : '') + (un ? '' : ' locked') + '" data-a="pickstage" data-id="' + s.id + '">' +
          '<img alt="" src="' + Art.stagePreview(s) + '">' + (un ? '' : '<div class="lock">🔒</div>') +
          '<div class="nm">' + esc(stageName(s)) + '</div>' +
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
        '<div class="panel"><div class="preview"><img alt="" src="' + Art.vehiclePreview(sel, outfit, 90, !un) + '"></div>' +
        '<div class="vname">' + esc(sel.name) + '</div><div class="vdesc">' + esc(RR.Loc.or('veh.' + sel.id + '.desc', '')) + '</div>' + statsH + '</div>' +
        '<div class="panel">' + right + '<div style="flex:1"></div><button class="btn green" style="font-size:2.6rem" data-a="drive"' + (un && stageUnlocked(stage) ? '' : ' disabled') + '>▶ ' + esc(T('drive')) + '</button></div>' +
        '</div></div>';
    },
    driver: function () {
      var cur = byId(OUT, D().selectedOutfit), cards = '';
      OUT.forEach(function (o) {
        var un = outfitUnlocked(o), wearing = o.id === cur.id;
        cards += '<div class="ocard' + (wearing ? ' sel' : '') + (un ? '' : ' locked') + '"><img alt="" src="' + Art.headPreview(o, 220) + '"><div class="nm">' + esc(T('outfit.' + o.id)) + '</div>' +
          (wearing ? '<button class="btn grey" disabled>✔ ' + esc(T('equipped')) + '</button>'
            : un ? '<button class="btn blue" data-a="wear" data-id="' + o.id + '">' + esc(T('equip')) + '</button>'
              : '<button class="btn orange" data-a="buyoutfit" data-id="' + o.id + '"' + (D().coins >= o.cost ? '' : ' disabled') + '>🔒 ' + RR.fmt(o.cost) + '</button>') + '</div>';
      });
      return '<div class="screen dim">' +
        '<div class="topbar"><button class="btn grey" data-a="back" data-to="menu">◀ ' + esc(T('back')) + '</button>' + coinBadge() + '</div>' +
        '<h2 class="header outline">' + esc(T('driver_title')) + '</h2>' +
        '<div class="driver"><div class="panel"><div class="bighead"><img alt="" src="' + Art.headPreview(cur, 360) + '"></div>' +
        '<div class="vname" style="color:var(--gold)">Pip — ' + esc(T('outfit.' + cur.id)) + '</div><div class="vdesc">' + esc(T('driver_bio')) + '</div></div>' +
        '<div class="ogrid">' + cards + '</div></div></div>';
    }
  };

  var OVERLAYS = {
    pause: function () {
      return '<div class="screen dim"><div class="modal" style="min-width:34rem">' +
        '<h2>' + esc(T('paused')) + '</h2>' +
        '<button class="btn green" data-a="resume">▶ ' + esc(T('resume')) + '</button>' +
        '<button class="btn blue" data-a="restart">↻ ' + esc(T('restart')) + '</button>' +
        '<button class="btn grey" data-a="settings">⚙ ' + esc(T('settings')) + '</button>' +
        '<button class="btn red" data-a="quit">' + esc(T('quit_menu')) + '</button></div></div>';
    },
    over: function () {
      var s = G.s, key = { out_of_fuel: 'out_of_fuel', driver_down: 'driver_down', flipped: 'flipped' }[s.reason] || 'run_quit';
      var total = s.coins + s.bonus + s.doubledAmount;
      return '<div class="screen dim"><div class="modal result" style="min-width:52rem">' +
        '<h2 style="color:' + (s.reason === 'out_of_fuel' ? 'var(--orange)' : 'var(--red)') + '">' + esc(T(key)) + '</h2>' +
        '<div class="dist">' + RR.fmt(s.dist) + ' m</div>' +
        (s.newBest ? '<div class="nb">' + esc(T('new_best')) + '</div>' : '<div class="best">' + esc(T('best_m', RR.fmt(s.bestAfter))) + '</div>') +
        '<div class="line"><span>' + esc(T('coins_collected')) + '</span><b>' + RR.fmt(s.coins) + '</b></div>' +
        '<div class="line"><span>' + esc(T('trick_bonus')) + '</span><b>' + RR.fmt(s.bonus) + '</b></div>' +
        '<div class="line total"><span>' + esc(T('total')) + (s.doubled ? ' (x2)' : '') + '</span><b>' + RR.fmt(total) + '</b></div>' +
        '<div class="row">' +
        (!s.continued ? '<button class="btn purple" data-a="continue">⛽ ' + esc(T('continue_fuel')) + '</button>' : '') +
        (!s.doubled && s.coins + s.bonus > 0 ? '<button class="btn orange" data-a="double">⭐ ' + esc(T('double_coins')) + '</button>' : '') +
        '</div>' +
        (!s.continued || !s.doubled ? '<div class="credits">' + esc(T('free_reward')) + (!s.continued ? ' • ' + esc(T('continue_desc')) : '') + '</div>' : '') +
        '<div class="row"><button class="btn green" data-a="restart">↻ ' + esc(T('retry')) + '</button>' +
        '<button class="btn blue" data-a="garagefromrun">⬆ ' + esc(T('upgrade_btn')) + '</button>' +
        '<button class="btn grey" data-a="quit">' + esc(T('quit_menu')) + '</button></div></div></div>';
    },
    settings: function () {
      var st = D().settings;
      var tog = function (k, label) { return '<div class="srow"><span>' + esc(T(label)) + '</span><button class="btn ' + (st[k] ? 'green' : 'grey') + '" data-a="toggle" data-k="' + k + '">' + esc(T(st[k] ? 'on' : 'off')) + '</button></div>'; };
      return '<div class="screen dim"><div class="modal" style="min-width:48rem">' +
        '<h2>' + esc(T('settings')) + '</h2>' +
        tog('sound', 'sound') + tog('music', 'music') + tog('vibration', 'vibration') +
        '<div class="srow"><span>' + esc(T('language')) + '</span><button class="btn blue" data-a="lang">' + esc(RR.Loc.names[RR.Loc.current]) + '</button></div>' +
        '<button class="btn red" data-a="reset" style="font-size:1.6rem">' + esc(T('reset_progress')) + '</button>' +
        '<div class="credits">' + esc(T('credits')) + '</div>' +
        '<button class="btn green" data-a="closesettings">◀ ' + esc(T('back')) + '</button></div></div>';
    }
  };

  var settingsReturn = null, resetArmed = 0;
  function showOverlay(name) { ov.dataset.name = name; ov.innerHTML = OVERLAYS[name](); }
  function hideOverlay() { ov.dataset.name = ''; ov.innerHTML = ''; }

  // ================================================================== HUD
  var hudEls = null, hudCache = {};
  function showHud() {
    hud.innerHTML =
      '<div class="tl"><div class="fuel"><img alt="" src="' + Art.fuelIcon() + '"><div class="bar"><i id="fuelbar"></i></div></div>' +
      '<div class="lowfuel" id="lowfuel">' + esc(T('low_fuel')) + '</div>' +
      '<div class="hudcoins"><img alt="" src="' + Art.coinIcon() + '"><span id="hudcoins">0</span><small class="unit">NLT</small></div></div>' +
      '<div class="dist outline"><b id="huddist">0 m</b><span id="hudbest"></span></div>' +
      '<button id="pause" data-a="pause" aria-label="Pause">❚❚</button>' +
      '<div class="pedal" id="brake">' + esc(T('brake')) + '</div><div class="pedal" id="gas">' + esc(T('gas')) + '</div>';
    hudEls = { fuel: $('fuelbar'), low: $('lowfuel'), coins: $('hudcoins'), dist: $('huddist'), best: $('hudbest') };
    hudCache = { shown: 0 };
    bindPedal($('gas'), input.gasPtr);
    bindPedal($('brake'), input.brakePtr);
  }
  function hideHud() { hud.innerHTML = ''; hudEls = null; }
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
    var b = s.best > 0 ? Math.floor(Math.max(s.best, s.dist)) : 0;
    if (hudCache.b !== b) { hudCache.b = b; hudEls.best.textContent = b > 0 ? T('best_m', RR.fmt(b)) : ''; }
  }

  // ================================================================== input & actions
  function action(a, el) {
    RR.Audio.ensure();
    var id = el.dataset.id;
    if (a !== 'pickstage' && a !== 'pickveh') RR.Audio.play('click', 0.6);
    switch (a) {
      case 'play': showScreen('stages'); break;
      case 'garage': showScreen('garage'); break;
      case 'driver': showScreen('driver'); break;
      case 'back': case 'go': showScreen(el.dataset.to); break;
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
      case 'drive': startRun(); break;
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

  // ================================================================== boot
  resize();
  document.documentElement.lang = ['en', 'es', 'fr', 'de', 'pt'][RR.Loc.current];
  $('splash-sub').textContent = T('tagline');
  $('rotate-text').textContent = T('rotate');
  enterMenuWorld(G.stage);
  requestAnimationFrame(function (ts) { last = ts; requestAnimationFrame(frame); });
  setTimeout(function () {
    var sp = $('splash'); sp.style.opacity = '0';
    setTimeout(function () { sp.parentNode.removeChild(sp); }, 450);
    showScreen('menu');
  }, 1800);

  // test hook (used by automated checks; harmless in production)
  window.RidgeRush = { G: G, input: input, startRun: startRun, action: action, endRun: endRun };
})();
