// Ridge Rush: deterministic track shape (hills, cliffs, craters, ravines with bridges).
// Pure maths, no physics, so the online race server can run the exact same function.
(function (root) {
  'use strict';
  var RR = root.RR;
  var BRIDGE_CELL = 150;

  // opts.diffBoost: extra difficulty for Levels mode (0 = endless default)
  function TerrainMath(stage, seed, opts) {
    this.stage = stage;
    this.seed = seed | 0;
    this.boost = (opts && opts.diffBoost) || 0;
    var r = RR.rng(this.seed);
    this.offs = stage.octaves.map(function () { return [100 + r() * 900, 100 + r() * 900]; });
    this.bridgeCache = {};
  }

  TerrainMath.prototype.difficulty = function (px) {
    var s = this.stage;
    return Math.min(s.maxDiff + this.boost, 1 + this.boost + s.diffPerKm * px / 1000);
  };

  // Ground height before ravines are carved.
  TerrainMath.prototype.core = function (x) {
    var s = this.stage, px = Math.max(0, x);
    var blend = RR.smooth01((px - s.flat * 0.35) / Math.max(1, s.flat * 0.65));
    var diff = this.difficulty(px), h = 0;
    for (var i = 0; i < s.octaves.length; i++) {
      var o = s.octaves[i], n = RR.perlin(px / o.wl + this.offs[i][0], this.offs[i][1]);
      var v = o.kind === 'ridged' ? (1 - Math.abs(2 * n - 1)) * 2 - 1 : (n - 0.5) * 2;
      h += v * o.amp;
    }
    h *= diff;
    h += this.feature(px, diff);
    return h * blend + s.uphill * px + this.intro(px);
  };

  // Hand-placed teaching features near the start (stage.intro): ramps with a sharp lip, and hills.
  TerrainMath.prototype.intro = function (x) {
    var list = this.stage.intro;
    if (!list || this.boost > 0) return 0;   // endless runs, races and level 1 only
    var h = 0;
    for (var i = 0; i < list.length; i++) {
      var k = list[i], d = x - k.x;
      if (k.kind === 'kick') {
        if (d > -k.len && d < 0) h += k.h * RR.smooth01((d + k.len) / k.len);
        else if (d >= 0 && d < 1.6) h += k.h * (1 - RR.smooth01(d / 1.6));
      } else if (Math.abs(d) < k.w * 3) h += k.h * Math.exp(-(d / k.w) * (d / k.w));
    }
    return h;
  };

  TerrainMath.prototype.feature = function (x, diff) {
    var f = this.stage.feature;
    if (!f) return 0;
    var cell = f.spacing, ci = Math.floor(x / cell);
    if (ci < 1 || RR.hash01(ci, this.seed) > f.chance) return 0;
    var local = x - ci * cell;
    var depth = RR.lerp(f.depth[0], f.depth[1], RR.hash01(ci * 7 + 3, this.seed)) * Math.min(diff, 1.6);
    if (f.kind === 'cliffs') {
      var w = RR.clamp(f.width, 0.5, cell * 0.5);
      if (local < cell - w) return depth * RR.smooth01(local / (cell - w));
      return depth * (1 - RR.smooth01((local - (cell - w)) / w));
    }
    var rad = Math.min(f.width * (0.7 + 0.6 * RR.hash01(ci * 13 + 5, this.seed)), cell * 0.4);
    var d = Math.abs(local - cell * 0.5), out = 0;
    if (d < rad) out -= depth * 0.5 * (1 + Math.cos(Math.PI * d / rad));
    var rd = (d - rad) / (rad * 0.3);
    return out + depth * 0.3 * Math.exp(-rd * rd);
  };

  // A bridge over a ravine, or null. At most one per 150 m cell.
  TerrainMath.prototype.bridgeInCell = function (ci) {
    if (ci in this.bridgeCache) return this.bridgeCache[ci];
    var b = null, chance = this.stage.bridgeChance || 0;
    if (ci >= 1 && RR.hash01(ci * 31 + 17, this.seed) < chance) {
      var span = RR.lerp(10, 18, RR.hash01(ci * 37 + 2, this.seed));
      var a = ci * BRIDGE_CELL + RR.lerp(40, BRIDGE_CELL - span - 25, RR.hash01(ci * 41 + 9, this.seed));
      var e = a + span;
      b = {
        a: a, b: e, span: span,
        ya: this.core(a), yb: this.core(e),
        depth: RR.lerp(5, 9, RR.hash01(ci * 43 + 5, this.seed)),
        sag: 0.2 + span * 0.015
      };
      // skip bridges whose ends are wildly uneven (would be a ramp, not a bridge)
      if (Math.abs(b.ya - b.yb) > span * 0.35) b = null;
    }
    this.bridgeCache[ci] = b;
    return b;
  };
  TerrainMath.prototype.bridgeAt = function (x) {
    var b = this.bridgeInCell(Math.floor(x / BRIDGE_CELL));
    return b && x >= b.a && x <= b.b ? b : null;
  };
  TerrainMath.prototype.bridgesBetween = function (x0, x1) {
    var out = [];
    for (var ci = Math.floor(x0 / BRIDGE_CELL); ci <= Math.floor(x1 / BRIDGE_CELL); ci++) {
      var b = this.bridgeInCell(ci);
      if (b && b.b > x0 && b.a < x1) out.push(b);
    }
    return out;
  };
  TerrainMath.prototype.deck = function (b, x) {
    var t = (x - b.a) / b.span;
    return RR.lerp(b.ya, b.yb, t) - b.sag * Math.sin(Math.PI * t);
  };

  // Ground (with ravines carved under bridges).
  TerrainMath.prototype.height = function (x) {
    if (x < -6) { var d = -6 - x; return this.core(-6) + d * 2.2 + d * d * 0.05; }
    var h = this.core(x), b = this.bridgeAt(x);
    if (b) {
      var wall = 1.2;
      h -= b.depth * RR.smooth01((x - b.a) / wall) * RR.smooth01((b.b - x) / wall);
    }
    return h;
  };

  // Where things stand: the bridge deck if there is one, else the ground.
  TerrainMath.prototype.surface = function (x) {
    var b = this.bridgeAt(x);
    return b ? this.deck(b, x) : this.height(x);
  };

  RR.TerrainMath = TerrainMath;
  RR.BRIDGE_CELL = BRIDGE_CELL;
})(typeof window !== 'undefined' ? window : globalThis);
