// Sky Legend Flight: flight model, autopilot, flight plan and landing check.
// Simplified "3 degrees of freedom" physics (speed, flight path, heading) with lift, drag, thrust and weight,
// plus fly-by-wire style attitude control: the stick sets how fast pitch/bank change, and the aircraft holds
// the attitude when you let go. Units inside: metres, seconds, radians. Shown to the pilot: knots, feet, degrees.
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var D2R = Math.PI / 180, R2D = 180 / Math.PI, G = 9.80665, KT = 0.514444, FT = 0.3048, NM = 1852;
  FS.U = { D2R: D2R, R2D: R2D, G: G, KT: KT, FT: FT, NM: NM };

  // ------------------------------------------------------------------ atmosphere
  function rho(h) { return h < 11000 ? 1.225 * Math.pow(1 - 2.25577e-5 * h, 4.2559) : 0.36392 * Math.exp(-(h - 11000) / 6341.6); }
  FS.rho = rho;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function wrap180(d) { d = (d + 540) % 360 - 180; return d; }
  function wrap360(d) { d = d % 360; return d < 0 ? d + 360 : d; }
  FS.clamp = clamp; FS.wrap180 = wrap180; FS.wrap360 = wrap360;

  // ------------------------------------------------------------------ aircraft (original, generic types)
  // m kg, S wing m², Tmax N (static, sea level), vt m/s (prop thrust fades to 0 here), a = lift slope /rad
  FS.AIRCRAFT = {
    trainer: {
      id: 'trainer', name: 'Cadet Trainer', kind: 'Single-engine piston · learn to fly', m: 1050, S: 16.2, Tmax: 3200, jet: false, vt: 95,
      cd0: 0.032, k: 0.054, a: 4.8, cl0: 0.25, clmax: 1.5, flaps: [['UP', 0, 0], ['10', 0.25, 0.006], ['20', 0.45, 0.014], ['30', 0.6, 0.028]],
      fixedGear: true, gearCd: 0, vr: 55, vref: 65, vmo: 160, qmax: 12, pmax: 35, maxBank: 60, eye: 1.5, len: 8, span: 11,
      cruiseAlt: 5500, cruiseSpd: 105, climbSpd: 75, vs: 700, toFlaps: 1, ldgFlaps: 3, ceiling: 14000, color: '#E9EEF2', accent: '#2F6F8F'
    },
    turboprop: {
      id: 'turboprop', name: 'Monsoon 72 Turboprop', kind: 'Regional twin turboprop · short hops', m: 20000, S: 61, Tmax: 72000, jet: false, vt: 230,
      cd0: 0.028, k: 0.035, a: 5.2, cl0: 0.2, clmax: 1.55, flaps: [['UP', 0, 0], ['15', 0.45, 0.01], ['30', 0.85, 0.03]],
      fixedGear: false, gearCd: 0.015, vr: 110, vref: 118, vmo: 250, qmax: 6, pmax: 15, maxBank: 35, eye: 3, len: 27, span: 27,
      cruiseAlt: 17000, cruiseSpd: 210, climbSpd: 170, vs: 1500, toFlaps: 1, ldgFlaps: 2, ceiling: 25000, color: '#F5F5F0', accent: '#E07A1F'
    },
    jet: {
      id: 'jet', name: 'Legend 320 Jet', kind: 'Twin-jet airliner · fast and high', m: 62000, S: 122.6, Tmax: 230000, jet: true,
      cd0: 0.022, k: 0.045, a: 5.4, cl0: 0.2, clmax: 1.5, flaps: [['UP', 0, 0], ['1', 0.3, 0.004], ['2', 0.55, 0.01], ['3', 0.75, 0.02], ['FULL', 1.0, 0.045]],
      fixedGear: false, gearCd: 0.018, vr: 145, vref: 135, vmo: 340, qmax: 5, pmax: 12, maxBank: 33, eye: 4.5, len: 38, span: 34,
      cruiseAlt: 35000, cruiseSpd: 280, climbSpd: 250, vs: 2000, toFlaps: 2, ldgFlaps: 4, ceiling: 39000, color: '#FFFFFF', accent: '#7B4FD1'
    }
  };

  // ------------------------------------------------------------------ geography helpers (spherical earth)
  var RE = 6371000;
  function dist(lat1, lon1, lat2, lon2) {
    var p1 = lat1 * D2R, p2 = lat2 * D2R, dp = p2 - p1, dl = (lon2 - lon1) * D2R;
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * RE * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function bearing(lat1, lon1, lat2, lon2) {
    var p1 = lat1 * D2R, p2 = lat2 * D2R, dl = (lon2 - lon1) * D2R;
    return wrap360(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * R2D);
  }
  function offset(lat, lon, brgDeg, m) {
    var d = m / RE, b = brgDeg * D2R, p1 = lat * D2R, l1 = lon * D2R;
    var p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
    var l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [p2 * R2D, ((l2 * R2D + 540) % 360) - 180];
  }
  // local east/north metres of (lat,lon) seen from (lat0,lon0) — fine within a few hundred km
  function enu(lat0, lon0, lat, lon) {
    var dl = lon - lon0; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
    return [dl * D2R * RE * Math.cos(lat0 * D2R), (lat - lat0) * D2R * RE];
  }
  FS.geo = { dist: dist, bearing: bearing, offset: offset, enu: enu };

  // ------------------------------------------------------------------ airports (with a 1° grid index for fast lookups)
  FS.airports = []; var grid = {};
  FS.loadAirports = function (rows) {
    FS.airports = rows.map(function (r) {
      var a = { icao: r[0], name: r[1], city: r[2], country: r[3], lat: r[4], lon: r[5], elev: r[6] * FT, big: !!r[7], rwys: [] };
      r[8].forEach(function (w) {
        var len = dist(w[1], w[2], w[4], w[5]), wid = Math.max(18, w[7]);   // threshold-to-threshold length (the listed length can include overruns)
        // each strip can be used in both directions: store both "runway ends" (threshold = where you land)
        a.rwys.push({ id: w[0], lat: w[1], lon: w[2], hdg: bearing(w[1], w[2], w[4], w[5]), far: [w[4], w[5]], len: len, wid: wid, apt: a });
        a.rwys.push({ id: w[3], lat: w[4], lon: w[5], hdg: bearing(w[4], w[5], w[1], w[2]), far: [w[1], w[2]], len: len, wid: wid, apt: a, twin: true });
      });
      var k = Math.floor(a.lat) + ',' + Math.floor(a.lon);
      (grid[k] = grid[k] || []).push(a);
      return a;
    });
  };
  FS.nearbyAirports = function (lat, lon, km) {
    var out = [], r = Math.ceil(km / 100) + 1, la = Math.floor(lat), lo = Math.floor(lon);
    for (var i = -r; i <= r; i++) for (var j = -r; j <= r; j++) {
      var cell = grid[(la + i) + ',' + (((lo + j + 540) % 360) - 180)];
      if (cell) cell.forEach(function (a) { var d = dist(lat, lon, a.lat, a.lon); if (d < km * 1000) out.push({ apt: a, d: d }); });
    }
    return out.sort(function (x, y) { return x.d - y.d; });
  };
  FS.findAirport = function (code) { code = (code || '').toUpperCase(); for (var i = 0; i < FS.airports.length; i++) if (FS.airports[i].icao === code) return FS.airports[i]; return null; };
  // ground height: the nearest airport's elevation (no mountains in this version)
  FS.groundElev = function (lat, lon) { var n = FS.nearbyAirports(lat, lon, 150); return n.length ? n[0].apt.elev : 0; };

  // ------------------------------------------------------------------ the aircraft state
  FS.newFlight = function (opts) {
    var ac = FS.AIRCRAFT[opts.aircraft], dep = opts.depRwy, dest = opts.destRwy;
    var s = {
      ac: ac, lat: dep.lat, lon: dep.lon, h: dep.apt.elev, V: 0, gam: 0, psi: dep.hdg * D2R, th: 0, ph: 0,
      onGround: true, thr: 0, flaps: ac.toFlaps, gear: true, spoilers: false, brake: 0, parking: true, reverse: false, steer: 0,
      stickP: 0, stickR: 0, t: 0, ground: dep.apt.elev, agl: 0, stall: false, crashed: false, landed: false, events: [],
      maxAgl: 0, airTime: 0, dep: dep, dest: dest, trail: [], trailT: 0, alpha: 0, vs: 0, ias: 0, gload: 1,
      ap: { on: false, athr: false, lat: 'HDG', vert: 'ALT', hdg: Math.round(dep.hdg), alt: Math.min(ac.cruiseAlt, ac.ceiling), vs: ac.vs, spd: ac.climbSpd,
            appArmed: false, loc: false, gs: false, flare: false, retard: false, wp: 0, thrI: 0 },
      route: buildRoute(dep, dest, ac)
    };
    // start in the air on a 10 NM final, or at cruise half-way
    if (opts.start === 'final' && dest) placeOnFinal(s, dest, 10);
    else if (opts.start === 'cruise' && dest) placeCruise(s);
    s.ground = FS.groundElev(s.lat, s.lon); s.agl = s.h - s.ground;
    return s;
  };
  function buildRoute(dep, dest, ac) {
    var r = [];
    var d1 = offset(dep.lat, dep.lon, dep.hdg, 5 * NM);
    r.push({ name: dep.apt.icao + ' ' + dep.id, lat: dep.lat, lon: dep.lon, kind: 'rwy' });
    r.push({ name: 'DEP', lat: d1[0], lon: d1[1], kind: 'wp' });
    if (dest) {
      var back = wrap360(dest.hdg + 180), iff = offset(dest.lat, dest.lon, back, 15 * NM), faf = offset(dest.lat, dest.lon, back, 6 * NM);
      r.push({ name: 'IF', lat: iff[0], lon: iff[1], kind: 'wp', alt: 4000 + dest.apt.elev / FT });
      r.push({ name: 'FAF', lat: faf[0], lon: faf[1], kind: 'wp', alt: 2000 + dest.apt.elev / FT });
      r.push({ name: dest.apt.icao + ' ' + dest.id, lat: dest.lat, lon: dest.lon, kind: 'rwy' });
    }
    return r;
  }
  function placeOnFinal(s, rw, nm) {
    var back = wrap360(rw.hdg + 180), p = offset(rw.lat, rw.lon, back, nm * NM), ac = s.ac;
    s.lat = p[0]; s.lon = p[1]; s.h = rw.apt.elev + nm * NM * Math.tan(3 * D2R) + 60; s.psi = rw.hdg * D2R;
    s.V = (ac.vref + 15) * KT; s.onGround = false; s.parking = false; s.gear = true; s.flaps = ac.ldgFlaps;
    s.gam = -3 * D2R; s.th = s.gam + 4 * D2R; s.thr = 0.45; s.ap.wp = s.route.length - 2; s.ap.hdg = Math.round(rw.hdg);
    s.ap.alt = Math.round((s.h / FT) / 100) * 100; s.ap.spd = ac.vref + 5;
  }
  function placeCruise(s) {
    var a = s.route[1], b = s.route[2], ac = s.ac;
    var m = [(a.lat + b.lat) / 2, (a.lon + b.lon) / 2];
    s.lat = m[0]; s.lon = m[1]; s.h = ac.cruiseAlt * FT; s.psi = bearing(m[0], m[1], b.lat, b.lon) * D2R;
    var sig = rho(s.h) / 1.225; s.V = ac.cruiseSpd * KT / Math.sqrt(sig);
    s.onGround = false; s.parking = false; s.gear = ac.fixedGear; s.flaps = 0; s.thr = 0.7; s.th = 2.5 * D2R;
    s.ap.wp = 2; s.ap.alt = ac.cruiseAlt; s.ap.spd = ac.cruiseSpd; s.ap.hdg = Math.round(s.psi * R2D);
    s.ap.on = true; s.ap.athr = true; s.ap.lat = 'NAV'; s.ap.vert = 'ALT'; s.ap.thrI = 0.7;
  }

  // ------------------------------------------------------------------ aerodynamics
  function liftCoef(ac, alpha, flaps, s) {
    var fl = ac.flaps[flaps][1], clmax = ac.clmax + fl, as = (clmax - ac.cl0 - fl) / ac.a;
    var cl = ac.cl0 + fl + ac.a * alpha;
    s.stall = !s.onGround && alpha > as;
    if (alpha > as) cl = Math.max(0.3, clmax - 3 * (alpha - as));
    if (alpha < -0.2) cl = ac.cl0 + fl + ac.a * -0.2;
    return cl;
  }
  function thrust(ac, s, sig) {
    var thr = s.thr;
    if (ac.jet) { var T = ac.Tmax * (0.03 + 0.97 * thr) * Math.pow(sig, 0.75) * (1 - 0.3 * s.V / 300); }
    else T = ac.Tmax * thr * Math.pow(sig, 0.7) * Math.max(0, 1 - s.V / ac.vt);
    if (s.reverse && s.onGround) T = -0.4 * ac.Tmax * thr;
    return T;
  }
  FS.vstall = function (s, flaps) {
    var ac = s.ac, cl = ac.clmax + ac.flaps[flaps === undefined ? s.flaps : flaps][1];
    return Math.sqrt(2 * ac.m * G / (1.225 * ac.S * cl)) / KT;     // knots, as indicated airspeed
  };

  // ------------------------------------------------------------------ one physics step
  FS.step = function (s, dt) {
    if (s.crashed || s.done) return;
    var ac = s.ac, W = ac.m * G, sig = rho(s.h) / 1.225, rh = rho(s.h);
    var stickP = s.stickP, stickR = s.stickR;
    if (s.ap.on) autopilot(s, dt); else { s.apP = 0; s.apR = 0; }
    var cmdP = s.ap.on ? s.apP : stickP, cmdR = s.ap.on ? s.apR : stickR;
    if (s.ap.athr) autothrottle(s, dt);

    // attitude (fly-by-wire style rate command)
    var vr = ac.vr * KT;
    if (s.onGround) {
      s.ph = 0;
      if (s.V > vr * 0.85 || s.th > 0.001) s.th = clamp(s.th + cmdP * ac.qmax * D2R * dt, 0, 15 * D2R);
      else s.th = 0;
      if (s.th > 11 * D2R && ac.jet) warn(s, 'TAIL STRIKE RISK');
    } else {
      s.th = clamp(s.th + cmdP * ac.qmax * D2R * dt, -25 * D2R, 30 * D2R);
      s.ph = clamp(s.ph + cmdR * ac.pmax * D2R * dt, -67 * D2R, 67 * D2R);
    }
    var alpha = s.th - s.gam; s.alpha = alpha;
    var q = 0.5 * rh * s.V * s.V;
    var cl = liftCoef(ac, alpha, s.flaps, s);
    if (s.spoilers) cl -= s.onGround ? cl * 0.8 : 0.15;
    var cd = ac.cd0 + ac.k * cl * cl + ac.flaps[s.flaps][2] + (s.gear && !ac.fixedGear ? ac.gearCd : 0) + (s.spoilers ? (s.onGround ? 0.08 : 0.03) : 0);
    var L = q * ac.S * cl, Dr = q * ac.S * cd, T = thrust(ac, s, sig);

    if (s.onGround) {
      var N = Math.max(0, W - L), mu = 0.015 + (s.parking ? 0.5 : s.brake * 0.4);
      var fr = N * mu * (s.V > 0.05 ? 1 : 0);
      var acc = (T - Dr - fr) / ac.m;
      if (s.V <= 0.05 && Math.abs(T) <= N * mu) { acc = 0; s.V = 0; }
      s.V = Math.max(0, s.V + acc * dt);
      // nose-wheel steering: strong at low speed, gentle at high speed
      var steerRate = (s.V < 25 ? 25 : 6) * Math.min(1, s.V / 3) * s.steer;
      s.psi += steerRate * D2R * dt;
      s.gam = 0; s.h = s.ground;
      s.gload = 1;
      if (L > W * 1.02 && s.th > 0) { s.onGround = false; s.gam = 0.01; s.h = s.ground + 0.3; s.events.push({ t: s.t, e: 'liftoff', v: s.V / KT }); }
    } else {
      var V = Math.max(s.V, 15), m = ac.m;
      var dV = (T * Math.cos(alpha) - Dr) / m - G * Math.sin(s.gam);
      var dGam = (L * Math.cos(s.ph) + T * Math.sin(alpha) - W * Math.cos(s.gam)) / (m * V);
      var dPsi = (L * Math.sin(s.ph)) / (m * V * Math.max(0.2, Math.cos(s.gam)));
      s.V = Math.max(0, s.V + dV * dt);
      s.gam = clamp(s.gam + dGam * dt, -1.2, 1.2);
      s.psi += dPsi * dt;
      s.h += s.V * Math.sin(s.gam) * dt;
      s.gload = L / W;
      s.airTime += dt;
    }
    s.psi = ((s.psi % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    // move over the earth
    var gs = s.V * Math.cos(s.gam), dn = gs * Math.cos(s.psi) * dt, de = gs * Math.sin(s.psi) * dt;
    s.lat += dn / RE * R2D; s.lon += de / (RE * Math.cos(s.lat * D2R)) * R2D;
    if (s.lon > 180) s.lon -= 360; if (s.lon < -180) s.lon += 360;
    s.t += dt;
    s.groundT = (s.groundT || 0) - dt;
    if (s.groundT <= 0) { s.groundT = 1; s.ground = FS.groundElev(s.lat, s.lon); }
    s.agl = s.h - s.ground; s.maxAgl = Math.max(s.maxAgl, s.agl);
    s.vs = s.onGround ? 0 : s.V * Math.sin(s.gam) / FT * 60;      // ft/min
    s.ias = s.V * Math.sqrt(sig) / KT;                            // knots
    if (!s.onGround && s.agl < 0) touchdown(s);
    if (!s.onGround && s.ap.on && (s.stall || s.ias > ac.vmo + 15)) disconnectAP(s, s.stall ? 'STALL' : 'OVERSPEED');
    // breadcrumb trail for the map
    s.trailT -= dt;
    if (s.trailT <= 0) { s.trailT = 5; s.trail.push([s.lat, s.lon]); if (s.trail.length > 800) s.trail.shift(); }
  };

  function warn(s, w) { s.warn = w; s.warnT = 2; }

  // ------------------------------------------------------------------ touchdown: landing or crash?
  function touchdown(s) {
    var ac = s.ac, vs = s.V * Math.sin(s.gam) / FT * 60, bank = Math.abs(s.ph * R2D), pitch = s.th * R2D;
    s.h = s.ground; s.agl = 0;
    var rw = runwayUnder(s), why = null;
    if (!s.gear) why = 'Landed with the landing gear UP';
    else if (vs < -1000) why = 'Touched down far too hard (' + Math.round(vs) + ' ft/min)';
    else if (bank > 12) why = 'A wing hit the ground (bank ' + Math.round(bank) + '°)';
    else if (pitch < -4) why = 'Nose-first touchdown';
    else if (!rw && s.V > 50 * KT && s.maxAgl > 30) why = 'Landed off the runway';
    if (why) { s.crashed = true; s.crashWhy = why; s.V = 0; return; }
    s.onGround = true; s.gam = 0; s.ph = 0;
    if (s.maxAgl > 15 && s.airTime > 5) {
      s.landed = true;
      s.landing = { vs: vs, rw: rw, ias: s.ias, t: s.t, bank: bank };
      if (s.ap.on) disconnectAP(s, null);
      s.ap.athr = false; s.ap.appArmed = false; s.ap.loc = false; s.ap.gs = false; s.ap.flare = false; s.ap.retard = false;
      s.events.push({ t: s.t, e: 'touchdown' });
    }
  }
  // is the aircraft over a runway? returns {rw, along (m from threshold), cross (m)}
  function runwayUnder(s) {
    var best = null;
    FS.nearbyAirports(s.lat, s.lon, 8).forEach(function (n) {
      n.apt.rwys.forEach(function (r) {
        if (r.twin) return;
        var p = enu(r.lat, r.lon, s.lat, s.lon), h = r.hdg * D2R;
        var along = p[0] * Math.sin(h) + p[1] * Math.cos(h), cross = p[0] * Math.cos(h) - p[1] * Math.sin(h);
        if (along > -60 && along < r.len + 60 && Math.abs(cross) < r.wid / 2 + 8) {
          // which end are we landing on? use the direction of travel
          var head = Math.abs(wrap180(s.psi * R2D - r.hdg)) < 90;
          var use = head ? r : FS.twinOf(r), al = head ? along : r.len - along;
          if (!best || Math.abs(cross) < Math.abs(best.cross)) best = { rw: use, along: al, cross: head ? cross : -cross };
        }
      });
    });
    return best;
  }
  FS.runwayUnder = runwayUnder;
  FS.twinOf = function (r) { var rs = r.apt.rwys; for (var i = 0; i < rs.length; i++) if (rs[i] !== r && rs[i].lat === r.far[0] && rs[i].lon === r.far[1]) return rs[i]; return r; };

  // landing report: grade from vertical speed, centre-line and touchdown zone
  FS.landingReport = function (s) {
    var L = s.landing, vs = Math.abs(L.vs), grade, words;
    if (vs <= 120) { grade = 'A+'; words = 'Butter! Passengers didn\'t even notice.'; }
    else if (vs <= 300) { grade = 'A'; words = 'Smooth, professional landing.'; }
    else if (vs <= 500) { grade = 'B'; words = 'Good, a little firm.'; }
    else if (vs <= 700) { grade = 'C'; words = 'Firm landing. Flare a bit more.'; }
    else { grade = 'D'; words = 'Hard landing! Maintenance will check the aircraft.'; }
    var out = { grade: grade, words: words, vs: Math.round(L.vs), ias: Math.round(L.ias), bank: L.bank.toFixed(1) };
    if (L.rw) {
      out.runway = L.rw.rw.apt.icao + ' runway ' + L.rw.rw.id; out.along = Math.round(L.rw.along); out.cross = L.rw.cross.toFixed(1);
      out.tdz = L.rw.along >= 150 && L.rw.along <= 900;
      out.atDest = s.dest && L.rw.rw.apt === s.dest.apt;
    }
    return out;
  };

  // ------------------------------------------------------------------ autopilot
  // Lateral modes: HDG (fly the selected heading), NAV (follow the flight plan), LOC (runway centre line).
  // Vertical modes: ALT (climb/descend at the selected V/S, then hold the selected altitude), G/S (3° glide slope), FLARE.
  function disconnectAP(s, why) {
    s.ap.on = false; s.ap.flare = false;
    s.apDisc = { t: s.t, why: why || 'AP OFF' };
    s.events.push({ t: s.t, e: 'apdisc', why: why });
  }
  FS.disconnectAP = disconnectAP;
  FS.engageAP = function (s) {
    if (s.onGround || s.agl < 120) return 'Autopilot can be engaged above 400 ft after takeoff.';
    s.ap.on = true; s.apDisc = null;
    if (s.ap.lat === 'LOC' && !s.ap.loc) s.ap.lat = 'HDG';
    return null;
  };
  function locFrame(s, rw) {
    var p = enu(rw.lat, rw.lon, s.lat, s.lon), h = rw.hdg * D2R;
    var along = -(p[0] * Math.sin(h) + p[1] * Math.cos(h));       // metres BEFORE the threshold (on the approach side)
    var cross = p[0] * Math.cos(h) - p[1] * Math.sin(h);           // + = right of the centre line (looking towards the runway)
    return { along: along, cross: cross };
  }
  FS.locFrame = locFrame;
  function autopilot(s, dt) {
    var ap = s.ap, ac = s.ac, rw = s.dest, tgtHdg = ap.hdg, tgtVs;
    // ---- approach: localizer + glide slope capture
    if (ap.appArmed && rw) {
      var f = locFrame(s, rw), hErr = Math.abs(wrap180(s.psi * R2D - rw.hdg));
      if (!ap.loc && f.along > 800 && f.along < 40000 && Math.abs(f.cross) < 2500 && hErr < 70) { ap.loc = true; ap.lat = 'LOC'; s.events.push({ t: s.t, e: 'loc' }); }
      if (ap.loc) {
        var gsAlt = rw.apt.elev + Math.max(0, f.along + 300) * Math.tan(3 * D2R) + 4;   // aims 300 m past the threshold, like a real ILS
        if (!ap.gs && f.along < 30000 && s.h > gsAlt - 40 && Math.abs(f.cross) < 600) { ap.gs = true; ap.vert = 'GS'; s.events.push({ t: s.t, e: 'gs' }); }
        if (ap.gs && s.agl < 11 && !ap.flare) { ap.flare = true; ap.vert = 'FLARE'; }
        if (ap.flare && s.agl < 9) ap.retard = true;
        ap._gsAlt = gsAlt; ap._f = f;
      }
    }
    // ---- lateral
    if (ap.lat === 'LOC' && ap.loc) tgtHdg = rw.hdg - clamp(ap._f.cross * 0.035, -30, 30);
    else if (ap.lat === 'NAV') {
      var wp = s.route[ap.wp];
      if (wp) {
        var d = dist(s.lat, s.lon, wp.lat, wp.lon), brg = bearing(s.lat, s.lon, wp.lat, wp.lon);
        if ((d < 1.2 * NM || (d < 4 * NM && Math.abs(wrap180(brg - s.psi * R2D)) > 100)) && ap.wp < s.route.length - 1) { ap.wp++; wp = s.route[ap.wp]; brg = bearing(s.lat, s.lon, wp.lat, wp.lon); }
        tgtHdg = brg;
      }
    }
    var maxBank = Math.min(25, ac.maxBank), tgtBank = clamp(wrap180(tgtHdg - s.psi * R2D) * 2, -maxBank, maxBank);
    s.apR = clamp((tgtBank - s.ph * R2D) * 0.25, -1, 1);
    // ---- vertical
    var altSel = ap.alt * FT;
    if (ap.vert === 'FLARE') tgtVs = -(0.9 + Math.max(0, s.agl) * 0.18);   // ease the sink rate down to ~180 ft/min
    else if (ap.vert === 'GS') tgtVs = -s.V * Math.sin(3 * D2R) + clamp((ap._gsAlt - s.h) * 0.12, -4, 4);
    else {
      var err = altSel - s.h, rate = Math.max(300, Math.abs(ap.vs)) * FT / 60;
      if (Math.abs(err) < 90) { tgtVs = clamp(err * 0.15, -rate, rate); ap.capture = Math.abs(err) > 6; }
      else { tgtVs = (err > 0 ? 1 : -1) * rate; ap.capture = false; }
      ap.climbing = err > 90 ? 1 : (err < -90 ? -1 : 0);
    }
    // speed protection: never climb into a stall
    var vls = FS.vstall(s) * 1.23;
    if (s.ias < vls && tgtVs > 0) tgtVs *= clamp((s.ias - vls * 0.9) / (vls * 0.1), 0, 1);
    var tgtGam = Math.asin(clamp(tgtVs / Math.max(s.V, 20), -0.35, 0.35));
    var thRate = clamp((tgtGam - s.gam) * 1.2, -3 * D2R, 3 * D2R);       // wanted pitch change, rad/s
    if ((s.th > 18 * D2R && thRate > 0) || (s.th < -12 * D2R && thRate < 0)) thRate = 0;
    s.apP = clamp(thRate / (ac.qmax * D2R), -1, 1);
  }
  function autothrottle(s, dt) {
    var ap = s.ap;
    if (ap.retard) { s.thr = Math.max(0, s.thr - dt * 0.5); return; }
    var err = ap.spd - s.ias;
    ap.thrI = clamp(ap.thrI + err * 0.004 * dt * 10, 0, 1);
    s.thr = clamp(ap.thrI + err * 0.04, 0, 1);
  }

  // ------------------------------------------------------------------ checklists (auto-ticked from the aircraft state)
  FS.checklists = function (s) {
    var ac = s.ac, ias = s.ias, rwy = s.dest, distDest = rwy ? dist(s.lat, s.lon, rwy.lat, rwy.lon) / NM : 999;
    if (s.V > 10 * KT) s.rolled = true;
    var phase = s.landed ? 'after' : (s.onGround ? (!s.rolled ? 'before' : 'takeoff') : (distDest < 25 && s.agl < 3000 * FT ? 'approach' : (s.agl < 1500 * FT && s.airTime < 240 ? 'aftertakeoff' : 'cruise')));
    var L = {
      before: ['Before takeoff', [['Parking brake RELEASED (P)', !s.parking], ['Flaps set for takeoff (' + ac.flaps[ac.toFlaps][0] + ')', s.flaps === ac.toFlaps], ['Spoilers retracted', !s.spoilers], ['Lined up on the runway', !!FS.runwayUnder(s)]]],
      takeoff: ['Takeoff', [['Full thrust', s.thr > 0.9], ['Rotate at ' + ac.vr + ' kt (pull back)', ias > ac.vr || !s.onGround], ['Keep on the centre line', true]]],
      aftertakeoff: ['After takeoff', [['Positive climb', s.vs > 300], ['Gear UP (G)', !s.gear || ac.fixedGear], ['Flaps UP above ' + (ac.jet ? '3,000' : '1,000') + ' ft', s.flaps === 0], ['Autopilot ON (Z) – optional', s.ap.on]]],
      cruise: ['Climb & cruise', [['Gear UP', !s.gear || ac.fixedGear], ['Flaps UP', s.flaps === 0], ['Altitude set on autopilot', true], ['NAV mode follows the magenta line', s.ap.lat === 'NAV' || !s.ap.on]]],
      approach: ['Approach & landing', [['APPR armed (L) to capture the ILS', s.ap.appArmed || !s.ap.on], ['Speed ' + (ac.vref + 5) + ' kt', Math.abs(ias - ac.vref - 5) < 12], ['Flaps ' + ac.flaps[ac.ldgFlaps][0], s.flaps === ac.ldgFlaps], ['Gear DOWN – 3 green (G)', s.gear], ['Spoilers armed / retracted', !s.spoilers]]],
      after: ['After landing', [['Spoilers UP (/)', s.spoilers], ['Brakes (B) to slow down', s.V < 15 * KT], ['Flaps UP', s.flaps === 0]]]
    };
    return { phase: phase, list: L[phase] };
  };
})();
