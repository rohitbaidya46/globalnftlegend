// Sky Legend Flight: realistic 3D world with CesiumJS (open-source, Apache 2.0) and satellite photos.
// Default imagery: "Sentinel-2 cloudless 2016" by EOX (CC BY 4.0, free, no key).
// Optional sharper imagery: Esri World Imagery with your own ArcGIS key (config.js → esriKey).
// If WebGL or the download fails, the game falls back to the simple, fast graphics automatically.
(function () {
  'use strict';
  var FS = window.FS, U = FS.U;
  var CFG = window.FLIGHT_CONFIG || {};
  var CESIUM_BASE = CFG.cesiumBase || 'https://cdn.jsdelivr.net/npm/cesium@1.139.1/Build/Cesium/';
  var G = FS.Globe = { ready: false, failed: false, loading: false, widget: null, wanted: true };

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
    C.Ion.defaultAccessToken = undefined;                 // we use no Cesium ion services
    var w = new C.CesiumWidget(container, {
      baseLayer: new C.ImageryLayer(imagery()),
      terrainProvider: new C.EllipsoidTerrainProvider(),
      scene3DOnly: true, shadows: false, msaaSamples: 1,
      useBrowserRecommendedResolution: true, requestRenderMode: false,
      useDefaultRenderLoop: false          // we render each frame ourselves, right after moving the camera
    });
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
  }

  // place the Cesium camera exactly where our own camera is
  G.update = function (s, opts) {
    if (!G.ready || !s) return;
    var C = window.Cesium, cam = G.widget.scene.camera, ac = s.ac, chase = opts.view === 'chase';
    var lat = s.lat, lon = s.lon, h = Math.max(0.5, s.agl) + (chase ? 0 : ac.eye), heading = s.psi, pitch = s.th, roll = s.ph;
    if (chase) {
      var back = ac.len * 2.2 + 18, up = ac.len * 0.5 + 4, p = FS.geo.offset(lat, lon, s.psi * U.R2D + 180, back);
      lat = p[0]; lon = p[1]; h += up; pitch = Math.atan2(-up * 0.7, back) + s.th * 0.6; roll = 0;
    }
    var W = G.widget.canvas.clientWidth || 1, H = G.widget.canvas.clientHeight || 1;
    // Cesium's fov is for the wider side; ours is horizontal on landscape screens
    cam.frustum.fov = (opts.fov || 70) * U.D2R * (W >= H ? 1 : H / W);
    cam.setView({ destination: C.Cartesian3.fromDegrees(lon, lat, h), orientation: { heading: heading, pitch: pitch, roll: roll } });
  };
  G.render = function () { if (G.ready) { try { G.widget.resize(); G.widget.render(); } catch (e) { G.ready = false; G.failed = 'The 3D view stopped: ' + e.message; } } };
  G.setVisible = function (on) { if (G.widget) G.widget.container.style.visibility = on ? 'visible' : 'hidden'; };
})();
