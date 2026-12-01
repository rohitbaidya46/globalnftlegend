// Sky Legend Flight: the moving map. Drawn by us from public-domain data (Natural Earth + OurAirports),
// so it is clean, fast, works offline and has no map-tile costs or licences to worry about.
(function () {
  'use strict';
  var FS = window.FS, D2R = Math.PI / 180;

  // Web Mercator in "world units" 0..1
  function mx(lon) { return (lon + 180) / 360; }
  function my(lat) { var s = Math.sin(Math.max(-85, Math.min(85, lat)) * D2R); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); }
  function unlat(y) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / D2R; }

  function prep(world) {
    // pre-project every shape once; keep bounding boxes for quick culling
    function conv(list) {
      return list.map(function (r) {
        var a = new Float32Array(r.length), x0 = 1, y0 = 1, x1 = 0, y1 = 0;
        for (var i = 0; i < r.length; i += 2) { var x = mx(r[i]), y = my(r[i + 1]); a[i] = x; a[i + 1] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        return { p: a, bb: [x0, y0, x1, y1] };
      });
    }
    world.mland = conv(world.land); world.mlakes = conv(world.lakes); world.mborders = conv(world.borders);
    world.mcities = world.cities.map(function (c) { return { n: c[0], x: mx(c[2]), y: my(c[1]), pop: c[3] }; });
    // geographic bounding boxes used by the 3D view
    world.bb = world.land.map(function (r) { var a = 999, b = 999, c = -999, d = -999; for (var i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, c, d]; });
  }

  function MapView(canvas, opts) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.world = null;
    this.lat = 20; this.lon = 78; this.zoom = 5; this.follow = true; this.onPick = opts && opts.onPick;
    this.pointers = {}; this.hover = null; this.highlight = null;
    var self = this;
    canvas.addEventListener('pointerdown', function (e) { canvas.setPointerCapture(e.pointerId); self.pointers[e.pointerId] = [e.offsetX, e.offsetY]; self.moved = 0; });
    canvas.addEventListener('pointermove', function (e) {
      var p = self.pointers[e.pointerId]; if (!p) return;
      var ids = Object.keys(self.pointers);
      if (ids.length === 2) {   // pinch to zoom
        var o = self.pointers[ids[0] === String(e.pointerId) ? ids[1] : ids[0]];
        var d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(e.offsetX - o[0], e.offsetY - o[1]);
        if (d0 > 10) self.zoomBy(Math.log2(d1 / d0));
      } else {
        self.panBy(e.offsetX - p[0], e.offsetY - p[1]);
        self.moved += Math.abs(e.offsetX - p[0]) + Math.abs(e.offsetY - p[1]);
        if (self.moved > 6) self.follow = false;
      }
      self.pointers[e.pointerId] = [e.offsetX, e.offsetY]; self.dirty = true;
    });
    var up = function (e) {
      if (self.pointers[e.pointerId] && self.moved < 6 && Object.keys(self.pointers).length === 1) self.pick(e.offsetX, e.offsetY);
      delete self.pointers[e.pointerId];
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', function (e) { delete self.pointers[e.pointerId]; });
    canvas.addEventListener('wheel', function (e) { e.preventDefault(); self.zoomBy(-e.deltaY / 400); self.dirty = true; }, { passive: false });
  }
  MapView.prototype.setWorld = function (w) { if (!w.mland) prep(w); this.world = w; this.dirty = true; };
  // Google satellite map underneath our canvas (needs a Google Maps API key in config.js).
  // We keep drawing the route, airports and aircraft ourselves on top, with the same Web Mercator maths,
  // and move the Google map to match (whole zoom levels only, so both line up exactly).
  MapView.prototype.useGoogle = function (key, holder, done) {
    var self = this;
    window.gm_authFailure = function () { self.gmap = null; holder.style.display = 'none'; self.satellite = false; done && done('Google rejected the API key (check the key, billing and allowed websites).'); };
    window.__skyGmapReady = function () {
      google.maps.importLibrary('maps').then(function (lib) {
        self.gmap = new lib.Map(holder, { center: { lat: self.lat, lng: self.lon }, zoom: Math.round(self.zoom), mapTypeId: 'hybrid',
          disableDefaultUI: true, gestureHandling: 'none', keyboardShortcuts: false, clickableIcons: false, tilt: 0, backgroundColor: '#0B1A2A' });
        self.satellite = true; self.dirty = true; done && done(null);
      }).catch(function (e) { done && done('Google Maps failed: ' + e.message); });
    };
    var sc = document.createElement('script');
    sc.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&v=weekly&loading=async&callback=__skyGmapReady';
    sc.async = true; sc.onerror = function () { done && done('Could not load Google Maps'); };
    document.head.appendChild(sc);
  };
  MapView.prototype.onGoogle = function () { return !!(this.gmap && this.satellite); };
  // free satellite photos (no key): Sentinel-2 cloudless 2016 by EOX, CC BY 4.0. Photos exist up to zoom 14,
  // closer than that the zoom-14 photo is simply enlarged.
  var TILE_URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', tiles = {}, tileCount = 0;
  function tile(z, x, y, onload) {
    var k = z + '/' + x + '/' + y, t = tiles[k];
    if (t) { t.used = Date.now(); return t.ok ? t.img : null; }
    if (tileCount > 400) {          // forget the oldest photos so memory stays small on phones
      var ks = Object.keys(tiles).sort(function (a, b) { return tiles[a].used - tiles[b].used; });
      ks.slice(0, 120).forEach(function (q) { delete tiles[q]; }); tileCount = Object.keys(tiles).length;
    }
    t = tiles[k] = { img: new Image(), ok: false, used: Date.now() }; tileCount++;
    t.img.crossOrigin = 'anonymous';
    t.img.onload = function () { t.ok = true; onload(); };
    t.img.onerror = function () { t.failed = true; };
    t.img.src = TILE_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y);
    return null;
  }
  MapView.prototype.drawPhotos = function (g, W, H, cx, cy, S) {
    var self = this, zf = Math.max(0, Math.min(14, Math.round(this.zoom))), n = Math.pow(2, zf), size = S / n;
    var x0 = Math.floor((cx - W / 2 / S) * n), x1 = Math.floor((cx + W / 2 / S) * n), y0 = Math.max(0, Math.floor((cy - H / 2 / S) * n)), y1 = Math.min(n - 1, Math.floor((cy + H / 2 / S) * n));
    var done = function () { self.dirty = true; };
    for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) {
      var xx = ((x % n) + n) % n, img = tile(zf, xx, y, done), sx = W / 2 + (x / n - cx) * S, sy = H / 2 + (y / n - cy) * S;
      if (img) g.drawImage(img, Math.floor(sx), Math.floor(sy), Math.ceil(size) + 1, Math.ceil(size) + 1);
      else if (zf > 0) {           // while loading: show the enlarged lower-zoom photo if we already have it
        var pz = zf - 1, px = xx >> 1, py = y >> 1, pk = tiles[pz + '/' + px + '/' + py];
        if (pk && pk.ok) g.drawImage(pk.img, (xx & 1) * 128, (y & 1) * 128, 128, 128, Math.floor(sx), Math.floor(sy), Math.ceil(size) + 1, Math.ceil(size) + 1);
      }
    }
  };
  MapView.prototype.scale = function () { return 256 * Math.pow(2, this.onGoogle() ? Math.round(this.zoom) : this.zoom); };
  MapView.prototype.panBy = function (dx, dy) {
    var S = this.scale(); this.lon -= dx / S * 360; this.lon = ((this.lon + 540) % 360) - 180;
    this.lat = unlat(Math.max(0.001, Math.min(0.999, my(this.lat) - dy / S)));
  };
  MapView.prototype.zoomBy = function (dz) { this.zoom = Math.max(1.5, Math.min(14, this.zoom + dz)); this.dirty = true; };
  MapView.prototype.toScreen = function (x, y) { var S = this.scale(); return [this.W / 2 + (x - mx(this.lon)) * S, this.H / 2 + (y - my(this.lat)) * S]; };
  MapView.prototype.pick = function (px, py) {
    var best = null, bd = 18, self = this;
    (this.visApts || []).forEach(function (v) { var d = Math.hypot(v.sx - px, v.sy - py); if (d < bd) { bd = d; best = v.a; } });
    if (best && this.onPick) this.onPick(best);
  };

  MapView.prototype.draw = function (s) {
    var cv = this.cv, dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    this.W = W; this.H = H;
    var g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.follow && s) { this.lat = s.lat; this.lon = s.lon; }
    var sat = this.onGoogle(), photo = !sat && this.freePhotos;
    if (this.gmap) { this.gmap.getDiv().style.visibility = sat ? 'visible' : 'hidden'; if (sat) this.gmap.moveCamera({ center: { lat: this.lat, lng: this.lon }, zoom: Math.round(this.zoom) }); }
    var S = this.scale(), cx = mx(this.lon), cy = my(this.lat), self = this;
    var vx0 = cx - W / 2 / S, vx1 = cx + W / 2 / S, vy0 = cy - H / 2 / S, vy1 = cy + H / 2 / S;
    var tx = function (x) { return W / 2 + (x - cx) * S; }, ty = function (y) { return H / 2 + (y - cy) * S; };
    // sea (or a transparent canvas over the Google satellite picture)
    if (sat) g.clearRect(0, 0, W, H); else { g.fillStyle = photo ? '#1E3B52' : '#AFD6F2'; g.fillRect(0, 0, W, H); }
    if (photo) this.drawPhotos(g, W, H, cx, cy, S);
    var w = sat ? null : this.world;
    if (photo && w) w = { mland: [], mlakes: [], mborders: w.mborders, mcities: w.mcities };   // photo + borders + city names
    LIGHT = !(sat || photo);
    function shapes(list, fill, stroke, dash, lw) {
      list.forEach(function (sh) {
        var bb = sh.bb; if (bb[2] < vx0 || bb[0] > vx1 || bb[3] < vy0 || bb[1] > vy1) return;
        var p = sh.p, minPx = 1.2 / S; g.beginPath(); g.moveTo(tx(p[0]), ty(p[1]));
        var lx = p[0], ly = p[1];
        for (var i = 2; i < p.length; i += 2) { if (Math.abs(p[i] - lx) + Math.abs(p[i + 1] - ly) < minPx && i < p.length - 2) continue; lx = p[i]; ly = p[i + 1]; g.lineTo(tx(lx), ty(ly)); }
        if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); }
        if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); }
      });
    }
    if (w) {
      shapes(w.mland, '#F3EFE4', '#B9D3E6', null, 1);
      shapes(w.mlakes, '#AFD6F2', null);
      shapes(w.mborders, null, '#C4A9C9', [5, 4], 1.2);
    }
    var labels = [];   // placed label boxes, to avoid overlaps
    function free(x, y, w2, h2) { for (var i = 0; i < labels.length; i++) { var b = labels[i]; if (x < b[2] && x + w2 > b[0] && y < b[3] && y + h2 > b[1]) return false; } labels.push([x, y, x + w2, y + h2]); return true; }
    // reserve the departure and destination labels first, so route labels never sit on top of them
    g.font = 'bold 12px system-ui, sans-serif';
    if (s) [s.dep, s.dest].forEach(function (r) { if (!r) return; var a = r.apt, q = self.toScreen(mx(a.lon), my(a.lat)), lab = a.icao + (self.zoom >= 8.5 && a.city ? ' ' + a.city : '');
      labels.push([q[0] + 8, q[1] - 8, q[0] + 12 + g.measureText(lab).width, q[1] + 8]); });
    // aircraft first in the label list so nothing covers it
    if (s) { var ap0 = this.toScreen(mx(s.lon), my(s.lat)); labels.push([ap0[0] - 16, ap0[1] - 16, ap0[0] + 16, ap0[1] + 16]); }
    // route (magenta) and trail
    if (s && s.route) {
      g.lineWidth = 3; g.strokeStyle = '#D62AD0'; g.beginPath();
      s.route.forEach(function (p, i) { var q = self.toScreen(mx(p.lon), my(p.lat)); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke();
      var nxt = s.route[s.ap.wp];
      if (nxt) { var a1 = self.toScreen(mx(s.lon), my(s.lat)), b1 = self.toScreen(mx(nxt.lon), my(nxt.lat)); g.setLineDash([6, 6]); g.lineWidth = 2; g.strokeStyle = '#D62AD0'; g.beginPath(); g.moveTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); g.stroke(); g.setLineDash([]); }
      g.font = 'bold 12px system-ui, sans-serif';
      s.route.forEach(function (p, i) {
        var q = self.toScreen(mx(p.lon), my(p.lat)); if (q[0] < -20 || q[0] > W + 20 || q[1] < -20 || q[1] > H + 20) return;
        g.fillStyle = i === s.ap.wp ? '#D62AD0' : '#fff'; g.strokeStyle = '#D62AD0'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(q[0], q[1] - 6); g.lineTo(q[0] + 6, q[1]); g.lineTo(q[0], q[1] + 6); g.lineTo(q[0] - 6, q[1]); g.closePath(); g.fill(); g.stroke();
        if (p.kind === 'wp') { var tw0 = g.measureText(p.name).width + 6;
          if (free(q[0] + 8, q[1] - 16, tw0, 16)) halo(g, p.name, q[0] + 9, q[1] - 8, '#A0189C');
          else if (free(q[0] - tw0 - 8, q[1] + 2, tw0, 16)) halo(g, p.name, q[0] - tw0 - 6, q[1] + 10, '#A0189C'); }
      });
    }
    if (s && s.trail.length > 1) {
      g.strokeStyle = 'rgba(30,110,220,0.75)'; g.lineWidth = 2; g.setLineDash([3, 4]); g.beginPath();
      s.trail.forEach(function (p, i) { var q = self.toScreen(mx(p[1]), my(p[0])); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
      var q2 = self.toScreen(mx(s.lon), my(s.lat)); g.lineTo(q2[0], q2[1]); g.stroke(); g.setLineDash([]);
    }
    // other pilots (multiplayer)
    if (FS.Sky) FS.Sky.list().forEach(function (o) {
      var q = self.toScreen(mx(o.lon), my(o.lat)); if (q[0] < -20 || q[0] > W + 20 || q[1] < -20 || q[1] > H + 20) return;
      g.save(); g.translate(q[0], q[1]); g.rotate(o.hdg * D2R); g.fillStyle = '#FFFFFF'; g.strokeStyle = '#0B1A2A'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(0, -9); g.lineTo(8, 4); g.lineTo(0, 1); g.lineTo(-8, 4); g.closePath(); g.fill(); g.stroke(); g.restore();
      g.font = 'bold 11px system-ui'; if (free(q[0] + 9, q[1] - 7, g.measureText(o.name).width + 4, 14)) halo(g, o.name, q[0] + 10, q[1], '#0A7EA4');
    });
    // airports: big ones always, medium when zoomed in; runways when close enough
    var vis = [];
    FS.airports.forEach(function (a) {
      if (!a.big && self.zoom < 7) return;
      var x = mx(a.lon), y = my(a.lat); if (x < vx0 - 0.001 || x > vx1 + 0.001 || y < vy0 - 0.001 || y > vy1 + 0.001) return;
      vis.push({ a: a, sx: tx(x), sy: ty(y) });
    });
    if (vis.length > 400 && self.zoom < 6) vis = vis.slice(0, 400);
    var showRwy = self.zoom >= 10;
    vis.forEach(function (v) {
      var a = v.a, isDest = s && s.dest && s.dest.apt === a, isDep = s && s.dep && s.dep.apt === a;
      if (showRwy) {
        a.rwys.forEach(function (r) { if (r.twin) return; var p = self.toScreen(mx(r.lon), my(r.lat)), q = self.toScreen(mx(r.far[1]), my(r.far[0]));
          g.strokeStyle = '#4A4F57'; g.lineWidth = Math.max(3, r.wid * S / 40075000 * 1.2); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
          g.fillStyle = '#222'; g.font = 'bold 11px system-ui'; if (self.zoom >= 11.5) { halo(g, r.id, p[0], p[1], '#222'); halo(g, FS.twinOf(r).id, q[0], q[1], '#222'); } });
      }
      var col = isDest ? '#D62AD0' : (isDep ? '#1E6EDC' : (a.big ? '#5B3FA8' : '#6D7681')), r0 = a.big ? 5 : 3.5;
      g.fillStyle = '#fff'; g.strokeStyle = col; g.lineWidth = 2.5;
      g.beginPath(); g.arc(v.sx, v.sy, r0, 0, 7); g.fill(); g.stroke();
      if (self.highlight === a) { g.strokeStyle = '#FFB000'; g.lineWidth = 3; g.beginPath(); g.arc(v.sx, v.sy, r0 + 6, 0, 7); g.stroke(); }
      var lab = a.icao + (self.zoom >= 8.5 && a.city ? ' ' + a.city : '');
      g.font = (a.big || isDest || isDep ? 'bold ' : '') + '12px system-ui, sans-serif';
      var tw = g.measureText(lab).width;
      if (isDest || isDep || free(v.sx + r0 + 3, v.sy - 8, tw + 4, 16)) halo(g, lab, v.sx + r0 + 4, v.sy, sat ? '#fff' : col);
    });
    this.visApts = vis;
    // cities (fewer when zoomed out)
    if (w) {
      var maxC = self.zoom < 4 ? 25 : self.zoom < 6 ? 80 : 250, nC = 0;
      g.font = '12px system-ui, sans-serif';
      for (var i = 0; i < w.mcities.length && nC < maxC; i++) {
        var c = w.mcities[i]; if (c.x < vx0 || c.x > vx1 || c.y < vy0 || c.y > vy1) continue;
        var sx = tx(c.x), sy = ty(c.y), tw2 = g.measureText(c.n).width;
        if (!free(sx - tw2 / 2 - 2, sy + 3, tw2 + 4, 15)) continue;
        g.fillStyle = '#555'; g.beginPath(); g.arc(sx, sy, 2, 0, 7); g.fill();
        halo(g, c.n, sx - tw2 / 2, sy + 11, '#4B4B4B'); nC++;
      }
    }
    // the aircraft
    if (s) {
      var q = this.toScreen(mx(s.lon), my(s.lat)), hd = s.psi;
      var lead = s.V * 60 * Math.cos(s.gam), e = FS.geo.offset(s.lat, s.lon, s.psi / D2R, lead), q3 = this.toScreen(mx(e[1]), my(e[0]));
      g.strokeStyle = '#111'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q3[0], q3[1]); g.stroke();
      g.save(); g.translate(q[0], q[1]); g.rotate(hd);
      g.fillStyle = '#FFC300'; g.strokeStyle = '#111'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, -14); g.lineTo(2.5, -5); g.lineTo(13, 2); g.lineTo(13, 5); g.lineTo(2.5, 1); g.lineTo(2, 9); g.lineTo(6, 13); g.lineTo(6, 15); g.lineTo(0, 13);
      g.lineTo(-6, 15); g.lineTo(-6, 13); g.lineTo(-2, 9); g.lineTo(-2.5, 1); g.lineTo(-13, 5); g.lineTo(-13, 2); g.lineTo(-2.5, -5); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    // scale bar
    var mpp = 40075016 * Math.cos(this.lat * D2R) / S, nm = mpp * 120 / 1852, nice = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find(function (v) { return v >= nm / 2; }) || 2000;
    if (photo) { g.font = '10px system-ui'; var cr = 'Sentinel-2 cloudless 2016 by EOX (CC BY 4.0)', cw = g.measureText(cr).width; g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(W - cw - 10, H - 16, cw + 10, 16); g.fillStyle = '#222'; g.fillText(cr, W - cw - 5, H - 8); }
    var px = nice * 1852 / mpp, by = sat ? H - 30 : H;     // stay clear of the Google logo
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(8, by - 28, px + 16, 22);
    g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, by - 12); g.lineTo(16 + px, by - 12); g.moveTo(16, by - 16); g.lineTo(16, by - 8); g.moveTo(16 + px, by - 16); g.lineTo(16 + px, by - 8); g.stroke();
    g.fillStyle = '#222'; g.font = 'bold 11px system-ui'; g.fillText(nice + ' NM', 20, by - 17);
    this.dirty = false;
  };
  var LIGHT = true;   // light map: white halo; satellite photo: dark halo
  function halo(g, text, x, y, col) {
    g.textBaseline = 'middle'; g.lineWidth = 3.5; g.strokeStyle = LIGHT ? 'rgba(255,255,255,0.95)' : 'rgba(0,0,0,0.85)'; g.lineJoin = 'round';
    if (!LIGHT && (col === '#4B4B4B' || col === '#222' || col === '#6D7681' || col === '#5B3FA8')) col = '#fff';
    g.strokeText(text, x, y); g.fillStyle = col; g.fillText(text, x, y);
  }
  FS.MapView = MapView;
  FS.merc = { mx: mx, my: my };
})();
