// Ridge Rush (web): original flat-cartoon art, drawn once into offscreen canvases.
// Same designs as the Unity version's VehicleArt.cs / SpriteFactory.cs.
(function () {
  'use strict';
  var RR = window.RR;
  var INK = '#212935', SKIN = '#F5C9A1';
  var cache = {};

  // Sprite = { canvas, ox, oy, ppu } ; (ox, oy) is the canvas pixel of unit-space (0,0).
  function sprite(minX, minY, maxX, maxY, ppu, draw) {
    var pad = 0.08;
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    var c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil((maxX - minX) * ppu));
    c.height = Math.max(2, Math.ceil((maxY - minY) * ppu));
    var g = c.getContext('2d');
    g.translate(-minX * ppu, maxY * ppu);
    g.scale(ppu, -ppu); // units, y up
    g.lineJoin = 'round'; g.lineCap = 'round';
    draw(g);
    return { canvas: c, ox: -minX * ppu, oy: maxY * ppu, ppu: ppu };
  }
  RR.sprite = sprite;

  // ---------------- drawing primitives (units, y up)
  function poly(g, pts, fill, stroke, lw) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 0.06; g.stroke(); }
  }
  function cap(g, a, b, r, col) { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = col; g.lineWidth = r * 2; g.lineCap = 'round'; g.stroke(); }
  function circ(g, x, y, r, col) { g.beginPath(); g.arc(x, y, Math.max(0.001, r), 0, Math.PI * 2); g.fillStyle = col; g.fill(); }
  function ell(g, x, y, rx, ry, col) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = col; g.fill(); }
  function rrect(g, x0, y0, x1, y1, r, col) {
    r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
    g.beginPath();
    g.moveTo(x0 + r, y0); g.lineTo(x1 - r, y0); g.arcTo(x1, y0, x1, y0 + r, r);
    g.lineTo(x1, y1 - r); g.arcTo(x1, y1, x1 - r, y1, r);
    g.lineTo(x0 + r, y1); g.arcTo(x0, y1, x0, y1 - r, r);
    g.lineTo(x0, y0 + r); g.arcTo(x0, y0, x0 + r, y0, r);
    g.closePath(); g.fillStyle = col; g.fill();
  }
  function dome(g, cx, cy, r, from, to, col) {
    g.beginPath(); g.arc(cx, cy, r, from * Math.PI / 180, to * Math.PI / 180); g.closePath(); g.fillStyle = col; g.fill();
  }
  function star(cx, cy, ro, ri, n) {
    var pts = [];
    for (var i = 0; i < n * 2; i++) {
      var a = Math.PI / 2 + i * Math.PI / n, r = i % 2 === 0 ? ro : ri;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  }
  var lighten = function (h, k) { return RR.mix(h, '#FFFFFF', k); };
  var darken = function (h, k) { return RR.shade(h, k); };
  var LIGHT = '#FFF3A0';

  function outlinedBody(g, outline, body) {
    poly(g, outline, body);
    var top = outline.map(function (p) { return [p[0] * 0.96, Math.max(p[1], 0) * 0.9 + 0.02]; });
    poly(g, top, lighten(body, 0.12));
    poly(g, outline, null, INK, 0.06);
  }

  function robotHead(g, r, o, dizzy) {
    var metal = o.headwear, dark = darken(metal, 0.6);
    cap(g, [0, r * 0.9], [0, r * 1.35], r * 0.06, INK); circ(g, 0, r * 1.42, r * 0.14, INK); circ(g, 0, r * 1.42, r * 0.1, '#FF6B6B');
    rrect(g, -r * 1.02, -r * 0.95, r * 1.02, r * 0.98, r * 0.32, INK);
    rrect(g, -r * 0.94, -r * 0.87, r * 0.94, r * 0.9, r * 0.26, metal);
    rrect(g, -r * 0.94, -r * 0.87, -r * 0.3, r * 0.9, r * 0.26, lighten(metal, 0.15));
    rrect(g, -r * 0.2, -r * 0.05, r * 1.0, r * 0.45, r * 0.18, INK);
    if (dizzy) {
      [[r * 0.2, r * 0.2], [r * 0.65, r * 0.2]].forEach(function (e) {
        cap(g, [e[0] - r * 0.1, e[1] - r * 0.1], [e[0] + r * 0.1, e[1] + r * 0.1], r * 0.04, '#FF6B6B');
        cap(g, [e[0] - r * 0.1, e[1] + r * 0.1], [e[0] + r * 0.1, e[1] - r * 0.1], r * 0.04, '#FF6B6B');
      });
    } else {
      circ(g, r * 0.2, r * 0.2, r * 0.11, o.accent); circ(g, r * 0.65, r * 0.2, r * 0.11, o.accent);
    }
    for (var i = 0; i < 4; i++) rrect(g, r * 0.05 + i * r * 0.18, -r * 0.5, r * 0.17 + i * r * 0.18, -r * 0.3, r * 0.03, dark);
    circ(g, -r * 0.95, 0, r * 0.18, INK); circ(g, -r * 0.95, 0, r * 0.12, dark);
  }

  // ---------------- vehicles
  RR.Art = {
    body: function (v) {
      var key = 'body_' + v.id;
      if (cache[key]) return cache[key];
      var minX = -1.75, minY = -0.9, maxX = 1.8, maxY = 1.6;
      var b = v.body, a = v.accent, t = v.trim;
      cache[key] = sprite(minX, minY, maxX, maxY, 110, function (g) {
        switch (v.shape) {
          case 'jeep':
            cap(g, [-1.2, 0.25], [-1.05, 0.95], 0.07, INK); cap(g, [-1.05, 0.95], [-0.65, 0.95], 0.07, INK);
            cap(g, [-1.2, 0.25], [-1.05, 0.95], 0.045, t); cap(g, [-1.05, 0.95], [-0.65, 0.95], 0.045, t);
            poly(g, [[0.42, 0.25], [0.55, 0.25], [0.32, 0.78], [0.2, 0.78]], INK);
            poly(g, [[0.45, 0.27], [0.52, 0.27], [0.3, 0.75], [0.23, 0.75]], 'rgba(178,230,255,0.85)');
            circ(g, -1.52, 0.08, 0.3, INK); circ(g, -1.52, 0.08, 0.25, lighten(t, 0.1)); circ(g, -1.52, 0.08, 0.12, lighten(t, 0.5));
            outlinedBody(g, v.outline, b);
            poly(g, [[-1.4, -0.24], [1.42, -0.24], [1.46, -0.08], [-1.4, -0.08]], a);
            cap(g, [-0.6, 0.02], [-0.6, 0.2], 0.02, darken(b, 0.7)); cap(g, [0.3, 0.02], [0.3, 0.2], 0.02, darken(b, 0.7));
            circ(g, 1.42, 0.08, 0.07, LIGHT);
            cap(g, [0.3, 0.45], [0.45, 0.3], 0.03, INK);
            break;
          case 'bike':
            cap(g, [0.5, 0.3], [0.8, -0.4], 0.07, INK); cap(g, [0.5, 0.3], [0.8, -0.4], 0.045, lighten(t, 0.6));
            cap(g, [-0.2, -0.05], [-0.75, -0.4], 0.07, INK); cap(g, [-0.2, -0.05], [-0.75, -0.4], 0.045, t);
            rrect(g, -0.35, -0.25, 0.2, 0.05, 0.06, INK); rrect(g, -0.32, -0.22, 0.17, 0.02, 0.05, lighten(t, 0.3));
            outlinedBody(g, v.outline, b);
            poly(g, [[-0.55, 0.18], [-0.1, 0.32], [0.15, 0.3], [0.1, 0.18]], a);
            cap(g, [0.42, 0.5], [0.62, 0.62], 0.04, INK); cap(g, [0.5, 0.3], [0.48, 0.55], 0.035, INK);
            poly(g, [[0.45, 0.2], [0.85, 0.15], [0.7, 0.3]], a);
            cap(g, [-0.4, -0.12], [-0.85, 0.05], 0.05, darken(t, 0.8));
            break;
          case 'monster':
            [[[-1.1, 0.35], [-0.95, 1.05]], [[-0.95, 1.05], [0.35, 1.05]], [[0.35, 1.05], [0.6, 0.35]]].forEach(function (s) { cap(g, s[0], s[1], 0.08, INK); });
            [[[-1.1, 0.35], [-0.95, 1.05]], [[-0.95, 1.05], [0.35, 1.05]], [[0.35, 1.05], [0.6, 0.35]]].forEach(function (s) { cap(g, s[0], s[1], 0.05, a); });
            circ(g, -0.6, 1.12, 0.08, LIGHT); circ(g, -0.3, 1.12, 0.08, LIGHT);
            outlinedBody(g, v.outline, b);
            poly(g, [[0.2, -0.12], [1.45, -0.05], [0.95, 0.05], [1.3, 0.12], [0.6, 0.15], [0.85, 0.25], [0.2, 0.2]], a);
            rrect(g, -1.45, -0.17, -0.2, -0.05, 0.04, darken(b, 0.75));
            circ(g, 1.5, 0.1, 0.07, LIGHT);
            break;
          case 'tractor':
            cap(g, [-1.0, 0.3], [-1.0, 1.45], 0.06, INK); cap(g, [-0.05, 0.3], [-0.1, 1.45], 0.06, INK);
            cap(g, [-1.0, 0.3], [-1.0, 1.45], 0.035, t); cap(g, [-0.05, 0.3], [-0.1, 1.45], 0.035, t);
            rrect(g, -1.15, 1.4, 0.05, 1.55, 0.05, INK); rrect(g, -1.12, 1.43, 0.02, 1.52, 0.04, a);
            rrect(g, 0.75, 0.2, 0.86, 0.85, 0.04, INK); rrect(g, 0.77, 0.22, 0.84, 0.83, 0.03, lighten(t, 0.4));
            outlinedBody(g, v.outline, b);
            g.beginPath(); g.arc(-0.75, -0.25, 0.97, 20 * Math.PI / 180, 160 * Math.PI / 180);
            g.strokeStyle = INK; g.lineWidth = 0.14; g.stroke(); g.strokeStyle = a; g.lineWidth = 0.09; g.stroke();
            poly(g, [[0.25, -0.15], [1.22, -0.15], [1.25, 0.05], [0.25, 0.12]], darken(b, 0.8));
            for (var i = 0; i < 4; i++) cap(g, [0.45 + i * 0.2, -0.1], [0.45 + i * 0.2, 0.07], 0.02, INK);
            circ(g, 1.25, 0.12, 0.06, LIGHT);
            cap(g, [-0.05, 0.6], [0.05, 0.35], 0.03, INK);
            break;
          case 'kart':
            cap(g, [-1.0, 0.15], [-1.05, 0.5], 0.05, INK);
            rrect(g, -1.3, 0.45, -0.8, 0.6, 0.04, INK); rrect(g, -1.27, 0.48, -0.83, 0.57, 0.03, a);
            outlinedBody(g, v.outline, b);
            poly(g, [[0.4, 0.1], [1.15, 0.03], [1.18, -0.05], [0.3, -0.05]], a);
            circ(g, -0.55, 0, 0.1, '#FFFFFF'); circ(g, -0.55, 0, 0.05, a);
            cap(g, [0.25, 0.25], [0.35, 0.1], 0.03, INK);
            cap(g, [-0.95, -0.05], [-1.25, 0], 0.045, lighten(t, 0.4));
            break;
          case 'rover':
            cap(g, [-0.9, 0.2], [-0.9, 1.05], 0.035, INK);
            ell(g, -0.9, 1.1, 0.2, 0.08, INK); ell(g, -0.9, 1.1, 0.17, 0.055, a);
            poly(g, [[-1.35, 0.28], [-0.2, 0.28], [-0.3, 0.42], [-1.25, 0.42]], INK);
            poly(g, [[-1.31, 0.3], [-0.24, 0.3], [-0.32, 0.4], [-1.23, 0.4]], '#3A5BA0');
            for (var k = 1; k < 5; k++) cap(g, [-1.3 + k * 0.21, 0.3], [-1.25 + k * 0.2, 0.4], 0.008, '#7FA2E0');
            outlinedBody(g, v.outline, b);
            rrect(g, -1.25, -0.1, 1.25, 0, 0.03, a);
            circ(g, 1.3, 0.05, 0.06, '#B2FFFF');
            cap(g, [0.45, 0.4], [0.55, 0.15], 0.03, INK);
            break;
        }
      });
      return cache[key];
    },

    wheel: function (v, r) {
      var key = 'wheel_' + v.id + '_' + r;
      if (cache[key]) return cache[key];
      cache[key] = sprite(-r, -r, r, r, 110, function (g) {
        circ(g, 0, 0, r, INK); circ(g, 0, 0, r - 0.03, '#2B2E33');
        var n = Math.max(10, Math.min(26, Math.round(r * 26)));
        for (var i = 0; i < n; i++) {
          var a = i * Math.PI * 2 / n, d = [Math.cos(a), Math.sin(a)];
          cap(g, [d[0] * (r - 0.09), d[1] * (r - 0.09)], [d[0] * (r - 0.02), d[1] * (r - 0.02)], r * 0.06, '#3C4047');
        }
        var rim = v.shape === 'rover' ? '#C9CED6' : lighten(v.trim, 0.55);
        var rr = r * ((v.shape === 'monster' || v.shape === 'tractor') ? 0.5 : 0.58);
        circ(g, 0, 0, rr + 0.025, INK); circ(g, 0, 0, rr, rim);
        for (var s = 0; s < 5; s++) {
          var b = s * Math.PI * 2 / 5 + 0.3;
          cap(g, [0, 0], [Math.cos(b) * rr * 0.85, Math.sin(b) * rr * 0.85], rr * 0.09, darken(rim.charAt(0) === '#' ? rim : '#AAAAAA', 0.7));
        }
        circ(g, 0, 0, rr * 0.32, v.accent); circ(g, 0, 0, rr * 0.14, INK);
      });
      return cache[key];
    },

    torso: function (v, o) {
      var key = 'torso_' + v.id + '_' + o.id;
      if (cache[key]) return cache[key];
      var seat = v.seat, neck = [v.head[0], v.head[1] - v.headR * 0.85], hand = v.hand;
      var sh = [RR.lerp(seat[0], neck[0], 0.78), RR.lerp(seat[1], neck[1], 0.78)];
      var minX = Math.min(seat[0], neck[0], hand[0]) - 0.45, maxX = Math.max(seat[0], neck[0], hand[0]) + 0.3;
      var minY = Math.min(seat[1], hand[1]) - 0.3, maxY = Math.max(neck[1], hand[1]) + 0.3;
      cache[key] = sprite(minX, minY, maxX, maxY, 110, function (g) {
        cap(g, seat, neck, 0.17, INK); cap(g, seat, neck, 0.135, o.jacket);
        cap(g, [seat[0] + 0.03, seat[1] + 0.05], [neck[0] - 0.02, neck[1] - 0.05], 0.05, lighten(o.jacket, 0.2));
        var elbow = [RR.lerp(sh[0], hand[0], 0.5), RR.lerp(sh[1], hand[1], 0.5) - 0.08];
        cap(g, sh, elbow, 0.075, INK); cap(g, elbow, hand, 0.075, INK);
        cap(g, sh, elbow, 0.05, darken(o.jacket, 0.85)); cap(g, elbow, hand, 0.05, darken(o.jacket, 0.85));
        circ(g, hand[0], hand[1], 0.07, INK); circ(g, hand[0], hand[1], 0.05, o.style === 'robot' ? o.headwear : (o.skin || SKIN));
        cap(g, [neck[0] - 0.12, neck[1] + 0.02], [neck[0] + 0.12, neck[1] + 0.02], 0.06, o.scarf);
        cap(g, [neck[0] - 0.1, neck[1]], [neck[0] - 0.35, neck[1] - 0.12], 0.04, o.scarf);
      });
      return cache[key];
    },

    head: function (o, r, dizzy) {
      var key = 'head_' + o.id + '_' + r + (dizzy ? 'd' : '');
      if (cache[key]) return cache[key];
      cache[key] = sprite(-r * 1.6, -r * 1.4, r * 1.5, r * 1.6, 150, function (g) {
        var skin = o.skin || SKIN;
        if (o.style === 'robot') { robotHead(g, r, o, dizzy); return; }
        // hair behind the head
        if (o.style === 'ponytail') { circ(g, -r * 1.05, r * 0.05, r * 0.42, INK); circ(g, -r * 1.05, r * 0.05, r * 0.36, o.hair); circ(g, -r * 0.78, r * 0.3, r * 0.14, o.accent); }
        if (o.style === 'puffs') { circ(g, -r * 0.62, r * 0.9, r * 0.46, INK); circ(g, -r * 0.62, r * 0.9, r * 0.4, o.hair); circ(g, r * 0.5, r * 0.98, r * 0.42, INK); circ(g, r * 0.5, r * 0.98, r * 0.36, o.hair); }
        circ(g, 0, 0, r, INK); circ(g, 0, 0, r * 0.9, skin);
        circ(g, r * 0.55, -r * 0.25, r * 0.16, 'rgba(242,140,128,0.6)');
        if (dizzy) {
          [[r * 0.35, r * 0.1], [r * 0.75, r * 0.1]].forEach(function (e) {
            cap(g, [e[0] - r * 0.1, e[1] - r * 0.1], [e[0] + r * 0.1, e[1] + r * 0.1], r * 0.04, INK);
            cap(g, [e[0] - r * 0.1, e[1] + r * 0.1], [e[0] + r * 0.1, e[1] - r * 0.1], r * 0.04, INK);
          });
          ell(g, r * 0.55, -r * 0.45, r * 0.12, r * 0.08, INK);
        } else {
          circ(g, r * 0.35, r * 0.1, r * 0.12, INK); circ(g, r * 0.75, r * 0.1, r * 0.12, INK);
          circ(g, r * 0.38, r * 0.14, r * 0.04, '#FFFFFF'); circ(g, r * 0.78, r * 0.14, r * 0.04, '#FFFFFF');
          g.beginPath(); g.arc(r * 0.55, -r * 0.15, r * 0.28, -2.4, -0.7); g.strokeStyle = INK; g.lineWidth = r * 0.09; g.stroke();
        }
        var hw = o.headwear, ac = o.accent;
        switch (o.style) {
          case 'helmet': case 'striped': case 'golden':
            dome(g, 0, 0, r * 1.08, 10, 190, INK);
            dome(g, 0, 0, r, 12, 188, hw);
            if (o.style === 'striped') { g.save(); g.beginPath(); g.arc(0, 0, r, 75 * Math.PI / 180, 105 * Math.PI / 180); g.lineTo(0, 0); g.closePath(); g.fillStyle = ac; g.fill(); g.restore(); }
            if (o.style === 'golden') circ(g, -r * 0.3, r * 0.65, r * 0.14, lighten(hw, 0.6));
            cap(g, [-r * 0.9, r * 0.45], [r * 0.95, r * 0.45], r * 0.1, INK);
            rrect(g, r * 0.2, r * 0.33, r * 0.9, r * 0.62, r * 0.12, INK);
            rrect(g, r * 0.26, r * 0.38, r * 0.84, r * 0.57, r * 0.09, o.style === 'helmet' ? '#7FD3FF' : lighten(ac, 0.3));
            break;
          case 'hat':
            ell(g, 0, r * 0.45, r * 1.45, r * 0.22, INK); ell(g, 0, r * 0.45, r * 1.38, r * 0.16, hw);
            dome(g, 0, r * 0.45, r * 0.82, 0, 180, INK); dome(g, 0, r * 0.47, r * 0.75, 0, 180, hw);
            rrect(g, -r * 0.75, r * 0.5, r * 0.75, r * 0.66, r * 0.04, ac);
            break;
          case 'beanie':
            dome(g, 0, r * 0.15, r, 0, 180, INK); dome(g, 0, r * 0.17, r * 0.93, 0, 180, hw);
            rrect(g, -r, r * 0.08, r, r * 0.36, r * 0.1, INK); rrect(g, -r * 0.96, r * 0.11, r * 0.96, r * 0.33, r * 0.09, ac);
            circ(g, 0, r * 1.15, r * 0.26, INK); circ(g, 0, r * 1.15, r * 0.21, ac);
            break;
          case 'ponytail':
            dome(g, 0, r * 0.05, r * 1.0, 20, 200, INK); dome(g, 0, r * 0.07, r * 0.93, 22, 198, o.hair);
            cap(g, [-r * 0.2, r * 0.75], [r * 0.6, r * 0.55], r * 0.12, o.hair);
            break;
          case 'cap':
            dome(g, 0, r * 0.2, r * 0.98, 0, 180, INK); dome(g, 0, r * 0.22, r * 0.9, 0, 180, hw);
            rrect(g, r * 0.2, r * 0.14, r * 1.55, r * 0.34, r * 0.1, INK); rrect(g, r * 0.25, r * 0.18, r * 1.5, r * 0.3, r * 0.08, ac);
            circ(g, 0, r * 1.1, r * 0.1, ac);
            break;
          case 'puffs':
            rrect(g, -r * 0.95, r * 0.42, r * 0.95, r * 0.62, r * 0.1, INK); rrect(g, -r * 0.92, r * 0.45, r * 0.92, r * 0.59, r * 0.08, ac);
            break;
          case 'bubble':
            circ(g, 0, 0, r * 1.32, RR.rgba(hw, 0.35));
            g.beginPath(); g.arc(0, 0, r * 1.32, 0, Math.PI * 2); g.strokeStyle = INK; g.lineWidth = r * 0.08; g.stroke();
            circ(g, -r * 0.5, r * 0.7, r * 0.18, 'rgba(255,255,255,0.7)');
            rrect(g, -r * 0.9, -r * 1.35, r * 0.9, -r * 1.1, r * 0.08, ac);
            break;
        }
      });
      return cache[key];
    },

    // ---------------- pickups & track furniture
    coin: function (tier) {
      var key = 'coin_' + tier;
      if (cache[key]) return cache[key];
      var face = ['#FFD23F', '#4FD1A5', '#FF6B6B'][tier], rim = ['#D19A12', '#249172', '#C23B3B'][tier];
      cache[key] = sprite(-0.32, -0.32, 0.32, 0.32, 120, function (g) {
        circ(g, 0, 0, 0.32, INK); circ(g, 0, 0, 0.29, rim); circ(g, -0.02, 0.02, 0.24, face);
        poly(g, star(-0.02, 0.02, 0.14, 0.065, 5), lighten(face, 0.55));
        ell(g, -0.13, 0.14, 0.05, 0.03, 'rgba(255,255,255,0.7)');
      });
      return cache[key];
    },
    fuelCan: function () {
      if (cache.fuel) return cache.fuel;
      cache.fuel = sprite(-0.4, -0.45, 0.4, 0.5, 110, function (g) {
        var red = '#E5484D';
        cap(g, [0.12, 0.33], [0.3, 0.48], 0.07, INK); cap(g, [0.12, 0.33], [0.3, 0.48], 0.04, '#8D95A3');
        rrect(g, -0.33, -0.42, 0.33, 0.38, 0.1, INK); rrect(g, -0.29, -0.38, 0.29, 0.34, 0.08, red);
        rrect(g, -0.22, 0.22, 0.05, 0.42, 0.05, INK); rrect(g, -0.16, 0.27, -0.01, 0.36, 0.03, red);
        circ(g, 0, -0.1, 0.12, '#FFFFFF'); poly(g, [[-0.1, -0.04], [0.1, -0.04], [0, 0.15]], '#FFFFFF');
        ell(g, -0.18, 0.1, 0.04, 0.12, 'rgba(255,255,255,0.35)');
      });
      return cache.fuel;
    },
    sign: function () {
      if (cache.sign) return cache.sign;
      cache.sign = sprite(-0.8, 0, 0.8, 2.3, 80, function (g) {
        rrect(g, -0.09, 0, 0.09, 1.7, 0.04, INK); rrect(g, -0.06, 0, 0.06, 1.68, 0.03, '#A9744F');
        rrect(g, -0.75, 1.35, 0.75, 2.2, 0.12, INK); rrect(g, -0.7, 1.4, 0.7, 2.15, 0.1, '#FFF4D6');
      });
      return cache.sign;
    },
    flag: function () {
      if (cache.flag) return cache.flag;
      cache.flag = sprite(-0.2, 0, 1.3, 2.8, 80, function (g) {
        rrect(g, -0.06, 0, 0.06, 2.7, 0.04, INK); rrect(g, -0.035, 0, 0.035, 2.68, 0.03, '#FFFFFF');
        poly(g, [[0.05, 2.65], [1.3, 2.3], [0.05, 1.9]], INK); poly(g, [[0.08, 2.58], [1.18, 2.3], [0.08, 1.98]], '#FFD23F');
      });
      return cache.flag;
    },

    // ---------------- scenery
    deco: function (kind, variant, tint) {
      var key = 'deco_' + kind + variant + tint;
      if (cache[key]) return cache[key];
      var dark = darken(tint, 0.75), light = lighten(tint, 0.2);
      var s;
      switch (kind) {
        case 'trees':
          s = sprite(-1.1, 0, 1.1, 3.0, 50, function (g) {
            rrect(g, -0.14, 0, 0.14, 1.4, 0.06, '#7A5134');
            if (variant === 0) { circ(g, -0.45, 1.5, 0.55, dark); circ(g, 0.45, 1.55, 0.55, dark); circ(g, 0, 2.1, 0.7, tint); circ(g, -0.2, 2.3, 0.3, light); }
            else { ell(g, 0, 1.9, 0.65, 0.95, tint); ell(g, -0.18, 2.1, 0.25, 0.4, light); }
          }); break;
        case 'cacti':
          s = sprite(-0.9, 0, 0.9, 2.4, 50, function (g) {
            cap(g, [0, 0.1], [0, 1.9], 0.24, dark); cap(g, [0, 0.1], [0, 1.9], 0.19, tint);
            if (variant === 0) { cap(g, [0, 0.9], [-0.55, 0.9], 0.15, tint); cap(g, [-0.55, 0.9], [-0.55, 1.5], 0.15, tint); }
            cap(g, [0, 1.2], [0.5, 1.2], 0.14, tint); cap(g, [0.5, 1.2], [0.5, 1.65], 0.14, tint);
            cap(g, [-0.05, 0.3], [-0.05, 1.8], 0.04, light); circ(g, 0, 1.98, 0.09, '#FF7EB6');
          }); break;
        case 'pines':
          s = sprite(-1, 0, 1, 3.3, 50, function (g) {
            rrect(g, -0.12, 0, 0.12, 0.8, 0.05, '#6B4A33');
            for (var i = 0; i < 3; i++) {
              var y = 0.5 + i * 0.75, w = 0.95 - i * 0.22;
              poly(g, [[-w, y], [w, y], [0, y + 1.0]], tint);
              poly(g, [[-w * 0.45, y + 0.55], [w * 0.45, y + 0.55], [0, y + 1.0]], '#FFFFFF');
            }
          }); break;
        case 'rocks':
          s = sprite(-1.2, 0, 1.2, 1.5, 50, function (g) {
            var pts = variant === 0 ? [[-1.1, 0], [1.1, 0], [0.85, 0.9], [0.2, 1.4], [-0.6, 1.1]] : [[-0.7, 0], [0.8, 0], [0.55, 0.7], [-0.4, 0.8]];
            poly(g, pts, tint, dark, 0.06);
            var l = pts[pts.length - 1];
            poly(g, [l, [0, l[1] * 0.6], [-0.2, 0.1], [-0.6, 0.1]], light);
          }); break;
        case 'antennas':
          s = sprite(-1.3, 0, 1.3, 2.5, 50, function (g) {
            if (variant === 0) { cap(g, [0, 0], [0, 1.9], 0.06, dark); ell(g, 0.1, 2.0, 0.55, 0.2, tint); circ(g, 0, 2.35, 0.09, '#FF6B6B'); }
            else {
              g.beginPath(); g.ellipse(0, 0, 1.2, 1.02, 0, 0, Math.PI); g.closePath(); g.fillStyle = tint; g.fill();
              rrect(g, -0.25, 0, 0.25, 0.55, 0.1, dark); circ(g, 0.6, 0.45, 0.12, '#7FD3FF'); circ(g, -0.6, 0.45, 0.12, '#7FD3FF');
            }
          }); break;
      }
      cache[key] = s;
      return s;
    },

    // ---------------- composite images for menus (data URLs)
    vehiclePreview: function (v, o, ppm, silhouette) {
      var key = 'prev_' + v.id + o.id + ppm + (silhouette ? 's' : '');
      if (cache[key]) return cache[key];
      var low = Math.min.apply(null, v.wheels.map(function (w) { return w.y - w.r; }));
      var spr = sprite(-1.9, low - 0.1, 1.9, v.head[1] + v.headR * 1.5 + 0.6, ppm, function (g) {
        var draw = function (sp, x, y) {
          g.save(); g.translate(x, y); g.scale(1 / sp.ppu, -1 / sp.ppu); g.drawImage(sp.canvas, -sp.ox, -sp.oy); g.restore();
        };
        if (!v.driverFront) draw(RR.Art.torso(v, o), 0, 0);
        draw(RR.Art.body(v), 0, 0);
        if (v.driverFront) draw(RR.Art.torso(v, o), 0, 0);
        draw(RR.Art.head(o, v.headR, false), v.head[0], v.head[1]);
        v.wheels.forEach(function (w) { draw(RR.Art.wheel(v, w.r), w.x, w.y); });
        if (silhouette) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(20,26,36,0.88)'; g.fillRect(-5, -5, 10, 10); }
      });
      cache[key] = spr.canvas.toDataURL();
      return cache[key];
    },
    headPreview: function (o, px) {
      var key = 'hprev_' + o.id + px;
      if (cache[key]) return cache[key];
      var spr = RR.Art.head(o, 0.3, false);
      var c = document.createElement('canvas'); c.width = c.height = px;
      var g = c.getContext('2d'), k = px / spr.canvas.width;
      g.drawImage(spr.canvas, 0, (px - spr.canvas.height * k) / 2, px, spr.canvas.height * k);
      cache[key] = c.toDataURL();
      return cache[key];
    },
    stagePreview: function (stage) {
      var key = 'sprev_' + stage.id;
      if (cache[key]) return cache[key];
      var w = 320, h = 180, c = document.createElement('canvas'); c.width = w; c.height = h;
      var g = c.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, stage.sky[0]); grd.addColorStop(1, stage.sky[1]);
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      if (stage.stars) { var r = RR.rng(3); g.fillStyle = '#FFF'; for (var i = 0; i < 30; i++) g.fillRect(r() * w, r() * h * 0.6, 1.5, 1.5); }
      g.fillStyle = stage.skyBody === 'planet' ? '#3D7DD8' : '#FFE27A';
      g.beginPath(); g.arc(w * 0.8, h * 0.25, 18, 0, Math.PI * 2); g.fill();
      [[stage.hills[0], 0.42, 1.3, 0.5], [stage.hills[1], 0.52, 2.1, 1.7]].forEach(function (L) {
        g.fillStyle = L[0]; g.beginPath(); g.moveTo(0, h);
        for (var x = 0; x <= w; x += 4) g.lineTo(x, h * L[1] - Math.sin(x / w * Math.PI * 2 * L[2] + L[3]) * h * 0.1);
        g.lineTo(w, h); g.fill();
      });
      var top = function (x) {
        var hh = 0; stage.octaves.forEach(function (o) { hh += (RR.perlin(x * 0.35 / o.wl + 13.7, 4.2) - 0.5) * 2 * o.amp; });
        return h * 0.72 - hh * 4 - x * stage.uphill * 3;
      };
      g.beginPath(); g.moveTo(0, h); for (var x2 = 0; x2 <= w; x2 += 2) g.lineTo(x2, top(x2)); g.lineTo(w, h); g.closePath();
      var gg = g.createLinearGradient(0, h * 0.5, 0, h); gg.addColorStop(0, stage.ground.fill); gg.addColorStop(1, stage.ground.deep);
      g.fillStyle = gg; g.fill();
      g.beginPath(); for (var x3 = 0; x3 <= w; x3 += 2) g.lineTo(x3, top(x3) + 3);
      g.strokeStyle = stage.ground.surface; g.lineWidth = 7; g.stroke();
      cache[key] = c.toDataURL();
      return cache[key];
    },
    coinIcon: function () { return cache.coinIcon || (cache.coinIcon = RR.Art.coin(0).canvas.toDataURL()); },
    fuelIcon: function () { return cache.fuelIcon || (cache.fuelIcon = RR.Art.fuelCan().canvas.toDataURL()); }
  };
})();
