// Sky Legend Flight: the 3D outside view (cockpit or chase camera) and the glass-cockpit instruments (PFD).
// Plain canvas 2D with our own 3D projection: light enough for low-end phones, no WebGL needed.
(function () {
  'use strict';
  var FS = window.FS, U = FS.U, D2R = U.D2R, R2D = U.R2D;

  // ------------------------------------------------------------------ camera
  // world points are local metres: [east, north, up] relative to the camera
  function camera(psi, th, ph, W, H, fovDeg) {
    var sp = Math.sin(psi), cp = Math.cos(psi), st = Math.sin(th), ct = Math.cos(th), sf = Math.sin(ph), cf = Math.cos(ph);
    var f = [sp * ct, cp * ct, st], r0 = [cp, -sp, 0], u0 = [-sp * st, -cp * st, ct];
    var r = [r0[0] * cf - u0[0] * sf, r0[1] * cf - u0[1] * sf, r0[2] * cf - u0[2] * sf];
    var u = [r0[0] * sf + u0[0] * cf, r0[1] * sf + u0[1] * cf, r0[2] * sf + u0[2] * cf];
    // the field of view is for the wider side of the screen (same rule as the 3D globe engine)
    return { f: f, r: r, u: u, W: W, H: H, cx: W / 2, cy: H / 2, F: (Math.max(W, H) / 2) / Math.tan(fovDeg * D2R / 2) };
  }
  function toCam(c, p) { return [p[0] * c.r[0] + p[1] * c.r[1] + p[2] * c.r[2], p[0] * c.u[0] + p[1] * c.u[1] + p[2] * c.u[2], p[0] * c.f[0] + p[1] * c.f[1] + p[2] * c.f[2]]; }
  function proj(c, q) { return [c.cx + c.F * q[0] / q[2], c.cy - c.F * q[1] / q[2]]; }
  var NEAR = 1;
  // clip a polygon (camera coords) against the near plane, then project
  function polyScreen(c, pts) {
    var out = [], n = pts.length;
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n], ain = a[2] > NEAR, bin = b[2] > NEAR;
      if (ain) out.push(proj(c, a));
      if (ain !== bin) { var t = (NEAR - a[2]) / (b[2] - a[2]); out.push(proj(c, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR])); }
    }
    return out;
  }
  function lineScreen(c, a, b) {
    if (a[2] <= NEAR && b[2] <= NEAR) return null;
    if (a[2] <= NEAR) { var t = (NEAR - a[2]) / (b[2] - a[2]); a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]; }
    else if (b[2] <= NEAR) { var t2 = (NEAR - b[2]) / (a[2] - b[2]); b = [b[0] + (a[0] - b[0]) * t2, b[1] + (a[1] - b[1]) * t2, NEAR]; }
    return [proj(c, a), proj(c, b)];
  }
  function fillPoly(g, sp, col) { if (sp.length < 3) return; g.fillStyle = col; g.beginPath(); g.moveTo(sp[0][0], sp[0][1]); for (var i = 1; i < sp.length; i++) g.lineTo(sp[i][0], sp[i][1]); g.closePath(); g.fill(); }

  // the chase camera: how far behind, how high, and how far around (shared with the 3D globe view)
  FS.chase = { yaw: 0, pitch: 12 * D2R, zoom: 1 };
  FS.chaseCam = function (s) { return { yaw: FS.chase.yaw, pitch: FS.chase.pitch, dist: (s.ac.len * 1.9 + 14) * FS.chase.zoom }; };

  // ------------------------------------------------------------------ world near the aircraft (refreshed every second)
  var cache = { t: -99, land: [], rwys: [] }, CAM = { e: 0, n: 0, h: 0 };
  function refreshNear(s, world) {
    cache.t = s.t; cache.lat = s.lat; cache.lon = s.lon;
    var range = Math.max(60, Math.min(350, s.agl / 1000 * 40 + 60));        // km of land to draw
    var dlat = range / 111, dlon = range / (111 * Math.max(0.2, Math.cos(s.lat * D2R)));
    cache.land = [];
    if (world) world.land.forEach(function (ring, i) {
      var bb = world.bb[i];
      if (bb[2] < s.lon - dlon || bb[0] > s.lon + dlon || bb[3] < s.lat - dlat || bb[1] > s.lat + dlat) return;
      var pts = [];
      for (var k = 0; k < ring.length; k += 2) {
        var e = FS.geo.enu(s.lat, s.lon, ring[k + 1], ring[k]);
        pts.push([Math.max(-1e6, Math.min(1e6, e[0])), Math.max(-1e6, Math.min(1e6, e[1]))]);
      }
      cache.land.push(pts);
    });
    cache.rwys = [];
    FS.nearbyAirports(s.lat, s.lon, 40).forEach(function (n) {
      n.apt.rwys.forEach(function (r) {
        if (r.twin) return;
        var a = FS.geo.enu(s.lat, s.lon, r.lat, r.lon), b = FS.geo.enu(s.lat, s.lon, r.far[0], r.far[1]);
        cache.rwys.push({ r: r, a: a, b: b, elev: n.apt.elev });
      });
    });
  }

  // ------------------------------------------------------------------ the outside view
  FS.drawView = function (g, W, H, s, world, opts) {
    var ac = s.ac, chase = opts.view === 'chase';
    if (s.t - cache.t > 1 || Math.abs(s.lat - cache.lat) > 0.05 || Math.abs(s.lon - cache.lon) > 0.05 || cache.t > s.t) refreshNear(s, world);
    var dn = FS.geo.enu(cache.lat, cache.lon, s.lat, s.lon);      // aircraft offset since the cache was built
    var camE = dn[0], camN = dn[1], camH = s.h + (chase ? 0 : ac.eye), psi = s.psi, th = s.th, ph = s.ph;
    if (chase) {   // orbit camera around the aircraft (drag to look around, scroll/pinch to zoom)
      var o = FS.chaseCam(s), hor = o.dist * Math.cos(o.pitch), yawA = psi + o.yaw;
      camE -= Math.sin(yawA) * hor; camN -= Math.cos(yawA) * hor; camH += o.dist * Math.sin(o.pitch) + (FS.Globe && FS.Globe.modelDrop ? FS.Globe.modelDrop(s) : 0);
      psi = yawA; th = -o.pitch; ph = 0;
    }
    var c = camera(psi, th, ph, W, H, opts.fov || 70), ground = s.ground;
    CAM = { e: camE, n: camN, h: camH };
    var rel = function (e, n, h) { return toCam(c, [e - camE, n - camN, h - camH]); };
    if (opts.globe) {      // realistic mode: the 3D globe draws sky and ground; we only add crisp runways, lights and the aircraft
      cache.rwys.forEach(function (R) { drawRunway(g, c, R, rel, s, true, opts.night); });
      drawOthers(g, c, rel, s);
      if (chase && !(FS.Globe.hasModel && FS.Globe.hasModel())) drawAircraft(g, c, s, rel, dn);   // the real 3D model replaces this
      weatherFx(g, W, H, opts);
      return c;
    }
    // sky (colours follow the time of day and the weather)
    var sky = g.createLinearGradient(0, 0, 0, H), SK = skyColors(opts);
    sky.addColorStop(0, SK[0]); sky.addColorStop(0.55, SK[1]); sky.addColorStop(1, SK[2]);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // sea (a huge square under the aircraft), then land, then runways
    var Bg = 2e6, sea = [[-Bg, -Bg], [Bg, -Bg], [Bg, Bg], [-Bg, Bg]].map(function (p) { return rel(camE + p[0], camN + p[1], ground); });
    fillPoly(g, polyScreen(c, sea), '#3B79A8');
    var landCol = s.agl > 3000 ? '#7FA36A' : '#86A866';
    cache.land.forEach(function (pts) {
      var cp = pts.map(function (p) { return rel(p[0], p[1], ground); });
      fillPoly(g, polyScreen(c, cp), landCol);
    });
    // haze near the horizon
    var hz = horizonY(c, W); if (hz !== null) { var hg = g.createLinearGradient(0, hz - 40, 0, hz + 30); hg.addColorStop(0, 'rgba(215,236,250,0)'); hg.addColorStop(0.6, 'rgba(215,236,250,0.65)'); hg.addColorStop(1, 'rgba(215,236,250,0)'); g.fillStyle = hg; g.fillRect(0, hz - 40, W, 70); }
    // ground grid (gives a feeling of speed and height)
    var step = s.agl < 600 ? 250 : (s.agl < 3000 ? 1000 : 5000), n = 14, ge = Math.round(camE / step) * step, gn = Math.round(camN / step) * step;
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1; g.beginPath();
    for (var i = -n; i <= n; i++) {
      var L = lineScreen(c, rel(ge + i * step, gn - n * step, ground), rel(ge + i * step, gn + n * step, ground));
      if (L) { g.moveTo(L[0][0], L[0][1]); g.lineTo(L[1][0], L[1][1]); }
      L = lineScreen(c, rel(ge - n * step, gn + i * step, ground), rel(ge + n * step, gn + i * step, ground));
      if (L) { g.moveTo(L[0][0], L[0][1]); g.lineTo(L[1][0], L[1][1]); }
    }
    g.stroke();
    // runways with markings and approach lights
    cache.rwys.forEach(function (R) { drawRunway(g, c, R, rel, s, false, opts.night); });
    drawOthers(g, c, rel, s);
    if (chase) drawAircraft(g, c, s, rel, dn);
    if (opts.night) { g.fillStyle = 'rgba(5,10,30,' + (opts.night * 0.55) + ')'; g.fillRect(0, 0, W, H); cache.rwys.forEach(function (R) { drawRunwayLights(g, c, R, rel); }); }
    weatherFx(g, W, H, opts);
    return c;
  };
  // other pilots (multiplayer): a small aircraft symbol with the callsign and distance
  function drawOthers(g, c, rel, s) {
    if (!FS.Sky) return;
    FS.Sky.list().forEach(function (o) {
      var e = FS.geo.enu(cache.lat, cache.lon, o.lat, o.lon), q = rel(e[0], e[1], o.alt);
      if (q[2] < 5) return;
      var p = proj(c, q); if (p[0] < -50 || p[0] > c.W + 50 || p[1] < -50 || p[1] > c.H + 50) return;
      var d = Math.hypot(q[0], q[1], q[2]), sz = Math.max(4, Math.min(26, 3000 / d));
      g.save(); g.translate(p[0], p[1]);
      g.fillStyle = '#FFFFFF'; g.strokeStyle = '#0B1A2A'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-sz, 0); g.lineTo(sz, 0); g.moveTo(0, -sz * 0.3); g.lineTo(0, sz * 0.5); g.stroke();
      g.beginPath(); g.arc(0, 0, Math.max(2, sz * 0.18), 0, 7); g.fill(); g.stroke();
      var lab = o.name + ' · ' + (d / U.NM < 10 ? (d / U.NM).toFixed(1) : Math.round(d / U.NM)) + ' NM';
      g.font = 'bold 12px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)';
      g.strokeText(lab, 0, -sz - 8); g.fillStyle = '#7FE3FF'; g.fillText(lab, 0, -sz - 8);
      g.restore();
    });
  }
  // rain streaks, storm lightning, clouds in the simple view
  function weatherFx(g, W, H, opts) {
    var wx = opts.weather || 'clear', t = performance.now() / 1000;
    if (wx === 'rain' || wx === 'storm') {
      g.strokeStyle = 'rgba(200,215,235,0.45)'; g.lineWidth = 1.2; g.beginPath();
      var n = wx === 'storm' ? 160 : 90;
      for (var i = 0; i < n; i++) { var x = ((i * 97.13 + t * 180) % (W + 40)) - 20, y = ((i * 53.71 + t * 900 * (0.8 + (i % 5) * 0.08)) % (H + 40)) - 20; g.moveTo(x, y); g.lineTo(x - 5, y + 18); }
      g.stroke();
      g.fillStyle = 'rgba(40,50,65,0.18)'; g.fillRect(0, 0, W, H);
    }
    if (wx === 'storm' && (Math.sin(t * 0.7) > 0.995 || Math.sin(t * 1.3 + 2) > 0.997)) { g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, 0, W, H); }
    if (wx === 'overcast' && !opts.globe) { g.fillStyle = 'rgba(120,130,140,0.25)'; g.fillRect(0, 0, W, H); }
  }
  // night: runway edge lights (white), threshold (green) and end (red)
  function drawRunwayLights(g, c, R, rel) {
    var a = R.a, b = R.b, h = R.elev + 0.5, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = uy, ny = -ux, w = R.r.wid / 2;
    var dot = function (al, cr, col) { var q = rel(a[0] + ux * al + nx * cr, a[1] + uy * al + ny * cr, h); if (q[2] <= NEAR || q[2] > 30000) return; var p = proj(c, q), sz = Math.max(1.2, Math.min(4, 900 / q[2])); g.fillStyle = col; g.fillRect(p[0] - sz / 2, p[1] - sz / 2, sz, sz); };
    for (var d = 0; d <= L; d += 60) { dot(d, -w, '#FFF4C8'); dot(d, w, '#FFF4C8'); }
    for (var k = -w; k <= w; k += 6) { dot(0, k, '#3CFF6E'); dot(L, k, '#3CFF6E'); }
  }
  function skyColors(opts) {
    var tod = opts.tod || 'day', wx = opts.weather || 'clear';
    var c = { dawn: ['#3B4E8C', '#E9A27A', '#FFD9A8'], day: ['#3E7FD0', '#8EC3EE', '#D7ECFA'], dusk: ['#2A2F6B', '#C8667A', '#F5A65B'], night: ['#020617', '#0B1638', '#1B2A55'] }[tod] || ['#3E7FD0', '#8EC3EE', '#D7ECFA'];
    if (wx === 'overcast' || wx === 'rain' || wx === 'storm') c = tod === 'night' ? ['#05070D', '#10151F', '#1C2330'] : ['#5D6670', '#8C959E', '#B5BCC3'];
    return c;
  }
  function horizonY(c, W) {
    // a point far ahead on the horizon, straight in front
    var q = toCam(c, [c.f[0] * 1e7, c.f[1] * 1e7, 0]); if (q[2] <= 0) return null; return proj(c, q)[1];
  }
  function drawRunway(g, c, R, rel, s, onPhoto, night) {
    var a = R.a, b = R.b, r = R.r, w = r.wid / 2, h = R.elev + 0.3;
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
    var P = function (al, cr) { return rel(a[0] + ux * al + nx * cr, a[1] + uy * al + ny * cr, h); };
    // only draw when it can be seen (within ~40 km)
    var mid = rel(a[0] + ux * L / 2, a[1] + uy * L / 2, h); if (mid[2] < -L) return;
    if (onPhoto) { lightsOnly(); return; }      // 3D world: the runway itself is a real 3D object; we only add lights
    fillPoly(g, polyScreen(c, [P(0, -w), P(L, -w), P(L, w), P(0, w)]), '#4A4F57');
    // threshold stripes, centre line dashes, edge lines
    g.fillStyle = '#F2F2F2';
    [0, L].forEach(function (al0, k) {
      var dir = k === 0 ? 1 : -1;
      for (var i = -3; i <= 3; i++) { if (i === 0) continue; var cr = i * w / 4; fillPoly(g, polyScreen(c, [P(al0 + dir * 6, cr - 1.2), P(al0 + dir * 50, cr - 1.2), P(al0 + dir * 50, cr + 1.2), P(al0 + dir * 6, cr + 1.2)]), '#F2F2F2'); }
      // touchdown aiming point blocks at 300 m
      [-w * 0.45, w * 0.45].forEach(function (cr) { fillPoly(g, polyScreen(c, [P(al0 + dir * 300, cr - 4), P(al0 + dir * 360, cr - 4), P(al0 + dir * 360, cr + 4), P(al0 + dir * 300, cr + 4)]), '#F2F2F2'); });
    });
    if (mid[2] < 15000) for (var d = 70; d < L - 70; d += 60) fillPoly(g, polyScreen(c, [P(d, -0.5), P(d + 30, -0.5), P(d + 30, 0.5), P(d, 0.5)]), '#F2F2F2');
    lightsOnly();
    function lightsOnly() {
    // approach light bars (both ends) and PAPI (4 lights left of each threshold)
    [[0, 1, r], [L, -1, FS.twinOf(r)]].forEach(function (end) {
      var al0 = end[0], dir = end[1];
      for (var k2 = 1; k2 <= 10; k2++) {
        var q = P(al0 - dir * k2 * 30, 0); if (q[2] <= NEAR) continue; var p = proj(c, q), sz = Math.max(1, Math.min(4, 800 / q[2]));
        g.fillStyle = '#FFF6C8'; g.fillRect(p[0] - sz / 2, p[1] - sz / 2, sz, sz);
      }
      // PAPI: compare the aircraft's angle above the touchdown point with 3°
      var tpe = a[0] + ux * (al0 + dir * 300) - CAM.e, tpn = a[1] + uy * (al0 + dir * 300) - CAM.n;
      var angle = Math.atan2(CAM.h - h, Math.max(1, Math.hypot(tpe, tpn))) * R2D;    // our angle above the touchdown point
      var reds = angle > 3.5 ? 0 : angle > 3.2 ? 1 : angle > 2.8 ? 2 : angle > 2.5 ? 3 : 4;
      for (var j = 0; j < 4; j++) {
        var lq = P(al0 + dir * 300, -dir * (w + 15 + j * 9)); if (lq[2] <= NEAR) continue;
        var lp = proj(c, lq), lsz = Math.max(1.5, Math.min(6, 1500 / lq[2]));
        g.fillStyle = j < reds ? '#FF3B30' : '#FFFFFF'; g.beginPath(); g.arc(lp[0], lp[1], lsz, 0, 7); g.fill();
      }
    });
    }
  }
  // a simple solid aircraft for the chase view
  function drawAircraft(g, c, s, rel, dn) {
    var ac = s.ac, L = ac.len, S = ac.span, psi = s.psi, th = s.th, ph = s.ph;
    var sp = Math.sin(psi), cp = Math.cos(psi), st = Math.sin(th), ct = Math.cos(th), sf = Math.sin(ph), cf = Math.cos(ph);
    var fw = [sp * ct, cp * ct, st], r0 = [cp, -sp, 0], u0 = [-sp * st, -cp * st, ct];
    var rt = [r0[0] * cf - u0[0] * sf, r0[1] * cf - u0[1] * sf, r0[2] * cf - u0[2] * sf], up = [r0[0] * sf + u0[0] * cf, r0[1] * sf + u0[1] * cf, r0[2] * sf + u0[2] * cf];
    var o = [dn[0], dn[1], s.h + (s.onGround ? ac.len * 0.08 : 0)];
    var P = function (x, y, z) { return rel(o[0] + fw[0] * x + rt[0] * y + up[0] * z, o[1] + fw[1] * x + rt[1] * y + up[1] * z, o[2] + fw[2] * x + rt[2] * y + up[2] * z); };
    var body = ac.color, acc = ac.accent, fr = L * 0.06;
    if (ac.heli) {      // cabin, tail boom, skids and a spinning rotor
      var cb = L * 0.13;
      [[[P(L * 0.25, -cb, cb), P(L * 0.25, cb, cb), P(-L * 0.12, cb * 0.8, cb * 1.2), P(-L * 0.12, -cb * 0.8, cb * 1.2)], body],
       [[P(L * 0.3, -cb * 0.7, 0), P(L * 0.25, -cb, cb), P(L * 0.25, cb, cb), P(L * 0.3, cb * 0.7, 0)], '#9FC6E0'],
       [[P(L * 0.25, -cb, cb * 0.1), P(L * 0.25, cb, cb * 0.1), P(-L * 0.12, cb * 0.8, 0), P(-L * 0.12, -cb * 0.8, 0)], body],
       [[P(-L * 0.12, -cb * 0.25, cb * 0.8), P(-L * 0.6, -cb * 0.1, cb * 0.9), P(-L * 0.6, cb * 0.1, cb * 0.9), P(-L * 0.12, cb * 0.25, cb * 0.8)], body],
       [[P(-L * 0.55, 0, cb * 0.9), P(-L * 0.62, 0, cb * 2.2), P(-L * 0.66, 0, cb * 2.2), P(-L * 0.62, 0, cb * 0.9)], acc]
      ].forEach(function (p) { fillPoly(g, polyScreen(c, p[0]), p[1]); });
      g.strokeStyle = '#222'; g.lineWidth = 2;
      [-1, 1].forEach(function (sd) { var l = lineScreen(c, P(L * 0.25, sd * cb, -cb * 0.3), P(-L * 0.15, sd * cb, -cb * 0.3)); if (l) { g.beginPath(); g.moveTo(l[0][0], l[0][1]); g.lineTo(l[1][0], l[1][1]); g.stroke(); } });
      var ang = (performance.now() / 1000) * (8 + s.thr * 30), R = L * 0.5;
      g.strokeStyle = 'rgba(30,30,30,0.55)'; g.lineWidth = 3;
      for (var k = 0; k < 4; k++) { var a2 = ang + k * Math.PI / 2, l2 = lineScreen(c, P(0, 0, cb * 1.4), P(Math.cos(a2) * R, Math.sin(a2) * R, cb * 1.4)); if (l2) { g.beginPath(); g.moveTo(l2[0][0], l2[0][1]); g.lineTo(l2[1][0], l2[1][1]); g.stroke(); } }
      return;
    }
    var parts = [
      [[P(-L * 0.05, -S / 2, 0), P(L * 0.12, -S * 0.08, 0), P(L * 0.12, S * 0.08, 0), P(-L * 0.05, S / 2, 0), P(-L * 0.12, S / 2, 0), P(-L * 0.12, -S / 2, 0)], '#C9CED6'],                 // wings
      [[P(-L * 0.42, -S * 0.18, fr * 0.6), P(-L * 0.36, 0, fr * 0.6), P(-L * 0.42, S * 0.18, fr * 0.6), P(-L * 0.5, S * 0.18, fr * 0.6), P(-L * 0.5, -S * 0.18, fr * 0.6)], '#C9CED6'],  // tailplane
      [[P(L * 0.5, 0, 0), P(L * 0.38, -fr, fr), P(-L * 0.5, -fr * 0.5, fr), P(-L * 0.5, fr * 0.5, fr), P(L * 0.38, fr, fr)], body],                                                       // fuselage top
      [[P(L * 0.5, 0, 0), P(L * 0.38, -fr, -fr), P(-L * 0.5, -fr * 0.4, 0), P(-L * 0.5, fr * 0.4, 0), P(L * 0.38, fr, -fr)], '#D8DCE2'],                                                // fuselage bottom
      [[P(-L * 0.32, 0, fr), P(-L * 0.5, 0, fr + L * 0.18), P(-L * 0.52, 0, fr + L * 0.18), P(-L * 0.5, 0, fr)], acc]                                                                     // fin
    ];
    parts.forEach(function (p) { fillPoly(g, polyScreen(c, p[0]), p[1]); });
    if (s.gear && !s.onGround) { g.strokeStyle = '#333'; g.lineWidth = 2; [[L * 0.35, 0], [-L * 0.05, -S * 0.08], [-L * 0.05, S * 0.08]].forEach(function (w) { var l = lineScreen(c, P(w[0], w[1], -fr), P(w[0], w[1], -fr * 2.2)); if (l) { g.beginPath(); g.moveTo(l[0][0], l[0][1]); g.lineTo(l[1][0], l[1][1]); g.stroke(); } }); }
  }

  // ------------------------------------------------------------------ glass cockpit overlay (PFD)
  FS.drawPFD = function (g, W, H, s, c, opts) {
    if (opts.hud === 'simple') return simpleHud(g, W, H, s, opts);
    var ac = s.ac, ap = s.ap, sc = Math.max(0.75, Math.min(1.3, Math.min(W, H) / 560));
    g.save(); g.lineWidth = 2 * sc; g.font = 'bold ' + Math.round(13 * sc) + 'px ui-monospace, Menlo, Consolas, monospace'; g.textBaseline = 'middle';
    var cx = W / 2, cy = (H - (opts.bottom || 0)) * 0.48, pxDeg = c.F * Math.tan(D2R);
    // ---- pitch ladder (rotates with the bank), aircraft symbol, flight path marker
    if (opts.view === 'cockpit') {
      g.save(); g.translate(cx, c.cy); g.rotate(-s.ph);
      var off = s.th * R2D * pxDeg;
      g.strokeStyle = 'rgba(0,255,140,0.9)'; g.fillStyle = 'rgba(0,255,140,0.9)';
      for (var p = -30; p <= 30; p += 5) {
        if (p === 0) { g.beginPath(); g.moveTo(-W, off); g.lineTo(W, off); g.stroke(); continue; }
        var y = off - p * pxDeg, w = (p % 10 === 0 ? 70 : 35) * sc; if (Math.abs(y) > H * 0.4) continue;
        g.beginPath(); g.moveTo(-w, y); g.lineTo(-w * 0.35, y); g.moveTo(w * 0.35, y); g.lineTo(w, y); g.stroke();
        if (p % 10 === 0) { g.textAlign = 'right'; g.fillText(p, -w - 4, y); g.textAlign = 'left'; g.fillText(p, w + 4, y); }
      }
      g.restore();
      // aircraft reference symbol (fixed)
      g.strokeStyle = '#FFD84A'; g.lineWidth = 4 * sc;
      g.beginPath(); g.moveTo(cx - 70 * sc, c.cy); g.lineTo(cx - 25 * sc, c.cy); g.lineTo(cx - 25 * sc, c.cy + 10 * sc);
      g.moveTo(cx + 70 * sc, c.cy); g.lineTo(cx + 25 * sc, c.cy); g.lineTo(cx + 25 * sc, c.cy + 10 * sc); g.stroke();
      g.fillStyle = '#FFD84A'; g.fillRect(cx - 3 * sc, c.cy - 3 * sc, 6 * sc, 6 * sc);
      // flight path vector: where the aircraft is actually going
      if (!s.onGround && s.V > 20) {
        var fpY = c.cy + (s.th - s.gam) * R2D * pxDeg; g.strokeStyle = '#00FF8C'; g.lineWidth = 2 * sc;
        g.beginPath(); g.arc(cx, fpY, 7 * sc, 0, 7); g.moveTo(cx - 20 * sc, fpY); g.lineTo(cx - 7 * sc, fpY); g.moveTo(cx + 7 * sc, fpY); g.lineTo(cx + 20 * sc, fpY); g.moveTo(cx, fpY - 7 * sc); g.lineTo(cx, fpY - 15 * sc); g.stroke();
      }
    }
    // ---- bank scale at the top
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2 * sc; var R = 120 * sc, by = 64 * sc + R;
    g.beginPath(); g.arc(cx, by, R, -Math.PI / 2 - 60 * D2R, -Math.PI / 2 + 60 * D2R); g.stroke();
    [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60].forEach(function (b) { var a = (-90 + b) * D2R, L = b % 30 === 0 ? 12 : 7; g.beginPath(); g.moveTo(cx + Math.cos(a) * R, by + Math.sin(a) * R); g.lineTo(cx + Math.cos(a) * (R + L * sc), by + Math.sin(a) * (R + L * sc)); g.stroke(); });
    var ba = (-90 - s.ph * R2D) * D2R; g.fillStyle = Math.abs(s.ph * R2D) > ac.maxBank ? '#FF5A5A' : '#FFD84A';
    g.beginPath(); g.moveTo(cx + Math.cos(ba) * (R - 2), by + Math.sin(ba) * (R - 2)); g.lineTo(cx + Math.cos(ba - 0.06) * (R - 16 * sc), by + Math.sin(ba - 0.06) * (R - 16 * sc)); g.lineTo(cx + Math.cos(ba + 0.06) * (R - 16 * sc), by + Math.sin(ba + 0.06) * (R - 16 * sc)); g.fill();
    // ---- speed tape (left) and altitude tape (right)
    var tapeH = Math.min((H - (opts.bottom || 0)) * 0.55, 300 * sc), tapeW = 70 * sc, ty = cy - tapeH / 2;
    tape(g, 14 * sc, ty, tapeW, tapeH, s.ias, 10, 4 * sc, 'kt', ap.athr || ap.on ? ap.spd : null, sc, [FS.vstall(s), ac.vmo]);
    tape(g, W - tapeW - 60 * sc, ty, tapeW + 10 * sc, tapeH, s.h / U.FT, 100, 0.5 * sc, 'ft', ap.alt, sc, null);
    // vertical speed
    var vx = W - 46 * sc; g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(vx, ty, 34 * sc, tapeH);
    var vsY = cy - Math.max(-1, Math.min(1, s.vs / 4000)) * tapeH * 0.45; g.strokeStyle = '#00FF8C'; g.lineWidth = 3 * sc; g.beginPath(); g.moveTo(vx + 2, cy); g.lineTo(vx + 30 * sc, vsY); g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold ' + Math.round(11 * sc) + 'px ui-monospace, Menlo, monospace';
    g.fillText(Math.abs(s.vs) < 50 ? '0' : (s.vs > 0 ? '+' : '') + Math.round(s.vs / 100) * 100, vx + 17 * sc, s.vs > 0 ? ty + tapeH + 10 * sc : ty - 10 * sc);
    g.fillText('V/S', vx + 17 * sc, s.vs > 0 ? ty - 10 * sc : ty + tapeH + 10 * sc);
    // ---- heading tape (bottom)
    headingTape(g, cx, H - (opts.bottom || 0) - 40 * sc, Math.min(W * 0.5, 420 * sc), 34 * sc, s.psi * R2D, ap.hdg, sc);
    // ---- flight mode annunciator (top): what the autopilot is doing
    var fma = [
      [ap.athr ? (ap.retard ? 'RETARD' : 'SPEED') : 'MAN THR', ap.athr ? '#00FF8C' : '#FFFFFF'],
      [ap.on || ap.appArmed ? (ap.lat === 'LOC' && ap.loc ? 'LOC' : ap.lat) + (ap.appArmed && !ap.loc ? ' · LOC▸' : '') : '—', '#00FF8C'],
      [ap.on || ap.appArmed ? (ap.vert === 'GS' ? 'G/S' : ap.vert === 'FLARE' ? 'FLARE' : (ap.capture ? 'ALT*' : ap.climbing ? 'V/S ' + (ap.climbing > 0 ? '+' : '-') + Math.abs(ap.vs) : 'ALT')) + (ap.appArmed && !ap.gs ? ' · G/S▸' : '') : '—', '#00FF8C'],
      [ap.on ? 'AP ON' : 'AP OFF', ap.on ? '#00FF8C' : '#FFB347']
    ];
    var fw = Math.min(W < 900 ? W - 330 : W - 20, 560 * sc), fx = W < 900 ? 10 + 70 * sc : cx - fw / 2, cw = fw / 4;   // phones: leave room for the buttons top-right
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(fx, 6 * sc, fw, 26 * sc);
    g.font = 'bold ' + Math.round(12 * sc) + 'px ui-monospace, Menlo, monospace';
    fma.forEach(function (m, i) { g.fillStyle = m[1]; g.textAlign = 'center'; g.fillText(m[0], fx + cw * i + cw / 2, 19 * sc); if (i) { g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(fx + cw * i, 9 * sc, 1, 20 * sc); } });
    // ---- radio altitude near the ground
    if (!s.onGround && s.agl < 2500 * U.FT) { g.fillStyle = s.agl < 500 * U.FT ? '#FFD84A' : '#fff'; g.font = 'bold ' + Math.round(16 * sc) + 'px ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.fillText(Math.round(s.agl / U.FT) + ' ft', cx, cy + tapeH / 2 + 4 * sc); }
    g.restore();
  };
  // clean, beginner-friendly display: four big readouts and the autopilot status, nothing else
  function simpleHud(g, W, H, s, opts) {
    var sc = Math.max(0.8, Math.min(1.25, Math.min(W, H) / 560)), ap = s.ap, ac = s.ac;
    var boxes = [
      ['SPEED', Math.round(s.ias) + '', 'kt', !ac.heli && (s.stall || s.ias < FS.vstall(s) * 1.05 && !s.onGround) ? '#FF6B6B' : '#fff'],
      ['ALTITUDE', Math.round(s.h / U.FT).toLocaleString('en-US'), 'ft', '#fff'],
      ['HEIGHT', s.onGround ? 'GROUND' : Math.round(s.agl / U.FT).toLocaleString('en-US'), s.onGround ? '' : 'ft', s.agl < 150 && !s.onGround ? '#FFD84A' : '#fff'],
      ['HEADING', String(Math.round(s.psi * R2D) % 360 || 360).padStart(3, '0'), '°', '#fff'],
      ['CLIMB', (s.vs > 0 ? '+' : '') + Math.round(s.vs / 50) * 50, 'ft/m', s.vs < -1500 ? '#FF6B6B' : '#fff']
    ];
    var bw = 104 * sc, bh = 50 * sc, gap = 8 * sc, tw = boxes.length * bw + (boxes.length - 1) * gap, x0 = (W - tw) / 2, y0 = 10 * sc;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
    boxes.forEach(function (b, i) {
      var x = x0 + i * (bw + gap);
      g.fillStyle = 'rgba(8,18,30,0.62)'; roundRect(g, x, y0, bw, bh, 10 * sc); g.fill();
      g.fillStyle = '#9FB7CC'; g.font = '700 ' + Math.round(10 * sc) + 'px system-ui, sans-serif'; g.fillText(b[0], x + bw / 2, y0 + 12 * sc);
      var txt = b[1] + (b[2] ? ' ' + b[2] : ''), fs = 19 * sc; g.font = '800 ' + Math.round(fs) + 'px ui-monospace, Menlo, Consolas, monospace';
      while (g.measureText(txt).width > bw - 10 * sc && fs > 10) { fs -= 1; g.font = '800 ' + Math.round(fs) + 'px ui-monospace, Menlo, Consolas, monospace'; }
      g.fillStyle = b[3]; g.fillText(txt, x + bw / 2, y0 + 33 * sc);
    });
    // autopilot status line
    var st = ap.on ? '🟢 AUTOPILOT ' + (ap.lat === 'LOC' && ap.loc ? 'LANDING' : ap.lat) + (ap.athr ? ' · SPEED ' + ap.spd : '') + ' · ALT ' + ap.alt.toLocaleString('en-US') : (ac.heli ? 'Collective ' + Math.round(s.thr * 100) + '%' : 'Thrust ' + Math.round(s.thr * 100) + '%');
    g.font = '700 ' + Math.round(13 * sc) + 'px system-ui, sans-serif';
    var w2 = g.measureText(st).width + 24 * sc;
    g.fillStyle = ap.on ? 'rgba(20,83,45,0.75)' : 'rgba(8,18,30,0.55)'; roundRect(g, (W - w2) / 2, y0 + bh + 6 * sc, w2, 24 * sc, 12 * sc); g.fill();
    g.fillStyle = '#fff'; g.fillText(st, W / 2, y0 + bh + 18 * sc);
    g.restore();
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function tape(g, x, y, w, h, val, step, pxPer, unit, bug, sc, limits) {
    g.save(); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, y, w, h);
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    var mid = y + h / 2, ppu = pxPer * (unit === 'kt' ? 1 : 1);
    var range = h / 2 / ppu, from = Math.floor((val - range) / step) * step;
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 1.5; g.textAlign = unit === 'kt' ? 'right' : 'left'; g.font = 'bold ' + Math.round(12 * sc) + 'px ui-monospace, Menlo, monospace';
    if (limits) {   // red band below stall speed and above max speed
      var yS = mid - (limits[0] - val) * ppu, yM = mid - (limits[1] - val) * ppu;
      g.fillStyle = 'rgba(255,60,60,0.75)'; g.fillRect(x + w - 6, yS, 6, y + h - yS); g.fillRect(x + w - 6, y, 6, yM - y); g.fillStyle = '#fff';
    }
    for (var v = from; v <= val + range + step; v += step) {
      if (unit === 'kt' && v < 0) continue;
      var yy = mid - (v - val) * ppu, big = v % (step * (unit === 'kt' ? 2 : 5)) === 0;
      g.beginPath(); if (unit === 'kt') { g.moveTo(x + w - (big ? 14 : 8), yy); g.lineTo(x + w, yy); } else { g.moveTo(x, yy); g.lineTo(x + (big ? 14 : 8), yy); } g.stroke();
      if (big) g.fillText(v, unit === 'kt' ? x + w - 18 : x + 18, yy);
    }
    if (bug !== null && bug !== undefined) {
      var by = Math.max(y + 4, Math.min(y + h - 4, mid - (bug - val) * ppu)); g.fillStyle = '#FF5FD7';
      if (unit === 'kt') { g.fillRect(x + w - 6, by - 5, 6, 10); } else { g.fillRect(x, by - 5, 6, 10); }
    }
    g.restore();
    // current value box
    g.fillStyle = '#000'; g.strokeStyle = '#FFD84A'; g.lineWidth = 2; var bh = 28 * sc;
    g.fillRect(x - 2, mid - bh / 2, w + 4, bh); g.strokeRect(x - 2, mid - bh / 2, w + 4, bh);
    g.fillStyle = '#fff'; g.font = 'bold ' + Math.round(16 * sc) + 'px ui-monospace, Menlo, monospace'; g.textAlign = 'center';
    g.fillText(Math.round(unit === 'ft' ? val / 10 : val) * (unit === 'ft' ? 10 : 1), x + w / 2, mid);
    g.font = Math.round(10 * sc) + 'px system-ui'; g.fillStyle = '#9fd4b5'; g.fillText(unit === 'kt' ? 'SPEED kt' : 'ALT ft', x + w / 2, y - 8 * sc);
    if (bug !== null && bug !== undefined) { g.fillStyle = '#FF5FD7'; g.fillText((unit === 'kt' ? '' : '') + Math.round(bug), x + w / 2, y + h + 9 * sc); }
  }
  function headingTape(g, cx, y, w, h, hdg, bug, sc) {
    g.save(); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(cx - w / 2, y, w, h);
    g.beginPath(); g.rect(cx - w / 2, y, w, h); g.clip();
    var ppd = w / 60; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold ' + Math.round(12 * sc) + 'px ui-monospace, Menlo, monospace';
    for (var d = Math.floor(hdg - 32); d <= hdg + 32; d++) {
      if (d % 5) continue; var x = cx + (d - hdg) * ppd, big = d % 10 === 0;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + (big ? 10 : 5) * sc); g.stroke();
      if (big) { var v = ((d % 360) + 360) % 360, lab = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[v]; g.fillText(lab || String(v / 10).padStart(2, '0'), x, y + 21 * sc); }
    }
    var bx = cx + FS.wrap180(bug - hdg) * ppd; g.fillStyle = '#FF5FD7'; g.fillRect(Math.max(cx - w / 2, Math.min(cx + w / 2 - 8, bx - 4)), y, 8, 7 * sc);
    g.restore();
    g.fillStyle = '#000'; g.strokeStyle = '#FFD84A'; g.lineWidth = 2; g.fillRect(cx - 26 * sc, y - 24 * sc, 52 * sc, 22 * sc); g.strokeRect(cx - 26 * sc, y - 24 * sc, 52 * sc, 22 * sc);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold ' + Math.round(15 * sc) + 'px ui-monospace, Menlo, monospace';
    g.fillText(String(Math.round(hdg) % 360 || 360).padStart(3, '0') + '°', cx, y - 13 * sc);
  }
})();
