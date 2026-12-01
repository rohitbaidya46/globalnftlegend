// Sky Legend Flight: realistic 3D world with CesiumJS (open-source, Apache 2.0) and satellite photos.
// Default imagery: "Sentinel-2 cloudless 2016" by EOX (CC BY 4.0, free, no key).
// Optional sharper imagery: Esri World Imagery with your own ArcGIS key (config.js → esriKey).
// Optional "full realism" with a free Cesium ion token (config.js → cesiumIonToken): real mountains
// (Cesium World Terrain), sharp aerial photos and 3D buildings for every city (Cesium OSM Buildings).
// If WebGL or the download fails, the game falls back to the simple, fast graphics automatically.
(function () {
  'use strict';
  var FS = window.FS, U = FS.U;
  var CFG = window.FLIGHT_CONFIG || {};
  var CESIUM_BASE = CFG.cesiumBase || 'https://cdn.jsdelivr.net/npm/cesium@1.139.1/Build/Cesium/';
  var G = FS.Globe = { ready: false, failed: false, loading: false, widget: null, wanted: true, ion: !!CFG.cesiumIonToken, offset: 0, clouds: null };

  function webglOK() {
    try { var c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }
  G.load = function (container, done) {
    if (G.ready || G.loading) return;
    if (!webglOK()) { G.failed = 'This device has no WebGL'; done && done(G.failed); return; }
    G.loading = true;
    window.CESIUM_BASE_URL = CESIUM_BASE;
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = CESIUM_BASE + 'Widgets/widgets.css'; document.head.appendChild(css);
    var sc = document.createElement('script'); sc.src = CESIUM_BASE + 'Cesium.js'; sc.async = true;
    var timer = setTimeout(function () { if (!G.ready) { G.failed = 'The 3D engine took too long to load'; G.loading = false; done && done(G.failed); } }, 45000);
    sc.onload = function () {
      clearTimeout(timer);
      try { init(container); G.ready = true; done && done(null); }
      catch (e) { G.failed = '3D engine error: ' + e.message; done && done(G.failed); }
      G.loading = false;
    };
    sc.onerror = function () { clearTimeout(timer); G.loading = false; G.failed = 'Could not download the 3D engine'; done && done(G.failed); };
    document.head.appendChild(sc);
  };

  function imagery() {
    var C = window.Cesium;
    if (G.ion) return null;      // the ion world imagery is added in init()
    if (CFG.esriKey) {
      return new C.UrlTemplateImageryProvider({
        url: 'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=' + encodeURIComponent(CFG.esriKey),
        maximumLevel: 19, credit: new C.Credit('Imagery © Esri, Maxar, Earthstar Geographics and the GIS user community')
      });
    }
    return new C.UrlTemplateImageryProvider({
      url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
      maximumLevel: 14,
      credit: new C.Credit('Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0')
    });
  }

  function init(container) {
    var C = window.Cesium, mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    var opts = {};
    if (G.ion) {
      C.Ion.defaultAccessToken = CFG.cesiumIonToken;
      opts.baseLayer = C.ImageryLayer.fromWorldImagery();          // sharp aerial photos
      opts.terrain = C.Terrain.fromWorldTerrain();                 // real mountains and valleys
    } else {
      C.Ion.defaultAccessToken = undefined;                        // no Cesium ion services without a token
      opts.baseLayer = new C.ImageryLayer(imagery());
      opts.terrainProvider = new C.EllipsoidTerrainProvider();
    }
    var w = new C.CesiumWidget(container, Object.assign(opts, {
      scene3DOnly: true, shadows: false, msaaSamples: 1,
      useBrowserRecommendedResolution: true, requestRenderMode: false,
      useDefaultRenderLoop: false          // we render each frame ourselves, right after moving the camera
    }));
    var sc = w.scene;
    sc.screenSpaceCameraController.enableInputs = false;   // the aircraft moves the camera, not the mouse
    sc.globe.baseColor = C.Color.fromCssColorString('#2E6A96');
    sc.globe.maximumScreenSpaceError = mobile ? 3 : 1.6;
    sc.globe.tileCacheSize = mobile ? 120 : 300;
    sc.globe.enableLighting = false;
    sc.globe.showGroundAtmosphere = true;
    sc.fog.enabled = true; sc.fog.density = 2.0e-4;
    sc.skyAtmosphere.show = true;
    sc.highDynamicRange = false;
    w.resolutionScale = mobile ? 0.75 : 1;
    sc.camera.frustum.near = 1.0;
    G.widget = w;
    if (G.ion) {
      sc.globe.depthTestAgainstTerrain = true;
      C.createOsmBuildingsAsync().then(function (b) { sc.primitives.add(b); }).catch(function () { });   // 3D buildings
      // the physics asks the 3D world for the real ground height (converted to sea-level height)
      FS.terrainAt = function (lat, lon) {
        var h = sc.globe.getHeight(C.Cartographic.fromDegrees(lon, lat));
        return h === undefined ? undefined : h - G.offset;
      };
    }
    try { G.clouds = sc.primitives.add(new C.CloudCollection({ noiseDetail: 16 })); } catch (e) { G.clouds = null; }
  }
  // The terrain uses heights above the ellipsoid; airports use heights above sea level. Near any airport we
  // measure the difference so runways sit exactly on the 3D ground.
  function updateOffset(s) {
    if (!G.ion || !G.widget) return;
    var n = FS.nearbyAirports(s.lat, s.lon, 6)[0]; if (!n) return;
    var C = window.Cesium, h = G.widget.scene.globe.getHeight(C.Cartographic.fromDegrees(n.apt.lon, n.apt.lat));
    if (h !== undefined) G.offset += ((h - n.apt.elev) - G.offset) * (G.offsetSet ? 0.2 : 1), G.offsetSet = true;
  }
  // time of day: put the sun in the right place for the local time at the aircraft
  G.setTime = function (tod, lon) {
    if (!G.widget) return;
    var C = window.Cesium, hour = { dawn: 6.4, day: 12.5, dusk: 18.2, night: 22.5 }[tod] || 12.5;
    var utc = hour - lon / 15, d = new Date(); d.setUTCHours(0, 0, 0, 0); d = new Date(d.getTime() + utc * 3600000);
    G.widget.clock.currentTime = C.JulianDate.fromDate(d); G.widget.clock.shouldAnimate = false;
    G.widget.scene.globe.enableLighting = true;
    G.widget.scene.fog.density = tod === 'night' ? 3e-4 : 2e-4;
  };
  // clouds around the aircraft for the chosen weather (re-made as you fly on)
  G.setWeather = function (wx, s) { G.wx = wx; G.cloudAt = null; if (G.clouds) G.clouds.removeAll(); placeClouds(s); };
  function placeClouds(s) {
    if (!G.clouds || !s) return;
    var C = window.Cesium, n = { clear: 0, few: 25, scattered: 60, overcast: 140, rain: 140, storm: 160 }[G.wx || 'clear'] || 0;
    G.clouds.removeAll(); G.cloudAt = [s.lat, s.lon];
    var base = (s.ground + ({ few: 1400, scattered: 1100, overcast: 900, rain: 700, storm: 800 }[G.wx] || 1200)) + (G.ion ? G.offset : -s.ground);
    var dark = G.wx === 'storm' || G.wx === 'rain' || G.wx === 'overcast';
    for (var i = 0; i < n; i++) {
      var p = FS.geo.offset(s.lat, s.lon, Math.random() * 360, 1500 + Math.random() * 28000), sz = 500 + Math.random() * 1400;
      G.clouds.add({ position: C.Cartesian3.fromDegrees(p[1], p[0], base + Math.random() * 600), scale: new C.Cartesian2(sz * 2.2, sz * 0.8),
                     maximumSize: new C.Cartesian3(50, 14, 16), slice: 0.36, brightness: dark ? 0.55 : 1 });
    }
  }

  // place the Cesium camera exactly where our own camera is
  G.update = function (s, opts) {
    if (!G.ready || !s) return;
    var C = window.Cesium, cam = G.widget.scene.camera, ac = s.ac, chase = opts.view === 'chase';
    G.offT = (G.offT || 0) - 1; if (G.offT <= 0) { G.offT = 60; updateOffset(s); }
    if (G.cloudAt && FS.geo.dist(G.cloudAt[0], G.cloudAt[1], s.lat, s.lon) > 20000) placeClouds(s);
    // with real terrain, heights are absolute; without it the globe is flat at sea level, so we use height above the ground
    var base = G.ion ? s.h + G.offset : Math.max(0, s.agl);
    var lat = s.lat, lon = s.lon, h = base + (chase ? G.modelDrop(s) : ac.eye), heading = s.psi, pitch = s.th, roll = s.ph;
    if (chase) {
      var o = FS.chaseCam(s), hor = o.dist * Math.cos(o.pitch), yawA = s.psi + o.yaw, p = FS.geo.offset(lat, lon, yawA * U.R2D + 180, hor);
      lat = p[0]; lon = p[1]; h += o.dist * Math.sin(o.pitch); heading = yawA; pitch = -o.pitch; roll = 0;
    }
    G.placeModels(s, base, chase, opts.dt || 0.016);
    runways(s);
    var W = G.widget.canvas.clientWidth || 1, H = G.widget.canvas.clientHeight || 1;
    // Cesium's fov is for the wider side; ours is horizontal on landscape screens
    cam.frustum.fov = (opts.fov || 70) * U.D2R * (W >= H ? 1 : H / W);
    cam.setView({ destination: C.Cartesian3.fromDegrees(lon, lat, h), orientation: { heading: heading, pitch: pitch, roll: roll } });
  };
  // ---------------------------------------------------------------- realistic 3D aircraft models (web/flight/models/*.glb)
  var models = {}, meta = null, others = {}, spin = 0;
  fetch('models/models.json').then(function (r) { return r.json(); }).then(function (m) { meta = m; }).catch(function () { meta = {}; });
  G.modelDrop = function (s) { return meta && meta[s.ac.id] ? meta[s.ac.id].gearDrop : 2; };   // model centre is this far above the wheels
  function loadModel(id, cb) {
    var C = window.Cesium;
    C.Model.fromGltfAsync({ url: 'models/' + id + '.glb?v=1', scene: G.widget.scene, minimumPixelSize: 0, incrementallyLoadTextures: false })
      .then(function (m) { G.widget.scene.primitives.add(m); cb(m); }).catch(function () { cb(null); });
  }
  function orient(m, lat, lon, hgt, hdg, pit, rol) {
    var C = window.Cesium, pos = C.Cartesian3.fromDegrees(lon, lat, hgt);
    // our models point along +X; Cesium's heading/pitch/roll turns +X to the compass heading
    m.modelMatrix = C.Transforms.headingPitchRollToFixedFrame(pos, new C.HeadingPitchRoll(hdg, pit, rol));
  }
  function animate(m, s, dt) {
    if (!m.ready) return;
    var C = window.Cesium;
    spin += dt * (14 + (s ? s.thr : 0.6) * 40);
    [['rotor', 'y'], ['tailrotor', 'z'], ['prop', 'x'], ['propL', 'x'], ['propR', 'x']].forEach(function (p) {
      var n = m.getNode(p[0]); if (!n) return;
      var r = p[1] === 'y' ? C.Matrix3.fromRotationY(spin) : p[1] === 'z' ? C.Matrix3.fromRotationZ(spin * 1.7) : C.Matrix3.fromRotationX(spin);
      n.matrix = C.Matrix4.multiply(n.originalMatrix, C.Matrix4.fromRotationTranslation(r), new C.Matrix4());
    });
    var gear = m.getNode('gear'); if (gear && s) gear.show = !!s.gear;
  }
  G.hasModel = function () { return !!(models.mine && models.mine.m && models.mine.m.ready); };
  G.placeModels = function (s, base, chase, dt) {
    if (!G.ready) return;
    var mine = models.mine;
    if (!mine || mine.id !== s.ac.id) {
      if (mine && mine.m) G.widget.scene.primitives.remove(mine.m);
      models.mine = mine = { id: s.ac.id, m: null };
      loadModel(s.ac.id, function (m) { if (models.mine === mine) mine.m = m; else if (m) G.widget.scene.primitives.remove(m); });
    }
    if (mine.m) { mine.m.show = chase; orient(mine.m, s.lat, s.lon, base + G.modelDrop(s), s.psi, s.th, s.ph); animate(mine.m, s, dt); }
    // other pilots: real 3D aircraft too (nearest 15)
    if (!FS.Sky) return;
    var list = FS.Sky.list().map(function (o) { o.d = FS.geo.dist(s.lat, s.lon, o.lat, o.lon); return o; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 15), keep = {};
    list.forEach(function (o) {
      keep[o.id] = 1;
      var e = others[o.id];
      if (!e || e.ac !== o.ac) { if (e && e.m) G.widget.scene.primitives.remove(e.m); e = others[o.id] = { ac: o.ac, m: null }; loadModel(o.ac, function (m) { if (others[o.id] === e) e.m = m; else if (m) G.widget.scene.primitives.remove(m); }); }
      if (e.m) {
        var drop = meta && meta[o.ac] ? meta[o.ac].gearDrop : 2;
        e.m.show = o.d < 30000;
        orient(e.m, o.lat, o.lon, (G.ion ? o.alt + G.offset : o.alt - s.ground) + drop * 0.2, o.hdg * U.D2R, o.pit, o.rol); animate(e.m, null, dt);
      }
    });
    for (var k in others) if (!keep[k]) { if (others[k].m) G.widget.scene.primitives.remove(others[k].m); delete others[k]; }
  };
  // ---------------------------------------------------------------- runways as real 3D ground objects (so aircraft sit on them)
  var rwyPrims = null, rwyKey = '';
  function runways(s) {
    var C = window.Cesium, near = FS.nearbyAirports(s.lat, s.lon, 45), key = near.map(function (n) { return n.apt.icao; }).join(',') + '|' + Math.round(G.ion ? G.offset : s.ground);
    if (key === rwyKey) return; rwyKey = key;
    if (rwyPrims) G.widget.scene.primitives.remove(rwyPrims);
    rwyPrims = new C.PrimitiveCollection(); G.widget.scene.primitives.add(rwyPrims);
    var dark = [], white = [];
    near.forEach(function (n) {
      var apt = n.apt, hgt = (G.ion ? apt.elev + G.offset : apt.elev - s.ground) + 0.25;
      apt.rwys.forEach(function (r) {
        if (r.twin) return;
        var L = r.len, w = r.wid / 2, hd = r.hdg;
        var at = function (al, cr) { var p = FS.geo.offset(r.lat, r.lon, hd, al); p = FS.geo.offset(p[0], p[1], hd + 90, cr); return C.Cartesian3.fromDegrees(p[1], p[0], hgt); };
        var quad = function (list, a0, a1, c0, c1) { list.push(new C.GeometryInstance({ geometry: new C.PolygonGeometry({ polygonHierarchy: new C.PolygonHierarchy([at(a0, c0), at(a1, c0), at(a1, c1), at(a0, c1)]), height: hgt, perPositionHeight: true }) })); };
        quad(dark, 0, L, -w, w);
        [[6, 50, 1], [L - 6, L - 50, -1]].forEach(function (e) {                       // threshold stripes at both ends
          for (var i = -3; i <= 3; i++) if (i) quad(white, e[0], e[1], i * w / 4 - 1.2, i * w / 4 + 1.2);
          quad(white, e[0] + e[2] * 294, e[0] + e[2] * 354, -w * 0.45 - 4, -w * 0.45 + 4);   // aiming point blocks
          quad(white, e[0] + e[2] * 294, e[0] + e[2] * 354, w * 0.45 - 4, w * 0.45 + 4);
        });
        for (var d = 70; d < L - 70; d += 60) quad(white, d, d + 30, -0.5, 0.5);         // centre line
        quad(white, 0, L, -w, -w + 0.8); quad(white, 0, L, w - 0.8, w);                    // edge lines
      });
    });
    var app = function (c) { return new C.MaterialAppearance({ material: C.Material.fromType('Color', { color: C.Color.fromCssColorString(c) }), flat: true, translucent: false }); };
    if (dark.length) rwyPrims.add(new C.Primitive({ geometryInstances: dark, appearance: app('#3D4249'), asynchronous: false }));
    if (white.length) rwyPrims.add(new C.Primitive({ geometryInstances: white, appearance: app('#EDEDED'), asynchronous: false }));
  }
  G.render = function () { if (G.ready) { try { G.widget.resize(); G.widget.render(); } catch (e) { G.ready = false; G.failed = 'The 3D view stopped: ' + e.message; } } };
  G.setVisible = function (on) { if (G.widget) G.widget.container.style.visibility = on ? 'visible' : 'hidden'; };
})();
