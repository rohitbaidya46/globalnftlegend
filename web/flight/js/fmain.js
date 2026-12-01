// Sky Legend Flight: menus, controls (keyboard, touch, game controller), autopilot panel, warnings, sounds, reports.
(function () {
  'use strict';
  var FS = window.FS, U = FS.U, D2R = U.D2R, R2D = U.R2D, KT = U.KT, FT = U.FT, NM = U.NM;
  var $ = function (id) { return document.getElementById(id); };
  var S = null, WORLD = null, map = null, paused = false, view = 'cockpit', timeScale = 1, lastOpts = null, reportShown = false;
  var KEY = 'skylegend.flight';
  var prefs = load() || { aircraft: 'jet', dep: 'VABB', depRw: '27', dest: 'VAPO', destRw: '28', start: 'runway', invertP: false, sound: true };
  if (!prefs.gfx) prefs.gfx = 'real';
  if (!prefs.tod) prefs.tod = 'day';
  if (!prefs.hud) prefs.hud = 'simple';
  if (!prefs.wx) prefs.wx = 'clear';
  if (!prefs.callsign) prefs.callsign = 'PILOT-' + Math.floor(100 + Math.random() * 900);
  // famous places: start in the air right there (alt = feet above sea level when there are no real mountains)
  var PLACES = [
    ['📍 Fly near me', null], ['🏔️ Mount Everest', [27.9881, 86.925, 200, 31000]], ['🕌 Taj Mahal', [27.1751, 78.0421, 90, 0]],
    ['🌉 Howrah Bridge', [22.585, 88.3468, 0, 0]], ['🚪 Gateway of India', [18.922, 72.8347, 20, 0]], ['🏜️ Grand Canyon', [36.1, -112.11, 60, 9500]],
    ['🗽 Manhattan', [40.7484, -73.9857, 20, 0]], ['🌁 Golden Gate', [37.8199, -122.4783, 180, 0]], ['🌴 Palm Jumeirah', [25.1124, 55.139, 30, 0]],
    ['⛰️ Matterhorn', [45.9763, 7.6586, 100, 16500]], ['🏙️ Hong Kong', [22.2855, 114.1577, 300, 0]], ['🌊 Rio de Janeiro', [-22.9519, -43.2105, 150, 0]],
    ['🎲 Surprise me', 'random']
  ];
  var TODS = [['dawn', '🌅 Dawn'], ['day', '☀️ Day'], ['dusk', '🌇 Dusk'], ['night', '🌙 Night']];
  var WXS = [['clear', '☀️ Clear'], ['few', '🌤️ Few clouds'], ['scattered', '⛅ Scattered'], ['overcast', '☁️ Overcast'], ['rain', '🌧️ Rain'], ['storm', '⛈️ Storm']];
  var WIND = { clear: [4, 0], few: [7, 0], scattered: [10, 0.5], overcast: [12, 0.8], rain: [16, 1.5], storm: [26, 4] };   // m/s, turbulence
  var CFG = window.FLIGHT_CONFIG || {};
  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { } }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }

  // ================================================================== data
  Promise.all([fetch('data/airports.json').then(function (r) { return r.json(); }), fetch('data/world.json').then(function (r) { return r.json(); })])
    .then(function (d) {
      FS.loadAirports(d[0]); WORLD = d[1];
      map = new FS.MapView($('map'), { onPick: showAptCard });
      map.setWorld(WORLD);
      // satellite map: Google if a key is set, otherwise free satellite photos (no key needed)
      map.freePhotos = prefs.mapPhotos !== false;
      $('mapSat').style.display = ''; $('mapSat').classList.toggle('on', map.freePhotos);
      if (CFG.googleMapsKey) map.useGoogle(CFG.googleMapsKey, $('gmap'), function (err) {
        if (err) { toast(err + ' Using the free satellite photos instead.', 6); return; }
        map.satellite = map.freePhotos; map.dirty = true;
      });
      $('loading').style.display = 'none';
      buildMenu();
      FS.homeReady();               // kid-friendly home screen with the Flight School (fschool.js)
      requestAnimationFrame(loop);
    }).catch(function (e) { $('loadTxt').textContent = 'Could not load the map data. Check your connection and reload. (' + e.message + ')'; });

  function show(id) { $(id).classList.add('show'); }
  function hide(id) { $(id).classList.remove('show'); }
  document.addEventListener('click', function (e) { var c = e.target.closest('[data-close]'); if (c) hide(c.dataset.close); });

  // ================================================================== start menu
  function aptLabel(a) { return a.icao + ' · ' + (a.city || a.name) + ' (' + a.country + ')'; }
  function findApt(txt) { var code = (txt || '').trim().split(/[\s·]/)[0].toUpperCase(); var a = FS.findAirport(code); if (a) return a;
    txt = (txt || '').toLowerCase(); return FS.airports.find(function (x) { return (x.city || '').toLowerCase() === txt || x.name.toLowerCase().indexOf(txt) >= 0 && txt.length > 3; }) || null; }
  function buildMenu() {
    $('aptCount').textContent = fmt(FS.airports.length);
    // one-tap flights for beginners
    var qs = $('quickStart'); qs.innerHTML = '';
    [['✈️ Take off', 'Airliner · Mumbai → Pune', function () { prefs.aircraft = 'jet'; prefs.dep = 'VABB'; prefs.depRw = '27'; prefs.dest = 'VAPO'; prefs.destRw = '28'; prefs.start = 'runway'; prefs.place = null; }],
     ['🛬 Practice landing', 'Airliner · 10 NM from the runway', function () { prefs.aircraft = 'jet'; prefs.dep = 'VABB'; prefs.depRw = '27'; prefs.dest = 'VABB'; prefs.destRw = '27'; prefs.start = 'final'; prefs.place = null; }],
     ['🚁 Helicopter', 'Fly over Kolkata\'s Howrah Bridge', function () { prefs.aircraft = 'heli'; prefs.place = '3'; }],
     ['🏔️ Mount Everest', 'Business jet over the Himalayas', function () { prefs.aircraft = 'bizjet'; prefs.place = '1'; }]
    ].forEach(function (q) {
      var b = document.createElement('button'); b.innerHTML = '<b>' + q[0] + '</b><span>' + q[1] + '</span>';
      b.onclick = function () { q[2](); savePrefs(); buildMenu(); $('flyBtn').click(); }; qs.appendChild(b);
    });
    var acs = $('acs'); acs.innerHTML = '';
    Object.keys(FS.AIRCRAFT).forEach(function (id) {
      var a = FS.AIRCRAFT[id], el = document.createElement('div');
      el.className = 'ac' + (prefs.aircraft === id ? ' sel' : ''); el.dataset.ac = id;
      el.innerHTML = '<b>' + ({ trainer: '🛩️', turboprop: '🛫', jet: '✈️', bizjet: '💼', heavy: '🛬', fighter: '🚀', heli: '🚁' }[id] || '✈️') + ' ' + a.name + '</b><span>' + a.kind + '<br>' +
        (a.heli ? 'Cruise ' + a.cruiseSpd + ' kt · hovers · lands anywhere' : 'Cruise ' + a.cruiseSpd + ' kt at ' + fmt(a.cruiseAlt) + ' ft · rotate ' + a.vr + ' kt') + '</span>';
      el.onclick = function () { prefs.aircraft = id; buildMenu(); };
      acs.appendChild(el);
    });
    var dl = $('aptList'); if (!dl.children.length) FS.airports.forEach(function (a) { var o = document.createElement('option'); o.value = aptLabel(a); dl.appendChild(o); });
    var qr = $('quickRoutes'); qr.innerHTML = '';
    [['VABB', '27', 'VAPO', '28', 'Mumbai → Pune (short)'], ['VIDP', '28', 'VIJP', '27', 'Delhi → Jaipur'], ['VECC', '19R', 'VEBS', '22', 'Kolkata → Bhubaneswar'], ['VOBL', '09L', 'VOMM', '07', 'Bengaluru → Chennai'], ['OMDB', '30R', 'VABB', '27', 'Dubai → Mumbai (long)']]
      .forEach(function (q) { var p = document.createElement('span'); p.className = 'pill'; p.textContent = q[4]; p.onclick = function () { prefs.dep = q[0]; prefs.depRw = q[1]; prefs.dest = q[2]; prefs.destRw = q[3]; prefs.place = null; buildMenu(); }; qr.appendChild(p); });
    document.querySelectorAll('[data-start]').forEach(function (p) { p.style.background = p.dataset.start === prefs.start ? '#1D6FD8' : ''; p.onclick = function () { prefs.start = p.dataset.start; prefs.place = null; buildMenu(); }; });
    document.querySelectorAll('[data-gfx]').forEach(function (p) { p.style.background = p.dataset.gfx === prefs.gfx ? '#1D6FD8' : ''; p.onclick = function () { prefs.gfx = p.dataset.gfx; savePrefs(); buildMenu(); }; });
    pills('places', PLACES.map(function (p, i) { return [String(i), p[0]]; }), prefs.place, function (v) { prefs.place = prefs.place === v ? null : v; buildMenu(); });
    pills('tods', TODS, prefs.tod, function (v) { prefs.tod = v; buildMenu(); });
    pills('wxs', WXS, prefs.wx, function (v) { prefs.wx = v; buildMenu(); });
    $('callIn').value = prefs.callsign;
    $('callIn').onchange = function () { var v = this.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14); prefs.callsign = v || prefs.callsign; this.value = prefs.callsign; savePrefs(); };
    fetch('/api/sky').then(function (r) { return r.json(); }).then(function (j) { $('pilotsNow').textContent = '🟢 ' + j.pilots + ' pilot' + (j.pilots === 1 ? '' : 's') + ' flying right now'; }).catch(function () { });
    if (prefs.place !== null && prefs.place !== undefined) document.querySelectorAll('[data-start]').forEach(function (p) { p.style.background = ''; });
    $('invertP').checked = !!prefs.invertP; $('invertP').onchange = function () { prefs.invertP = this.checked; savePrefs(); };
    fillRoute();
  }
  function pills(id, list, cur, onPick) {
    var el = $(id); el.innerHTML = '';
    list.forEach(function (it) { var p = document.createElement('span'); p.className = 'pill'; p.textContent = it[1]; if (String(cur) === String(it[0])) p.style.background = '#1D6FD8'; p.onclick = function () { onPick(it[0]); }; el.appendChild(p); });
  }
  function fillRunways(sel, apt, want) {
    sel.innerHTML = '';
    if (!apt) return;
    apt.rwys.slice().sort(function (a, b) { return b.len - a.len; }).forEach(function (r) { var o = document.createElement('option'); o.value = r.id; o.textContent = 'Runway ' + r.id + ' · heading ' + Math.round(r.hdg) + '° · ' + fmt(r.len) + ' m'; if (r.id === want) o.selected = true; sel.appendChild(o); });
  }
  function fillRoute() {
    var d = FS.findAirport(prefs.dep), t = FS.findAirport(prefs.dest);
    $('depIn').value = d ? aptLabel(d) : prefs.dep; $('destIn').value = t ? aptLabel(t) : prefs.dest;
    fillRunways($('depRw'), d, prefs.depRw); fillRunways($('destRw'), t, prefs.destRw);
    routeInfo();
  }
  function routeInfo() {
    var d = FS.findAirport(prefs.dep), t = FS.findAirport(prefs.dest), ac = FS.AIRCRAFT[prefs.aircraft];
    if (!d || !t) { $('routeInfo').textContent = 'Type an airport code (like VABB) or a city, and pick it from the list.'; return; }
    var nm = FS.geo.dist(d.lat, d.lon, t.lat, t.lon) / NM, mins = nm / (ac.cruiseSpd * 1.3) * 60 + 15;
    $('routeInfo').textContent = '📏 ' + fmt(nm) + ' NM direct · about ' + fmt(mins) + ' min in the ' + ac.name + (mins > 90 ? ' (tip: use 4× time in cruise)' : '');
  }
  ['depIn', 'destIn'].forEach(function (id) {
    $(id).addEventListener('change', function () { var a = findApt(this.value); if (!a) return; if (id === 'depIn') { prefs.dep = a.icao; prefs.depRw = null; } else { prefs.dest = a.icao; prefs.destRw = null; } fillRoute(); });
  });
  $('depRw').onchange = function () { prefs.depRw = this.value; routeInfo(); };
  $('destRw').onchange = function () { prefs.destRw = this.value; routeInfo(); };
  function nearestRwy(lat, lon) {
    var n = FS.nearbyAirports(lat, lon, 400); if (!n.length) n = [{ apt: FS.airports[0] }];
    var a = (n.find(function (x) { return x.apt.big; }) || n[0]).apt;
    return a.rwys.slice().sort(function (x, y) { return y.len - x.len; })[0];
  }
  function flyPlace(lat, lon, hdg, alt, name) {
    var rw = nearestRwy(lat, lon);
    startFlight(withWeather({ aircraft: prefs.aircraft, depRwy: rw, destRwy: rw, start: 'air', startAt: { lat: lat, lon: lon, hdg: hdg, alt: alt, agl: prefs.aircraft === 'heli' ? 150 : 450, name: name } }));
  }
  function withWeather(o) { var w = WIND[prefs.wx] || [0, 0]; o.wind = { dir: Math.floor(Math.random() * 360), spd: w[0] }; o.turb = w[1]; o.tod = prefs.tod; o.wx = prefs.wx; return o; }
  $('flyBtn').onclick = function () {
    savePrefs();
    if (prefs.place !== null && prefs.place !== undefined) {
      var P = PLACES[+prefs.place];
      if (P[1] === 'random') { var R = PLACES.filter(function (x) { return Array.isArray(x[1]); }); P = R[Math.floor(Math.random() * R.length)]; }
      if (!P[1]) {        // fly near me: ask the browser for the location
        if (!navigator.geolocation) { toast('Location is not available in this browser'); return; }
        toast('Finding your location…');
        navigator.geolocation.getCurrentPosition(function (pos) { flyPlace(pos.coords.latitude, pos.coords.longitude, 0, 0, 'your area'); },
          function () { toast('Location blocked. Allow location for this site, or pick a place.', 5); }, { timeout: 10000 });
        return;
      }
      flyPlace(P[1][0], P[1][1], P[1][2], P[1][3], P[0].replace(/^\S+\s/, '')); return;
    }
    var d = FS.findAirport(prefs.dep), t = FS.findAirport(prefs.dest);
    if (!d) { toast('Choose a departure airport'); return; }
    prefs.depRw = $('depRw').value; prefs.destRw = $('destRw').value; savePrefs();
    var opts = { aircraft: prefs.aircraft, depRwy: d.rwys.find(function (r) { return r.id === prefs.depRw; }) || d.rwys[0],
                 destRwy: t ? (t.rwys.find(function (r) { return r.id === prefs.destRw; }) || t.rwys[0]) : null, start: prefs.start };
    startFlight(withWeather(opts));
  };
  $('helpBtn2').onclick = function () { show('help'); };

  function startFlight(opts) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // so keys go to the game, not the hidden Fly button
    lastOpts = opts; S = FS.newFlight(opts); reportShown = false; paused = false; timeScale = 1; $('btnTime').textContent = '1×';
    hide('menu'); hide('reportOv'); hide('pauseOv');
    map.follow = true; $('mapFollow').classList.add('on'); map.zoom = S.onGround ? 11 : 9; map.highlight = null; $('aptCard').style.display = 'none';
    lastDisc = null; S.apDisc = null;
    updateFcu(); audio.start();
    if ((S.ac.heli || prefs.gfx === 'real') && view === 'cockpit') view = 'chase';   // see your aircraft first
    FS.chase.yaw = 0; FS.chase.pitch = 12 * D2R; FS.chase.zoom = 1;
    // helicopters have no flaps, gear, spoilers or reverse: hide those buttons
    document.querySelectorAll('#quick [data-k=flapsUp],#quick [data-k=flapsDn],#quick [data-k=gear],#quick [data-k=spoil],#quick [data-k=rev]').forEach(function (b) { b.style.display = S.ac.heli ? 'none' : ''; });
    $('thrBox').querySelector('small').textContent = S.ac.heli ? 'COLLECTIVE' : 'THRUST';
    FS.Sky.connect(prefs.callsign, S.ac.id);
    var applyWorld = function () { FS.Globe.setTime(opts.tod || prefs.tod, S.lon); FS.Globe.setWeather(opts.wx || prefs.wx, S); };
    if (prefs.gfx === 'real' && !FS.Globe.ready && !FS.Globe.failed) {
      toast('Loading the 3D world…', 4);
      FS.Globe.load($('globe'), function (err) { if (err) { toast(err + ' · using simple graphics', 6); } else applyWorld(); });
    } else if (FS.Globe.ready) applyWorld();
    if (opts.quiet) { /* Flight School: the instructor explains instead */ }
    else if (S.ac.heli) toast(S.onGround ? 'Raise the collective (+ or the thrust lever) to about ' + Math.round(FS.HOVER(S.ac) * 100) + '% to lift off. Q/E turn the nose.' : 'Hovering. Nose down (↑) to fly forward, Q/E to turn.', 7);
    else toast(opts.startAt ? 'Flying over ' + opts.startAt.name + '. Enjoy the view!' : opts.start === 'runway' ? 'Release the parking brake (P), full thrust, rotate at ' + S.ac.vr + ' kt' : (opts.start === 'final' ? 'Fly the glide slope: watch the PAPI lights. Gear and flaps are down.' : 'Autopilot is flying. Explore the panel!'), 6);
  }

  // ================================================================== controls: keyboard
  var keys = {}, stick = { p: 0, r: 0, tp: 0, tr: 0, touch: false }, holds = { brake: false, rev: false, steerL: false, steerR: false };
  var PITCH_DN = { ArrowUp: 1, KeyW: 1 }, PITCH_UP = { ArrowDown: 1, KeyS: 1 }, ROLL_L = { ArrowLeft: 1, KeyA: 1 }, ROLL_R = { ArrowRight: 1, KeyD: 1 };
  document.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    audio.unlock();
    if (!S) return;
    var k = e.code; keys[k] = true;
    if (PITCH_DN[k] || PITCH_UP[k] || ROLL_L[k] || ROLL_R[k] || k === 'Space' || k === 'Slash' || k === 'PageUp' || k === 'PageDown') e.preventDefault();
    if (e.repeat && !/Equal|Minus|NumpadAdd|NumpadSubtract|PageUp|PageDown|BracketLeft|BracketRight|Comma|Period/.test(k)) return;
    switch (k) {
      case 'Equal': case 'NumpadAdd': case 'PageUp': setThr(e.shiftKey ? 1 : S.thr + 0.05); break;
      case 'Minus': case 'NumpadSubtract': case 'PageDown': setThr(e.shiftKey ? 0 : S.thr - 0.05); break;
      case 'KeyF': act('flapsDn'); break; case 'KeyV': act('flapsUp'); break;
      case 'KeyG': act('gear'); break; case 'Slash': case 'KeyX': act('spoil'); break;
      case 'KeyP': act('park'); break;
      case 'KeyZ': case 'Backspace': toggleAP(k === 'Backspace'); e.preventDefault(); break;
      case 'KeyT': toggleATHR(); break;
      case 'KeyH': setLat('HDG'); break; case 'KeyN': setLat('NAV'); break; case 'KeyL': toggleAPPR(); break;
      case 'BracketLeft': fcu('hdg-'); break; case 'BracketRight': fcu('hdg+'); break;
      case 'Comma': fcu('alt-'); break; case 'Period': fcu('alt+'); break;
      case 'KeyC': toggleView(); break; case 'KeyM': togglePanel(); break;
      case 'Escape': togglePause(); break;
    }
  });
  document.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () { keys = {}; });
  function keyStick(dt) {
    var inv = prefs.invertP ? -1 : 1;
    var tp = ((keys.ArrowDown || keys.KeyS) ? 1 : 0) - ((keys.ArrowUp || keys.KeyW) ? 1 : 0);
    var tr = ((keys.ArrowRight || keys.KeyD) ? 1 : 0) - ((keys.ArrowLeft || keys.KeyA) ? 1 : 0);
    tp *= inv;
    // smooth like a real stick: move towards the key target, spring back when released
    stick.kp = approach(stick.kp || 0, tp, (tp ? 2.5 : 6) * dt);
    stick.kr = approach(stick.kr || 0, tr, (tr ? 3 : 6) * dt);
  }
  function approach(v, t, step) { return v < t ? Math.min(t, v + step) : Math.max(t, v - step); }

  // ================================================================== controls: touch stick and thrust lever
  (function () {
    var el = $('stick'), knob = el.querySelector('i'), id = null;
    function set(e) {
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      knob.style.transform = 'translate(' + x * r.width * 0.32 + 'px,' + y * r.height * 0.32 + 'px)';
      stick.tr = x; stick.tp = (prefs.invertP ? -y : y);       // pull the knob down = nose up (like a real stick)
      stick.touch = true;
    }
    el.addEventListener('pointerdown', function (e) { id = e.pointerId; el.setPointerCapture(id); audio.unlock(); set(e); });
    el.addEventListener('pointermove', function (e) { if (e.pointerId === id) set(e); });
    var end = function (e) { if (e.pointerId !== id) return; id = null; stick.tp = stick.tr = 0; stick.touch = false; knob.style.transform = ''; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    var tb = $('thrBox'), tid = null;
    function setT(e) { var r = tb.getBoundingClientRect(); setThr(1 - (e.clientY - r.top - 10) / (r.height - 20)); }
    tb.addEventListener('pointerdown', function (e) { tid = e.pointerId; tb.setPointerCapture(tid); audio.unlock(); setT(e); });
    tb.addEventListener('pointermove', function (e) { if (e.pointerId === tid) setT(e); });
    tb.addEventListener('pointerup', function () { tid = null; });
  })();
  function setThr(v) {
    if (!S) return;
    if (S.ap.athr) { S.ap.athr = false; flash('A/THR OFF', 'amb', 2.5); audio.chime(1); }
    S.thr = FS.clamp(v, 0, 1);
  }
  // quick buttons (hold buttons: brakes, reverse, steering)
  document.querySelectorAll('#quick button').forEach(function (b) {
    var k = b.dataset.k;
    if (b.classList.contains('hold')) {
      var on = function (e) { e.preventDefault(); holds[k] = true; b.classList.add('held'); audio.unlock(); };
      var off = function () { holds[k] = false; b.classList.remove('held'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    } else b.addEventListener('click', function () { act(k); });
  });
  function act(k) {
    if (!S) return;
    var ac = S.ac;
    switch (k) {
      case 'flapsDn': if (ac.heli) { toast('Helicopters have no flaps'); break; } if (S.flaps < ac.flaps.length - 1) { S.flaps++; toast('Flaps ' + ac.flaps[S.flaps][0]); audio.click(); } break;
      case 'flapsUp': if (S.flaps > 0) { S.flaps--; toast('Flaps ' + ac.flaps[S.flaps][0]); audio.click(); } break;
      case 'gear':
        if (ac.fixedGear) { toast('This aircraft has fixed landing gear'); break; }
        if (S.onGround) { toast('The gear stays down on the ground'); break; }
        S.gear = !S.gear; S.gearT = 4; toast(S.gear ? 'Gear DOWN' : 'Gear UP'); audio.click(); break;
      case 'spoil': S.spoilers = !S.spoilers; toast(S.spoilers ? 'Spoilers / speedbrake OUT' : 'Spoilers IN'); audio.click(); break;
      case 'park': S.parking = !S.parking; toast(S.parking ? 'Parking brake SET' : 'Parking brake RELEASED'); audio.click(); break;
    }
  }

  // ================================================================== controls: game controller
  var padPrev = {};
  function gamepad(dt) {
    var pads = navigator.getGamepads ? navigator.getGamepads() : [], p = null;
    for (var i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) { p = pads[i]; break; }
    if (!p || !S) return null;
    var dz = function (v) { return Math.abs(v) < 0.12 ? 0 : v; };
    var out = { r: dz(p.axes[0] || 0), p: dz(p.axes[1] || 0) * (prefs.invertP ? -1 : 1) };
    var btn = function (i) { return p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5); };
    var press = function (i) { var b = btn(i), was = padPrev[i]; padPrev[i] = b; return b && !was; };
    var rt = p.buttons[7] ? p.buttons[7].value : 0, lt = p.buttons[6] ? p.buttons[6].value : 0;
    if (rt > 0.05 || lt > 0.05) setThr(S.thr + (rt - lt) * dt * 0.8);
    holds.padBrake = btn(0);
    if (press(1)) act('gear'); if (press(2)) act('flapsUp'); if (press(3)) act('flapsDn');
    if (press(4)) toggleAP(); if (press(5)) toggleATHR(); if (press(9)) togglePause();
    return out;
  }

  // ================================================================== autopilot panel
  var altStep = 1000;
  function fcu(k) {
    if (!S) return; var ap = S.ap;
    if (k === 'spd+') ap.spd = Math.min(S.ac.vmo, ap.spd + 5); if (k === 'spd-') ap.spd = Math.max(Math.round(FS.vstall(S, 0) * 0.8), ap.spd - 5);
    if (k === 'hdg+') ap.hdg = FS.wrap360(ap.hdg + 5) || 360; if (k === 'hdg-') ap.hdg = FS.wrap360(ap.hdg - 5) || 360;
    if (k === 'alt+') ap.alt = Math.min(S.ac.ceiling, ap.alt + altStep); if (k === 'alt-') ap.alt = Math.max(1000, ap.alt - altStep);
    if (k === 'vs+') ap.vs = Math.min(4000, ap.vs + 100); if (k === 'vs-') ap.vs = Math.max(300, ap.vs - 100);
    audio.click(0.3); updateFcu();
  }
  document.querySelectorAll('[data-fcu]').forEach(function (b) {
    var t = null, rep = function () { fcu(b.dataset.fcu); };
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); rep(); t = setInterval(rep, 140); setTimeout(function () { }, 0); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, function () { clearInterval(t); }); });
  });
  $('altStep').onclick = function () { altStep = altStep === 1000 ? 100 : 1000; this.textContent = '×' + altStep; };
  $('apBtn').onclick = function () { toggleAP(); };
  $('apDisc').onclick = function () { if (S && S.ap.on) toggleAP(true); else if (S) { S.ap.athr = false; toast('Autopilot already off'); updateFcu(); } };
  $('athrBtn').onclick = toggleATHR;
  $('hdgBtn').onclick = function () { setLat('HDG'); };
  $('navBtn').onclick = function () { setLat('NAV'); };
  $('apprBtn').onclick = toggleAPPR;
  function toggleAP(forceOff) {
    if (!S) return;
    if (S.ap.on || forceOff) { if (S.ap.on) FS.disconnectAP(S, 'AP OFF'); }
    else { var err = FS.engageAP(S); if (err) toast(err); else { toast('Autopilot ON'); audio.click(); } }
    updateFcu();
  }
  function toggleATHR() {
    if (!S) return; var ap = S.ap;
    if (ap.athr) { ap.athr = false; flash('A/THR OFF', 'amb', 2.5); audio.chime(1); }
    else { if (S.onGround) { toast('Autothrottle: engage it after takeoff'); return; } ap.athr = true; ap.thrI = S.thr; toast('Autothrottle ON: holds ' + ap.spd + ' kt'); }
    updateFcu();
  }
  function setLat(m) {
    if (!S) return;
    if (m === 'NAV' && !S.route[S.ap.wp]) { toast('No route'); return; }
    S.ap.lat = m; if (m === 'HDG') { S.ap.loc = false; } toast(m === 'NAV' ? 'NAV: following the magenta route' : 'HDG: flying heading ' + S.ap.hdg + '°'); updateFcu();
  }
  function toggleAPPR() {
    if (!S || !S.dest) { toast('No destination runway'); return; }
    var ap = S.ap; ap.appArmed = !ap.appArmed;
    if (!ap.appArmed) { ap.loc = false; ap.gs = false; ap.flare = false; ap.retard = false; if (ap.lat === 'LOC') ap.lat = 'HDG'; if (ap.vert !== 'ALT') ap.vert = 'ALT'; toast('Approach mode OFF'); }
    else toast('APPR armed: will capture the localizer and glide slope of ' + S.dest.apt.icao + ' ' + S.dest.id);
    updateFcu();
  }
  function updateFcu() {
    if (!S) return; var ap = S.ap;
    $('vSpd').textContent = ap.spd; $('vHdg').textContent = String(ap.hdg).padStart(3, '0'); $('vAlt').textContent = fmt(ap.alt); $('vVs').textContent = fmt(ap.vs);
    $('apBtn').classList.toggle('on', ap.on); $('athrBtn').classList.toggle('on', ap.athr);
    $('hdgBtn').classList.toggle('on', ap.lat === 'HDG'); $('navBtn').classList.toggle('on', ap.lat === 'NAV'); $('apprBtn').classList.toggle('on', ap.appArmed);
    $('apState').textContent = (ap.on ? 'AP ON' : 'AP OFF') + (ap.athr ? ' · A/THR' : '');
    $('apState').style.color = ap.on ? '#86EFAC' : '';
  }

  // ================================================================== chat with other pilots
  function renderChat(m) {
    var log = $('chatLog'); log.innerHTML = '';
    FS.Sky.chat.slice(-30).forEach(function (c) {
      var d = document.createElement('div'), b = document.createElement('b'); b.textContent = c.name; d.appendChild(b); d.appendChild(document.createTextNode(c.text));
      if (c.name === FS.Sky.name) d.className = 'me'; log.appendChild(d);
    });
    log.scrollTop = log.scrollHeight;
    if (m && m.name !== FS.Sky.name && !$('chat').classList.contains('show')) { toast('💬 ' + m.name + ': ' + m.text, 4); $('btnChat').classList.add('on'); }
  }
  FS.Sky.onChat = renderChat;
  FS.Sky.onCount = function (n) { $('btnPilots').textContent = '🟢 ' + n; };
  function toggleChat(open) {
    var c = $('chat'), on = open === undefined ? !c.classList.contains('show') : open;
    c.classList.toggle('show', on); $('btnChat').classList.remove('on');
    if (on) { renderChat(); $('chatIn').focus(); } else $('chatIn').blur();
  }
  function sendChat() { var v = $('chatIn').value; if (v.trim()) { FS.Sky.say(v); $('chatIn').value = ''; } }
  $('btnChat').onclick = function () { toggleChat(); };
  $('btnPilots').onclick = function () { toast('🟢 ' + FS.Sky.n + ' pilots flying now. Others near you show as white aircraft with their callsign.', 4); };
  $('chatSend').onclick = sendChat;
  $('chatIn').addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { sendChat(); } if (e.key === 'Escape') toggleChat(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && S && e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') { e.preventDefault(); toggleChat(true); } });

  // ================================================================== view buttons
  function toggleView() { view = view === 'cockpit' ? 'chase' : 'cockpit'; toast(view === 'cockpit' ? 'Cockpit view' : 'Chase view'); }
  function togglePanel() { $('side').classList.toggle('open'); }
  function togglePause() {
    if (!S || S.crashed || reportShown) return;
    paused = !paused; if (paused) show('pauseOv'); else hide('pauseOv');
  }
  $('btnView').onclick = toggleView;
  $('btnHud').onclick = function () { prefs.hud = prefs.hud === 'simple' ? 'full' : 'simple'; savePrefs(); toast(prefs.hud === 'simple' ? 'Simple display' : 'Full pilot instruments'); };
  // drag on the view to look around your aircraft (chase view); wheel / pinch to zoom; double-tap to reset
  (function () {
    var vc = $('view'), pts = {}, lastTap = 0;
    vc.addEventListener('pointerdown', function (e) { pts[e.pointerId] = [e.clientX, e.clientY]; vc.setPointerCapture(e.pointerId);
      var now = performance.now(); if (now - lastTap < 300) { FS.chase.yaw = 0; FS.chase.pitch = 12 * D2R; FS.chase.zoom = 1; } lastTap = now; });
    vc.addEventListener('pointermove', function (e) {
      var p = pts[e.pointerId]; if (!p) return; var ids = Object.keys(pts);
      if (ids.length === 2) { var o = pts[ids[0] === String(e.pointerId) ? ids[1] : ids[0]], d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); if (d0 > 10) FS.chase.zoom = FS.clamp(FS.chase.zoom * d0 / d1, 0.35, 6); }
      else { if (view !== 'chase') { view = 'chase'; } FS.chase.yaw += (e.clientX - p[0]) * 0.006; FS.chase.pitch = FS.clamp(FS.chase.pitch + (e.clientY - p[1]) * 0.004, -0.15, 1.3); }
      pts[e.pointerId] = [e.clientX, e.clientY];
    });
    var up = function (e) { delete pts[e.pointerId]; };
    vc.addEventListener('pointerup', up); vc.addEventListener('pointercancel', up);
    vc.addEventListener('wheel', function (e) { e.preventDefault(); FS.chase.zoom = FS.clamp(FS.chase.zoom * Math.pow(1.0015, e.deltaY), 0.35, 6); }, { passive: false });
  })(); $('btnPanel').onclick = togglePanel; $('btnPause').onclick = togglePause;
  $('resumeBtn').onclick = togglePause;
  $('restartBtn').onclick = function () { if (lastOpts) startFlight(lastOpts); };
  $('newBtn2').onclick = $('btnNew').onclick = function () { paused = false; hide('pauseOv'); hide('reportOv'); S = null; FS.school.stop(); FS.showHome(); };
  $('menuHome').onclick = function () { hide('menu'); FS.showHome(); };
  $('btnHelp').onclick = function () { show('help'); };
  $('btnSound').onclick = function () { prefs.sound = !prefs.sound; savePrefs(); this.textContent = prefs.sound ? '🔊' : '🔇'; audio.apply(); };
  $('btnSound').textContent = prefs.sound ? '🔊' : '🔇';
  $('btnTime').onclick = function () {
    if (!S) return;
    if (!timeOk()) { toast('Faster time works only above 10,000 ft or with the autopilot on, away from airports'); return; }
    timeScale = timeScale === 1 ? 2 : (timeScale === 2 ? 4 : (timeScale === 4 ? 8 : 1)); this.textContent = timeScale + '×';
  };
  function timeOk() { if (!S || S.onGround) return false; var dd = S.dest ? FS.geo.dist(S.lat, S.lon, S.dest.lat, S.dest.lon) / NM : 999; return (S.agl > 3000 || S.ap.on) && dd > 30; }
  $('mapIn').onclick = function () { map.zoomBy(1); }; $('mapOut').onclick = function () { map.zoomBy(-1); };
  $('mapFollow').onclick = function () { map.follow = !map.follow; this.classList.toggle('on', map.follow); };
  $('mapSat').onclick = function () {
    map.freePhotos = !map.freePhotos; if (map.gmap) map.satellite = map.freePhotos;
    prefs.mapPhotos = map.freePhotos; savePrefs(); this.classList.toggle('on', map.freePhotos); map.dirty = true;
    toast(map.freePhotos ? 'Satellite map' : 'Simple map');
  };

  // ================================================================== map airport card
  function showAptCard(a) {
    map.highlight = a; var c = $('aptCard');
    var rws = a.rwys.slice().sort(function (x, y) { return y.len - x.len; });
    c.innerHTML = '<b>' + a.icao + '</b> · ' + a.name + '<br><span style="color:#567">' + (a.city || '') + ' · elevation ' + fmt(a.elev / FT) + ' ft · ' + rws.length + ' runway ends</span><br>' +
      (S ? '<select id="cardRw" style="background:#fff;color:#123;border-color:#99c;min-height:30px;margin-top:4px">' + rws.map(function (r) { return '<option value="' + r.id + '">RWY ' + r.id + ' (' + Math.round(r.hdg) + '°, ' + fmt(r.len) + ' m)</option>'; }).join('') + '</select> <button id="cardGo">Fly here ✈</button>' : '') +
      ' <button id="cardX">✕</button>';
    c.style.display = 'block';
    $('cardX').onclick = function () { c.style.display = 'none'; map.highlight = null; };
    if (S) $('cardGo').onclick = function () {
      var rw = a.rwys.find(function (r) { return r.id === $('cardRw').value; });
      reroute(rw); c.style.display = 'none'; map.highlight = null;
    };
  }
  function reroute(rw) {
    var back = FS.wrap360(rw.hdg + 180), iff = FS.geo.offset(rw.lat, rw.lon, back, 15 * NM), faf = FS.geo.offset(rw.lat, rw.lon, back, 6 * NM);
    S.dest = rw; S.ap.appArmed = false; S.ap.loc = false; S.ap.gs = false;
    S.route = [{ name: 'NOW', lat: S.lat, lon: S.lon, kind: 'wp' }, { name: 'IF', lat: iff[0], lon: iff[1], kind: 'wp' }, { name: 'FAF', lat: faf[0], lon: faf[1], kind: 'wp' }, { name: rw.apt.icao + ' ' + rw.id, lat: rw.lat, lon: rw.lon, kind: 'rwy' }];
    S.ap.wp = 1; toast('New destination: ' + rw.apt.icao + ' runway ' + rw.id + '. Press NAV to follow the route.');
  }

  // ================================================================== warnings + messages
  var flashUntil = 0, toastUntil = 0, lastDisc = null;
  function flash(text, cls, secs) { var w = $('warn'); w.textContent = text; w.className = cls; w.style.display = 'block'; flashUntil = performance.now() + secs * 1000; }
  function toast(text, secs) { var t = $('toast'); t.textContent = text; t.style.display = 'block'; toastUntil = performance.now() + (secs || 2.5) * 1000; }
  function warnings() {
    var s = S, ac = s.ac, w = null;
    if (s.apDisc && s.apDisc !== lastDisc) {       // autopilot just disconnected
      lastDisc = s.apDisc; audio.chime(3);
      flash('AP DISCONNECT' + (s.apDisc.why && s.apDisc.why !== 'AP OFF' ? ' · ' + s.apDisc.why : ''), 'red', 3); updateFcu(); return;
    }
    if (performance.now() < flashUntil) return;
    if (s.stall) w = ['STALL · lower the nose, add thrust', 'red'];
    else if (s.ias > ac.vmo + 5) w = ['OVERSPEED', 'red'];
    else if (!s.onGround && s.agl < 600 && s.vs < -Math.max(1500, s.agl / FT * 2.5)) w = ['SINK RATE · PULL UP', 'red'];
    else if (!s.onGround && !ac.fixedGear && !s.gear && s.agl < 800 * FT && s.vs < -200) w = ['GEAR NOT DOWN', 'red'];
    else if (s.onGround && s.parking && s.thr > 0.3) w = ['PARKING BRAKE ON · press P', 'amb'];
    else if (s.warn && s.warnT > 0) w = [s.warn, 'amb'];
    var el = $('warn');
    if (w) { el.textContent = w[0]; el.className = w[1]; el.style.display = 'block'; } else el.style.display = 'none';
    audio.stallHorn(!!(s.stall || (w && /PULL UP|GEAR NOT/.test(w[0]))));
  }

  // ================================================================== panels: systems strip, checklist, info
  function systems() {
    var s = S, ac = s.ac, gearCls = ac.fixedGear || (s.gear && !(s.gearT > 0)) ? 'dn' : (s.gearT > 0 ? 'tr' : '');
    var chips = [
      ['THRUST', Math.round(s.thr * 100) + '%' + (s.reverse ? ' REV' : '')],
      ['FLAPS', ac.flaps[s.flaps][0]],
      ['GEAR', ac.fixedGear ? 'FIXED' : '<span class="g3"><i class="' + gearCls + '"></i><i class="' + gearCls + '"></i><i class="' + gearCls + '"></i></span>'],
      ['SPOILERS', s.spoilers ? '<span style="color:#FFB020">OUT</span>' : 'IN'],
      ['BRAKES', s.parking ? '<span style="color:#EF4444">PARK</span>' : (s.brake > 0.1 ? '<span style="color:#FFB020">ON</span>' : 'OFF')],
      ['G/S', s.dest && !s.onGround && !ac.heli ? papiText(s) : '—']
    ];
    var html = chips.map(function (c) { return '<div class="chip"><small>' + c[0] + '</small>' + c[1] + '</div>'; }).join('');
    if ($('sys')._h !== html) { $('sys').innerHTML = html; $('sys')._h = html; }
    // the buttons also show the current state (handy on small screens where the status chips are hidden)
    var lab = { flapsUp: 'FLAP− ' + ac.flaps[s.flaps][0], flapsDn: 'FLAP+', gear: ac.fixedGear ? 'GEAR FIX' : (s.gear ? 'GEAR DN' : 'GEAR UP'), spoil: s.spoilers ? 'SPOIL OUT' : 'SPOIL', park: s.parking ? 'P-BRK ON' : 'P-BRK' };
    document.querySelectorAll('#quick button').forEach(function (b) { var t = lab[b.dataset.k]; if (t && b.textContent !== t) b.textContent = t; b.style.color = (b.dataset.k === 'park' && s.parking) || (b.dataset.k === 'spoil' && s.spoilers) ? '#FFB020' : ''; });
    var p = Math.round(s.thr * 100); $('thrPct').textContent = p + '%';
    $('thrFill').style.height = 'calc(' + p + '% - 8px)'; $('thrHandle').style.bottom = 'calc(' + (p / 100) + ' * (100% - 24px))';
  }
  function papiText(s) {
    var f = FS.locFrame(s, s.dest); if (f.along < 0 || f.along > 25000) return '—';
    var ang = Math.atan2(s.h - s.dest.apt.elev, f.along + 300) * R2D;
    return ang > 3.5 ? '<span style="color:#fff">HIGH</span>' : ang < 2.5 ? '<span style="color:#EF4444">LOW</span>' : '<span style="color:#22C55E">ON</span>';
  }
  function panels() {
    var s = S, c = FS.checklists(s);
    var html = '<ul>' + c.list[1].map(function (it) { return '<li class="' + (it[1] ? 'ok' : '') + '">' + it[0] + '</li>'; }).join('') + '</ul>';
    if ($('check')._h !== html) { $('check').innerHTML = html; $('check')._h = html; }
    $('phase').textContent = c.list[0];
    var dd = s.dest ? FS.geo.dist(s.lat, s.lon, s.dest.lat, s.dest.lon) / NM : 0, gs = s.V * Math.cos(s.gam) / KT, wp = s.route[s.ap.wp];
    var wpd = wp ? FS.geo.dist(s.lat, s.lon, wp.lat, wp.lon) / NM : 0, ete = gs > 30 ? dd / gs * 60 : 0;
    $('mapInfo').innerHTML = 'GS ' + fmt(gs) + ' kt · ALT ' + fmt(s.h / FT) + ' ft<br>' + (wp ? 'Next ' + wp.name + ' ' + wpd.toFixed(1) + ' NM<br>' : '') +
      (s.dest ? 'To ' + s.dest.apt.icao + ' ' + fmt(dd) + ' NM' + (ete ? ' · ' + fmt(ete) + ' min' : '') : '');
    $('flightInfo').innerHTML = s.ac.name + ' · ' + s.dep.apt.icao + ' → ' + (s.dest ? s.dest.apt.icao + ' (RWY ' + s.dest.id + ')' : '—') + '<br>Flight time ' + Math.floor(s.t / 60) + ':' + String(Math.floor(s.t % 60)).padStart(2, '0') +
      (s.ac.heli ? ' · hover ≈ ' + Math.round(FS.HOVER(s.ac) * 100) + '% collective' : ' · Vstall ' + Math.round(FS.vstall(s)) + ' kt · Vref ' + s.ac.vref + ' kt');
  }

  // ================================================================== landing / crash report
  function report() {
    var s = S, box = $('reportBox'), html;
    if (s.crashed) {
      html = '<h2 style="color:#F87171">💥 Crash</h2><p><b>' + s.crashWhy + '.</b></p><p class="muted">Tips: gear DOWN (3 green), flaps for landing, speed about ' + s.ac.vref + ' kt, sink rate under 700 ft/min, wings level, and aim for the runway centre line. Follow the PAPI: 2 white + 2 red = on slope.</p>';
    } else {
      var r = FS.landingReport(s), best = bestLanding(r);
      if (!s.awarded) { s.awarded = true; FS.awardLanding(r.grade); }
      html = '<h2>🛬 Landing report</h2><div class="grade" style="color:' + ({ 'A+': '#22C55E', A: '#22C55E', B: '#84CC16', C: '#FFB020', D: '#F87171' }[r.grade]) + '">' + r.grade + '</div>' +
        '<p style="text-align:center"><b>' + r.words + '</b></p><table class="report" style="margin:auto">' +
        '<tr><td>Touchdown rate</td><td>' + r.vs + ' ft/min</td></tr><tr><td>Speed at touchdown</td><td>' + r.ias + ' kt</td></tr><tr><td>Bank</td><td>' + r.bank + '°</td></tr>' +
        (r.runway ? '<tr><td>Runway</td><td>' + r.runway + (r.atDest ? ' ✅' : '') + '</td></tr><tr><td>Distance past threshold</td><td>' + fmt(r.along) + ' m ' + (r.tdz ? '✅ touchdown zone' : '⚠ outside 150-900 m') + '</td></tr><tr><td>Off centre line</td><td>' + Math.abs(r.cross) + ' m</td></tr>' : '') +
        '<tr><td>Flight time</td><td>' + Math.floor(s.t / 60) + ' min</td></tr></table>' + (best ? '<p class="muted" style="text-align:center">🏅 Best ever with this aircraft: ' + best + '</p>' : '');
    }
    html += '<div class="row" style="justify-content:center;margin-top:10px"><button class="big primary" id="againBtn">↻ Fly again</button><button class="big" id="newBtn3">🛫 New flight</button></div>';
    box.innerHTML = html; show('reportOv'); reportShown = true;
    $('againBtn').onclick = function () { startFlight(lastOpts); };
    $('newBtn3').onclick = function () { hide('reportOv'); S = null; FS.school.stop(); FS.showHome(); };
  }
  function bestLanding(r) {
    var k = 'best_' + S.ac.id, order = ['D', 'C', 'B', 'A', 'A+'], cur = prefs[k];
    if (!cur || order.indexOf(r.grade) > order.indexOf(cur.grade) || (r.grade === cur.grade && Math.abs(r.vs) < Math.abs(cur.vs))) { prefs[k] = { grade: r.grade, vs: r.vs }; savePrefs(); }
    return prefs[k].grade + ' (' + prefs[k].vs + ' ft/min)';
  }

  // ================================================================== sound (Web Audio, generated: no files to download)
  var audio = (function () {
    var ctx = null, eng = null, horn = null, hornOn = false;
    function unlock() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } } if (ctx.state === 'suspended') ctx.resume(); }
    function start() {
      unlock(); if (!ctx || eng) return;
      var n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      var src = ctx.createBufferSource(); src.buffer = n; src.loop = true;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
      var osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 80;
      var og = ctx.createGain(); og.gain.value = 0.05; var g = ctx.createGain(); g.gain.value = 0;
      src.connect(lp); osc.connect(og); og.connect(lp); lp.connect(g); g.connect(ctx.destination); src.start(); osc.start();
      eng = { lp: lp, osc: osc, g: g };
    }
    function update(s) {
      if (!eng) return;
      var on = prefs.sound && s && !paused && !s.crashed, t = ctx.currentTime, thr = s ? s.thr : 0;
      eng.g.gain.setTargetAtTime(on ? 0.05 + thr * 0.16 : 0, t, 0.2);
      eng.lp.frequency.setTargetAtTime(250 + thr * (s && s.ac.jet ? 2600 : 1100) + (s ? s.V * 3 : 0), t, 0.3);
      eng.osc.frequency.setTargetAtTime((s && s.ac.jet ? 120 : 55) + thr * (s && s.ac.jet ? 380 : 90), t, 0.3);
    }
    function tone(f, t0, dur, vol, type) {
      if (!ctx || !prefs.sound) return; var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, ctx.currentTime + t0); g.gain.linearRampToValueAtTime(vol || 0.2, ctx.currentTime + t0 + 0.01); g.gain.linearRampToValueAtTime(0, ctx.currentTime + t0 + dur);
      o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + t0); o.stop(ctx.currentTime + t0 + dur + 0.05);
    }
    // autopilot disconnect "cavalry charge" style chime
    function chime(n) { for (var i = 0; i < n; i++) { tone(1400, i * 0.45, 0.12, 0.18); tone(1100, i * 0.45 + 0.13, 0.12, 0.18); tone(900, i * 0.45 + 0.26, 0.14, 0.18); } }
    function click(v) { tone(1800, 0, 0.03, v || 0.12, 'square'); }
    var hornT = 0;
    function stallHorn(on) { if (!on || !ctx) return; var now = ctx.currentTime; if (now - hornT > 0.25) { hornT = now; tone(700, 0, 0.18, 0.15, 'square'); } }
    return { unlock: unlock, start: start, update: update, chime: chime, click: click, stallHorn: stallHorn, apply: function () { } };
  })();

  // ================================================================== main loop
  var vcv = $('view'), vg = vcv.getContext('2d'), last = 0, mapT = 0, panelT = 0;
  function loop(ts) {
    var dt = Math.min(0.1, (ts - last) / 1000 || 0); last = ts;
    if (S && !paused && !reportShown) {
      keyStick(dt);
      var pad = gamepad(dt);
      // stick: touch beats keyboard beats game controller
      var p = stick.touch ? stick.tp : (stick.kp || (pad ? pad.p : 0)), r = stick.touch ? stick.tr : (stick.kr || (pad ? pad.r : 0));
      S.stickP = p; S.stickR = r;
      // instinctive disconnect: a firm stick input takes over from the autopilot
      if (S.ap.on && (Math.abs(p) > 0.5 || Math.abs(r) > 0.5)) FS.disconnectAP(S, 'PILOT TOOK CONTROL');
      S.brake = (keys.KeyB || keys.Space || holds.brake || holds.padBrake) ? 1 : 0;
      S.reverse = !!(keys.KeyR || holds.rev);
      S.steer = (keys.KeyE || holds.steerR || (S.onGround && S.V < 20 * KT && (keys.ArrowRight || keys.KeyD)) ? 1 : 0) - (keys.KeyQ || holds.steerL || (S.onGround && S.V < 20 * KT && (keys.ArrowLeft || keys.KeyA)) ? 1 : 0);
      if (S.onGround && S.V < 20 * KT && stick.touch) S.steer = FS.clamp(stick.tr * 1.2, -1, 1);
      if (timeScale > 1 && !timeOk()) { timeScale = 1; $('btnTime').textContent = '1×'; toast('Back to normal time'); }
      var steps = Math.ceil(dt * timeScale / (1 / 120)), h = dt * timeScale / Math.max(1, steps);
      for (var i = 0; i < steps && !S.crashed; i++) FS.step(S, h);
      if (S.gearT > 0) S.gearT -= dt; if (S.warnT > 0) S.warnT -= dt;
      warnings();
      if ((S.crashed || (S.landed && S.V < 3 * KT)) && !reportShown) {
        reportShown = 'pending';
        var flight = S; setTimeout(function () { if (S === flight && reportShown === 'pending') report(); }, S.crashed ? 300 : 1200);
      }
    }
    // draw the outside view
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5), W = vcv.clientWidth, H = vcv.clientHeight;
    if (vcv.width !== Math.round(W * dpr) || vcv.height !== Math.round(H * dpr)) { vcv.width = Math.round(W * dpr); vcv.height = Math.round(H * dpr); }
    vg.setTransform(dpr, 0, 0, dpr, 0, 0);
    var real = S && prefs.gfx === 'real' && FS.Globe.ready, fov = W < 700 ? 75 : 68;
    FS.Globe.setVisible(!!real);
    if (real) { FS.Globe.update(S, { view: view, fov: fov, dt: dt }); FS.Globe.render(); vg.clearRect(0, 0, W, H); }
    if (S) {
      var tod = lastOpts && lastOpts.tod || 'day', wx = lastOpts && lastOpts.wx || 'clear';
      var cam = FS.drawView(vg, W, H, S, WORLD, { view: view, fov: fov, globe: real, tod: tod, weather: wx, night: real ? 0 : { night: 1, dusk: 0.3, dawn: 0.25 }[tod] || 0 });
      FS.drawPFD(vg, W, H, S, cam, { view: view, hud: prefs.hud, bottom: H < 430 ? 70 : (W < 900 ? 112 : 108) });   // keep the heading scale above the buttons
      if (S.crashed) { vg.fillStyle = 'rgba(120,0,0,0.35)'; vg.fillRect(0, 0, W, H); }
    } else { vg.fillStyle = '#0B1A2A'; vg.fillRect(0, 0, W, H); }
    mapT -= dt; panelT -= dt;
    if (map && (mapT <= 0 || map.dirty)) { mapT = 0.25; map.draw(S); }
    if (S && panelT <= 0) { panelT = 0.3; panels(); systems(); updateFcu(); }
    if (performance.now() > toastUntil) $('toast').style.display = 'none';
    if (performance.now() > flashUntil && !S) $('warn').style.display = 'none';
    audio.update(S);
    if (S && !paused) FS.Sky.sendPos(S);
    requestAnimationFrame(loop);
  }
  // used by the Flight School / home screen (fschool.js)
  FS.ui = {
    startFlight: function (o) { o.wind = o.wind || { dir: 0, spd: 0 }; o.turb = o.turb || 0; o.tod = o.tod || prefs.tod || 'day'; o.wx = o.wx || 'clear'; hide('menu'); hide('reportOv'); startFlight(o); },
    showMenu: function () { buildMenu(); show('menu'); }, toast: function (m, sec) { toast(m, sec); }, S: function () { return S; }, prefs: prefs
  };
  // test hook for automated checks
  window.SkyLegend = { get S() { return S; }, startFlight: startFlight, act: act, toggleAP: toggleAP, fcu: fcu, toggleAPPR: toggleAPPR, setLat: setLat, toggleATHR: toggleATHR };
})();
