// Ridge Rush (web): terrain, vehicle physics (planck.js = Box2D), pickups, particles, camera, rendering.
(function () {
  'use strict';
  var RR = window.RR, pl = window.planck, Vec2 = pl.Vec2;
  var DEG = Math.PI / 180;
  var CHUNK = 40, SPACING = 0.5, AHEAD = 2, BEHIND = 1;

  // ================================================================== terrain
  function Terrain(world) { this.world = world; this.chunks = {}; this.stage = null; this.math = null; this.highest = -1e9; this.onChunk = null; }
  Terrain.prototype.begin = function (stage, seed, opts) {
    this.clear();
    this.stage = stage; this.seed = seed;
    this.math = new RR.TerrainMath(stage, seed, opts);
    this.highest = -1e9;
  };
  Terrain.prototype.clear = function () {
    for (var k in this.chunks) this.destroyChunk(this.chunks[k]);
    this.chunks = {};
  };
  Terrain.prototype.destroyChunk = function (c) {
    if (!this.world) return;
    if (c.body) this.world.destroyBody(c.body);
    if (c.deckBody) this.world.destroyBody(c.deckBody);
  };
  Terrain.prototype.height = function (x) { return this.math ? this.math.height(x) : 0; };
  Terrain.prototype.surface = function (x) { return this.math ? this.math.surface(x) : 0; };
  Terrain.prototype.bridgesBetween = function (a, b) { return this.math ? this.math.bridgesBetween(a, b) : []; };
  Terrain.prototype.update = function (focusX) {
    if (!this.stage) return;
    var c = Math.floor(focusX / CHUNK), min = c - BEHIND, max = c + AHEAD, k;
    for (k in this.chunks) {
      var idx = +k;
      if (idx < min || idx > max) { this.destroyChunk(this.chunks[k]); delete this.chunks[k]; }
    }
    for (var i = min; i <= max; i++) if (!this.chunks[i]) this.build(i);
  };
  Terrain.prototype.build = function (idx) {
    var x0 = idx * CHUNK, n = Math.round(CHUNK / SPACING) + 1, pts = [], vecs = [];
    for (var i = 0; i < n; i++) {
      var x = x0 + i * SPACING, y = this.height(x);
      pts.push(x, y); vecs.push(Vec2(x, y));
    }
    var chunk = { idx: idx, x0: x0, pts: pts, body: null, deco: [] };
    if (this.world) {
      var shape = pl.Chain(vecs, false);
      shape.setPrevVertex(Vec2(x0 - SPACING, this.height(x0 - SPACING)));
      shape.setNextVertex(Vec2(x0 + CHUNK + SPACING, this.height(x0 + CHUNK + SPACING)));
      var body = this.world.createBody();
      body.createFixture(shape, { friction: this.stage.friction });
      body.setUserData({ ground: true });
      chunk.body = body;
      // bridge decks (sagging plank road over a ravine), clipped to this chunk
      var self = this, bridges = this.math.bridgesBetween(x0, x0 + CHUNK);
      if (bridges.length) {
        var deck = this.world.createBody();
        deck.setUserData({ ground: true, bridge: true });
        bridges.forEach(function (b) {
          var a = Math.max(b.a, x0), e = Math.min(b.b, x0 + CHUNK), dv = [];
          for (var dx = a; dx < e; dx += 0.5) dv.push(Vec2(dx, self.math.deck(b, dx)));
          dv.push(Vec2(e, self.math.deck(b, e)));
          if (dv.length < 2) return;
          var ds = pl.Chain(dv, false);
          ds.setPrevVertex(Vec2(a - 0.5, a - 0.5 < b.a ? self.height(a - 0.5) : self.math.deck(b, a - 0.5)));
          ds.setNextVertex(Vec2(e + 0.5, e + 0.5 > b.b ? self.height(e + 0.5) : self.math.deck(b, e + 0.5)));
          deck.createFixture(ds, { friction: 0.9 });
        });
        chunk.deckBody = deck;
      }
    }
    // decorations (deterministic per chunk)
    var s = this.stage, count = Math.round(s.decoDensity * CHUNK / 10);
    for (var k2 = 0; k2 < count && idx >= 0; k2++) {
      var lx = RR.hash01(idx * 131 + k2 * 7, this.seed) * CHUNK, wx = x0 + lx;
      if (wx < 8 || this.math.bridgeAt(wx) || this.math.bridgeAt(wx + 1.5) || this.math.bridgeAt(wx - 1.5)) continue;
      var slope = Math.abs(this.height(wx + 0.5) - this.height(wx)) / 0.5;
      if (slope > 0.9) continue;
      var rv = RR.hash01(idx * 977 + k2 * 13, this.seed + 1), rs = RR.hash01(idx * 389 + k2 * 31, this.seed + 2);
      chunk.deco.push({ x: wx, y: this.height(wx) - 0.25, v: rv < 0.5 ? 0 : 1, s: RR.lerp(0.8, 1.35, rs), flip: rv > 0.75 });
    }
    this.chunks[idx] = chunk;
    if (idx > this.highest) { this.highest = idx; if (this.onChunk) this.onChunk(x0, x0 + CHUNK); }
  };

  // ================================================================== vehicle
  function effective(v) {
    var u = RR.Save.upgrades(v.baseId || v.id), up = v.up;
    return {
      torque: v.torque * (1 + u.engine * up.engineTorque),
      wheelSpeed: v.wheelSpeed * (1 + u.engine * up.engineSpeed),
      brake: v.brake * (1 + u.engine * 0.05),
      air: v.air * (1 + u.suspension * 0.03),
      tilt: v.tilt,
      freq: v.freq * (1 + u.suspension * up.suspFreq),
      damp: Math.min(0.95, v.damp + u.suspension * up.suspDamp),
      grip: v.grip * (1 + u.tires * up.grip),
      fuel: v.fuel * (1 + u.fuelTank * up.fuel)
    };
  }
  RR.effective = effective;

  function Vehicle(world, v, outfit, x, y) {
    this.v = v; this.o = outfit; this.eff = effective(v); this.world = world;
    var e = this.eff;
    var ch = this.body = world.createDynamicBody({ position: Vec2(x, y), angularDamping: v.angDamp, linearDamping: 0.02 });
    ch.createFixture(pl.Polygon(v.outline.map(function (p) { return Vec2(p[0], p[1]); })), { density: 1, friction: 0.4, restitution: 0.05, filterGroupIndex: -1 });
    this.headFix = ch.createFixture(pl.Circle(Vec2(v.head[0], v.head[1]), v.headR * 0.95), { density: 1, friction: 0.4, filterGroupIndex: -1 });
    var md = { mass: 0, center: Vec2(), I: 0 };
    ch.getMassData(md);
    var Icm = (md.I - md.mass * Vec2.dot(md.center, md.center)) * (v.mass / md.mass);
    var com = Vec2(v.com[0], v.com[1]);
    ch.setMassData({ mass: v.mass, center: com, I: Icm + v.mass * Vec2.dot(com, com) });
    ch.setUserData({ vehicle: true });

    this.wheels = []; this.joints = [];
    for (var i = 0; i < v.wheels.length; i++) {
      var w = v.wheels[i];
      var wb = world.createDynamicBody({ position: Vec2(x + w.x, y + w.y), angularDamping: 0.05, bullet: true });
      wb.createFixture(pl.Circle(w.r), { density: w.mass / (Math.PI * w.r * w.r), friction: e.grip, filterGroupIndex: -1 });
      wb.setUserData({ vehicle: true });
      var j = world.createJoint(pl.WheelJoint({ frequencyHz: e.freq, dampingRatio: e.damp, enableMotor: false, maxMotorTorque: 0, motorSpeed: 0 },
        ch, wb, wb.getPosition(), Vec2(0, 1)));
      this.wheels.push(wb); this.joints.push(j);
    }
    this.fuel = e.fuel; this.timeEmpty = 0; this.draining = true;
    this.crashed = false; this.input = true;
    this.grounded = 0; this.rpm = 0; this.throttle = 0; this.airTime = 0; this.lastAirVy = 0;
    this.trick = { air: false, time: 0, rot: 0, last: 0, danger: false, flipAwarded: false };
    this.scrapeCd = 0;
    this.headDizzy = false;
  }
  Vehicle.prototype.destroy = function () {
    var w = this.world;
    this.joints.forEach(function (j) { w.destroyJoint(j); });
    this.wheels.forEach(function (b) { w.destroyBody(b); });
    w.destroyBody(this.body);
  };
  Vehicle.prototype.angleDeg = function () { return this.body.getAngle() / DEG; };
  Vehicle.prototype.tilt = function () { return Math.abs(RR.deltaAngle(0, this.angleDeg())); };
  Vehicle.prototype.speed = function () { return this.body.getLinearVelocity().length(); };
  Vehicle.prototype.forward = function () {
    var vel = this.body.getLinearVelocity(), a = this.body.getAngle();
    return vel.x * Math.cos(a) + vel.y * Math.sin(a);
  };
  function isGround(f) { var u = f.getBody().getUserData(); return u && u.ground; }

  // One physics step of driver logic (mirrors VehicleController.cs). Returns events.
  Vehicle.prototype.step = function (dt, gasIn, brakeIn, ev) {
    var v = this.v, e = this.eff, i;
    // grounded
    var grounded = 0;
    for (i = 0; i < this.wheels.length; i++) {
      for (var ce = this.wheels[i].getContactList(); ce; ce = ce.next) {
        if (ce.contact.isTouching() && isGround(ce.other.getFixtureList())) { grounded++; break; }
      }
    }
    var was = this.grounded > 0;
    this.grounded = grounded;
    if (grounded === 0) { this.airTime += dt; this.lastAirVy = this.body.getLinearVelocity().y; }
    else { if (!was && this.airTime > 0.35) ev.landed = Math.abs(this.lastAirVy); this.airTime = 0; }

    var running = this.fuel > 0 && !this.crashed;
    var gas = this.input && gasIn && running, brake = this.input && brakeIn, fwd = this.forward();
    this.throttle = gas && !brake ? 1 : (brake && !gas && fwd < 0.5 && running ? -1 : 0);

    for (i = 0; i < this.joints.length; i++) {
      var j = this.joints[i], w = v.wheels[i], use = false;
      if (gas && !brake && w.driven) {
        j.setMotorSpeed(-e.wheelSpeed * DEG); j.setMaxMotorTorque(e.torque * w.share); use = true;
      } else if (brake && !gas) {
        if (fwd > 0.6 || !running || !w.driven) { j.setMotorSpeed(0); j.setMaxMotorTorque(e.brake * (w.driven ? w.share : 0.6)); }
        else { j.setMotorSpeed(e.wheelSpeed * v.reverse * DEG); j.setMaxMotorTorque(e.torque * w.share * 0.8); }
        use = true;
      } else if (gas && brake) { j.setMotorSpeed(0); j.setMaxMotorTorque(e.brake); use = true; }
      j.enableMotor(use);
    }
    var tiltIn = (this.input && gasIn ? 1 : 0) - (brake ? 1 : 0);
    if (this.input && !this.crashed && tiltIn !== 0) this.body.applyTorque(tiltIn * (grounded === 0 ? e.air : e.tilt), true);

    // rpm for audio
    var spin = 0, n = 0, wa = this.body.getAngularVelocity();
    for (i = 0; i < this.wheels.length; i++) if (v.wheels[i].driven) { spin += Math.abs(this.wheels[i].getAngularVelocity() - wa); n++; }
    var target = n ? RR.clamp01(spin / n / (e.wheelSpeed * DEG)) : 0;
    if (gas) target = Math.max(target, 0.35);
    if (!running) target = 0;
    this.rpm += RR.clamp(target - this.rpm, -dt * 1.6, dt * 2.5);

    // fuel
    if (!this.crashed && this.draining) {
      if (this.fuel > 0) {
        this.fuel -= (v.burnIdle + v.burnThrottle * (gas ? 1 : (this.throttle < 0 ? 0.6 : 0))) * dt;
        if (this.fuel <= 0) { this.fuel = 0; this.timeEmpty = 0; }
      } else this.timeEmpty += dt;
    }

    this.stepTricks(dt, ev);

    // head + scrape contacts
    if (!this.crashed) {
      for (var c = this.body.getContactList(); c; c = c.next) {
        var ct = c.contact;
        if (!ct.isTouching() || !isGround(c.other.getFixtureList())) continue;
        var fa = ct.getFixtureA(), fb = ct.getFixtureB();
        var wm = ct.getWorldManifold(null), p = wm && wm.points && wm.points[0];
        if (fa === this.headFix || fb === this.headFix) {
          this.crashed = true; this.input = false;
          this.joints.forEach(function (jj) { jj.enableMotor(false); });
          ev.crash = p ? { x: p.x, y: p.y } : { x: this.body.getPosition().x, y: this.body.getPosition().y };
          break;
        }
        if (this.scrapeCd <= 0 && this.speed() > 3 && p) { this.scrapeCd = 0.08; ev.scrape = { x: p.x, y: p.y, s: this.speed() }; }
      }
    }
    if (this.scrapeCd > 0) this.scrapeCd -= dt;
  };

  Vehicle.prototype.stepTricks = function (dt, ev) {
    var T = this.trick, ang = this.angleDeg(), delta = RR.deltaAngle(T.last, ang);
    T.last = ang;
    var tilt = Math.abs(RR.deltaAngle(0, ang));
    if (this.crashed) { T.air = false; T.danger = false; return; }
    if (this.grounded === 0) {
      if (!T.air) { T.air = true; T.time = 0; T.rot = 0; }
      T.time += dt; T.rot += delta;
    } else if (T.air) {
      T.air = false;
      if (tilt <= 80) {
        var flips = Math.floor((Math.abs(T.rot) + 40) / 360);
        ev.tricks = ev.tricks || [];
        if (flips > 0) { T.flipAwarded = true; ev.tricks.push({ type: T.rot > 0 ? 'back_flip' : 'front_flip', coins: 50 * flips * flips, n: flips }); }
        if (T.time >= 1) ev.tricks.push({ type: 'air_time', coins: Math.round(T.time * 10), n: T.time });
        if (T.time >= 0.6 && tilt <= 12) ev.tricks.push({ type: 'perfect_landing', coins: 30, n: 0 });
      }
      T.time = 0;
    }
    if (tilt > 105) T.danger = true;
    if (T.danger && this.grounded > 0 && tilt < 25) {
      T.danger = false;
      if (!T.flipAwarded) { ev.tricks = ev.tricks || []; ev.tricks.push({ type: 'close_call', coins: 25, n: 0 }); }
      T.flipAwarded = false;
    }
  };

  Vehicle.prototype.resetAt = function (x, terrain) {
    var low = Math.min.apply(null, this.v.wheels.map(function (w) { return w.y - w.r; }));
    var y = terrain.surface(x) - low + 0.35;
    this.body.setTransform(Vec2(x, y), 0);
    this.body.setLinearVelocity(Vec2(0, 0)); this.body.setAngularVelocity(0);
    for (var i = 0; i < this.wheels.length; i++) {
      var w = this.v.wheels[i];
      this.wheels[i].setTransform(Vec2(x + w.x, y + w.y), 0);
      this.wheels[i].setLinearVelocity(Vec2(0, 0)); this.wheels[i].setAngularVelocity(0);
    }
    this.crashed = false; this.input = true; this.airTime = 0;
    this.trick = { air: false, time: 0, rot: 0, last: 0, danger: false, flipAwarded: false };
  };

  // ================================================================== particles
  function Particles() { this.list = []; }
  Particles.prototype.emit = function (x, y, vx, vy, size, life, color, gravity, grow) {
    if (this.list.length > 500) return;
    this.list.push({ x: x, y: y, vx: vx, vy: vy, s: size, life: life, age: 0, c: color, g: gravity, grow: grow });
  };
  Particles.prototype.update = function (dt, gScale) {
    for (var i = this.list.length - 1; i >= 0; i--) {
      var p = this.list[i];
      p.age += dt;
      if (p.age >= p.life) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); continue; }
      p.vy -= 9.81 * p.g * gScale * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  };
  Particles.prototype.draw = function (g) {
    for (var i = 0; i < this.list.length; i++) {
      var p = this.list[i], k = p.age / p.life;
      var s = p.s * (p.grow ? RR.lerp(0.6, 1.6, k) : RR.lerp(1, 0.2, k));
      g.globalAlpha = k > 0.5 ? (1 - k) * 2 : 1;
      g.fillStyle = p.c;
      g.beginPath(); g.arc(p.x, p.y, s * 0.5, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  };
  Particles.prototype.dust = function (x, y, vx, vy, style, color) {
    var R = Math.random;
    switch (style) {
      case 'snow': this.emit(x, y, vx * 1.2, vy * 1.2 + 0.5, 0.15 + R() * 0.2, 0.6 + R() * 0.5, color, 0.35, true); break;
      case 'sand': this.emit(x, y, vx * 1.1, vy * 1.1, 0.25 + R() * 0.25, 0.5 + R() * 0.4, color, 0.35, true); break;
      case 'gravel': this.emit(x, y, vx * 1.3, vy * 1.3, 0.1 + R() * 0.15, 0.4 + R() * 0.3, color, 0.6, false); break;
      case 'moon': this.emit(x, y, vx * 0.8, vy * 0.8, 0.3 + R() * 0.3, 1.2 + R() * 0.8, color, 0.35, true); break;
      default: this.emit(x, y, vx, vy, 0.25 + R() * 0.2, 0.5 + R() * 0.3, color, 0.35, true);
    }
  };
  Particles.prototype.burst = function (x, y, style, color, count, speed) {
    for (var i = 0; i < count; i++) {
      var a = 0.15 + Math.random() * (Math.PI - 0.3), sp = 0.5 + Math.random() * speed;
      this.dust(x, y, Math.cos(a) * sp, Math.sin(a) * 0.6 * sp, style, color);
    }
  };
  Particles.prototype.sparks = function (x, y, n) {
    for (var i = 0; i < n; i++) {
      var a = 0.2 + Math.random() * (Math.PI - 0.4), sp = 2 + Math.random() * 4;
      this.emit(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.08 + Math.random() * 0.08, 0.25 + Math.random() * 0.25, Math.random() < 0.5 ? '#FFD84D' : '#FF8A1A', 1, false);
    }
  };
  Particles.prototype.sparkle = function (x, y, color) {
    for (var i = 0; i < 6; i++) {
      var a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 1.5;
      this.emit(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.12 + Math.random() * 0.1, 0.25 + Math.random() * 0.2, color, 0, false);
    }
  };

  // ================================================================== renderer helpers
  function drawSprite(g, s, x, y, angle, scaleX, scaleY) {
    g.save(); g.translate(x, y); if (angle) g.rotate(angle);
    g.scale((scaleX || 1) / s.ppu, -(scaleY || 1) / s.ppu);
    g.drawImage(s.canvas, -s.ox, -s.oy);
    g.restore();
  }
  RR.drawSprite = drawSprite;

  function worldText(g, text, x, y, size, color) {
    g.save(); g.translate(x, y); g.scale(size / 40, -size / 40);
    g.font = '800 40px system-ui, -apple-system, Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
  }

  RR.World = { Terrain: Terrain, Vehicle: Vehicle, Particles: Particles, worldText: worldText, CHUNK: CHUNK };
})();
