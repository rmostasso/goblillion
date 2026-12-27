/* The world and the dig: one tall cross-section of the earth, drawn by hand in code, and the
   camera that travels down it. Still rock and rooms are drawn once into tiles; only lights,
   creatures, particles and the rig are drawn every frame.
   Units: the world is measured in "u" (S per yard), y = 0 is the ground, x = 0 is the shaft. */
(function () {
  'use strict';
  window.WT = window.WT || {};
  var rules = window.WT.rules;

  var S = 1.6, TILE = 512, SHAFT = 56, KEEP = 9;
  var INK = '#071a1b', PARCH = '#e4efcf', SHADE = '#a9c79a', LANTERN = '#ffc24a';
  var COPPER = '#3f9079', BONE = '#eef5d8', RUST = '#a5532f', GOLD = '#f0b93a', STEEL = '#7f9490', IRON = '#4d625f';
  var SLIME = '#8cf03c', TAN = '#bf9c64', RED = '#cf3b22', FLESH = '#5c2f66', SCLERA = '#dfe6a6';
  var PARTY = ['#ffd05a', '#ff6a4a', '#8cf03c', '#5ad0e8', '#ffd05a', '#c88cff'];
  var LY = rules.LAYERS.map(function (l) { return l.from * S; });
  var BOTTOM = 7000 * S;
  var CORE = { x: 0, y: BOTTOM - 40, r: 330 };

  /* Where the rig can stand. Every open space it digs through is listed once, here: the rooms are drawn from this list
     and rest() reads it, so what is drawn under the rig is always what holds it up.
     up = how far the standing floor lies above the bottom of the room (above the sludge, above the lava). */
  var ROOMS = [
    { first: 640, step: 0, h: 172, count: 1, up: 24 }, // the scrap cellar under the street
    { first: 150, step: 430, h: 200, count: 4, up: 52 }, { first: 150, step: 460, h: 206, count: 4, up: 19 },
    { first: 160, step: 460, h: 250, count: 4, up: 44 }, { first: 160, step: 446, h: 262, count: 4, up: 26 },
    { first: 160, step: 420, h: 250, count: 4, up: 30 }];
  var BITE = 22, SLAB = 46, PLANK = 24; // tip below the feet; least rock under a tip; thickness of a deck
  var CAVE = CORE.y - CORE.r - 72, OPEN = [{ top: 0, floor: 0 }]; // the street comes first
  ROOMS.forEach(function (r, i) {
    for (var k = 0; k < r.count; k++) OPEN.push({ top: LY[i] + r.first + k * r.step, floor: LY[i] + r.first + k * r.step + r.h - r.up });
  });
  [3, 2, 1, 0].forEach(function (n) { // decks hung on chains in front of the World-Soul, the last one at 7,000 yards
    var d = BOTTOM - BITE - n * 123;
    OPEN.push({ top: n === 3 ? CAVE : d - 123 + PLANK, floor: d, deck: true });
  });

  /* Where the rig rests for a depth: y = its tip, in u; on = street, floor, rock or deck; its feet are at y - BITE. */
  function rest(yards) {
    var y = clamp(+yards || 0, 0, 7000) * S, i, o, e, best = null;
    function at(y, on) { return { y: y, on: on }; }
    if (!y) return at(0, 'street');
    if (y >= CAVE) {
      OPEN.forEach(function (o) { if (o.deck && (best === null || Math.abs(o.floor + BITE - y) < Math.abs(best - y))) best = o.floor + BITE; });
      return at(best, 'deck');
    }
    for (i = 0; i < OPEN.length; i++) {
      o = OPEN[i]; e = o.floor + BITE;
      if (y <= o.top - SLAB) break;
      if (y < o.top) return at(o.top - SLAB, 'rock'); // too thin to hold: stop a little higher
      if (o.deck) break;
      if (y < e + 12) return at(e, 'floor');
      if (y < e + 24) return at(e + 24, 'rock');
    }
    return at(y, 'rock');
  }

  /* The way down from tip a to tip b: drill through rock, drop through every open space. Drilling grinds first, then runs. */
  function route(a, b) {
    var legs = [], y = a, dug = 0, falls = 0, at = 0;
    function run(u) { return 0.12 * u + 0.88 * Math.pow(u, 2.1); }
    function when(share) { var lo = 0, hi = 1, i, m; for (i = 0; i < 24; i++) { m = (lo + hi) / 2; if (run(m) < share) lo = m; else hi = m; } return hi; }
    OPEN.forEach(function (o) {
      if (o.top <= 0 || o.top < a || o.floor + BITE > b + 1) return;
      legs.push({ a: y, b: o.top + 8 }, { a: o.top + 8, b: o.floor + BITE, fall: true });
      dug += o.top + 8 - y; falls++; y = o.floor + BITE;
    });
    if (b > y || !legs.length) { legs.push({ a: y, b: b }); dug += b - y; }
    var time = 1.28 + Math.min(0.5, 0.12 * falls), ft = falls ? Math.min(0.17, time * 0.45 / falls) : 0, dig = time - falls * ft, done = 0, u = 0, v;
    legs.forEach(function (l) {
      l.t0 = at;
      if (l.fall) at += ft;
      else { done += l.b - l.a; v = dug ? when(done / dug) : 1; l.u = u; l.done = done - (l.b - l.a); at += (v - u) * dig; u = v; }
      l.t1 = at;
    });
    return { time: time, legs: legs, at: function (t) { // { y, leg }
      var i = 0, l, k;
      while (i < legs.length - 1 && t >= legs[i].t1) i++;
      l = legs[i]; k = clamp((t - l.t0) / (l.t1 - l.t0 || 1), 0, 1);
      return { leg: i, y: l.fall ? lerp(l.a, l.b, k * k) : clamp(l.a + run(l.u + (t - l.t0) / dig) * dug - l.done, l.a, l.b) };
    } };
  }

  // b = base, d = dark, l = lit edge, s = loose stone, v = room back wall top / bottom, j = share of scrap among the stones
  var ROCK = [
    { b: '#2b4f4a', d: '#173230', l: '#5f9a82', s: '#7b9188', v: ['#12302f', '#1d4a42'], j: 0.8 },
    { b: '#42542a', d: '#263418', l: '#86a044', s: '#8c9a62', v: ['#14261a', '#22451c'], j: 0.45 },
    { b: '#3c4647', d: '#232b2e', l: '#73877f', s: '#8b9a90', v: ['#1b2224', '#2f2c1e'], j: 0.15 },
    { b: '#4a2a28', d: '#2a1618', l: '#94482f', s: '#74524a', v: ['#2a1618', '#5a2413'], j: 0.3 },
    { b: '#155048', d: '#0b302e', l: '#46ac88', s: '#5fa58c', v: ['#0c2b2a', '#17594a'], j: 0.12 },
    { b: '#2f2144', d: '#191028', l: '#6a4390', s: '#56407a', v: ['#120b1c', '#2a1640'], j: 0 },
    { b: '#24345a', d: '#142039', l: '#4a68a8', s: '#54709f', v: ['#101a33', '#1b3560'], j: 0 }
  ];
  // Edge darkness (r, g, b, strength) by layer.
  var AIR = [[3, 22, 26, 0.4], [6, 18, 4, 0.7], [4, 10, 12, 0.72], [26, 6, 4, 0.66],
    [2, 20, 18, 0.62], [8, 2, 18, 0.78], [4, 8, 30, 0.5]];
  var SPARK = ['#9a9084', '#a9b0ad', '#f4ffe0', '#6bf04a', '#63b4ff', '#d08fff', '#ff9a35'];

  var g = null, R = null; // the canvas being drawn on and the seeded random in use

  /* ---------- drawing by hand ---------- */
  function rr(a, b) { return a + (b - a) * R(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function hash(i, s) { var v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); }
  function noise(x, s) {
    var i = Math.floor(x), f = x - i;
    f = f * f * (3 - 2 * f);
    return hash(i, s) * (1 - f) + hash(i + 1, s) * f;
  }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) {
    var p = rgb(a), q = rgb(b);
    return '#' + p.map(function (v, i) { return ('0' + Math.round(lerp(v, q[i], t)).toString(16)).slice(-2); }).join('');
  }
  function layerOf(y) { return rules.layerAt(clamp(y / S, 0, 7000)); }

  // Straight-sided shape or line with a slightly unsteady hand.
  function trace(pts, closed, w) {
    var p = new Path2D(), n = pts.length, i, a, b;
    var j = pts.map(function (q) { return [q[0] + rr(-w, w) * 0.6, q[1] + rr(-w, w) * 0.6]; });
    p.moveTo(j[0][0], j[0][1]);
    for (i = 1; i < (closed ? n + 1 : n); i++) {
      a = j[i - 1]; b = j[i % n];
      p.quadraticCurveTo((a[0] + b[0]) / 2 + rr(-w, w), (a[1] + b[1]) / 2 + rr(-w, w), b[0], b[1]);
    }
    if (closed) p.closePath();
    return p;
  }
  // Rounded shape or line through the points.
  function soft(pts, closed) {
    var p = new Path2D(), n = pts.length, i, a, b;
    if (closed) {
      p.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
      for (i = 0; i < n; i++) {
        a = pts[i]; b = pts[(i + 1) % n];
        p.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      p.closePath();
    } else {
      p.moveTo(pts[0][0], pts[0][1]);
      for (i = 1; i < n - 1; i++) {
        a = pts[i]; b = pts[i + 1];
        p.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      p.lineTo(pts[n - 1][0], pts[n - 1][1]);
    }
    return p;
  }
  function blob(x, y, rx, ry, n, k) {
    var pts = [], i, a, m;
    for (i = 0; i < n; i++) {
      a = i / n * Math.PI * 2; m = 1 + rr(-k, k);
      pts.push([x + Math.cos(a) * rx * m * 1.08, y + Math.sin(a) * ry * m * 1.08]);
    }
    return soft(pts, true);
  }
  function oval(x, y, rx, ry, rot) {
    var p = new Path2D();
    p.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, Math.PI * 2);
    return p;
  }
  function stroke(p, col, w, a) {
    if (a !== undefined) g.globalAlpha = a;
    g.strokeStyle = col; g.lineWidth = w; g.stroke(p);
    if (a !== undefined) g.globalAlpha = 1;
  }
  function paint(p, fill, w) {
    g.fillStyle = fill; g.fill(p);
    if (w) stroke(p, INK, w);
  }
  function box(x, y, w, h, fill, lw, wob) {
    var p = trace([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true, wob === undefined ? 1.2 : wob);
    paint(p, fill, lw);
    return p;
  }
  function limb(pts, w, col, lw) { // thick line with an ink edge
    var p = soft(pts, false);
    stroke(p, INK, w + (lw || 5)); stroke(p, col, w);
  }
  function hatch(x, y, len, n, ang, a) {
    var i, c = Math.cos(ang), s = Math.sin(ang), p = new Path2D(), ox, oy, l;
    for (i = 0; i < n; i++) {
      ox = x - s * i * 6 + rr(-1, 1); oy = y + c * i * 6 + rr(-1, 1);
      l = len * rr(0.6, 1.1);
      p.moveTo(ox, oy); p.quadraticCurveTo(ox + c * l / 2 + rr(-1.5, 1.5), oy + s * l / 2 + rr(-1.5, 1.5), ox + c * l, oy + s * l);
    }
    stroke(p, INK, 1.8, a);
  }
  function glow(x, y, r, col, a) {
    var c = rgb(col).join(','), q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, 'rgba(' + c + ',' + a + ')');
    q.addColorStop(0.35, 'rgba(' + c + ',' + a * 0.45 + ')');
    q.addColorStop(1, 'rgba(' + c + ',0)');
    g.globalCompositeOperation = 'screen';
    g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.globalCompositeOperation = 'source-over';
  }
  function fade(y0, y1, a, b) {
    var q = g.createLinearGradient(0, y0, 0, y1);
    q.addColorStop(0, a); q.addColorStop(1, b);
    return q;
  }

  /* ---------- goblin metalwork ---------- */
  function sheen(y0, y1, col) { return fade(y0, y1, mix(col, '#ffffff', 0.2), mix(col, INK, 0.42)); }
  function rivet(x, y, r) { g.fillStyle = INK; g.fill(oval(x, y, r + 1.2, r + 1.2)); g.fillStyle = '#cfe2c8'; g.fill(oval(x - 0.3, y - 0.4, r, r)); }
  function rect(x, y, w, h, wob) { return trace([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true, wob === undefined ? 1.1 : wob); }
  function plate(x, y, w, h, col, lw) { // a lit steel plate with rivets, and sometimes a rust run
    var p = rect(x, y, w, h), i, rx;
    paint(p, sheen(y, y + h, col), lw || 3);
    stroke(trace([[x + 4, y + 3.4], [x + w - 4, y + 3.4]], false, 0.4), mix(col, '#ffffff', 0.55), 1.5, 0.7);
    if (w > 22 && h > 12) [[5, 6], [w - 5, 6], [5, h - 5], [w - 5, h - 5]].forEach(function (q) { rivet(x + q[0], y + q[1], 1.5); });
    if (h > 18) for (i = 0; i < w / 70; i++) { rx = rr(x + 8, x + w - 8); stroke(trace([[rx, y + 6], [rx + rr(-1, 1), y + h * rr(0.4, 0.85)]], false, 1), RUST, rr(2, 5), 0.3); }
  }
  function tube(pts, w, col) { // a round pipe, lit from above left
    var p = soft(pts, false);
    stroke(p, INK, w + 5.5); stroke(p, mix(col, INK, 0.5), w);
    g.save(); g.translate(-w * 0.07, -w * 0.13); stroke(p, col, w * 0.64);
    g.translate(-w * 0.07, -w * 0.13); stroke(p, mix(col, '#ffffff', 0.45), w * 0.13, 0.85); g.restore();
  }
  function flange(x, y, w, a, col) { // the bolted ring where two pipes meet; a = direction of the pipe
    g.save(); g.translate(x, y); g.rotate(a);
    var i; paint(rect(-w * 0.15, -w * 0.66, w * 0.3, w * 1.32, 0.6), sheen(-w * 0.7, w * 0.8, col), 3);
    for (i = -1; i < 2; i++) rivet(0, i * w * 0.42, clamp(w * 0.05, 1.3, 3.2));
    g.restore();
  }
  function gear(x, y, r, col, rot) {
    var i, n = r > 16 ? 10 : 8;
    g.save(); g.translate(x, y); g.rotate(rot || 0);
    for (i = 0; i < n; i++) { g.rotate(6.2832 / n); paint(rect(-r * 0.17, -r * 1.24, r * 0.34, r * 0.5, 0.2), col, 2.4); }
    paint(oval(0, 0, r, r), col, 2.8); stroke(oval(0, 0, r * 0.74, r * 0.74), mix(col, '#ffffff', 0.45), 1.6, 0.7);
    for (i = 0; i < 4; i++) { g.rotate(1.5708); paint(oval(0, -r * 0.5, r * 0.15, r * 0.15), mix(col, INK, 0.7)); }
    paint(oval(0, 0, r * 0.24, r * 0.24), INK); g.restore();
  }
  function tyre(x, y, r) {
    paint(oval(x, y, r, r), '#1d2c2d', 2.8); stroke(oval(x, y, r * 0.8, r * 0.8), '#4a6060', r * 0.09, 0.8);
    paint(oval(x, y, r * 0.52, r * 0.52), sheen(y - r * 0.5, y + r * 0.5, STEEL), 2.4);
    for (var i = 0; i < 5; i++) paint(oval(x + Math.cos(i * 1.257) * r * 0.32, y + Math.sin(i * 1.257) * r * 0.32, r * 0.08, r * 0.08), INK);
    paint(oval(x, y, r * 0.13, r * 0.13), GOLD, 1.4);
  }
  function coin(x, y, r, flat) {
    var h = r * (flat || 1);
    paint(oval(x, y, r, h), GOLD, clamp(r / 4, 1.3, 2.6)); stroke(oval(x, y, r * 0.66, h * 0.66), '#a8691a', clamp(r / 7, 0.8, 2));
    stroke(oval(x - r * 0.08, y - h * 0.1, r * 0.82, h * 0.82), '#fff0a0', clamp(r / 9, 0.7, 1.6), 0.7);
  }
  function coins(x, y, w, h) { // a heap of gold standing on y
    var pts = [[x - w / 2, y + 3]], i, t, hx;
    for (i = 0; i <= 8; i++) { t = i / 8; pts.push([x - w / 2 + w * t, y - h * Math.pow(Math.sin(t * 3.14), 0.8) * rr(0.85, 1.05)]); }
    pts.push([x + w / 2, y + 3]);
    glow(x, y - h * 0.5, w * 0.7, GOLD, 0.35);
    paint(soft(pts, true), fade(y - h, y, '#ffdc6a', '#a8641a'), 3);
    for (i = 0; i < w / 5; i++) { t = rr(0.06, 0.94); hx = h * Math.pow(Math.sin(t * 3.14), 0.8); coin(x - w / 2 + w * t, y - hx * rr(0.05, 0.96), rr(4.5, 7), rr(0.45, 0.95)); }
  }
  function bomb(x, y, r) {
    limb([[x + r * 0.4, y - r * 0.8], [x + r * 0.7, y - r * 1.5], [x + r * 1.2, y - r * 1.5]], 2.4, SHADE, 2.6);
    paint(rect(x + r * 0.08, y - r * 1.12, r * 0.6, r * 0.4, 0.3), STEEL, 2.2);
    paint(oval(x, y, r, r), '#2a4146', 2.8); paint(oval(x - r * 0.36, y - r * 0.38, r * 0.24, r * 0.15, -0.7), '#cfe8e0');
    paint(oval(x + r * 1.28, y - r * 1.5, r * 0.2, r * 0.2), '#ffd24a', 1.4);
  }
  function rocket(x, y, k, ang) {
    g.save(); g.translate(x, y); g.rotate(ang || 0); g.scale(k, k);
    paint(trace([[-20, -5], [-40, 0], [-20, 5]], true, 1), '#ff8a2a', 2); paint(trace([[-20, -2], [-30, 0], [-20, 2]], true, 0.5), '#fff0a0');
    paint(trace([[-16, -7], [-26, -16], [-8, -8]], true, 0.4), COPPER, 2.4); paint(trace([[-16, 7], [-26, 16], [-8, 8]], true, 0.4), COPPER, 2.4);
    paint(soft([[-22, -7], [6, -10], [26, 0], [6, 10], [-22, 7]], true), RED, 2.6);
    paint(trace([[10, -8], [28, 0], [10, 8]], true, 0.4), PARCH, 2.4); paint(oval(-1, 0, 4, 4), '#8fe0e8', 2);
    g.restore();
  }
  function bulb(x, y, r, col, a) {
    glow(x, y, r * 6, col, a || 0.55);
    paint(oval(x, y, r, r * 1.15), mix(col, '#ffffff', 0.45), clamp(r * 0.5, 0.9, 2)); paint(oval(x - r * 0.25, y - r * 0.3, r * 0.35, r * 0.35), '#ffffff');
  }
  function scrap(x, y, r, col) { // whatever goblins throw away
    var k = Math.floor(R() * 8), i, p;
    if (k === 0) return tyre(x, y, r * 0.85);
    if (k === 1) return gear(x, y, r * 0.72, mix(col, R() < 0.5 ? RUST : COPPER, 0.5), rr(0, 1));
    g.save(); g.translate(x, y); g.rotate(rr(-0.8, 0.8));
    if (k === 2) { tube([[-r, r * 0.4], [-r * 0.1, r * 0.4], [r * 0.4, 0], [r * 0.4, -r * 0.9]], r * 0.48, mix(col, COPPER, 0.4)); flange(r * 0.4, -r * 0.7, r * 0.5, 1.57, STEEL); }
    else if (k === 3) { // a dented can
      paint(rect(-r * 0.5, -r * 0.75, r, r * 1.5, 1.4), sheen(-r, r, R() < 0.5 ? RED : COPPER), 2.4); paint(oval(0, -r * 0.75, r * 0.5, r * 0.17), STEEL, 2);
      stroke(trace([[-r * 0.5, r * 0.1], [r * 0.5, r * 0.15]], false, 0.6), PARCH, r * 0.18, 0.7);
    } else if (k === 4) { // a spring
      p = []; for (i = 0; i < 9; i++) p.push([(i % 2 ? 1 : -1) * r * 0.4, -r * 0.9 + i * r * 0.22]);
      stroke(trace(p, false, 0.5), INK, 6); stroke(trace(p, false, 0), STEEL, 2.8);
    } else if (k === 5) { // a big bolt
      paint(rect(-r * 0.22, -r * 0.5, r * 0.44, r * 1.4, 0.5), STEEL, 2.4); for (i = 0; i < 4; i++) stroke(trace([[-r * 0.22, i * r * 0.2], [r * 0.22, r * 0.1 + i * r * 0.2]], false, 0), INK, 1.4);
      paint(trace([[-r * 0.55, -r * 0.9], [r * 0.55, -r * 0.9], [r * 0.6, -r * 0.45], [-r * 0.6, -r * 0.45]], true, 0.6), mix(STEEL, '#ffffff', 0.25), 2.4);
    } else { // torn sheet metal
      p = trace([[-r * 1.1, -r * 0.5], [-r * 0.2, -r * 0.7], [r * 0.9, -r * 0.55], [r * 1.1, r * 0.3], [r * 0.2, r * 0.6], [-r * 0.9, r * 0.45]], true, r * 0.08);
      paint(p, sheen(-r * 0.7, r * 0.7, k === 6 ? mix(col, COPPER, 0.6) : mix(col, RUST, 0.55)), 2.6);
      for (i = -2; i < 3; i++) stroke(trace([[i * r * 0.38, -r * 0.5], [i * r * 0.38 + 2, r * 0.42]], false, 0.8), INK, 1.4, 0.4);
      rivet(-r * 0.8, -r * 0.3, 1.5); rivet(r * 0.75, -r * 0.3, 1.5);
    }
    g.restore();
  }
  function heap(x, y, w, h, col) { // scrap piled on the ground line y
    paint(soft([[x - w / 2, y + 4], [x - w * 0.3, y - h * 0.55], [x - w * 0.05, y - h], [x + w * 0.25, y - h * 0.6], [x + w / 2, y + 4]], true), mix(col, INK, 0.45), 3);
    for (var i = 0, t; i < w / 7; i++) { t = rr(-0.42, 0.42); scrap(x + t * w, y - h * (1 - Math.abs(t) * 2) * rr(0.15, 0.95), rr(7, 13), col); }
  }
  function hazard(x, y, w, h) {
    var p = rect(x, y, w, h, 0.4), i;
    paint(p, GOLD, 2.4); g.save(); g.clip(p); g.fillStyle = '#16282a';
    for (i = -1; i < w / 16 + 1; i++) { g.beginPath(); g.moveTo(x + i * 16, y + h); g.lineTo(x + i * 16 + 8, y + h); g.lineTo(x + i * 16 + 8 + h, y); g.lineTo(x + i * 16 + h, y); g.fill(); }
    g.restore(); stroke(p, INK, 2.4);
  }
  function lamp(x, y, drop) { // a caged bulb on a wire
    stroke(trace([[x, y - drop], [x, y - 14]], false, 0.8), INK, 2.4);
    paint(trace([[x - 9, y - 8], [x - 4, y - 16], [x + 4, y - 16], [x + 9, y - 8]], true, 0.3), COPPER, 2.4);
    paint(soft([[x - 6, y - 8], [x - 7, y + 3], [x, y + 10], [x + 7, y + 3], [x + 6, y - 8]], true), LANTERN, 2.2);
    paint(oval(x, y, 3, 4.6), '#fffbd8');
    stroke(trace([[x - 7, y - 1], [x + 7, y - 1]], false, 0), INK, 1.4); stroke(trace([[x, y - 8], [x, y + 9]], false, 0), INK, 1.2, 0.7);
  }

  /* ---------- goblin buildings: x is the middle, y the line they stand on ---------- */
  function roof(x, y, w, h, col) { // corrugated copper with flared eaves
    var p = new Path2D(), n = Math.round(w / 9), i, a, b;
    p.moveTo(x - w / 2 - 9, y - 9); p.quadraticCurveTo(x - w * 0.36, y - h * 0.22, x - w * 0.29, y - h);
    p.lineTo(x + w * 0.29, y - h + 2); p.quadraticCurveTo(x + w * 0.36, y - h * 0.22, x + w / 2 + 9, y - 9);
    p.lineTo(x + w / 2 - 2, y + 7); p.quadraticCurveTo(x, y + 1, x - w / 2 + 2, y + 7); p.closePath();
    paint(p, fade(y - h, y + 7, mix(col, '#d8ffe4', 0.42), mix(col, INK, 0.45)));
    g.save(); g.clip(p);
    for (i = 0; i <= n; i++) {
      a = x + lerp(-0.29, 0.29, i / n) * w; b = x + lerp(-0.56, 0.56, i / n) * w;
      stroke(soft([[a, y - h - 2], [lerp(a, b, 0.42), y - h * 0.42], [b, y + 8]], false), INK, 1.8, 0.5);
      stroke(soft([[a + 2.4, y - h - 2], [lerp(a, b, 0.42) + 2.4, y - h * 0.42], [b + 2.6, y + 8]], false), '#d8ffe4', 1.3, 0.35);
    }
    for (i = 0; i < 3; i++) stroke(trace([[rr(x - w * 0.4, x + w * 0.4), y - h * 0.4], [rr(x - w * 0.4, x + w * 0.4), y]], false, 2), RUST, rr(4, 9), 0.22);
    g.restore(); stroke(p, INK, 3);
    stroke(soft([[x - w / 2 - 6, y - 5], [x - w / 2 + 3, y + 3], [x, y - 2], [x + w / 2 - 3, y + 3], [x + w / 2 + 6, y - 5]], false), '#bff2d0', 1.8, 0.75);
    paint(rect(x - w * 0.31, y - h - 4, w * 0.62, 7, 0.8), mix(col, INK, 0.2), 2.6);
  }
  function pane(x, y, w, h, arch, col) { // lit window, x = middle, y = sill
    var c = col || '#ffb63a', p = arch ? soft([[x - w / 2, y], [x - w / 2, y - h * 0.62], [x - w * 0.34, y - h], [x + w * 0.34, y - h], [x + w / 2, y - h * 0.62], [x + w / 2, y]], true) : rect(x - w / 2, y - h, w, h, 0.8), i;
    glow(x, y - h / 2, Math.max(w, h) * 1.7, c, 0.5);
    stroke(p, INK, 9); stroke(p, '#7a4430', 5); paint(p, fade(y - h, y, '#fff2b0', c));
    g.save(); g.clip(p);
    for (i = 1; i < 3; i++) stroke(trace([[x - w / 2 + w * i / 3, y - h], [x - w / 2 + w * i / 3 + (arch ? (i - 1.5) * -3 : 0), y]], false, 0.4), '#5a2c20', 2);
    stroke(trace([[x - w / 2, y - h * 0.48], [x + w / 2, y - h * 0.5]], false, 0.4), '#5a2c20', 2);
    g.restore();
    paint(rect(x - w / 2 - 5, y, w + 10, 4.5, 0.5), '#8a5238', 2.2);
  }
  function port(x, y, r) { // round window
    glow(x, y, r * 2.8, '#ffb63a', 0.5);
    paint(oval(x, y, r + 4, r + 4), COPPER, 2.8); paint(oval(x, y, r, r), '#ffd068', 2.2);
    stroke(trace([[x - r, y], [x + r, y]], false, 0), '#5a2c20', 2); stroke(trace([[x, y - r], [x, y + r]], false, 0), '#5a2c20', 2);
    for (var i = 0; i < 6; i++) rivet(x + Math.cos(i * 1.047) * (r + 2), y + Math.sin(i * 1.047) * (r + 2), 0.9);
  }
  function door(x, y, w, h) {
    paint(soft([[x - w / 2, y], [x - w / 2, y - h * 0.7], [x - w * 0.3, y - h], [x + w * 0.3, y - h], [x + w / 2, y - h * 0.7], [x + w / 2, y]], true), sheen(y - h, y, '#8a3a26'), 3.2);
    stroke(trace([[x, y], [x, y - h + 2]], false, 0.4), INK, 1.8); stroke(trace([[x - w / 2, y - h * 0.35], [x + w / 2, y - h * 0.36]], false, 0.4), STEEL, 3);
    paint(oval(x + w * 0.26, y - h * 0.45, 2, 2), GOLD, 1.2);
  }
  function awning(x, y, w) {
    var n = Math.max(4, Math.round(w / 10)), i, a, b;
    for (i = 0; i < n; i++) {
      a = x - w / 2 + w * i / n; b = w / n;
      paint(soft([[a + b * 0.15, y - 13], [a + b * 0.85, y - 13], [a + b * 1.05, y], [a + b * 0.5, y + 7], [a - b * 0.05, y]], true), i % 2 ? '#efe0b0' : RED, 1.9);
    }
    paint(rect(x - w / 2 - 3, y - 17, w + 6, 5, 0.5), '#7a4430', 2.2);
  }
  // Floors from the ground up: w, h = wall, r = roof height, x = how far it leans out, c = wall colour, d(x, y, w, h) draws the front.
  function house(x, k, floors) {
    g.save(); g.translate(x, 0); g.scale(k, k);
    var y = 2;
    floors.forEach(function (f, n) {
      var w = f.w, h = f.h, cx = f.x || 0, c = f.c || TAN, i, p;
      p = trace([[cx - w / 2, y], [cx + w / 2, y], [cx + w / 2 + 5, y - h], [cx - w / 2 - 5, y - h]], true, 1.4);
      paint(p, fade(y - h, y, mix(c, INK, 0.35), mix(c, '#ffe9a8', 0.12)), 3);
      g.save(); g.clip(p);
      for (i = 0; i < w / 16; i++) { var bx = rr(cx - w / 2, cx + w / 2), by = rr(y - h, y); stroke(trace([[bx, by], [bx + 9, by], [bx + 9, by + 5]], false, 0.6), mix(c, INK, 0.5), 1.4, 0.55); }
      g.fillStyle = fade(y - h, y - h + 20, 'rgba(4,20,22,0.6)', 'rgba(4,20,22,0)'); g.fillRect(cx - w, y - h, w * 2, 22);
      g.restore();
      [-1, 1].forEach(function (d) { paint(trace([[cx + d * (w / 2 - 7), y], [cx + d * (w / 2 + 2), y], [cx + d * (w / 2 + 7), y - h], [cx + d * (w / 2 - 3), y - h]], true, 0.8), sheen(y - h, y, '#7a4a38'), 2.4); });
      if (!n) { for (i = 0; i < w / 18 - 0.5; i++) plate(cx - w / 2 + i * w / Math.round(w / 18), y - 9, w / Math.round(w / 18), 11, IRON, 2.2); } else paint(rect(cx - w / 2 - 5, y - 6, w + 10, 7, 1), '#8a5238', 2.4);
      if (f.d) f.d(cx, y, w, h);
      y -= h;
      if (f.r) { roof(cx, y + 5, w + 34, f.r, f.rc || COPPER); y -= f.r * 0.86; }
    });
    g.restore();
  }
  function board(x, y, w, h, col, draw) { // a sign edged with bulbs, x, y = middle
    var i, n = Math.round(w / 11), m = Math.round(h / 11);
    glow(x, y, w * 0.8, LANTERN, 0.35);
    paint(rect(x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8, 1.4), sheen(y - h / 2, y + h / 2, '#8a5238'), 3);
    paint(rect(x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4, 0.8), sheen(y - h, y + h, col), 2.2);
    g.save(); g.translate(x, y); draw(); g.restore();
    for (i = 0; i <= n; i++) [-1, 1].forEach(function (d) { bulb(x - w / 2 + w * i / n, y + d * (h / 2 + 0.5), 1.9, '#ffd05a', 0.4); });
    for (i = 1; i < m; i++) [-1, 1].forEach(function (d) { bulb(x + d * w / 2, y - h / 2 + h * i / m, 1.9, '#ffd05a', 0.4); });
  }
  function wirePoint(w, t) { return [lerp(w[0], w[2], t), lerp(w[1], w[3], t) + 4 * w[4] * t * (1 - t)]; }
  function festoon(w, n) { // w = [x0, y0, x1, y1, sag]
    var i, p = [];
    for (i = 0; i <= 12; i++) p.push(wirePoint(w, i / 12));
    stroke(soft(p, false), INK, 2);
    for (i = 1; i < n; i++) { p = wirePoint(w, i / n); bulb(p[0], p[1] + 4, 2.5, PARTY[i % 6], 0.6); }
  }
  function streetlamp(x, h) {
    limb([[x, 2], [x + 1, -h * 0.5], [x - 1, -h]], 4.4, IRON, 4);
    plate(x - 8, -8, 16, 10, IRON, 2.4); flange(x, -h * 0.45, 9, 1.57, COPPER);
    limb([[x - 1, -h], [x + 7, -h - 10], [x + 16, -h - 4]], 3.4, IRON, 3.6);
    glow(x + 16, -h + 12, 66, '#d8f07a', 0.6);
    paint(trace([[x + 5, -h + 6], [x + 11, -h - 5], [x + 21, -h - 5], [x + 27, -h + 6]], true, 0.4), COPPER, 2.6); paint(oval(x + 16, -h + 8, 5.5, 5), '#f4ffb0', 1.8);
  }
  function palm(x, h, k) { // sheet-metal leaves on a pipe
    var i, a, p = [];
    for (i = 0; i < 6; i++) p.push([x + Math.sin(i * 0.5) * 6 * k, -h * i / 5]);
    tube(p, 7 * k, RUST); for (i = 1; i < 5; i++) stroke(trace([[p[i][0] - 5 * k, p[i][1]], [p[i][0] + 5 * k, p[i][1] - 1]], false, 0.4), INK, 2);
    for (i = 0; i < 7; i++) {
      a = -3.3 + i * 0.58; var c = Math.cos(a), s = Math.sin(a), x0 = p[5][0], l = 36 * k;
      paint(soft([[x0, -h], [x0 + c * l * 0.4 - s * 5 * k, -h + s * l * 0.5 + c * 5 * k - 5 * k], [x0 + c * l, -h + s * l * 0.45 + 13 * k], [x0 + c * l * 0.5 + s * 5 * k, -h + s * l * 0.36 - c * 5 * k + 4 * k]], true), i % 2 ? '#5fae3e' : '#3f8a52', 2.6);
    }
    paint(oval(p[5][0], -h, 4 * k, 4 * k), GOLD, 2);
  }
  function hotrod(x, k, col) { // nose to the left, pipes out of the back
    g.save(); g.translate(x, 0); g.scale(k, k);
    glow(-52, -13, 60, '#fff0a0', 0.55);
    [0, 1, 2].forEach(function (i) { tube([[14 + i * 5, -22], [34 + i * 4, -26 - i * 2], [47 + i * 3, -38 - i * 5]], 6, STEEL); });
    paint(soft([[-50, -9], [-48, -20], [-16, -25], [-4, -25], [2, -36], [18, -36], [24, -24], [42, -22], [44, -8]], true), sheen(-36, -6, col), 3);
    paint(soft([[-6, -14], [-24, -20], [-46, -17], [-30, -14], [-44, -11], [-22, -10]], true), LANTERN, 1.6);
    paint(trace([[0, -26], [4, -34], [14, -34], [16, -26]], true, 0.4), '#1d3a3c', 2);
    plate(-32, -34, 20, 11, STEEL, 2.4); [-28, -22, -16].forEach(function (d) { paint(rect(d - 2, -39, 4, 6, 0.2), GOLD, 1.8); });
    tyre(-34, -8, 10); tyre(30, -12, 14.5); paint(oval(-51, -14, 4, 4.6), '#fffbd8', 2.2);
    g.restore();
  }

  /* ---------- things found in the ground ---------- */
  function stone(x, y, r, col) {
    var ry = r * rr(0.62, 0.9);
    paint(blob(x, y, r, ry, 7, 0.16), col, clamp(r / 6, 2, 4));
    stroke(soft([[x - r * 0.6, y - ry * 0.05], [x - r * 0.4, y - ry * 0.55], [x + r * 0.15, y - ry * 0.62]], false),
      mix(col, BONE, 0.45), clamp(r / 7, 1.5, 3.5));
    if (r > 9) hatch(x + r * 0.05, y + ry * 0.5, r * 0.5, 3, -0.9, 0.55);
  }
  function bone(x, y, len, ang) {
    var c = Math.cos(ang), s = Math.sin(ang), e = [[x, y], [x + c * len, y + s * len]];
    [[INK, 4.5], [BONE, 0]].forEach(function (k) {
      stroke(trace(e, false, 0), k[0], 6 + k[1]);
      e.forEach(function (q) {
        [-1, 1].forEach(function (d) {
          g.fillStyle = k[0]; g.fill(oval(q[0] - s * d * 4, q[1] + c * d * 4, 4.6 + k[1] / 2, 4.6 + k[1] / 2));
        });
      });
    });
  }
  function skull(x, y, k) { // a long-snouted beast, nothing in particular
    g.save(); g.translate(x, y); g.scale(k, k);
    paint(trace([[-36, 6], [-30, 20], [10, 22], [26, 14], [6, 9]], true, 1.5), mix(BONE, SHADE, 0.35), 3);
    paint(soft([[-44, -2], [-30, -12], [-6, -16], [10, -30], [34, -26], [42, -6], [34, 12], [8, 8], [-24, 8], [-44, 8]], true), BONE, 3.5);
    paint(oval(13, -11, 7, 8, 0.3), INK); paint(oval(-34, -2, 3.5, 2), INK);
    limb([[30, -24], [44, -38], [40, -54]], 6, mix(BONE, SHADE, 0.5), 4);
    var i, p = new Path2D();
    for (i = 0; i < 6; i++) { p.moveTo(-28 + i * 7, 7); p.lineTo(-25 + i * 7, 13); }
    stroke(p, INK, 2.2);
    g.restore();
  }
  function ore(x, y, col, n) {
    var i, a, m;
    for (i = 0; i < n; i++) {
      a = rr(0, 6.28); m = rr(4, 10);
      g.save(); g.translate(x + Math.cos(a) * m * rr(0.5, 2.6), y + Math.sin(a) * m * rr(0.5, 1.6)); g.rotate(rr(0, 3));
      paint(trace([[-m * 0.7, 0], [0, -m * 0.6], [m * 0.7, -m * 0.1], [m * 0.3, m * 0.6], [-m * 0.4, m * 0.5]], true, 0.8), col, 2.4);
      stroke(trace([[-m * 0.3, -m * 0.05], [m * 0.1, -m * 0.3]], false, 0), mix(col, BONE, 0.7), 1.8);
      g.restore();
    }
  }
  function crystal(x, y, h, w, ang, col) {
    g.save(); g.translate(x, y); g.rotate(ang);
    var p = trace([[-w, 0], [-w * 0.9, -h * 0.7], [0, -h], [w * 0.9, -h * 0.62], [w, 0]], true, 1);
    paint(p, col, 3);
    paint(trace([[-w * 0.15, -2], [-w * 0.1, -h * 0.7], [0, -h + 4], [w * 0.8, -h * 0.6], [w * 0.9, -2]], true, 0.4), mix(col, INK, 0.28));
    stroke(trace([[-w * 0.6, -h * 0.12], [-w * 0.55, -h * 0.62]], false, 0.4), mix(col, '#ffffff', 0.65), 2.4);
    g.restore();
  }

  /* ---------- building the world ---------- */
  function buildWorld(half) {
    var W = { still: [], live: [], lights: [] };
    var X = half + 40, wide = half > 380;

    function add(y0, y1, fn, x0, x1) {
      if (x0 !== undefined && (x0 > X || x1 < -X)) return;
      W.still.push({ y0: y0, y1: y1, fn: fn, seed: W.still.length * 97 + 13 });
    }
    function live(y0, y1, x, r, fn) {
      if (Math.abs(x) - r > X) return;
      W.live.push({ y0: y0, y1: y1, fn: fn, seed: W.live.length * 61 + 7 });
    }
    function light(x, y, r, col, a, speed) {
      if (Math.abs(x) - r > X) return;
      W.lights.push({ x: x, y: y, r: r, c: col, a: a, k: speed || 1, n: W.lights.length });
      add(y - r, y + r, function () { glow(x, y, r * 1.2, col, a * 0.9); }, x - r, x + r);
    }
    function edge(i, x) {
      if (i === 0) return 0; // the street is flat
      return LY[i] + (noise(x / 95 + 40, i) - 0.5) * 84 + (noise(x / 24 + 90, i + 9) - 0.5) * 20;
    }
    function across(fn) { var pts = [], x; for (x = -X; x <= X + 15; x += 15) pts.push([x, fn(x)]); return pts; }

    // A wavy seam of rock that swells and pinches out. h(x) is its thickness.
    function seam(y, h, seed, col, lw) {
      var top = [], low = [];
      across(function (x) {
        var t = Math.max(0, h * (noise(x / 130 + 7, seed) * 1.7 - 0.35)), m = y(x);
        top.push([x, m - t / 2]); low.unshift([x, m + t / 2]); return 0;
      });
      var p = soft(top.concat(low), true);
      g.fillStyle = col; g.fill(p);
      if (lw) stroke(p, INK, lw, 0.7);
    }

    /* The cave roof: overlapping scrap plates, great pipes, bulbs on wires, the far city in the haze */
    var MAIN = wide ? [[-820, -400], [-600, -560], [-240, -640], [160, -600], [470, -440], [820, -350]] : [[-280, -470], [-90, -560], [90, -520], [280, -380]];
    add(-1500, 80, function () {
      var q = g.createLinearGradient(0, -900, 0, 10), i, x, y, r, n, a, pts, p, c;
      q.addColorStop(0, '#08222e'); q.addColorStop(0.45, '#0e4350'); q.addColorStop(0.78, '#1d7a74'); q.addColorStop(1, '#5fbe92');
      g.fillStyle = q; g.fillRect(-X, -1500, X * 2, 1600);
      for (i = 0; i < X / 5; i++) {
        x = rr(-X - 40, X + 40); y = -1300 + Math.pow(R(), 0.8) * 1050; r = rr(46, 120); n = 4 + Math.floor(R() * 3); a = rr(0, 6); pts = [];
        for (c = 0; c < n; c++) pts.push([x + Math.cos(a + c / n * 6.28) * r * rr(0.7, 1.2), y + Math.sin(a + c / n * 6.28) * r * rr(0.5, 0.9)]);
        p = trace(pts, true, 3); c = 1 - smooth(-520, -240, y);
        g.globalAlpha = 0.25 + 0.6 * c; g.fillStyle = sheen(y - r, y + r * 1.4, mix('#155260', '#0b303c', R())); g.fill(p); g.globalAlpha = 1;
        stroke(p, INK, 3, 0.2 + 0.4 * c); g.save(); g.translate(1.5, 3); stroke(p, '#6fc8c0', 1.5, 0.16 + 0.14 * c); g.restore();
        if (c > 0.4) pts.forEach(function (v) { rivet(lerp(v[0], x, 0.16), lerp(v[1], y, 0.16), 1.6); });
      }
      glow(0, -80, 620, '#7fe8a8', 0.4); if (wide) { glow(-560, -60, 420, '#7fe8a8', 0.3); glow(560, -60, 420, '#c08cff', 0.22); }
      // far pipes going up into the dark
      [-0.86, -0.42, 0.36, 0.78].forEach(function (f, k) { x = f * X; stroke(trace([[x, -900], [x + 4, -60]], false, 2), '#0d3a44', 15 + k * 4, 0.55); stroke(trace([[x - 4, -900], [x, -60]], false, 2), '#4fa8a0', 2, 0.3); });
      // two rows of houses lost in the haze
      [['#2f8f86', 0.75, 95], ['#1f6a66', 1, 62]].forEach(function (row, k) {
        for (x = -X - 20 + k * 30; x < X + 40; x += rr(44, 66)) {
          var w = rr(30, 46), h = row[2] * rr(0.75, 1.5), f, yy = 10;
          g.fillStyle = row[0];
          for (f = 0; f < 2; f++) {
            g.fill(trace([[x - w / 2, yy], [x + w / 2, yy], [x + w / 2 + 3, yy - h * 0.5], [x - w / 2 - 3, yy - h * 0.5]], true, 1));
            for (i = 0; i < 3; i++) if (R() < 0.7) { g.fillStyle = R() < 0.8 ? '#ffd070' : '#b8ff8a'; g.globalAlpha = 0.75; g.fillRect(x - w * 0.32 + i * w * 0.25, yy - h * 0.32, w * 0.11, h * 0.13); g.globalAlpha = 1; g.fillStyle = row[0]; }
            yy -= h * 0.5;
            p = trace([[x - w * 0.8, yy + 3], [x - w * 0.42, yy - 4], [x - w * 0.3, yy - h * 0.2], [x + w * 0.3, yy - h * 0.2], [x + w * 0.42, yy - 4], [x + w * 0.8, yy + 3]], true, 0.6);
            g.fillStyle = mix(row[0], INK, 0.28); g.fill(p); stroke(trace([[x - w * 0.42, yy - 4], [x - w * 0.3, yy - h * 0.2], [x + w * 0.3, yy - h * 0.2]], false, 0.4), '#8ff0c8', 1.4, 0.45);
            g.fillStyle = row[0]; w *= 0.72; yy -= h * 0.18;
          }
        }
        g.fillStyle = fade(-190, 0, 'rgba(110,214,160,0)', 'rgba(110,214,160,0.3)'); g.fillRect(-X, -190, X * 2, 200);
      });
      glassTower(wide ? -232 : -62, wide ? 500 : 330); casino(wide ? 590 : 78, wide ? 330 : 250);
      g.fillStyle = fade(-150, 0, 'rgba(120,220,160,0)', 'rgba(120,220,160,0.34)'); g.fillRect(-X, -150, X * 2, 160);
      // the great pipe over the street
      tube(MAIN, wide ? 74 : 50, '#48766a');
      MAIN.slice(1, -1).forEach(function (m, k) { var o = MAIN[k + 2], z = MAIN[k]; flange((m[0] + (z[0] + o[0]) / 2) / 2, (m[1] + (z[1] + o[1]) / 2) / 2, wide ? 76 : 52, Math.atan2(o[1] - z[1], o[0] - z[0]), '#5a8a7a'); });
      // bulbs on long wires
      [[-560, -330, 0], [-420, -430, 1], [-120, -420, 0], [205, -470, 1], [330, -390, 0], [470, -300, 1], [630, -400, 0], [-650, -240, 1], [-175, -345, 1], [178, -300, 0]].forEach(function (b) {
        if (Math.abs(b[0]) > X || (!wide && Math.abs(b[0]) < 130)) return;
        stroke(trace([[b[0] + 3, -1400], [b[0], b[1] - 12]], false, 0.5), INK, 1.8); paint(rect(b[0] - 3, b[1] - 13, 6, 8, 0.3), STEEL, 1.8);
        bulb(b[0], b[1], 5, b[2] ? '#a8ff6a' : '#ffd05a', 0.7);
      });
    });
    function glassTower(x, h) {
      var t = h * 0.72, i, p;
      glow(x, -h * 0.6, h * 0.55, '#8cffb8', 0.55);
      g.save(); g.translate(x, 0); g.globalAlpha = 0.95;
      [[62, 0.2], [48, 0.33]].forEach(function (s) {
        p = trace([[-s[0] * 0.7, 4], [s[0] * 0.7, 4], [s[0] * 0.7, -h * s[1]], [-s[0] * 0.7, -h * s[1]]], true, 1); paint(p, fade(-h * s[1], 0, '#4fb89a', '#2a8076'), 2.4);
        for (i = -2; i < 3; i++) { g.fillStyle = '#d8ff9a'; g.fillRect(i * s[0] * 0.26 - 3, -h * s[1] + 12, 6, 14); }
        roof(0, -h * s[1] + 4, s[0] * 2, 15, '#3fa088');
      });
      p = trace([[-24, -h * 0.35], [24, -h * 0.35], [18, -t], [-18, -t]], true, 1); paint(p, fade(-t, -h * 0.3, '#d0ffc8', '#3faa90'), 2.6);
      g.save(); g.clip(p); for (i = 0; i < 16; i++) stroke(trace([[-26, -t + i * 15], [26, -t + i * 15 + 2]], false, 0.6), '#1f7468', 1.6, 0.6); [-10, 0, 10].forEach(function (d) { stroke(trace([[d, -t], [d * 1.3, 0]], false, 0.4), '#1f7468', 2.4, 0.8); }); g.restore();
      p = trace([[-19, -t + 4], [-42, -h * 0.98], [-15, -h * 0.87], [0, -h * 1.04], [15, -h * 0.87], [42, -h * 0.98], [19, -t + 4]], true, 1); paint(p, fade(-h, -t, '#e8ffc0', '#4fb89a'), 2.8);
      paint(soft([[-13, -t - 2], [-15, -h * 0.82], [0, -h * 0.9], [15, -h * 0.82], [13, -t - 2]], true), '#ffd860', 2); for (i = -1; i < 2; i++) stroke(trace([[i * 3, -t - 2], [i * 9, -h * 0.86]], false, 0), '#6a4a1a', 1.6);
      g.restore();
    }
    function casino(x, h) {
      var i, j;
      glow(x, -h * 0.6, h * 0.6, '#b070ff', 0.55);
      g.save(); g.translate(x, 0);
      paint(soft([[-58, 6], [-60, -h * 0.5], [-50, -h * 0.74], [-22, -h * 0.93], [0, -h], [22, -h * 0.93], [50, -h * 0.74], [60, -h * 0.5], [58, 6]], true), fade(-h, 0, '#a878f0', '#3f4a86'), 3);
      for (j = 0; j < 3; j++) stroke(soft([[-48 + j * 12, 0], [-48 + j * 12, -h * (0.5 - j * 0.02)], [-26 + j * 7, -h * (0.8 - j * 0.08)], [0, -h * (0.88 - j * 0.09)], [26 - j * 7, -h * (0.8 - j * 0.08)], [48 - j * 12, -h * (0.5 - j * 0.02)], [48 - j * 12, 0]], false), j === 1 ? '#ffd86a' : '#e4b8ff', j === 1 ? 2.4 : 4, 0.85);
      for (i = -1; i < 2; i++) { g.fillStyle = '#ffd8ff'; g.fillRect(i * 13 - 4, -h * 0.52, 8, 26); g.fillRect(i * 13 - 4, -h * 0.36, 8, 26); }
      for (i = 0; i < 9; i++) bulb(Math.cos(3.14 + i / 8 * 3.14) * 52, -h * 0.58 + Math.sin(3.14 + i / 8 * 3.14) * h * 0.37, 2.2, i % 2 ? '#ffd05a' : '#ff8ad0', 0.5);
      coin(0, -h - 14, 14); g.restore();
    }

    /* Rock: base colour, strata, stones and scrap */
    function lump(x, y, r, c, col) {
      if (R() < c.j) scrap(x, y, clamp(r * 1.15, 8, 30), col); else stone(x, y, r, col);
    }
    ROCK.forEach(function (c, i) {
      var y0 = LY[i], y1 = i < 6 ? LY[i + 1] : BOTTOM + 1400;
      add(y0 - 90, y1 + 90, function () {
        var pts = across(function (x) { return edge(i, x); });
        pts.push([X + 20, y1 + 90], [-X - 20, y1 + 90]);
        var p = trace(pts, true, 0.5);
        g.fillStyle = fade(y0, y1, mix(c.b, c.l, 0.16), mix(c.b, c.d, 0.5)); g.fill(p);
        stroke(p, INK, 5);
      });
      if (i) {
        // Where two kinds of rock meet: thin seams of each reach into the other.
        var up = ROCK[i - 1];
        add(y0 - 170, y0 + 190, function () {
          seam(function (x) { return edge(i, x) - 82 + noise(x / 60, 3) * 16; }, 22, i + 50, mix(c.b, up.b, 0.35), 3);
          seam(function (x) { return edge(i, x) - 38 + noise(x / 50, 5) * 12; }, 26, i + 60, mix(c.d, up.d, 0.3), 3);
          seam(function (x) { return edge(i, x) + 36 + noise(x / 60, 6) * 14; }, 30, i + 70, mix(up.b, c.b, 0.3), 3);
          seam(function (x) { return edge(i, x) + 88 + noise(x / 70, 8) * 18; }, 18, i + 80, mix(up.d, c.b, 0.4), 2.5);
          var x, n = 0;
          for (x = -X; x < X; x += rr(26, 60)) lump(x, edge(i, x) + rr(-46, 60), rr(6, 20), n % 2 ? c : up, n++ % 2 ? c.s : mix(up.s, c.s, 0.3));
        });
      }
      var y, row = 0;
      for (y = y0 + 110; y < y1 - 20; y += 118) {
        (function (y, row) {
          add(y - 60, y + 150, function () {
            var sd = i * 40 + row, light = row % 2, x, n, line = function (x) {
              return y + (noise(x / 160, sd) - 0.5) * 70 + (noise(x / 40, sd + 5) - 0.5) * 12;
            };
            seam(line, 62, sd, light ? mix(c.b, c.l, 0.3) : mix(c.b, c.d, 0.55));
            g.setLineDash([90, 16, 46, 30, 130, 22]);
            stroke(soft(across(line), false), INK, 2.6, 0.5);
            g.setLineDash([]);
            for (x = -X; x < X; x += rr(60, 120)) hatch(x, line(x) + rr(14, 70), rr(14, 26), 3 + Math.floor(R() * 4), rr(-1, -0.6), 0.3);
            for (x = -X; x < X; x += c.j > 0.4 ? rr(34, 84) : rr(50, 150)) {
              n = R() < 0.3 ? 3 : 1;
              while (n--) lump(x + n * 19 + rr(-5, 5), line(x) + rr(-24, 66), n ? rr(5, 9) : R() < 0.14 ? rr(24, 38) : rr(8, 19), c, mix(c.s, c.b, rr(0, 0.5)));
            }
            g.fillStyle = c.d; g.globalAlpha = 0.7;
            for (n = 0; n < X / 6; n++) g.fillRect(rr(-X, X), y + rr(-40, 90), rr(2, 5), rr(1.5, 3));
            g.fillStyle = c.l;
            for (n = 0; n < X / 9; n++) g.fillRect(rr(-X, X), y + rr(-40, 90), rr(2, 4), rr(1.5, 2.5));
            g.globalAlpha = 1;
          });
        })(y, row++);
      }
    });

    /* Rooms: carve() cuts a hole with a lit rim, draws inside it, then inks the edge. */
    function hollow(x0, y0, x1, y1, jt, jb, rnd) {
      var pts = [], x, n, i, a;
      n = Math.max(4, Math.round((x1 - x0) / 46));
      for (i = 0; i < n; i++) { x = lerp(x0 + rnd, x1 - rnd, i / (n - 1)); pts.push([x, y0 + rr(-jt, jt)]); }
      for (i = 1; i < 4; i++) { a = -Math.PI / 2 + i / 4 * Math.PI; pts.push([x1 - rnd + Math.cos(a) * rnd * rr(0.85, 1.15), lerp(y0, y1, 0.5) + Math.sin(a) * (y1 - y0) / 2]); }
      for (i = 0; i < n; i++) { x = lerp(x1 - rnd, x0 + rnd, i / (n - 1)); pts.push([x, y1 + rr(-jb, jb)]); }
      for (i = 1; i < 4; i++) { a = Math.PI / 2 + i / 4 * Math.PI; pts.push([x0 + rnd + Math.cos(a) * rnd * rr(0.85, 1.15), lerp(y0, y1, 0.5) + Math.sin(a) * (y1 - y0) / 2]); }
      return pts;
    }
    function carve(i, x0, y0, x1, y1, path, inside) {
      if (x0 < -SHAFT && x1 > SHAFT && !OPEN.some(function (o) { return o.top === y0; })) throw new Error('a room under the drill is missing in ROOMS: ' + y0);
      add(y0 - 60, y1 + 60, function () {
        var p = path(), c = ROCK[i];
        stroke(p, c.d, 34, 0.55); stroke(p, c.l, 19); stroke(p, INK, 21, 0.25);
        g.save(); g.clip(p);
        g.fillStyle = fade(y0, y1, c.v[0], c.v[1]); g.fillRect(x0 - 60, y0 - 60, x1 - x0 + 120, y1 - y0 + 120);
        inside();
        stroke(p, INK, 26, 0.35);
        g.restore();
        stroke(p, INK, 5.5);
      }, x0 - 60, x1 + 60);
    }
    // Each row: a main room across the shaft, and two more further out for wide screens.
    function rows(i, room) {
      var r = ROOMS[i], h = r.h, k, s, y;
      for (k = 0; k < r.count; k++) {
        s = k % 2 ? 1 : -1; y = LY[i] + r.first + k * r.step;
        room(s > 0 ? -262 : -440, y, s > 0 ? 440 : 262, y + h, s, k, true);
        footing(i, y + h - r.up, y + h);
        room(s > 0 ? -800 : 350, y + 96, s > 0 ? -350 : 800, y + 96 + h * 0.8, s, k, false);
        room(s > 0 ? 540 : -1010, y - 70, s > 0 ? 1010 : -540, y - 70 + h * 0.8, -s, k + 1, false);
      }
    }
    // Something firm to land on in the middle of a room, where its own floor is sludge, lava or soft.
    function footing(i, f, y1) {
      if (i === 2 || i === 4) return; // rails and gold plate already carry the rig
      add(f - 20, y1 + 20, function () {
        var x, k;
        if (i === 0) { // a steel lid on the scrap
          heap(-62, y1 + 6, 90, 26, '#6f8f80'); heap(62, y1 + 6, 90, 26, '#6f8f80');
          plate(-100, f, 200, 15, IRON, 3.6); hazard(-94, f + 3, 188, 9);
        } else if (i === 1) { // a pier of old stone blocks with an iron lid
          for (k = 0; k < 2; k++) for (x = -92 + k * 14; x < 80 - k * 14; x += 37 - k * 4) paint(rect(x, f + 12 + k * 20, 35 - k * 3, 21, 1.6), k ? '#4d5a38' : '#66744a', 3);
          plate(-98, f, 196, 14, IRON, 3.4); stroke(trace([[-94, f + 3], [94, f + 3]], false, 0.4), '#cfe2a0', 2, 0.8);
          [-84, -30, 52, 88].forEach(function (x, n) { stroke(trace([[x, f + 13], [x + 1, f + 24 + n % 2 * 9]], false, 0.5), SLIME, 4.5); });
        } else if (i === 3) { // a grate on legs that stand in the lava
          [-88, -34, 34, 88].forEach(function (x) { plate(x - 7, f + 10, 14, y1 - f, '#5a3a34', 3); });
          stroke(trace([[-84, f + 18], [-36, y1], [-34, f + 18]], false, 0.6), INK, 6); stroke(trace([[84, f + 18], [36, y1], [34, f + 18]], false, 0.6), INK, 6);
          plate(-104, f, 208, 15, IRON, 3.6); hazard(-98, f + 3, 196, 9);
        } else { // a flat boulder with old bones in it
          paint(soft([[-112, f + 20], [-98, f + 3], [-60, f], [0, f + 1], [62, f], [100, f + 4], [114, f + 22], [96, y1 + 12], [0, y1 + 16], [-98, y1 + 12]], true), '#4a3566', 4);
          stroke(soft([[-96, f + 7], [-60, f + 4], [0, f + 5], [60, f + 4], [96, f + 8]], false), '#8a5fb4', 3.4, 0.9);
          bone(-72, f + 18, 26, 0.2); bone(80, f + 20, 22, -0.4); hatch(-30, f + 24, 20, 4, -0.7, 0.4); hatch(40, f + 26, 20, 4, -0.7, 0.4);
        }
      }, -120, 120);
    }
    function clear(x) { return Math.abs(x) > SHAFT + 14; }

    surface(); sewers(); mine(); foundry(); vaults(); dark(); soul();
    return W;

    /* Pipes laid through the rock between rooms */
    function plumbing(i, list, w, col, leak) {
      list.forEach(function (o) {
        var x = o[0], y = LY[i] + o[1], d = o[2], end = [x + d * 150, y + 84];
        add(y - 60, y + 130, function () {
          tube([[x - d * 130, y - 20], [x - d * 40, y - 20], [x + d * 50, y - 16], [x + d * 86, y + 24], [x + d * 92, y + 84], [end[0], end[1]]], w, col);
          flange(x - d * 60, y - 20, w * 1.05, 0, mix(col, STEEL, 0.5)); flange(x + d * 90, y + 46, w * 1.05, 1.5, mix(col, STEEL, 0.5));
          flange(x - d * 126, y - 20, w * 1.2, 0, STEEL); flange(end[0] - d * 3, end[1], w * 1.2, 0, STEEL); // both ends capped
          if (leak) { // a split seam, dripping
            var lx = x - d * 12; glow(lx, y + 10, 70, leak, 0.45);
            paint(soft([[lx - 15, y - 27], [lx + 13, y - 29], [lx + 11, y - 8], [lx + 5, y + 8], [lx + 3, y + 40], [lx - 3, y + 40], [lx - 4, y + 4], [lx - 10, y - 4]], true), leak, 2.4);
            stroke(trace([[lx - 5, y - 19], [lx - 1, y - 4], [lx - 1, y + 18]], false, 1), '#f4ffb8', 2, 0.8); paint(oval(lx, y + 52, 3.4, 5), leak, 2);
          }
        }, x - 170, x + 170);
      });
    }

    /* 0. Rustgutter Street */
    function surface() {
      var L = wide ? -430 : -152, M = wide ? 318 : 150, hk = wide ? 1.42 : 0.86;
      var wires = wide ? [[-690, -250, -500, -232, 20], [-352, -196, -96, -238, 34], [120, -236, 236, -206, 20], [402, -196, 560, -214, 24]] : [[-230, -170, -196, -150, 8], [-108, -128, 104, -140, 30]];
      function shopFront(x, y, w, h) { door(x - w * 0.27, y - 2, 21, 36); awning(x + w * 0.17, y - h + 21, w * 0.5); pane(x + w * 0.17, y - 13, w * 0.42, 17); }
      function flat(x, y, w, h) { pane(x - w * 0.24, y - 12, 15, 19, true); port(x + w * 0.24, y - h * 0.5, 7.5); }
      function attic(x, y, w, h) { pane(x, y - 10, w * 0.46, h - 16, true); }
      function chimney(x, y, k) { tube([[x, y + 26 * k], [x + 3, y + 8], [x - 2, y - 16 * k]], 9 * k, IRON); flange(x - 2, y - 14 * k, 12 * k, 1.57, STEEL); }
      function pipeRun(x, d, k) { tube([[x, -2], [x + 1, -36 * k], [x + d * 12 * k, -44 * k], [x + d * 13 * k, -74 * k]], 6.5 * k, '#6a7a94'); flange(x, -20 * k, 8 * k, 1.57, STEEL); }
      function sign(x, y, w, h, col, kind) { board(x, y, w, h, col, function () { if (kind) { bomb(-w * 0.24, 4, h * 0.24); coin(w * 0.12, 1, h * 0.25); coin(w * 0.32, 2, h * 0.19); } else rocket(-1, 0, w / 72, -0.12); }); }

      // Houses further back on wide screens, then the two that frame the drill
      if (wide) add(-420, 30, function () {
        house(-610, 1.25, [{ w: 104, h: 50, r: 22, d: shopFront, c: '#a98a62' }, { w: 78, h: 44, r: 30, x: -5, d: flat, c: '#b08a5a' }]);
        house(520, 1.2, [{ w: 98, h: 48, r: 22, d: flat, c: '#a08a6a' }, { w: 84, h: 42, r: 20, x: 6, d: shopFront, c: '#b3905c' }, { w: 50, h: 34, r: 24, x: -4, d: attic }]);
        house(668, 1.35, [{ w: 90, h: 58, r: 24, d: shopFront, c: '#b08a5a' }, { w: 66, h: 40, r: 32, x: 4, d: attic }]);
        chimney(-640, -196, 1.2); chimney(560, -206, 1.1);
      });
      add(-420, 30, function () {
        chimney(L + 30 * hk, -194 * hk, hk); chimney(M - 34 * hk, -176 * hk, hk);
        house(L, hk, [{ w: 122, h: 58, r: 24, d: shopFront }, { w: 96, h: 48, r: 22, x: 7, d: flat, c: '#c2a068' }, { w: 58, h: 34, r: 26, x: -4, d: attic, c: '#b08455' }]);
        house(M, hk, [{ w: 116, h: 54, r: 22, d: function (x, y, w, h) { pane(x + w * 0.24, y - 14, 26, 24, true); door(x - w * 0.2, y - 2, 24, 40); awning(x - w * 0.2, y - h + 14, 40); }, c: '#b8945e' },
          { w: 104, h: 44, r: 24, x: -7, d: function (x, y) { pane(x - 27, y - 10, 17, 21, true); pane(x + 1, y - 10, 17, 21, true); port(x + 30, y - 22, 7); } }, { w: 54, h: 32, r: 26, x: 3, d: attic, c: '#a8703f' }]);
        pipeRun(L + 66 * hk, -1, hk); pipeRun(M - 66 * hk, 1, hk);
        sign(L + (wide ? 34 : 14), -104 * hk + 2, 58 * hk, 25 * hk, '#2f8f7c', 0); sign(M + (wide ? 26 : 8), -(wide ? 214 : 101) * (wide ? 1 : hk), 56 * hk, 25 * hk, '#7a2a4a', 1);
        wires.forEach(function (w) { festoon(w, Math.round(Math.abs(w[2] - w[0]) / 15)); });
      });
      wires.forEach(function (w, k) { // a few bulbs in each string breathe
        var n = Math.round(Math.abs(w[2] - w[0]) / 15);
        live(-300, -60, (w[0] + w[2]) / 2, 150, function (e) {
          for (var i = 2 + k; i < n; i += 5) { var p = wirePoint(w, i / n), a = 0.5 + 0.5 * Math.sin(e.t * 1.7 + i * 2.1 + k); paint(oval(p[0], p[1] + 4, 2.7, 3), mix('#4a4030', PARTY[i % 6], a), 1.2); if (a > 0.3) glow(p[0], p[1] + 4, 20, PARTY[i % 6], a * 0.7); }
        });
      });
      // Searchlights sweep the haze from the roofs
      (wide ? [[-232, -350, 0.2, 760], [-610, -240, 0.5, 700], [590, -330, -0.45, 760], [430, -90, -0.2, 640]] : [[-62, -240, 0.3, 520], [92, -255, -0.35, 520]]).forEach(function (b, n) {
        live(-1100, -60, b[0], 700, function (e) {
          var a = b[2] + Math.sin(e.t * 0.16 + n * 2.1) * 0.34, l = b[3], q, p = new Path2D();
          g.save(); g.translate(b[0], b[1]); g.rotate(a);
          q = g.createLinearGradient(0, 0, 0, -l); q.addColorStop(0, 'rgba(255,244,170,0.34)'); q.addColorStop(0.5, 'rgba(240,255,180,0.12)'); q.addColorStop(1, 'rgba(220,255,190,0)');
          p.moveTo(-5, 0); p.lineTo(-l * 0.11, -l); p.lineTo(l * 0.11, -l); p.lineTo(5, 0); p.closePath();
          g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fill(p); g.globalCompositeOperation = 'source-over';
          paint(oval(0, 0, 6, 4), '#fffbd0', 2); g.restore();
        });
      });
      // Street furniture
      add(-260, 30, function () {
        if (wide) {
          heap(-262, 0, 92, 30, '#5f7f74'); heap(738, 0, 110, 50, '#5f7f74'); heap(-740, 0, 120, 56, '#5f7f74');
          palm(-318, 120, 1.15); palm(424, 132, 1.2); palm(-520, 96, 1); streetlamp(-112, 120); streetlamp(214, 128); streetlamp(596, 118);
          hotrod(150, 1.12, GOLD);
          [[-196, 13], [-180, 10]].forEach(function (b) { bomb(b[0], -b[1], b[1]); });
        } else { streetlamp(-104, 82); palm(98, 74, 0.72); heap(214, 0, 44, 20, '#5f7f74'); bomb(80, -8, 8); }
      });
      if (wide) live(-90, 0, 200, 60, function (e) { // flames from the tail pipes
        [0, 1, 2].forEach(function (i) {
          var x = 150 + (49 + i * 3) * 1.12, y = -(41 + i * 5) * 1.12, l = 12 + 5 * Math.sin(e.t * 7 + i * 2);
          paint(soft([[x - 4, y + 2], [x + l * 0.5, y - l * 0.9], [x + l * 1.2, y - l * 1.3], [x + 5, y + 1]], true), '#ff8a2a', 1.6); paint(oval(x + 3, y - 3, 3, 3), '#fff0a0');
        });
      });
      // Steam from chimneys and a cracked pipe
      [[L + 28 * hk, -212 * hk, 1], [M - 36 * hk, -194 * hk, 1.1], [wide ? -642 : 999, -218, 1.2], [wide ? 558 : 999, -226, 1.1], [L + 53 * hk, -78 * hk, 0.55]].forEach(function (v, n) {
        live(v[1] - 110, v[1] + 10, v[0], 70, function (e) {
          var k, a, q = [];
          for (k = 0; k < 6; k++) { a = (e.t * 0.14 + k / 6 + n * 0.13) % 1; q.push([v[0] + Math.sin(a * 5 + k + n) * 6 + a * 24, v[1] - a * 84 * v[2], (3 + a * 13) * v[2], 0.42 * Math.sin(Math.min(1, a * 5) * 1.57) * (1 - a)]); }
          mist(q, '#d8f8dc');
        });
      });
      // The street itself: hexagon paving on a riveted steel deck
      add(-40, 60, function () {
        var x, k, y;
        paint(rect(-X - 10, -7, X * 2 + 20, 13, 0.6), fade(-7, 6, '#c08a42', '#7a5a34'), 3);
        for (k = 0; k < 2; k++) for (x = -X - (k ? 11 : 0); x < X; x += 22) stroke(trace([[x, -3.5 + k * 6], [x + 5, -6.5 + k * 6], [x + 15, -6.5 + k * 6], [x + 20, -3.5 + k * 6], [x + 15, -0.5 + k * 6], [x + 5, -0.5 + k * 6], [x, -3.5 + k * 6]], false, 0.3), '#4a3a26', 1.3, 0.75);
        for (x = -X - 6; x < X; x += 58) { if (Math.round(x / 58) % 4 === 0) hazard(x, 6, 58, 15); else plate(x, 6, 58, 15, '#5d8a7c', 2.6); }
        for (x = -X - 30; x < X; x += 116) plate(x, 21, 116, 9, '#33544e', 2.6);
        for (x = -X; x < X; x += rr(60, 120)) { y = 30 + rr(6, 12); stroke(trace([[x, 30], [x + 1, y]], false, 0.4), SLIME, 2.6, 0.8); glow(x, y, 16, SLIME, 0.4); }
      });

      // Under the street: the bomb maker's workshop
      var x0 = wide ? -520 : -206, x1 = wide ? -300 : -74, ck = wide ? 1.35 : 0.95, y1 = 66 + 92 * ck;
      carve(0, x0, 66, x1, y1, function () { return rect(x0, 66, x1 - x0, 92 * ck, 2); }, function () {
        var i, x, m = lerp(x0, x1, 0.5);
        for (i = 0; i < 7; i++) plate(x0 + i * 38 * ck, 62, 38 * ck, 96 * ck, i % 2 ? '#235049' : '#1d463f', 2);
        glow(m, 100, 130 * ck, LANTERN, 0.75);
        plate(x0 - 5, y1 - 9, x1 - x0 + 10, 14, IRON, 2.6);
        paint(rect(lerp(x0, x1, 0.38), y1 - 34 * ck, 58 * ck, 6 * ck, 0.6), '#8a5238', 2.6); [0.42, 0.72].forEach(function (f) { paint(rect(lerp(x0, x1, f), y1 - 28 * ck, 5, 22 * ck, 0.4), '#6a3f30', 2.2); });
        bomb(lerp(x0, x1, 0.47), y1 - 44 * ck, 8.5 * ck); bomb(lerp(x0, x1, 0.62), y1 - 41 * ck, 6 * ck); gear(lerp(x0, x1, 0.76), y1 - 41 * ck, 5.5 * ck, GOLD);
        [[0.1, 0], [0.24, 0], [0.17, 1]].forEach(function (b) { x = lerp(x0, x1, b[0]); bomb(x, y1 - 9 - 9 * ck - b[1] * 16 * ck, 9 * ck); });
        rocket(lerp(x0, x1, 0.66), 84 * ck, 0.9 * ck, -0.1); plate(lerp(x0, x1, 0.86), y1 - 36 * ck, 18 * ck, 27 * ck, RED, 2.6);
        lamp(m, 96, 34);
      });
      light((x0 + x1) / 2, 98, 110 * ck, LANTERN, 0.34, 1);
      // Main drains, a buried car, a dud, and somebody living in a pipe
      plumbing(0, [[180, 60, -1], [-120, 330, 1], [190, 480, -1], [-560, 420, 1], [520, 180, -1], [500, 520, 1]], 30, COPPER, 0);
      plumbing(0, [[130, 920, 1], [-150, 1010, -1], [-520, 900, 1], [540, 960, -1]], 34, '#6a8a4a', SLIME);
      add(230, 420, function () { g.save(); g.translate(wide ? 330 : 148, 352); g.rotate(0.5); g.translate(0, 0); hotrod(0, 1, '#8a4a34'); g.restore(); });
      add(360, 620, function () { rocket(-150, 520, 2.3, 1.1); if (wide) { rocket(430, 420, 2.6, 2.2); tyre(-330, 330, 40); gear(-440, 540, 44, mix(COPPER, IRON, 0.4), 0.3); } });
      add(130, 240, function () { paint(oval(131, 176, 36, 38), sheen(138, 214, STEEL), 4); paint(oval(131, 176, 26, 28), '#061213', 3); for (var i = 0; i < 8; i++) rivet(131 + Math.cos(i * 0.785) * 31, 176 + Math.sin(i * 0.785) * 33, 2); }, 80, 190);
      live(140, 210, 132, 40, function (e) {
        var b = Math.sin(e.t * 0.9) > 0.96 ? 0.1 : 1;
        [122, 139].forEach(function (x) { paint(oval(x, 172, 5, 6 * b), '#d8ff7a', 1.4); paint(oval(x + 1, 173, 1.8, 2.8 * b), INK); });
      });
      // The scrapyard, with a magnet that swings
      carve(0, -272, 640, 340, 812, function () { return soft(hollow(-272, 640, 340, 812, 9, 5, 56), true); }, function () {
        var i, x;
        for (x = -280; x < 340; x += 62) plate(x, 634, 60, 88, '#1f4a45', 2.2);
        for (x = -300; x < 360; x += 124) { stroke(trace([[x, 640], [x + 62, 722], [x + 124, 640]], false, 1), INK, 9); stroke(trace([[x, 640], [x + 62, 722], [x + 124, 640]], false, 1), RUST, 4.6); }
        plate(-290, 716, 640, 12, IRON, 2.6);
        glow(-180, 760, 170, SLIME, 0.42); glow(200, 740, 190, LANTERN, 0.5);
        heap(-170, 812, 200, 66, '#6f8f80'); heap(196, 812, 250, 84, '#6f8f80'); heap(20, 816, 160, 26, '#5f7f74');
        for (i = 0; i < 5; i++) coin(rr(-240, 300), rr(780, 802), 6, 0.6);
      });
      footing(0, 812 - ROOMS[0].up, 812);
      light(196, 690, 150, LANTERN, 0.3, 1);
      live(640, 790, 120, 80, function (e) {
        var a = Math.sin(e.t * 0.8) * 0.16;
        g.save(); g.translate(122, 640); g.rotate(a); stroke(trace([[0, 0], [0, 48]], false, 0), INK, 5); stroke(trace([[0, 0], [0, 48]], false, 0), STEEL, 2);
        paint(trace([[-24, 48], [24, 48], [20, 62], [-20, 62]], true, 0), RED, 3); plate(-20, 62, 40, 6, STEEL, 2.4); R = rules.rng(8); scrap(-4, 78, 14, COPPER); g.restore();
      });
    }

    /* 1. The Glow Sewers */
    function sewers() {
      rows(1, function (x0, y0, x1, y1, s, k, main) {
        var f = y1 - 42, fall = main ? s * 158 : (x0 + x1) / 2, oy = y0 + 66;
        carve(1, x0, y0, x1, y1, function () { return soft(hollow(x0, y0, x1, y1, 3, 2, 78), true); }, function () {
          var x, y, n = 0, i;
          for (y = y0 - 4; y < f; y += 17, n++) for (x = x0 - (n % 2) * 19; x < x1; x += 38) if (R() < 0.8) paint(rect(x + 1.5, y + 1.5, 35, 14, 0.9), mix('#2c4a30', R() < 0.2 ? '#5f8a34' : '#1c3424', R()), 1.2);
          glow(fall, f - 10, 300, SLIME, 0.7); glow(main ? -s * 190 : x0 + 90, f, 190, SLIME, 0.45);
          for (x = x0 + 60; x < x1; x += 168) if (!main || clear(x)) { tube([[x, y0 - 10], [x + 5, (y0 + y1) / 2], [x, y1 + 10]], 15, '#56743f'); flange(x + 3, y0 + 40, 17, 1.57, STEEL); flange(x + 3, y1 - 58, 17, 1.57, STEEL); }
          // a side tunnel behind bars
          var gx = main ? -s * 122 : x0 + 120;
          paint(oval(gx, f - 30, 37, 41), '#6a8a5a', 3.6); paint(oval(gx, f - 30, 28, 32), '#050f0c', 3); glow(gx, f - 4, 40, SLIME, 0.4);
          for (i = -2; i < 3; i++) { stroke(trace([[gx + i * 10, f - 62 + Math.abs(i) * 5], [gx + i * 10, f]], false, 0.4), INK, 6); stroke(trace([[gx + i * 10, f - 62 + Math.abs(i) * 5], [gx + i * 10, f]], false, 0.4), STEEL, 2.6); }
          // the outfall
          tube([[x0 - 20, y0 + 22], [x1 + 20, y0 + 20]], 20, COPPER); for (x = x0 + 40; x < x1; x += 110) flange(x, y0 + 21, 22, 0, STEEL);
          paint(oval(fall, oy, 35, 32), sheen(oy - 34, oy + 34, STEEL), 4); paint(oval(fall, oy, 25, 22), '#0a1a0c', 3); for (i = 0; i < 8; i++) rivet(fall + Math.cos(i * 0.785) * 30, oy + Math.sin(i * 0.785) * 27, 2);
          paint(soft([[fall - 21, oy + 4], [fall, oy - 2], [fall + 21, oy + 4], [fall + 19, oy + 50], [fall + 23, f + 8], [fall - 23, f + 8], [fall - 18, oy + 50]], true), fade(oy, f, '#d8ff6a', '#6fd82a'), 3.4);
          // the sludge
          g.fillStyle = fade(f, y1, '#c0ff4a', '#2f8a1a'); g.fill(trace([[x0 - 10, f], [lerp(x0, x1, 0.3), f + 3], [lerp(x0, x1, 0.7), f - 2], [x1 + 10, f], [x1 + 10, y1 + 20], [x0 - 10, y1 + 20]], true, 2));
          stroke(trace([[x0, f], [(x0 + x1) / 2, f + 1], [x1, f]], false, 2), '#f4ffb8', 3.6);
          for (x = x0 + 20; x < x1; x += rr(36, 80)) paint(oval(x, f + rr(9, 26), rr(8, 20), rr(2, 5)), '#4fae22', 1.6);
          // flotsam: a barrel and a duck-billed boot
          var bx = main ? s * 268 : x1 - 90;
          g.save(); g.translate(bx, f - 5); g.rotate(0.28); plate(-17, -24, 34, 40, GOLD, 3); paint(oval(0, -5, 9, 9), '#16282a', 2); paint(trace([[0, -11], [5, -1], [-5, -1]], true, 0), SLIME); g.restore();
          stone(main ? -s * 206 : x0 + 60, f + 4, 13, '#8c9a62'); tyre(main ? s * 90 : x1 - 170, f + 2, 14);
        });
        light(fall, f - 20, 210, SLIME, 0.3, 0.4);
        live(y0, y1, fall, 60, function (e) {
          var i, a, h = f - oy - 20;
          for (i = 0; i < 6; i++) { a = (e.t * 0.45 + i * 0.37) % 1; stroke(trace([[fall - 14 + (i * 7) % 28, oy + 18 + a * h * 0.84], [fall - 14 + (i * 7) % 28, oy + 18 + a * h * 0.84 + h * 0.14]], false, 0.6), i % 2 ? '#f4ffb8' : '#4fae22', 3); }
          for (i = 0; i < 6; i++) { a = (e.t * 0.5 + i * 0.23) % 1; if (a < 0.85) paint(oval(fall + (i - 2.5) * 34, f + 4 - a * 3, 3 + a * 5, 2 + a * 4.6), '#c8ff5a', 1.8); else stroke(oval(fall + (i - 2.5) * 34, f + 1, 11, 3.4), '#f4ffb8', 1.8, (1 - a) * 5); }
        });
        live(y0, y1, main ? -s * 122 : x0 + 120, 30, function (e) { // something in the side tunnel
          var x = (main ? -s * 122 : x0 + 120) + Math.sin(e.t * 0.3 + k) * 7, b = Math.sin(e.t * 0.8 + k * 2) > 0.94 ? 0.1 : 1;
          [-5, 5].forEach(function (d) { paint(oval(x + d, f - 34, 3, 3.6 * b), '#ffe04a', 1.2); });
        });
        hang(main ? -s * 196 : x1 - 130, y0 + 30, 34);
      });
      plumbing(1, [[-120, 60, -1], [140, 392, 1], [-140, 420, -1], [150, 828, -1], [-130, 860, 1], [140, 1262, 1], [-150, 1290, -1], [140, 1650, -1], [-540, 480, 1], [520, 900, -1], [-520, 1330, 1], [540, 440, 1]], 26, '#6f9a4a', SLIME);
    }

    /* 2. The Old Mine */
    function girder(x, y, h) {
      plate(x - 9, y, 18, h, '#8a4a34', 3); for (var i = 0; i < h / 26 - 1; i++) stroke(trace([[x - 7, y + 8 + i * 26], [x + 7, y + 30 + i * 26]], false, 0.4), INK, 2, 0.6);
    }
    function mine() {
      rows(2, function (x0, y0, x1, y1, s, k, main) {
        carve(2, x0, y0, x1, y1, function () { return soft(hollow(x0, y0, x1, y1, 7, 3, 26), true); }, function () {
          var x, i, f = y1 - 12;
          for (i = 0; i < 16; i++) hatch(rr(x0, x1), rr(y0 + 30, y1 - 30), 22, 4, rr(-0.9, -0.6), 0.35);
          for (i = 0; i < 12; i++) stone(rr(x0, x1), rr(y0 + 40, y1 - 40), rr(6, 15), '#39433f');
          for (x = x0 + 70; x < x1; x += 180) glow(x + 20, y0 + 66, 160, LANTERN, 0.6);
          g.fillStyle = '#262a24'; g.fillRect(x0 - 10, f, x1 - x0 + 20, 40);
          stroke(trace([[x0, f], [x1, f]], false, 2), INK, 3);
          for (x = x0 + 8; x < x1; x += 27) plate(x, f - 3, 15, 7, RUST, 2.2);
          stroke(trace([[x0, f - 7], [(x0 + x1) / 2, f - 6], [x1, f - 7]], false, 1), INK, 7); stroke(trace([[x0, f - 7], [x1, f - 7]], false, 0.8), '#bcd0c4', 2.6);
          for (x = x0 + 26; x < x1 - 10; x += main ? 124 : 130) {
            if (!clear(x)) continue;
            girder(x, y0 - 6, y1 - y0);
            [-1, 1].forEach(function (d) { var q = [[x + d * 8, y0 + 50], [x + d * 34, y0 + 24]]; stroke(trace(q, false, 1), INK, 10); stroke(trace(q, false, 1), '#a05a3e', 5); });
          }
          hazard(x0 - 10, y0 + 8, x1 - x0 + 20, 15);
          var px = main ? s * 158 : (x0 + x1) / 2 + 20, qx = main ? -s * 142 : x0 + 90;
          cart(px, f - 8, k % 2 ? '#b96cf0' : GOLD);
          if (k % 2) { // powder and a plunger
            plate(qx - 26, f - 34, 36, 32, RED, 3); paint(rect(qx - 20, f - 24, 24, 11, 0.4), PARCH, 1.8); bomb(qx - 8, f - 18.5, 3.6);
            plate(qx + 18, f - 20, 22, 18, COPPER, 2.8); stroke(trace([[qx + 29, f - 20], [qx + 29, f - 40]], false, 0), INK, 5); stroke(trace([[qx + 20, f - 40], [qx + 38, f - 40]], false, 0), INK, 7); stroke(trace([[qx + 21, f - 40], [qx + 37, f - 40]], false, 0), STEEL, 3);
            stroke(soft([[qx + 18, f - 8], [qx + 14, f - 2], [qx + 8, f - 12]], false), GOLD, 2);
          } else { // a pick against a heap of crystals
            crystal(qx - 14, f, 34, 8, -0.4, '#a860e8'); crystal(qx + 14, f, 38, 9, 0.35, '#a860e8'); crystal(qx, f, 52, 11, 0, '#c88cff'); glow(qx, f - 24, 60, '#b96cf0', 0.45);
            stroke(trace([[qx + 28, f - 2], [qx + 46, f - 52]], false, 1), INK, 8); stroke(trace([[qx + 28, f - 2], [qx + 46, f - 52]], false, 1), '#a05a3e', 4); paint(soft([[qx + 20, f - 46], [qx + 38, f - 62], [qx + 56, f - 57], [qx + 70, f - 34], [qx + 52, f - 48], [qx + 36, f - 51]], true), STEEL, 3);
          }
          if (!main) ore(x1 - 80, f - 8, GOLD, 8);
        });
        [main ? s * 98 : x0 + 130, main ? -s * 196 : x1 - 130, main ? s * 330 : x1 + 999].forEach(function (x, n) { if (x < x1) hang(x, y0 + 23, 40 + n * 7); });
      });
      [[150, 90, GOLD], [-150, 402, '#b96cf0'], [160, 420, GOLD], [-130, 862, GOLD], [150, 880, '#b96cf0'], [-160, 1320, '#b96cf0'], [140, 1340, GOLD], [-150, 1790, GOLD], [160, 1810, '#b96cf0'], [-520, 490, '#b96cf0'], [500, 930, GOLD], [-480, 1400, GOLD]].forEach(function (o) {
        add(LY[2] + o[1] - 50, LY[2] + o[1] + 50, function () { glow(o[0] + 10, LY[2] + o[1], 70, o[2], 0.35); ore(o[0], LY[2] + o[1], o[2], 11); ore(o[0] + 34, LY[2] + o[1] + 14, o[2], 5); }, o[0] - 90, o[0] + 90);
      });
      add(LY[2] + 830, LY[2] + 960, function () { skull(-250, LY[2] + 890, 0.9); bone(-190, LY[2] + 920, 34, 0.3); });
    }
    function cart(x, y, load) {
      glow(x, y - 44, 60, load, 0.4); ore(x - 8, y - 42, load, 8); ore(x + 9, y - 42, load, 8);
      paint(trace([[x - 32, y - 40], [x + 32, y - 40], [x + 24, y - 9], [x - 24, y - 9]], true, 1.4), sheen(y - 40, y - 5, COPPER), 3.6);
      plate(x - 35, y - 43, 70, 7, STEEL, 2.6);
      [-18, 0, 18].forEach(function (d) { rivet(x + d, y - 24, 1.8); });
      hatch(x + 6, y - 14, 12, 3, -0.9, 0.6);
      [-15, 15].forEach(function (d) { tyre(x + d, y - 6, 8.5); });
    }
    function hang(x, y, drop) { // a lamp that sways a little
      W.lights.push({ x: x, y: y + drop, r: 150, c: LANTERN, a: 0.42, k: 1, n: W.lights.length });
      live(y - 10, y + drop + 30, x, 30, function (e) {
        g.save(); g.translate(x, y); g.rotate(Math.sin(e.t * 1.3 + x) * 0.05);
        lamp(0, drop, drop); g.restore();
      });
    }

    /* 3. The Boom Foundry */
    function foundry() {
      rows(3, function (x0, y0, x1, y1, s, k, main) {
        var lava = y1 - 30, fall = main ? s * 138 : (x0 + x1) / 2 + s * 60, px = main ? -s * 158 : x0 + 120, gx = main ? s * 236 : x1 - 110;
        carve(3, x0, y0, x1, y1, function () { return trace([[x0 + 26, y0], [x1 - 26, y0], [x1, y0 + 34], [x1, y1], [x0, y1], [x0, y0 + 34]], true, 4); }, function () {
          var x, y, i;
          for (y = y0 - 6; y < y1; y += 62) for (x = x0 - 10; x < x1; x += 74) plate(x, y, 72, 60, mix('#4a2a28', '#3a3436', R()), 2.2);
          g.fillStyle = fade(y0 + 30, y1, 'rgba(255,110,30,0)', 'rgba(255,120,40,0.62)'); g.fillRect(x0, y0, x1 - x0, y1 - y0);
          glow(fall, y1 - 40, 260, '#ff7a2a', 0.85);
          // boilers along the wall
          for (x = x0 + 50; x < x1; x += 176) if ((clear(x + 6) || !main) && Math.abs(x - fall) > 62 && Math.abs(x - px) > 66 && Math.abs(x - gx) > 40) {
            tube([[x, y0 + 20], [x, y0 + 92]], 13, STEEL); paint(soft([[x - 28, lava + 6], [x - 30, y0 + 104], [x - 16, y0 + 84], [x + 16, y0 + 84], [x + 30, y0 + 104], [x + 28, lava + 6]], true), sheen(y0 + 70, lava + 30, '#8a4a34'), 3.8);
            plate(x - 31, y0 + 112, 62, 9, STEEL, 2.6); plate(x - 30, lava - 34, 60, 9, STEEL, 2.6);
            glow(x, y0 + 150, 50, '#ff8a2a', 0.6); paint(oval(x, y0 + 150, 13, 13), IRON, 3); paint(oval(x, y0 + 150, 8.6, 8.6), '#ffb03a', 2.2); [-3, 3].forEach(function (d) { stroke(trace([[x + d, y0 + 142], [x + d, y0 + 158]], false, 0), INK, 2); });
          }
          tube([[x0 - 10, y0 + 46], [x1 + 10, y0 + 44]], 16, '#a05a3e'); for (x = x0 + 30; x < x1; x += 104) flange(x, y0 + 45, 18, 0, STEEL);
          hazard(x0 - 6, y0 + 4, x1 - x0 + 12, 17);
          // the press: block, frame and a half-made bomb casing
          plate(px - 46, lava - 24, 92, 34, IRON, 3.4); [-42, 34].forEach(function (d) { plate(px + d, y0 + 20, 11, lava - y0 - 42, STEEL, 2.8); });
          paint(oval(px, lava - 34, 14, 11), '#ffb04a', 2.6); glow(px, lava - 34, 50, '#ff9a36', 0.7);
          // the metal itself
          g.fillStyle = fade(lava, y1, '#ffd05a', '#e2511b'); g.fill(trace([[x0 - 10, lava], [x0 + 140, lava + 3], [x1 - 140, lava - 2], [x1 + 10, lava], [x1 + 10, y1 + 20], [x0 - 10, y1 + 20]], true, 2));
          stroke(trace([[x0, lava], [(x0 + x1) / 2, lava + 1], [x1, lava]], false, 2), '#fff6b8', 4);
          for (x = x0 + 20; x < x1; x += rr(40, 90)) paint(blob(x, lava + rr(10, 22), rr(8, 20), rr(3, 6), 7, 0.2), '#8a2e16', 2.2);
          // the ladle and its pour
          stroke(trace([[fall - 26, y0 + 20], [fall - 24, y0 + 62]], false, 0), INK, 5); stroke(trace([[fall + 26, y0 + 20], [fall + 24, y0 + 62]], false, 0), INK, 5);
          paint(trace([[fall - 12, y0 + 84], [fall + 12, y0 + 84], [fall + 14, lava + 6], [fall - 15, lava + 6]], true, 2.4), '#f07422', 3.4);
          stroke(trace([[fall - 3, y0 + 90], [fall - 2, (y0 + y1) / 2], [fall - 4, lava]], false, 2), '#ffe07a', 8);
          paint(trace([[fall - 38, y0 + 56], [fall + 38, y0 + 56], [fall + 26, y0 + 98], [fall - 26, y0 + 98]], true, 1), sheen(y0 + 56, y0 + 104, IRON), 3.8); plate(fall - 41, y0 + 52, 82, 9, GOLD, 2.8);
        });
        light(fall, y1 - 60, 230, '#ff7a2a', 0.34, 0.5);
        live(y0, y1 + 10, fall, 60, function (e) { // streaks in the pour, bubbles below
          var i, a, h = lava - y0 - 100;
          for (i = 0; i < 6; i++) {
            a = (e.t * 0.55 + i * 0.37) % 1;
            stroke(trace([[fall - 9 + (i * 7) % 19, y0 + 100 + a * h * 0.86], [fall - 9 + (i * 7) % 19, y0 + 100 + a * h * 0.86 + h * 0.13]], false, 0.8), i % 2 ? '#fff6b8' : '#c93f14', 3.2);
          }
          for (i = 0; i < 4; i++) { a = (e.t * 0.9 + i * 0.29) % 1; paint(oval(fall + (i - 1.5) * 13, lava - Math.sin(a * 3.14) * (9 + i * 3), 3.4 * (1 - a * 0.5), 3.4), '#ffc04a', 1.8); }
        });
        live(y0, y1, px, 60, function (e) { // the press: slow up, quick down
          var a = (e.t * 0.32 + k * 0.3) % 1, d = a < 0.7 ? 1 - smooth(0, 0.6, a) : smooth(0.86, 0.94, a), y = lerp(y0 + 66, lava - 82, d);
          paint(rect(px - 7, y0 + 20, 14, y - y0 - 16, 0), '#bcd0c4', 2.8); plate(px - 32, y, 64, 36, RED, 3.2); hazard(px - 32, y + 27, 64, 9);
        });
        live(y0, y1, gx, 60, function (e) { gear(gx, y0 + 122, 32, GOLD, e.t * 0.5); gear(gx + (gx > 0 ? 41 : -41), y0 + 158, 18, STEEL, -e.t * 0.85); });
      });
      [[-150, 90], [160, 470], [-140, 920], [150, 1390], [-160, 1830], [-540, 520], [540, 950], [-540, 1410]].forEach(function (o) {
        add(LY[3] + o[1] - 60, LY[3] + o[1] + 80, function () { vein(o[0], LY[3] + o[1], 150, '#ff7a2a', '#ffd668', 3); }, o[0] - 160, o[0] + 160);
      });
    }
    function vein(x, y, len, col, core, n) { // thick at the heart, thin at the ends, with forks
      var all = [];
      function branch(px, py, a, w, steps, l) {
        var left = [], right = [], i, m;
        for (i = 0; i <= steps; i++) {
          m = w * (1 - i / steps) + 0.6;
          left.push([px - Math.sin(a) * m, py + Math.cos(a) * m]); right.unshift([px + Math.sin(a) * m, py - Math.cos(a) * m]);
          if (i && i < steps - 1 && w > 2 && R() < 0.32) branch(px, py, a + (R() < 0.5 ? -0.9 : 0.9), w * 0.55, 3, l * 0.8);
          a += rr(-0.6, 0.6); px += Math.cos(a) * l * rr(0.7, 1.3); py += Math.sin(a) * l * 0.8 * rr(0.7, 1.3);
        }
        all.push(trace(left.concat(right), true, 0.8));
      }
      for (var k = 0; k < n; k++) branch(x, y, k / n * 6.28 + rr(-0.5, 0.5), 3.8, 6, len / 8);
      glow(x, y, len * 0.6, col, 0.32);
      all.forEach(function (p) { stroke(p, INK, 6); }); all.forEach(function (p) { paint(p, col); stroke(p, col, 1.6); }); all.forEach(function (p) { stroke(p, core, 1.2, 0.8); });
    }

    /* 4. The Coin Vaults */
    function vaults() {
      rows(4, function (x0, y0, x1, y1, s, k, main) {
        var wx = main ? s * 158 : (x0 + x1) / 2, wy = y0 + 130, f = y1 - 26;
        carve(4, x0, y0, x1, y1, function () { return trace([[x0 + 34, y0], [x1 - 34, y0], [x1, y0 + 34], [x1, y1 - 20], [x1 - 20, y1], [x0 + 20, y1], [x0, y1 - 20], [x0, y0 + 34]], true, 1.6); }, function () {
          var x, y, i;
          for (y = y0 + 34; y < f; y += 44) for (x = x0 + 6; x < x1; x += 48) { // walls of strongboxes
            plate(x, y, 46, 42, R() < 0.12 ? '#7a5a24' : mix('#1c6a5a', '#12483f', R()), 2.2); stroke(oval(x + 23, y + 21, 5, 5), INK, 4); stroke(oval(x + 23, y + 21, 5, 5), GOLD, 2);
          }
          glow(wx, wy, 250, '#ffd86a', 0.6); glow(main ? -s * 160 : x0 + 100, f - 20, 170, GOLD, 0.45);
          // the round door
          paint(oval(wx, wy, 88, 88), sheen(wy - 90, wy + 100, GOLD), 4.4); paint(oval(wx, wy, 74, 74), '#0f3b38', 3.4);
          for (i = 0; i < 14; i++) { var a = i / 14 * 6.28; rivet(wx + Math.cos(a) * 81, wy + Math.sin(a) * 81, 3); }
          plate(x0 - 8, y0 - 2, x1 - x0 + 16, 34, GOLD, 4);
          plate(x0 - 8, f, x1 - x0 + 16, 40, '#a8701f', 4); stroke(trace([[x0, f + 6], [x1, f + 6]], false, 0.6), '#ffe9a0', 2.6);
          (main ? [-s * 92, -s * 232, s * 268, s * 400] : [x0 + 46, x1 - 46]).forEach(function (c) { pillar(c, y0 + 32, f); });
          coins(main ? -s * 162 : x0 + 120, f + 2, main ? 116 : 130, main ? 62 : 74); coins(wx + s * 66, f + 2, 76, 26); coins(main ? s * 334 : x1 - 120, f + 2, 110, 52);
          var bx = main ? -s * 118 : x0 + 190; [[0, 0], [17, 0], [8, -9]].forEach(function (b) { plate(bx + b[0] - 9, f - 9 + b[1], 17, 9, '#ffd24a', 2.2); });
        });
        light(wx, wy, 190, '#ffd86a', 0.26, 0.2);
        live(y0, y1, wx, 90, function (e) { // the lock never stops turning
          var i, a = e.t * 0.16;
          stroke(oval(wx, wy, 60, 60), INK, 14); stroke(oval(wx, wy, 60, 60), '#3fae90', 8.6);
          g.save(); g.translate(wx, wy); g.rotate(-a * 0.7); for (i = 0; i < 24; i++) { g.rotate(0.2618); g.fillStyle = i % 3 ? '#bff2d0' : '#ffe9a0'; g.fillRect(-1.2, -64, 2.4, i % 3 ? 5 : 8.5); } g.restore();
          g.save(); g.translate(wx, wy); g.rotate(a * 1.6);
          for (i = 0; i < 5; i++) { g.rotate(1.2566); paint(rect(-4, 6, 8, 38, 0), '#e8d9a0', 2.6); paint(oval(0, 45, 6.6, 6.6), RED, 2.6); }
          stroke(oval(0, 0, 27, 27), INK, 9); stroke(oval(0, 0, 27, 27), GOLD, 4.6); g.restore(); coin(wx, wy, 15);
        });
        live(y0, y0 + 40, (x0 + x1) / 2, (x1 - x0) / 2, function (e) { // running lights, one step at a time
          var x, i = 0, on = Math.floor(e.t * 1.6);
          for (x = x0 + 40; x < x1 - 30; x += 24, i++) { var lit = (i + on) % 4 === 0; paint(oval(x, y0 + 16, 5, 5), lit ? '#fff6c0' : '#8a5a1a', 2.2); if (lit) glow(x, y0 + 16, 26, '#ffd05a', 0.7); }
        });
      });
      // Lost strongboxes and loose change in the marble
      [[-150, 70], [150, 474], [-150, 914], [150, 1366], [-140, 1800], [-540, 500], [540, 950], [-540, 1392]].forEach(function (o) {
        var x = o[0], y = LY[4] + o[1];
        add(y - 70, y + 80, function () {
          glow(x, y, 110, GOLD, 0.4); g.save(); g.translate(x, y); g.rotate(rr(-0.25, 0.25));
          plate(-50, -30, 100, 60, '#2f8a72', 3.6); plate(-41, -21, 82, 42, '#1c6a5a', 2.6); stroke(oval(0, 0, 12, 12), INK, 8); stroke(oval(0, 0, 12, 12), GOLD, 4); [0, 1, 2].forEach(function (i) { stroke(trace([[0, 0], [Math.cos(i * 2.1) * 12, Math.sin(i * 2.1) * 12]], false, 0), GOLD, 3); }); g.restore();
          for (var i = 0; i < 9; i++) coin(x + rr(-90, 90), y + rr(34, 66), rr(4, 8), rr(0.5, 1));
        }, x - 120, x + 120);
      });
    }
    function pillar(x, y0, y1) {
      plate(x - 15, y0, 30, y1 - y0, '#1f7a66', 3.6);
      [-7, 0, 7].forEach(function (d) { stroke(trace([[x + d, y0 + 22], [x + d, y1 - 22]], false, 0.6), d ? INK : '#8ff0c8', d ? 2 : 3, d ? 0.55 : 0.8); });
      plate(x - 22, y0, 44, 16, GOLD, 3.4); plate(x - 22, y1 - 17, 44, 17, GOLD, 3.4); plate(x - 18, (y0 + y1) / 2 - 7, 36, 14, GOLD, 3);
    }

    /* 5. The Whispering Dark */
    function dark() {
      rows(5, function (x0, y0, x1, y1, s, k, main) {
        var ex = main ? s * 152 : (x0 + x1) / 2, ey = (y0 + y1) / 2 + 2, er = main ? 62 : 74;
        carve(5, x0, y0, x1, y1, function () { return soft(hollow(x0, y0, x1, y1, 21, 17, 90), true); }, function () {
          var x, i, h;
          glow(ex, ey, 220, '#a04a9a', 0.55); glow(main ? -s * 170 : x0 + 70, y1 - 50, 160, '#6a3a8a', 0.5);
          for (i = 0; i < 9; i++) stroke(soft([[rr(x0, x1), y0 - 10], [rr(x0, x1), rr(y0 + 40, y1 - 40)], [rr(x0, x1), y1 + 10]], false), '#5a2540', rr(3, 8), 0.4);
          for (x = x0 + 10; x < x1; x += rr(24, 38)) { // teeth in the walls
            h = rr(16, 42); paint(soft([[x - 9, y0 - 26], [x + 9, y0 - 26], [x + 7, y0 + h * 0.5], [x + rr(-6, 6), y0 + h + 12], [x - 6, y0 + h * 0.5]], true), mix(SCLERA, '#6a4050', 0.35), 3);
            if (clear(x)) { h = rr(12, 34); paint(soft([[x + 3, y1 + 26], [x + 21, y1 + 26], [x + 18, y1 - h * 0.5], [x + 11, y1 - h - 10], [x + 6, y1 - h * 0.5]], true), mix(SCLERA, '#6a4050', 0.5), 3); }
          }
          // the lids around the great eye
          paint(blob(ex, ey, er * 1.42, er * 1.12, 14, 0.07), '#38184a', 4.4); paint(blob(ex, ey, er * 1.24, er * 0.95, 14, 0.05), FLESH, 3.4);
          for (i = 0; i < 16; i++) { var a = i / 16 * 6.28; stroke(trace([[ex + Math.cos(a) * er * 1.17, ey + Math.sin(a) * er * 0.92], [ex + Math.cos(a) * er * 1.36, ey + Math.sin(a) * er * 1.08]], false, 2), INK, 2.6, 0.7); }
        });
        light(ex, ey, 170, '#c060a8', 0.26, 0.3);
        live(y0, y1, ex, 100, function (e) { eye(ex, ey, er, e, k * 1.7 + (main ? 0 : 3), '#e8912c'); });
        (main ? [[-s * 112, 1, 150], [-s * 176, 1, 190], [-s * 224, -1, 150], [s * 84, -1, 110], [s * 300, 1, 170], [s * 370, -1, 150]] : [[x0 + 80, 1, 170], [x0 + 130, -1, 130], [x1 - 70, 1, 160]]).forEach(function (q, n) {
          live(y0 - 20, y1 + 30, q[0], 80, function (e) { tendril(q[0], q[1] > 0 ? y1 + 14 : y0 - 14, -q[1], q[2], 24 - n * 2, e.t * 0.7 + n * 1.9 + k); });
        });
      });
      // Small eyes in the rock itself
      var i, n = 0;
      [[-130, 80], [160, 106], [-170, 440], [120, 452], [176, 480], [-120, 866], [-176, 890], [150, 880], [-150, 1290], [130, 1270], [180, 1310], [-120, 1700], [140, 1716], [-520, 470], [-470, 500], [520, 900], [580, 870], [-560, 1320], [-500, 1350], [-460, 40], [420, 60]].forEach(function (o) {
        var x = o[0], y = LY[5] + o[1], r = 11 + (n * 7) % 10, id = n++;
        add(y - 40, y + 40, function () { paint(blob(x, y, r * 1.7, r * 1.3, 9, 0.1), '#38184a', 3.4); }, x - 40, x + 40);
        live(y - 30, y + 30, x, 30, function (e) { eye(x, y, r, e, id * 2.3, id % 3 ? '#e8912c' : '#b77ae0'); });
      });
      // Whispers: thin purple lines that wander upward
      for (i = 0; i < 9; i++) (function (i) {
        var x = (i % 2 ? 1 : -1) * (90 + (i * 47) % 120) * (wide && i > 4 ? 3 : 1), y = LY[5] + 130 + i * 190;
        live(y - 160, y + 100, x, 90, function (e) {
          var k, pts = [], a = (e.t * 0.12 + i * 0.31) % 1;
          for (k = 0; k < 9; k++) pts.push([x + Math.sin(k * 0.9 + e.t * 0.8 + i) * (8 + k * 2.6), y + 60 - k * 13 - a * 90]);
          var p = soft(pts, false), v = Math.sin(a * 3.14);
          stroke(p, '#7a3fb0', 13, v * 0.22); stroke(p, '#a868d8', 7, v * 0.3); stroke(p, '#e2c4f8', 2.4, v * 0.55);
        });
      })(i);
    }
    function eye(x, y, r, e, seed, iris) {
      var c = (e.t * 0.16 + seed * 0.37) % 1, open = smooth(0.04, 0.12, c) * (1 - smooth(0.9, 0.96, c));
      if (Math.abs(c - 0.5) < 0.012) open *= 0.15;
      if (e.still) open = 1;
      var h = r * 0.8 * open, dx = clamp((0 - x) / 260, -1, 1) * r * 0.2, dy = clamp((e.rig - 60 - y) / 300, -1, 1) * r * 0.18;
      if (h < 1.5) { stroke(soft([[x - r, y], [x, y + r * 0.22], [x + r, y]], false), INK, 4); return; }
      var lid = new Path2D();
      lid.moveTo(x - r * 1.08, y); lid.quadraticCurveTo(x, y - h * 1.75, x + r * 1.08, y); lid.quadraticCurveTo(x, y + h * 1.75, x - r * 1.08, y);
      paint(lid, SCLERA);
      g.save(); g.clip(lid);
      if (r > 30) { var i, a; for (i = 0; i < 12; i++) { a = i / 12 * 6.28 + 0.2; stroke(trace([[x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8], [x + Math.cos(a + 0.1) * r * 0.62, y + Math.sin(a + 0.1) * r * 0.56]], false, 3), '#b04a3a', 2, 0.7); } }
      paint(oval(x + dx, y + dy, r * 0.5, r * 0.5), iris, clamp(r / 14, 1.6, 4)); stroke(oval(x + dx, y + dy, r * 0.34, r * 0.34), '#ffd98a', r / 16, 0.7);
      paint(oval(x + dx, y + dy, r * 0.12, r * 0.4), INK); paint(oval(x + dx - r * 0.18, y + dy - r * 0.2, r * 0.08, r * 0.08), '#fff8e0');
      stroke(lid, INK, r * 0.22, 0.4);
      g.restore();
      stroke(lid, INK, clamp(r / 11, 2.4, 5));
    }
    function tendril(x, y, dir, len, w, t) {
      var i, n = 11, l = [], q = [], cs = [], px = x, py = y, a = dir * Math.PI / 2, st = len / n;
      for (i = 0; i <= n; i++) {
        a += Math.sin(t + i * 0.55) * 0.03 * i + (i > 6 ? 0.16 * (x > 0 ? 1 : -1) : 0);
        var m = w / 2 * Math.pow(1 - i / (n + 0.6), 0.8);
        l.push([px + Math.sin(a) * m, py - Math.cos(a) * m]); q.unshift([px - Math.sin(a) * m, py + Math.cos(a) * m]);
        if (i > 1 && i < 10) cs.push([px + Math.sin(a) * m * 0.35, py - Math.cos(a) * m * 0.35, m * 0.32]);
        px += Math.cos(a) * st; py += Math.sin(a) * st;
      }
      paint(soft(l.concat(q), true), '#5a2f7a', 4);
      cs.forEach(function (c) { paint(oval(c[0], c[1], c[2], c[2]), '#c98a92', 1.6); });
    }

    /* 6. The World-Soul */
    function soul() {
      var top = CORE.y - CORE.r - 70, i;
      [[-140, 90], [150, 60], [-160, 210], [140, 200], [-420, 130], [430, 100], [-640, 240], [620, 260], [-330, 260], [320, 300]].forEach(function (o) {
        add(LY[6] + o[1] - 120, LY[6] + o[1] + 120, function () { vein(o[0], LY[6] + o[1], 250, '#d09632', '#ffe9a0', 3); }, o[0] - 200, o[0] + 200);
      });
      [[-190, 150, -0.4], [186, 140, 0.5], [-110, 280, -0.2], [104, 285, 0.3], [-380, 200, -0.3], [400, 210, 0.3], [-560, 170, 0.2], [560, 190, -0.2]].forEach(function (o) {
        add(LY[6] + o[1] - 90, LY[6] + o[1] + 60, function () {
          var x = o[0], y = LY[6] + o[1];
          glow(x, y - 20, 90, '#6ab8ff', 0.35);
          crystal(x - 15, y + 5, 40, 10, o[2] - 0.5, '#5f9fe0'); crystal(x + 15, y + 5, 44, 10, o[2] + 0.5, '#5f9fe0'); crystal(x, y + 8, 68, 13, o[2], '#8cc8f8');
        }, o[0] - 100, o[0] + 100);
        light(o[0], LY[6] + o[1] - 20, 80, '#6ab8ff', 0.16, 0.3);
      });
      var RX = Math.max(CORE.r + 120, 560);
      add(top - 80, BOTTOM + 900, function () {
        var pts = [], n = 34, a, m, p, i;
        for (i = 0; i < n; i++) { a = i / n * 6.28; m = 1 + rr(-0.05, 0.05); pts.push([Math.cos(a) * RX * m, CORE.y + 60 + Math.sin(a) * (CORE.r + 130) * m]); }
        p = trace(pts, true, 5);
        stroke(p, '#e6a838', 30, 0.35); stroke(p, '#f6c860', 17);
        g.fillStyle = '#12224a'; g.fill(p);
        g.save(); g.clip(p);
        glow(0, CORE.y, CORE.r * 2, '#4a90e8', 0.95);
        for (i = 0; i < 60; i++) { a = rr(0, 6.28); m = CORE.r * rr(1.04, 1.6); paint(oval(Math.cos(a) * m, CORE.y + Math.sin(a) * m, rr(1, 2.6), rr(1, 2.6)), i % 3 ? '#fff0b0' : '#bfe4ff'); }
        g.restore(); stroke(p, INK, 6);
        // shards of the shell pointing at the light
        for (i = 0; i < n; i += 2) { a = i / n * 6.28; crystal(Math.cos(a) * (RX + 6), CORE.y + 60 + Math.sin(a) * (CORE.r + 138), rr(34, 72), rr(9, 14), a - Math.PI / 2 , i % 4 ? '#8cc8f8' : '#f0c25a'); }
        // the soul: a sphere of slow painted currents
        glow(0, CORE.y, CORE.r * 1.35, '#ffe9a8', 0.75);
        var q = g.createRadialGradient(-60, CORE.y - 80, 20, 0, CORE.y, CORE.r);
        q.addColorStop(0, '#e9f7ff'); q.addColorStop(0.3, '#9ed4fb'); q.addColorStop(0.68, '#4d8fdc'); q.addColorStop(1, '#2a55a8');
        var ball = blob(0, CORE.y, CORE.r / 1.08, CORE.r / 1.08, 26, 0.008);
        paint(ball, q);
        g.save(); g.clip(ball);
        for (i = 0; i < 15; i++) {
          var y = CORE.y - CORE.r + 26 + i * 46, w = rr(10, 26), b = rr(-60, 60), c = [];
          for (m = -6; m <= 6; m++) c.push([m * 60, y + Math.sin(m * 0.75 + i * 1.1) * 26 + Math.abs(m) * -5 + b * m / 12]);
          stroke(soft(c, false), i % 3 === 0 ? '#f6cf6a' : i % 3 === 1 ? '#d8f0ff' : '#2f66bc', i % 3 === 0 ? w * 0.45 : w, i % 3 === 0 ? 0.95 : 0.5);
          if (i % 3 === 0) stroke(soft(c, false), INK, 1.8, 0.35);
        }
        stroke(ball, '#1d3f86', 46, 0.35);
        g.restore();
        stroke(ball, INK, 6); stroke(oval(0, CORE.y, CORE.r + 9, CORE.r + 9), '#ffe08a', 5, 0.9);
      });
      // Goblin decks on heavy chains: the way down past the light. A hatch opens once the rig went through it.
      add(CAVE - 40, BOTTOM + 60, function () {
        [-1, 1].forEach(function (d) {
          for (var y = CAVE - 14, n = 0; y < BOTTOM - BITE; y += 13, n++) {
            var link = n % 2 ? oval(d * 106, y, 2.6, 9) : oval(d * 106, y, 6, 9);
            stroke(link, INK, n % 2 ? 6 : 7.5); stroke(link, STEEL, n % 2 ? 2.4 : 3);
          }
          plate(d * 106 - 13, CAVE - 24, 26, 18, IRON, 3.4);
        });
        OPEN.forEach(function (o) {
          if (!o.deck) return;
          [-1, 1].forEach(function (d) {
            stroke(trace([[d * 104, o.floor - 34], [d * 66, o.floor + 6]], false, 0), INK, 7); stroke(trace([[d * 104, o.floor - 34], [d * 66, o.floor + 6]], false, 0), STEEL, 3);
            plate(d > 0 ? 58 : -122, o.floor, 64, PLANK, '#a86a34', 3.6); plate(d * 106 - 11, o.floor - 4, 22, PLANK + 8, IRON, 3.2);
          });
        });
      }, -130, 130);
      OPEN.forEach(function (o) {
        if (!o.deck) return;
        live(o.floor - 20, o.floor + 90, 0, 80, function (e) {
          if (e.rig <= o.floor + BITE + 6) { plate(-60, o.floor, 60, PLANK, '#b8783c', 3.4); plate(0, o.floor, 60, PLANK, '#b8783c', 3.4); return; }
          [-1, 1].forEach(function (d) { // both halves hang down
            g.save(); g.translate(d * 60, o.floor + 8); g.rotate(d * -0.12); plate(-7, 0, 14, 56, '#8f5a2c', 3.2); g.restore();
          });
        });
      });
      W.lights.push({ x: 0, y: CORE.y, r: 520, c: '#8cc8ff', a: 0.14, k: 0.18, n: 1 });
      live(top, BOTTOM + 700, 0, 600, function (e) { // golden rings and motes in orbit
        var i, a, m, z;
        for (i = 0; i < 26; i++) {
          a = e.t * (0.1 + (i % 5) * 0.025) + i * 1.7; m = CORE.r * (0.5 + (i % 7) * 0.13);
          z = 2 + (i % 4);
          paint(oval(Math.cos(a) * m, CORE.y + Math.sin(a) * m * 0.92, z, z), i % 3 ? '#ffe9a0' : '#ffffff', 1.4);
        }
        g.globalCompositeOperation = 'lighter';
        for (i = 0; i < 3; i++) { a = (e.t * 0.14 + i / 3) % 1; stroke(oval(0, CORE.y, CORE.r * (0.2 + a * 0.8), CORE.r * (0.2 + a * 0.8)), '#ffd87a', 5, 0.28 * Math.sin(a * 3.14)); }
        g.globalCompositeOperation = 'source-over';
      });
    }
  }

  // Steam: soft, no outline. Each puff is [x, y, radius, strength].
  function mist(list, col) {
    var c = rgb(col).join(',');
    list.forEach(function (q) {
      if (q[2] < 0.5 || q[3] < 0.01) return;
      var s = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], q[2]);
      s.addColorStop(0, 'rgba(' + c + ',' + q[3] + ')'); s.addColorStop(0.6, 'rgba(' + c + ',' + q[3] * 0.6 + ')'); s.addColorStop(1, 'rgba(' + c + ',0)');
      g.fillStyle = s; g.fillRect(q[0] - q[2], q[1] - q[2], q[2] * 2, q[2] * 2);
    });
  }
  // Cartoon smoke: all outlines first, then all fills, so the puffs join up.
  function puffs(list, col, a) {
    g.globalAlpha = a;
    g.fillStyle = INK; list.forEach(function (q) { if (q[2] > 0.5) g.fill(oval(q[0], q[1], q[2] + 2.2, q[2] + 2.2)); });
    g.fillStyle = col; list.forEach(function (q) { if (q[2] > 0.5) g.fill(oval(q[0], q[1], q[2], q[2])); });
    g.globalAlpha = 1;
  }

  /* ---------- the rig, a hot rod standing on its nose: origin at the tip of the bit, up is negative ---------- */
  var LAMP = [61, -98], STACKS = [[-47, -160], [-34, -170], [-20, -176]];
  function rigBody() {
    var i, p;
    // three flared exhausts
    STACKS.forEach(function (q, n) {
      tube([[-30 + n * 9, -118], [-34 + n * 9, -138], [q[0] + 2, q[1] + 8]], 8.5, '#a9bdb6');
      paint(trace([[q[0] - 4, q[1] + 11], [q[0] - 8, q[1]], [q[0] + 8, q[1] - 1], [q[0] + 6, q[1] + 11]], true, 0.4), sheen(q[1] - 2, q[1] + 14, '#c9dcd2'), 2.8); paint(oval(q[0], q[1], 6.4, 2.4), INK);
    });
    // roll bar, then the driver
    stroke(soft([[12, -100], [13, -136], [30, -142], [46, -136], [48, -100]], false), INK, 9); stroke(soft([[12, -100], [13, -136], [30, -142], [46, -136], [48, -100]], false), STEEL, 4.4);
    [-1, 1].forEach(function (d) { paint(trace([[29 + d * 8, -120], [29 + d * 27, -128], [29 + d * 23, -119], [29 + d * 9, -112]], true, 0.6), '#7cc43a', 2.6); stroke(trace([[29 + d * 11, -118], [29 + d * 21, -123.5]], false, 0), '#3f7a22', 2); });
    paint(soft([[17, -112], [18, -124], [29, -130], [40, -124], [41, -112], [36, -102], [29, -100], [22, -102]], true), '#8ad444', 2.8);
    paint(soft([[17, -120], [20, -130], [29, -134], [38, -130], [41, -120], [29, -123]], true), '#8a4a34', 2.6);
    stroke(trace([[17, -118], [41, -118]], false, 0), INK, 4);
    [24, 34].forEach(function (x) { paint(oval(x, -117, 5.6, 5.4), GOLD, 2.2); paint(oval(x, -117, 3.4, 3.3), '#aef0ff', 1.2); });
    paint(soft([[27, -113], [31, -113], [33, -107], [29, -105], [25, -108]], true), '#a4e45a', 1.8);
    stroke(soft([[23, -104], [30, -101.5], [37, -105]], false), INK, 2.2); paint(trace([[33, -103.5], [36, -104.5], [35, -100.5]], true, 0), '#fffbe0', 1);
    // cockpit side
    paint(trace([[7, -104], [52, -101], [48, -72], [8, -72]], true, 1), sheen(-106, -66, COPPER), 3.6);
    stroke(trace([[11, -100], [48, -97.5]], false, 0.3), '#c8f4d8', 2, 0.8); rivet(14, -94, 1.6); rivet(44, -92, 1.6); rivet(14, -78, 1.6); rivet(43, -78, 1.6);
    coin(29, -86, 8.5);
    limb([[49, -92], [57, -106], [LAMP[0], LAMP[1] - 14]], 3.6, STEEL, 4);
    // engine: red enamel with flames down the side
    p = soft([[-50, -74], [-55, -98], [-49, -122], [-28, -131], [-4, -127], [9, -112], [10, -88], [4, -73]], true);
    paint(p, sheen(-132, -66, '#d8401f'));
    g.save(); g.clip(p);
    paint(soft([[-60, -74], [-52, -92], [-44, -84], [-38, -104], [-30, -88], [-20, -110], [-13, -90], [-4, -104], [0, -86], [12, -94], [14, -66], [-60, -66]], true), '#ffc24a', 2); paint(soft([[-58, -70], [-46, -80], [-36, -90], [-30, -80], [-20, -95], [-12, -80], [-2, -89], [8, -74], [8, -64], [-58, -64]], true), '#fff0a0');
    g.restore(); stroke(p, INK, 4);
    stroke(soft([[-46, -98], [-43, -113], [-27, -122], [-10, -121]], false), '#ffc8b0', 4, 0.85);
    // blower on top, port hole with fire in it
    plate(-42, -137, 36, 12, STEEL, 3); [-36, -26, -16].forEach(function (x) { plate(x, -143, 7, 8, GOLD, 2.2); });
    paint(oval(-23, -103, 11.5, 11.5), '#a9bdb6', 3.2); paint(oval(-23, -103, 7.4, 7.4), '#ff9a36', 2.2);
    for (i = -1; i < 2; i++) stroke(trace([[-23 + i * 4.4, -110], [-23 + i * 4.4, -96]], false, 0), INK, 2);
    for (i = 0; i < 6; i++) rivet(-23 + Math.cos(i * 1.05 + 0.5) * 9.6, -103 + Math.sin(i * 1.05 + 0.5) * 9.6, 0.9);
    limb([[8, -98], [15, -88], [11, -76]], 5, '#a9bdb6', 4);
    // deck: hazard bumper, collar for the bit
    plate(-56, -76, 112, 14, IRON, 3.6); hazard(-34, -74, 70, 10);
    paint(trace([[-37, -62], [37, -62], [33, -51], [-33, -51]], true, 0.8), sheen(-62, -48, COPPER), 3.8);
    [-26, -9, 9, 26].forEach(function (d) { rivet(d, -56.5, 2.2); });
  }
  function drawBit(rot) {
    var p = new Path2D(), k, t, w, y;
    p.moveTo(-31, -52); p.quadraticCurveTo(-21, -20, 0, 1); p.quadraticCurveTo(21, -20, 31, -52); p.closePath();
    paint(p, '#9fb6ae');
    g.save(); g.clip(p);
    g.fillStyle = '#5a736e'; g.fillRect(5, -54, 30, 60); g.fillStyle = '#e4f4e8'; g.fillRect(-22, -54, 7, 60);
    for (k = 0; k < 5; k++) {
      t = (k + rot) / 5; t -= Math.floor(t);
      y = -60 + t * 62; w = 34;
      p = soft([[-w, y - 6], [-8, y + 7], [10, y + 8], [w, y - 4]], false);
      stroke(p, INK, 7.5); stroke(p, GOLD, 3);
    }
    g.restore();
    p = new Path2D(); p.moveTo(-31, -52); p.quadraticCurveTo(-21, -20, 0, 1); p.quadraticCurveTo(21, -20, 31, -52);
    stroke(p, INK, 4.2);
  }
  function drawCog(rot) { gear(-43, -66, 11.5, GOLD, rot); }
  /* deep: 0 on wheels, 1 on claws. sink: how far the body has moved down on its springs; the feet stay where they are. fall: 1 in mid-air. */
  function drawLegs(deep, kick, sink, fall) {
    [-1, 1].forEach(function (d) {
      var k = kick ? Math.sin(kick * 34 + d) * 7 : 0;
      var foot = [d * lerp(56, 54, deep), lerp(-2, -BITE - 7, deep) + k - sink + fall * 20], knee = [d * (lerp(61, 51, deep) + sink * 0.5 - fall * 4), lerp(-38, -46, deep) + k * 0.4 - sink * 0.4 + fall * 8];
      stroke(trace([[d * 40, -64], knee, foot], false, 0), INK, 10); stroke(trace([[d * 40, -64], knee, foot], false, 0), '#a9bdb6', 5);
      paint(oval(knee[0], knee[1], 4.8, 4.8), RED, 2.4);
      if (deep > 0.5) paint(trace([[foot[0] - d * 5, foot[1] - 7], [foot[0] + d * 6, foot[1] - 5], [foot[0] + d * 8, foot[1] + 7], [foot[0] - d * 8, foot[1] + 7]], true, 0), IRON, 3);
      else tyre(foot[0], foot[1] - 6, 9);
    });
  }
  /* What holds the rig up, drawn in front of the bit so that its tip is really in there. y = the tip. */
  var RUBBLE = ['#8a6a3c', '#7d8a5a', '#6f7d74', '#7a4a3c', '#ffd24a', '#6b4d94', '#54709f'];
  function drawSeat(y, on, i) {
    var c = ROCK[i], f = y - BITE, p, k;
    if (on === 'rock') { // the bottom of the hole: a shelf under each foot, sloping down to the bit
      var top = [[-66, f], [-42, f + 0.5], [-31, f + 5], [-18, f + 9], [-7, f + 13], [7, f + 12], [19, f + 8], [31, f + 4], [42, f + 0.5], [66, f]];
      p = trace(top.concat([[70, y + 4], [48, y + 24], [0, y + 34], [-48, y + 24], [-70, y + 4]]), true, 0.6);
      var q = g.createLinearGradient(0, y, 0, y + 28), n = rgb(c.b).join(','); q.addColorStop(0, 'rgba(' + n + ',1)'); q.addColorStop(1, 'rgba(' + n + ',0)'); // melts into the rock below
      g.fillStyle = q; g.fill(p);
      stroke(trace(top.map(function (q) { return [q[0], q[1] + 4]; }), false, 0.6), c.l, 6); stroke(trace(top, false, 0.6), INK, 4.6);
      hatch(-46, f + 20, 16, 4, -0.7, 0.45); hatch(40, f + 21, 16, 4, -0.7, 0.45);
      [[-24, f + 5, 6], [25, f + 5, 7], [-13, f + 11, 5], [14, f + 11, 4.5]].forEach(function (q) { stone(q[0], q[1], q[2], c.s); });
      return;
    }
    if (on === 'deck') { // planks split around the bit
      plate(-60, f, 60, PLANK, '#b8783c', 3.4); plate(0, f, 60, PLANK, '#b8783c', 3.4);
      [[-20, -13], [-11, -5], [10, 4], [20, 12]].forEach(function (q) { paint(trace([[q[0] - 6, f + 3], [q[1], f - 13], [q[0] + 6, f + 3]], true, 0.4), '#e0a45c', 2.6); });
      stroke(trace([[-3, f + 2], [2, f + 9], [-2, f + 15], [1, f + PLANK]], false, 0.4), INK, 3);
      return;
    }
    // on a floor: the heap the bit threw up as it went in
    c = RUBBLE[i];
    paint(soft([[-41, f + 3], [-30, f - 6], [-17, f - 4], [-6, f + 5], [7, f + 5], [18, f - 5], [31, f - 6], [42, f + 3], [30, f + 9], [0, f + 12], [-30, f + 9]], true), mix(c, INK, 0.18), 3.6);
    for (k = 0; k < 7; k++) {
      var x = -36 + k * 12, h = Math.abs(k - 3) > 1.5 ? -5 : 3;
      if (i === 4) coin(x, f + h, 5.5); else stone(x, f + h, 5 + (k * 5 % 4), k % 2 ? c : mix(c, PARCH, 0.25));
    }
    if (i === 1) [-46, 45, -28].forEach(function (x, n) { paint(oval(x, f - 5 - n * 4, 3, 4), SLIME, 2); });
    if (i === 3) [-44, 44, 26].forEach(function (x, n) { paint(oval(x, f - 7 - n * 3, 2.4, 2.4), '#ffb040', 1.8); });
  }
  function drawGem(x, y, r, t, a) {
    var i;
    g.save(); g.translate(x, y); g.globalAlpha = a;
    g.globalCompositeOperation = 'lighter';
    for (i = 0; i < 14; i++) {
      g.save(); g.rotate(i / 14 * 6.2832 + t * 0.35);
      var len = r * (i % 2 ? 6.4 : 9), q = g.createLinearGradient(0, 0, 0, -len);
      q.addColorStop(0, 'rgba(255,170,60,0.55)'); q.addColorStop(1, 'rgba(255,120,20,0)');
      g.fillStyle = q; g.beginPath(); g.moveTo(-r * 0.25, 0); g.lineTo(-r * 0.75, -len); g.lineTo(r * 0.75, -len); g.lineTo(r * 0.25, 0); g.fill();
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';
    g.rotate(Math.sin(t * 1.6) * 0.06);
    var P = [[-1, -0.25], [-0.55, -0.8], [0.55, -0.8], [1, -0.25], [0, 1.1]].map(function (p) { return [p[0] * r, p[1] * r]; });
    var m1 = [-0.42 * r, -0.22 * r], m2 = [0.42 * r, -0.22 * r];
    [[[P[0], P[1], m1], '#ffc060'], [[P[1], P[2], m2, m1], '#ffe3a0'], [[P[2], P[3], m2], '#ff9a30'], [[P[0], m1, P[4]], '#ff9226'], [[m1, m2, P[4]], '#ffb347'], [[m2, P[3], P[4]], '#d9601a']].forEach(function (f) {
      g.fillStyle = f[1]; g.fill(trace(f[0], true, 0)); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(trace(f[0], true, 0));
    });
    g.lineWidth = 5; g.stroke(trace(P, true, 0));
    for (i = 0; i < 4; i++) {
      var s = Math.max(0, Math.sin(t * 3 + i * 1.7)) * r * 0.32, sx = Math.cos(i * 1.9 + 0.6) * r * 1.35, sy = Math.sin(i * 1.9 + 0.6) * r * 1.1;
      g.fillStyle = '#fff6d8'; g.beginPath(); g.moveTo(sx, sy - s); g.quadraticCurveTo(sx, sy, sx + s, sy); g.quadraticCurveTo(sx, sy, sx, sy + s); g.quadraticCurveTo(sx, sy, sx - s, sy); g.quadraticCurveTo(sx, sy, sx, sy - s); g.fill();
    }
    g.restore();
  }

  function sheet(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function glowSprite(col) {
    var c = sheet(128, 128), x = c.getContext('2d'), n = rgb(col).join(','), q = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    q.addColorStop(0, 'rgba(' + n + ',1)'); q.addColorStop(0.3, 'rgba(' + n + ',0.45)'); q.addColorStop(0.65, 'rgba(' + n + ',0.12)'); q.addColorStop(1, 'rgba(' + n + ',0)');
    x.fillStyle = q; x.fillRect(0, 0, 128, 128);
    return c;
  }

  /* ---------- the show for the best answers: what an Epic and a legendary dig add ---------- */
  // p = strength, size = reach of the glow, wind = s of charging up, tail = s of landing before the game goes on,
  // gap = u between puffs of the trail, r = puff radius, life = s a puff lasts, after = s the rig keeps smoking
  var SHOW = {
    5: { p: 0.62, size: 0.72, c: '#9a45ff', hot: '#e6b8ff', dark: '#2a0c4a', mid: '#8638d6', light: '#c98cff', wash: '#d9b8ff', wind: 0.5, tail: 0.6, gap: 20, r: 38, life: 2.3, after: 1.2, rings: 1, embers: 26, coins: 0, burst: 12, edge: 0.3 },
    6: { p: 1, size: 1, c: '#ff5f06', hot: '#ffc052', dark: '#561a06', mid: '#e2600f', light: '#ffb03c', wash: '#ff9d5c', wind: 0.8, tail: 1.1, gap: 17, r: 64, life: 4.1, after: 1.6, rings: 3, embers: 64, coins: 26, burst: 32, edge: 0.75, rays: true }
  };
  var CALM = { 4: { p: 0.3, size: 0.45, c: '#4aa2ff', hot: '#b4dcff' }, 5: SHOW[5], 6: SHOW[6] }; // reduced motion: a still glow and nothing else

  function paintOn(c, fn) { var old = g; g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; fn(); g = old; return c; }
  // One puff of cartoon smoke: lumps with a dark belly, a body and a lit top. A nominal radius of 50 fills the 128 px sheet.
  function puffSprite(seed, coats) {
    return paintOn(sheet(128, 128), function () {
      var r = rules.rng(seed), list = [[64, 66, 34]], i, a;
      for (i = 0; i < 7; i++) { a = i / 7 * 6.283 + r() * 0.6; list.push([64 + Math.cos(a) * 25, 66 + Math.sin(a) * 21, 17 + r() * 9]); }
      coats.forEach(function (c) { // [colour, dx, dy, scale, where the edge starts to soften]
        var n = rgb(c[0]).join(',');
        list.forEach(function (q) {
          var x = 64 + (q[0] - 64) * c[3] + c[1], y = 66 + (q[1] - 66) * c[3] + c[2], rad = q[2] * c[3], s = g.createRadialGradient(x, y, 0, x, y, rad);
          s.addColorStop(0, 'rgba(' + n + ',1)'); s.addColorStop(c[4], 'rgba(' + n + ',0.94)'); s.addColorStop(1, 'rgba(' + n + ',0)');
          g.fillStyle = s; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        });
      });
    });
  }
  function smokeSet(s) { // ink behind, the smoke when it is hot, the smoke when it has cooled
    var set = { ink: [], hot: [], cool: [] }, i;
    for (i = 1; i < 4; i++) {
      set.ink.push(puffSprite(i, [[mix(s.dark, INK, 0.45), 0, 0, 1.13, 0.84]]));
      set.cool.push(puffSprite(i, [[s.dark, 0, 0, 1.03, 0.8], [mix(s.mid, s.dark, 0.35), -3, -6, 0.9, 0.66], [mix(s.light, s.mid, 0.45), -9, -15, 0.52, 0.3]]));
      set.hot.push(puffSprite(i, [[s.mid, 0, 0, 1.03, 0.8], [s.light, -3, -6, 0.86, 0.6], [s.hot, -7, -13, 0.56, 0.3]]));
    }
    return set;
  }
  // Light that hugs the outline of the rig: its shape stamped around itself, wide and faint, then close and hot. Origin at (170, 270).
  function haloSprite(body, s) {
    function shape(col) {
      return paintOn(sheet(340, 380), function () {
        g.translate(170, 270); g.drawImage(body, -70, -190, 140, 200); drawBit(0);
        g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(-170, -270, 340, 380);
      });
    }
    var wide = shape(s.c), close = shape(s.hot);
    return paintOn(sheet(340, 380), function () {
      [[wide, 58, 0.035], [wide, 44, 0.05], [wide, 32, 0.07], [wide, 21, 0.1], [wide, 12, 0.16], [close, 6, 0.3], [close, 3, 0.6]].forEach(function (k) {
        g.globalAlpha = k[2];
        for (var i = 0; i < 18; i++) g.drawImage(k[0], Math.cos(i * 0.349) * k[1], Math.sin(i * 0.349) * k[1]);
      });
    });
  }
  function raySprite(s) {
    return paintOn(sheet(512, 512), function () {
      var r = rules.rng(8), i, a, w, n = rgb(s.hot).join(','), m = rgb(s.c).join(','), q = g.createRadialGradient(256, 256, 20, 256, 256, 256);
      q.addColorStop(0, 'rgba(' + n + ',0.85)'); q.addColorStop(0.45, 'rgba(' + m + ',0.5)'); q.addColorStop(1, 'rgba(' + m + ',0)');
      g.fillStyle = q;
      for (i = 0; i < 15; i++) { a = i / 15 * 6.283 + r() * 0.2; w = 0.05 + r() * 0.1; g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a - w) * 256, 256 + Math.sin(a - w) * 256); g.lineTo(256 + Math.cos(a + w) * 256, 256 + Math.sin(a + w) * 256); g.fill(); }
    });
  }
  function edgeSprite(s) {
    return paintOn(sheet(96, 96), function () {
      var n = rgb(s.c).join(','), q = g.createRadialGradient(48, 48, 30, 48, 48, 68);
      q.addColorStop(0, 'rgba(' + n + ',0)'); q.addColorStop(0.5, 'rgba(' + n + ',0.3)'); q.addColorStop(1, 'rgba(' + n + ',1)');
      g.fillStyle = q; g.fillRect(0, 0, 96, 96);
    });
  }
  function emberSprite(s) { // a wide soft glow with a hot heart
    return paintOn(sheet(64, 64), function () { g.drawImage(glowSprite(s.c), 0, 0, 64, 64); g.globalCompositeOperation = 'lighter'; g.drawImage(glowSprite(s.hot), 20, 20, 24, 24); });
  }
  function coinSprite() { return paintOn(sheet(48, 48), function () { g.scale(2, 2); coin(12, 12, 8.5); }); }
  /* The body on its springs: height and speed after dt. The exact answer, not small steps, so a slow PC gets the same bounce
     as a fast one (stepping it blew up below 19 pictures a second and threw the legs over the screen). */
  function spring(y, v, dt) {
    var w = 29.287, e = Math.exp(-6.5 * dt), c = Math.cos(w * dt), s = Math.sin(w * dt) / w, a = v + 6.5 * y, h = e * (y * c + a * s);
    v = e * (a * c - y * w * w * s) - 6.5 * h;
    return isFinite(h) && isFinite(v) ? [clamp(h, -30, 30), clamp(v, -900, 900)] : [0, 0];
  }
  function openAt(y) { // the room (or the sky) at this height, or null inside rock
    if (y < 0) return { top: -1e6, floor: 0 };
    for (var i = 1; i < OPEN.length; i++) if (y > OPEN[i].top && y < OPEN[i].floor) return OPEN[i];
    return null;
  }

  /* ---------- the stage ---------- */
  function create(canvas, opts) {
    var ctx = canvas.getContext('2d');
    var reduced = !!(opts && opts.reduced);
    var world = null, tiles = {}, sprites = {}, body = null, veil = null;
    var K = 1, vw = 1, vh = 1, pw = 0, ph = 0, HALF = 200, H = 800; // K = device pixels per u; HALF, H = visible size in u
    var view = 'home', anchorSet = null, anchor = 0.8, depth = 0, rig = 0, ground = 'street', camRig = 0, tension = 0; // rig = where its tip is drawn, ground = what it stands on, '' while it digs
    var clock = 0, spin = 0, cog = 0, shake = 0, kickY = 0, kickV = 0, heat = 0, flash = 0, zoomIn = 0, gem = null;
    var bits = [], ghost = null, job = null, running = false, raf = 0, last = 0, dirty = true, odd = false;
    var prng = rules.rng(99);

    function rand(a, b) { return a + (b - a) * prng(); }
    function rigY() { return rig; }
    function settle(yards) { var r = rest(yards); depth = yards; rig = r.y; ground = r.on; }
    function anchorWant() {
      if (job && !reduced) return job.show ? 0.78 : 0.56; // lower in the picture, so the trail can be seen
      if (anchorSet !== null) return anchorSet;
      if (view === 'home') return 0.82;
      var vv = window.visualViewport, seen = vv && vh ? clamp(vv.height * (vv.scale || 1) / vh, 0.3, 1) : 1; // leave room for a phone keyboard
      if (view === 'results') return 0.9 * seen;
      return (seen < 0.75 ? 0.97 : 0.9) * seen;
    }

    function resize() {
      if (!ctx) return;
      var w = canvas.clientWidth || window.innerWidth || 1, h = canvas.clientHeight || window.innerHeight || 1;
      var dpr = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, 2700 / w));
      var z = Math.max(clamp(Math.min(h / 860, w / 430), 0.62, 2.4), w / 1980);
      var k = Math.round(TILE * z * dpr) / TILE, half = w * dpr / k / 2;
      if (canvas.width === Math.round(w * dpr) && canvas.height === Math.round(h * dpr) && k === K && world) return;
      vw = w; vh = h; pw = canvas.width = Math.round(w * dpr); ph = canvas.height = Math.round(h * dpr);
      if (k !== K || Math.abs(half - HALF) > 0.5 || !world) { K = k; HALF = half; world = buildWorld(HALF); tiles = {}; body = null; }
      H = ph / K; veil = null; dirty = true;
      if (running || reduced) draw();
    }

    function tile(i) {
      var t = tiles[i], keys, mid, far;
      if (t) return t;
      keys = Object.keys(tiles);
      if (keys.length >= KEEP) {
        mid = (camTop() + H / 2) / TILE - 0.5;
        far = keys.reduce(function (a, b) { return Math.abs(b - mid) > Math.abs(a - mid) ? b : a; });
        t = tiles[far]; delete tiles[far]; // reuse its canvas
      } else t = sheet(pw, TILE * K);
      var old = g, y0 = i * TILE, y1 = y0 + TILE;
      g = t.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = INK; g.fillRect(0, 0, t.width, t.height);
      g.setTransform(K, 0, 0, K, pw / 2, -y0 * K);
      g.lineJoin = g.lineCap = 'round';
      world.still.forEach(function (f) { if (f.y1 > y0 && f.y0 < y1) { R = rules.rng(f.seed); f.fn(); } });
      g = old;
      tiles[i] = t;
      return t;
    }

    function camTop() { return camRig - anchor * H; }

    function sprite(col) { return sprites[col] || (sprites[col] = glowSprite(col)); }
    function shine(x, y, r, col, a) {
      if (a <= 0.01) return;
      g.globalAlpha = Math.min(1, a); g.drawImage(sprite(col), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
    }

    /* The shaft, only where there is rock: in open rooms you see the cable instead. */
    function drawShaft(top, low) {
      var end = rigY(), y = 0, list = [], i, v;
      if (end < 2) return;
      for (i = 0; i < OPEN.length && y < end; i++) {
        v = OPEN[i];
        if (v.top >= end) break;
        if (v.top > y) list.push([y, v.top + 4]);
        y = v.deck ? Infinity : v.floor;
      }
      if (y < end && (ground === 'rock' || !ground)) list.push([y, end]);
      list.forEach(function (s) {
        var a = Math.max(s[0], Math.floor(top / 14) * 14 - 14), b = Math.min(s[1], low + 28), tip = s[1] === end, l = [], r = [], yy, w, cut;
        if (a >= b) return;
        for (yy = a; ; yy = Math.min(b, (Math.floor(yy / 14) + 1) * 14)) {
          cut = tip ? clamp((end - yy + (ground ? 40 : 0)) / 56, 0, 1) : 1;
          w = (SHAFT + (noise(yy / 17, 1) - 0.5) * 12) * Math.sqrt(cut) * (cut < 1 ? 0.94 : 1); l.push([-w - 1, yy]);
          w = (SHAFT + (noise(yy / 17, 2) - 0.5) * 12) * Math.sqrt(cut) * (cut < 1 ? 0.94 : 1); r.unshift([w + 1, yy]);
          if (yy >= b) break;
        }
        var p = soft([l[0]].concat(l, r, [r[r.length - 1]]), true);
        g.fillStyle = 'rgba(4,16,17,0.8)'; g.fill(p);
        var q = new Path2D(), n; // scoring left by the bit
        for (yy = Math.ceil(a / 26) * 26; yy < b - (tip ? 60 : 8); yy += 26) { n = noise(yy, 3) * 16; q.moveTo(-46 + n, yy); q.quadraticCurveTo(0, yy + 15, 46 - n * 0.6, yy + 3); }
        stroke(q, ROCK[layerOf((a + b) / 2)].l, 2.4, 0.3);
        stroke(soft(l, false), ROCK[layerOf(a)].l, 9, 0.8); stroke(soft(r, false), ROCK[layerOf(a)].l, 9, 0.8);
        stroke(soft(l, false), INK, 5); stroke(soft(r, false), INK, 5);
      });
      if (end > 170) { // hoist cable
        var ca = Math.max(top - 10, -60), cb = end - 146;
        if (cb > ca) { var c = trace([[3, ca], [3, cb]], false, 0); stroke(c, INK, 5.4); g.setLineDash([7, 5]); g.lineDashOffset = -end % 12; stroke(c, '#b9ab94', 2.4); g.setLineDash([]); }
        if (top < 20) { // the winch over the hole
          [-1, 1].forEach(function (d) { stroke(trace([[d * 64, 2], [3 + d * 4, -86]], false, 0), INK, 12); stroke(trace([[d * 64, 2], [3 + d * 4, -86]], false, 0), RUST, 6.4); });
          box(-42, -36, 90, 8, GOLD, 3, 0); paint(oval(3, -84, 12, 12), COPPER, 3.6); paint(oval(3, -84, 4, 4), INK);
        }
      }
    }

    function drawRig() {
      var y = rigY() + kickY, d = job && !job.quick ? job : null, u = clock, deep = smooth(0, 22, rig), sink = kickY;
      var rattle = reduced ? 0 : tension * 1.3 + (d ? d.rattle || 0 : 0);
      var x = rand(-rattle, rattle), tilt = reduced ? 0 : Math.sin(u * 1.1) * 0.006 + rand(-rattle, rattle) * 0.004;
      if (!d && !reduced) { sink += Math.sin(u * 2.1) * 0.9; y = rigY() + sink; }
      g.save(); g.translate(x, y + rand(-rattle, rattle) * 0.6); g.rotate(tilt);
      drawLegs(deep, d && d.moving && !d.fall ? d.el : 0, ground || (d && !d.fall) ? sink : 0, d && d.fall ? 1 : 0);
      if (ground && ground !== 'street') { // the end of the bit is in the ground
        g.save(); g.beginPath(); g.rect(-60, -90, 120, 90 - (ground === 'rock' ? 4 : 11) - Math.max(0, sink)); g.clip(); drawBit(spin); g.restore();
      } else drawBit(spin);
      if (!body) {
        var old = g; body = sheet(140 * K, 200 * K); g = body.getContext('2d'); g.setTransform(K, 0, 0, K, 70 * K, 190 * K);
        g.lineJoin = g.lineCap = 'round'; R = rules.rng(5); rigBody(); g = old;
      }
      var puff = reduced ? 0 : Math.sin(u * 5) * 0.006 + heat * 0.02;
      g.save(); g.translate(0, -60); g.scale(1 - puff, 1 + puff); g.translate(0, 60); g.drawImage(body, -70, -190, 140, 200); g.restore();
      drawCog(cog);
      g.save(); g.translate(LAMP[0], LAMP[1] - 14); g.rotate(reduced ? 0 : Math.sin(u * 1.7) * 0.1 + clamp(-kickV * 0.0012, -0.6, 0.6) + (d && d.moving ? Math.sin(d.el * 40) * 0.2 : 0)); lamp(0, 14, 4); g.restore();
      g.restore();
      if (ground && ground !== 'street') { R = rules.rng(11); drawSeat(rigY(), ground, layerOf(rigY())); }
    }

    function streaks() { // pen strokes left hanging above a fast dig
      if (!job || !job.moving || reduced) return;
      var v = clamp((job.el - 0.7) / 0.6, 0, 1) * job.big, i, x, y;
      if (v < 0.1) return;
      for (i = 0; i < 9; i++) {
        x = (i - 4) * 12.5 + rand(-2, 2); y = rigY() - 178 - rand(0, 70);
        stroke(trace([[x, y], [x, y - rand(60, 250) * v]], false, 0), job.show ? (i % 3 ? job.show.hot : job.show.c) : i % 3 ? BONE : LANTERN, rand(1.5, 3.4), 0.5 * v);
      }
    }

    function flicker(n, k) {
      if (reduced) return 0.9;
      return 0.82 + 0.13 * Math.sin(clock * 5.3 * k + n * 1.7) + 0.07 * Math.sin(clock * 13.1 * k + n * 3.1);
    }

    function draw() {
      if (!ctx || !world) return;
      g = ctx;
      var shX = 0, shY = 0;
      if (shake > 0.2 && !reduced) { shX = rand(-shake, shake); shY = rand(-shake, shake); }
      var top = camTop() + shY, px = Math.round(top * K), off = Math.round(shX * K), i, a, b;
      top = px / K; b = top + H; cam.x = pw / 2 + off; cam.y = -px; cam.top = top;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.fillStyle = INK; g.fillRect(0, 0, pw, ph);
      for (i = Math.floor(top / TILE); i * TILE < b; i++) {
        a = tile(i); g.drawImage(a, off, i * TILE * K - px);
        if (off) g.drawImage(a, off > 0 ? 0 : pw - 1, 0, 1, a.height, off > 0 ? 0 : pw + off, i * TILE * K - px, Math.abs(off), a.height);
      }
      g.setTransform(K, 0, 0, K, pw / 2 + off, -px);
      g.lineJoin = g.lineCap = 'round';
      drawShaft(top, b);
      var e = { t: clock, rig: rigY(), still: reduced };
      world.live.forEach(function (f) { if (f.y1 > top && f.y0 < b) { R = rules.rng(f.seed); f.fn(e); } });
      // Light: darkness at the edges in the layer's own colour, then lamps on top
      var d = clamp(depth, 0, 7000), l = rules.layerAt(d), from = rules.LAYERS[l].from, m = l ? smooth(from - 1, from + 160, d) : 1, A = AIR[l], B = AIR[Math.max(0, l - 1)];
      var air = A.map(function (v, n) { return lerp(B[n], v, m); });
      if (l === 0) air[3] = lerp(air[3], 0.6, smooth(150, 600, d));
      var key = air.slice(0, 3).map(Math.round).join(',');
      if (!veil || veil.key !== key) {
        veil = veil || { c: sheet(64, 64) }; veil.key = key;
        var vx = veil.c.getContext('2d'), q = vx.createRadialGradient(32, 34, 9, 32, 32, 45);
        q.addColorStop(0, 'rgba(' + key + ',0)'); q.addColorStop(0.5, 'rgba(' + key + ',0.42)'); q.addColorStop(1, 'rgba(' + key + ',1)');
        vx.clearRect(0, 0, 64, 64); vx.fillStyle = q; vx.fillRect(0, 0, 64, 64);
      }
      g.globalAlpha = clamp(air[3] + tension * 0.12 + (view === 'results' ? 0.1 : 0), 0, 0.92);
      g.drawImage(veil.c, -HALF - 20, top, HALF * 2 + 40, H);
      g.globalAlpha = 1;
      wash(top);
      g.globalCompositeOperation = 'lighter';
      world.lights.forEach(function (s) { if (s.y + s.r > top && s.y - s.r < b) shine(s.x, s.y, s.r, s.c, s.a * flicker(s.n, s.k)); });
      var lit = flicker(3, 1) * (0.42 + heat * 0.3) * smooth(-0.2, 1, l + (l ? 0.6 : d / 300));
      if (tension && !reduced) lit *= 1 - tension * 0.55 * (Math.sin(clock * 23) * Math.sin(clock * 7.3) > 0.1 ? 1 : 0.15);
      if (job && job.tier === 0) lit *= 0.45;
      shine(LAMP[0], rigY() + LAMP[1], 260, LANTERN, lit * 1.15);
      if (heat > 0.05) { a = job && job.tier === 4; shine(0, rigY(), a ? 205 : 150, job ? SPARK[job.tier] : LANTERN, heat * (a ? 0.95 : 0.6)); }
      if (gem) shine(0, gem.y + 50, 420, '#ff9a30', clamp((gemTime() - gem.t) / 2, 0, 1) * 0.6);
      g.globalCompositeOperation = 'source-over';
      showBehind();
      streaks();
      drawBits(false);
      R = rules.rng(3);
      drawRig();
      if (gem) { a = clamp(gem.t / 0.2, 0, 1) * clamp((gemTime() - gem.t) / 1.2, 0, 1); drawGem(0, gem.y + 54 - 10 * Math.min(1, gem.t * 2), 34 * (reduced ? 1 : 1 + 0.5 * Math.exp(-gem.t * 5) * Math.cos(gem.t * 16)), reduced ? 0.6 : gem.t, a); }
      drawBits(true);
      showFront();

      g.globalCompositeOperation = 'lighter';
      shine(LAMP[0], rigY() + kickY + LAMP[1], 46, LANTERN, clamp(lit, 0, 0.6)); shine(-21, rigY() + kickY - 99, 30 + heat * 14, '#ff7a2a', 0.3 + heat * 0.35);
      g.globalCompositeOperation = 'source-over';
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (flash > 0.01) { g.globalAlpha = flash; g.fillStyle = '#ff9a3c'; g.fillRect(0, 0, pw, ph); g.globalAlpha = 1; }
      if (ghost) { g.globalAlpha = clamp(ghost.a, 0, 1); g.drawImage(ghost.c, 0, 0, pw, ph); g.globalAlpha = 1; }
      dirty = false;
    }

    /* ---------- the show: glow, smoke, embers, rings ---------- */
    // aura = { s: SHOW entry, tier, lv: strength now, t: s since landing (-1 before), wide: share of the big lights, out: fading }
    var OVER = 2.8; // s after landing when the scene costs no more than a calm one: no smoke, embers or big lights left
    var aura = null, smokes = [], embers = [], rings = [], kits = {}, flashed = -9;
    /* The pictures the show is made of. Made one at a time in calm moments (one = true: make a single missing one, say if all
       are there), so that the first big answer does not have to wait for them. */
    function kit(tier, one) {
      var k = kits[tier] || (kits[tier] = {}), s = CALM[tier], p, make;
      if (k.all) return k;
      make = { smoke: SHOW[tier] && smokeSet, rays: s.rays && raySprite, edge: edgeSprite, coin: s.coins && coinSprite, ember: emberSprite, halo: body && function (s) { return haloSprite(body, s); } };
      for (p in make) if (make[p] && !k[p]) { k[p] = make[p](s); if (one) return null; }
      k.all = !!k.halo;
      return k;
    }
    /* A slow PC gets a lighter show. smoke, light = how sharp those layers are drawn, as a share of the picture (they are soft,
       so it hardly shows); n = share of the puffs and embers. It only ever steps down, so it cannot go back and forth. */
    var QUALITY = [{ smoke: 0.5, light: 0.25, n: 1 }, { smoke: 0.34, light: 0.2, n: 0.7 }, { smoke: 0.25, light: 0.14, n: 0.45 }, { smoke: 0.2, light: 0.12, n: 0.28 }];
    var level = 0, times = [], layers = {}, cam = { x: 0, y: 0, top: 0 };
    function pace(gap) { // gap = s since the last picture; the middle one of the last few counts, so one hiccup does nothing
      times.push(gap); if (times.length > 8) times.shift();
      var n = times.length, mid = times.slice().sort(function (a, b) { return a - b; })[(n - 1) >> 1];
      if (n >= 4 && mid > 0.045) level += 2;
      else if (n >= 8 && mid > (level ? 0.036 : 0.024)) level++; // a screen held at 30 pictures a second stays at the first step
      else return;
      level = Math.min(level, QUALITY.length - 1); times = [];
    }
    // Draws fn on a small canvas of its own and lays that over the picture. box = the part in use, in u.
    function onto(name, how, fn, box) {
      if (reduced) { fn(); return; }
      var share = QUALITY[level][name], w = Math.ceil(pw * share), h = Math.ceil(ph * share), c = layers[name] || (layers[name] = sheet(w, h)), old = g, x0 = 0, y0 = 0, x1 = w, y1 = h;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      if (box) {
        x0 = clamp(Math.floor((box[0] * K + cam.x) * share) - 1, 0, w); x1 = clamp(Math.ceil((box[2] * K + cam.x) * share) + 1, 0, w);
        y0 = clamp(Math.floor((box[1] * K + cam.y) * share) - 1, 0, h); y1 = clamp(Math.ceil((box[3] * K + cam.y) * share) + 1, 0, h);
        if (x1 <= x0 || y1 <= y0) return;
      }
      g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
      g.setTransform(K * share, 0, 0, K * share, cam.x * share, cam.y * share); g.lineJoin = g.lineCap = 'round';
      fn(); g = old;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = how;
      g.drawImage(c, x0, y0, x1 - x0, y1 - y0, x0 / share, y0 / share, (x1 - x0) / share, (y1 - y0) / share); g.restore();
    }
    function light(tier) { aura = CALM[tier] && (reduced || SHOW[tier]) ? { s: CALM[tier], tier: tier, lv: reduced ? 0.6 : 0, t: -1, wide: 1, out: false, ray: 0, beam: 0 } : null; }
    function soon(q) { if (aura && aura.t >= 0) q.life = Math.min(q.life, q.t + (OVER - aura.t) * rand(0.75, 1)); return q; } // gone when the show is over
    function gemTime() { return reduced ? 4.2 : 3; } // s the gem stays
    function noShow() { aura = null; smokes = []; embers = []; rings = []; }
    function few() { return (vw < 600 ? 0.55 : 1) * QUALITY[level].n; }
    function flare(v) { if (clock - flashed > 0.6) { flash = v; flashed = clock; } } // at most one flash in 0.6 s
    function puffOut(s, x, y, vx, vy, k) {
      while (smokes.length >= 84 * few()) smokes.shift();
      k *= Math.pow(QUALITY[level].n, -0.35); // fewer puffs, but bigger
      smokes.push(soon({ s: s, x: x, y: y, vx: vx, vy: vy, r0: s.r * rand(0.42, 0.6) * k, r1: s.r * rand(0.75, 1.15) * k, t: 0, life: s.life * rand(0.7, 1.2), n: prng() * 3 | 0, w: rand(0, 6), room: false }));
    }
    function ember(s, x, y, vx, vy, life, kind) { if (embers.length < 130 * few()) embers.push(soon({ s: s, k: kind || 0, x: x, y: y, vx: vx, vy: vy, r: rand(4, 9), t: 0, life: life, w: rand(0, 6) })); }
    function charging(j, f, dt) { // the light gathers in the rig before it goes
      var s = j.show, y = rigY() - 80, a, far;
      aura.lv = f * f * 1.1; aura.ray = Math.max(0, f - 0.25);
      shake = Math.max(shake, 7 * s.p * f * f); j.rattle += 3 * s.p * f;
      for (j.pull = (j.pull || 0) + dt * 95 * s.p * few(); j.pull > 1; j.pull--) { a = rand(0, 6.283); far = rand(170, 330) * s.size; ember(s, Math.cos(a) * far, y + Math.sin(a) * far, -Math.cos(a) * far * 2.1, -Math.sin(a) * far * 2.1, 0.44, 1); }
      for (j.fume = (j.fume || 0) + dt * 44 * s.p * few(); j.fume > 1; j.fume--) { a = prng() < 0.5 ? -1 : 1; puffOut(s, a * rand(20, 50), rigY() - rand(20, 60), a * rand(20, 90), -rand(20, 80), 0.75); }
    }
    function trailing(j, was) { // smoke pours out behind the rig, one puff every few u of the way
      var s = j.show, y;
      aura.lv = 1.1; aura.beam = Math.min(1, aura.beam + 0.12); aura.ray *= 0.93;
      if (j.laid === undefined) j.laid = was;
      for (; j.laid < rig; j.laid += s.gap / few()) {
        if (rig - j.laid > 900) continue;
        y = j.laid - rand(50, 95);
        puffOut(s, rand(-34, 34), y, rand(-40, 40), -rand(20, 90), rand(0.85, 1.15));
        if (prng() < 0.4 * s.p) ember(s, rand(-40, 40), y, rand(-60, 60), -rand(30, 160), rand(0.7, 1.6));
      }
    }
    function landing(j) {
      var s = j.show, y = rigY(), n, a, d;
      if (!s || !aura || j.shown) return;
      j.shown = true; aura.lv = 1.45; aura.t = 0; aura.ray = s.rays ? 1 : 0; smokes.forEach(soon); embers.forEach(soon);
      for (n = 0; n < s.rings; n++) rings.push({ s: s, y: y - 40, t: -0.13 * n, life: 0.75 + 0.12 * n, r: (n ? 520 : 640) * s.size });
      for (n = 0; n < s.embers * few(); n++) { a = rand(-3.1, -0.04); d = rand(120, 620) * (0.55 + 0.45 * s.p); ember(s, rand(-30, 30), y - rand(10, 90), Math.cos(a) * d, Math.sin(a) * d, rand(0.9, 2.6)); }
      for (n = 0; n < s.coins * few(); n++) ember(s, rand(-20, 20), y - rand(30, 90), rand(-430, 430), -rand(330, 900), rand(1.2, 1.9), 2);
      for (n = 0; n < s.burst * few(); n++) { d = n % 2 ? 1 : -1; puffOut(s, d * rand(10, 50), y - rand(10, 120), d * rand(40, 330), -rand(10, 150), rand(0.85, 1.25)); }
    }
    function stepShow(dt) {
      var s, w;
      if (aura) {
        s = aura.s;
        if (aura.out) { aura.lv -= dt * 1.8; if (aura.lv <= 0) { aura = null; dirty = true; } }
        else if (aura.t >= 0 && !reduced) {
          aura.t += dt; aura.wide = 1 - smooth(0.9, OVER - 0.1, aura.t); // then only the drill itself still glows
          w = lerp(0.46, 0.62, aura.wide) + 0.13 * Math.sin(aura.t * 2.7); // a slow pulse, under one beat in two seconds
          aura.lv += (w - aura.lv) * (1 - Math.exp(-dt * 2.4)); aura.beam *= Math.exp(-dt * 1.5); aura.ray += ((s.rays ? 0.34 : 0) - aura.ray) * (1 - Math.exp(-dt * 1.1));
          if (aura.t < s.after) for (aura.fume = (aura.fume || 0) + dt * 15 * few() * (1 - aura.t / s.after * 0.6); aura.fume > 1; aura.fume--) puffOut(s, rand(-44, 44), rigY() - rand(60, 170), rand(-50, 50), -rand(50, 120), rand(0.8, 1.05));
          if (s.rays && aura.t < 1.2 && prng() < dt * 9) ember(s, rand(-70, 70), rigY() - rand(0, 160), rand(-20, 20), -rand(40, 110), rand(0.9, 2));
        }
      }
      smokes = smokes.filter(function (q) {
        q.t += dt;
        var r = q.r0 + (q.r1 - q.r0) * (1 - Math.exp(-q.t * 3.6)), room = openAt(q.y), curl = Math.sin(clock * 1.5 + q.w) * 22, side;
        if (room && !q.room && room.floor) { q.vx += (q.x + rand(-20, 20) > 0 ? 1 : -1) * rand(40, 190); q.r1 *= 1.2; } // it spreads into a room
        q.room = !!room;
        q.x += (q.vx + curl) * dt; q.y += q.vy * dt; q.vx *= 1 - dt * 1.1; q.vy += (-16 - q.vy) * dt * 0.9;
        if (!room) { side = Math.max(16, SHAFT - r * 0.4); if (Math.abs(q.x) > side) { if (Math.abs(q.x) < SHAFT + 30) q.x += (clamp(q.x, -side, side) - q.x) * Math.min(1, dt * 9); else q.y = q.y + 40 * dt; } }
        else if (Math.abs(q.x) > SHAFT && q.y - r * 0.6 < room.top && room.floor) { q.y = room.top + r * 0.6; q.vy = 0; } // it gathers under the ceiling
        q.r = r;
        return q.t < q.life;
      });
      embers = embers.filter(function (q) {
        q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.k === 2) q.vy += 1050 * dt; else if (!q.k) { q.vx = q.vx * (1 - dt * 1.9) + Math.sin(clock * 4 + q.w) * 60 * dt; q.vy = q.vy * (1 - dt * 1.9) - 40 * dt; }
        return q.t < q.life;
      });
      rings = rings.filter(function (q) { q.t += dt; return q.t < q.life; });
    }
    function cloud(q, set, k, a) { var r = q.r * k * 1.28; if (a > 0.01) { g.globalAlpha = Math.min(1, a); g.drawImage(set[q.n], q.x - r, q.y - r, r * 2, r * 2); } }
    function wide(x, y, w, h, col, a) { if (a > 0.01) { g.globalAlpha = Math.min(1, a); g.drawImage(sprite(col), x - w, y - h, w * 2, h * 2); } }
    function wash(top) { // the whole scene takes the colour for a moment
      if (!aura || reduced || level > 1 || !SHOW[aura.tier]) return;
      var a = clamp(aura.lv - 0.62, 0, 0.8) * 0.75 * aura.s.p * aura.wide;
      if (a < 0.02) return;
      g.globalCompositeOperation = 'multiply'; g.globalAlpha = a; g.fillStyle = aura.s.wash; g.fillRect(-HALF - 40, top - 4, HALF * 2 + 80, H + 8);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    function showBehind() {
      var y = rigY() + kickY, s, a, k, r, w;
      if (aura) {
        s = aura.s; a = aura.lv * s.p; k = kit(aura.tier);
        w = aura.wide;
        if (w > 0) onto('light', 'lighter', function () { // every big light in one small picture
          g.globalCompositeOperation = 'lighter';
          shine(0, y - 60, 680 * s.size, s.c, 0.62 * a * w); // rooms and rock around it
          shine(0, y - 70, 300 * s.size, s.c, 0.8 * a * w);
          if (reduced) return;
          [-1, 1].forEach(function (d) { wide(d * (SHAFT + 4), y - 90, 46, 330 * s.size, s.c, 0.85 * a * w); wide(d * (SHAFT + 2), y - 70, 17, 210 * s.size, s.hot, 0.6 * a * w); }); // the shaft walls
          wide(0, y - 380 * s.size, 120, 520 * s.size, s.c, 0.8 * a * aura.beam * w);
          if (k.rays && aura.ray * w > 0.02) { r = (520 + 60 * Math.sin(clock * 1.3)) * s.size; g.save(); g.translate(0, y - 80); g.rotate(clock * 0.22); g.globalAlpha = clamp(aura.ray * 0.85 * w, 0, 1); g.drawImage(k.rays, -r, -r, r * 2, r * 2); g.restore(); }
          if (SHOW[aura.tier]) { g.globalAlpha = clamp(aura.lv * s.edge * w, 0, 0.85); g.drawImage(k.edge, -HALF - 2, cam.top - 2, HALF * 2 + 4, H + 4); } // the edges of the screen
        });
        g.globalCompositeOperation = 'lighter';
        if (w < 1) shine(0, y - 70, 190, s.c, 0.8 * a * (1 - w)); // what stays: a glow on the drill
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
      if (smokes.length) {
        var seen = [], box = [1e9, 1e9, -1e9, -1e9];
        smokes.forEach(function (q) {
          q.a = clamp((q.life - q.t) / (q.life * 0.5), 0, 1); r = q.r * (q.n ? 1.3 : 3);
          if (q.y + r < cam.top || q.y - r > cam.top + H) return;
          seen.push(q); box = [Math.min(box[0], q.x - r), Math.min(box[1], q.y - r), Math.max(box[2], q.x + r), Math.max(box[3], q.y + r)];
        });
        if (seen.length) onto('smoke', 'source-over', function () {
          seen.forEach(function (q) { cloud(q, kit(tierOf(q.s)).smoke.ink, 1, q.a * 0.8); });
          seen.forEach(function (q) {
            var set = kit(tierOf(q.s)).smoke, h = clamp(1.15 - q.t / q.life * 2.1, 0, 1);
            if (h < 1) cloud(q, set.cool, 1, q.a * 0.95);
            cloud(q, set.hot, 1, q.a * h);
          });
          g.globalCompositeOperation = 'lighter'; // the young smoke glows
          seen.forEach(function (q) { if (!q.n) shine(q.x, q.y, q.r * 3, q.s.c, 0.34 * q.s.p * q.a * clamp(1.2 - q.t / q.life * 1.5, 0, 1)); });
        }, box);
      }
      if (aura && k.halo) {
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(a * 1.1, 0, 1); g.drawImage(k.halo, -170, y - 270);
        if (a > 0.5 && w > 0) { g.globalAlpha = clamp(a - 0.5, 0, 0.9); g.drawImage(k.halo, -170 * 1.13, y - 60 - 210 * 1.13, 340 * 1.13, 380 * 1.13); }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
    }
    function tierOf(s) { return s === SHOW[6] ? 6 : 5; }
    function showFront() {
      var y = rigY() + kickY, s, a;
      if (embers.length) embers.forEach(function (q) {
        var f = q.t / q.life, r, w;
        if (q.k === 2) { r = 9; w = Math.cos(q.w + q.t * 11); g.save(); g.translate(q.x, q.y); g.scale(Math.abs(w) < 0.2 ? 0.2 : w, 1); g.globalAlpha = clamp((1 - f) * 5, 0, 1); g.drawImage(kit(6).coin, -r * 1.4, -r * 1.4, r * 2.8, r * 2.8); g.restore(); return; }
        g.globalCompositeOperation = 'lighter';
        a = q.k ? f : Math.min(1, (1 - f) * 2);
        r = q.r * 2.1; g.globalAlpha = a; g.drawImage(kit(tierOf(q.s)).ember, q.x - r, q.y - r, r * 2, r * 2); g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
      });
      if (!aura && !rings.length) return;
      g.globalCompositeOperation = 'lighter';
      if (aura) { // the hot tip, below the driver
        s = aura.s; a = aura.lv * s.p;
        shine(0, y - 14, 120 * s.size, s.c, 0.8 * a); shine(0, y - 8, 52 * s.size, s.hot, 0.95 * a);
      }
      rings.forEach(function (q) {
        if (q.t < 0) return;
        var f = q.t / q.life, r = q.r * (1 - Math.pow(1 - f, 2.6)) + 20, b = (1 - f) * (1 - f);
        var p = oval(0, q.y, r, r * 0.62);
        stroke(p, q.s.c, 46 * (1 - f) + 6, 0.5 * b); stroke(p, q.s.c, 18 * (1 - f) + 3, 0.8 * b); stroke(p, q.s.hot, 6 * (1 - f) + 1, b);
      });
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }

    /* ---------- particles ---------- */
    function spit(o) { if (bits.length < (vw < 600 ? 110 : 170)) bits.push(o); }
    function chunk(x, y, vx, vy, r, col) { spit({ k: 1, x: x, y: y, vx: vx, vy: vy, r: r, c: col, t: 0, life: rand(0.5, 1.1), a: rand(0, 6), va: rand(-9, 9), g: 900 }); }
    function dust(x, y, vx, vy, r, col, life) { spit({ k: 0, x: x, y: y, vx: vx, vy: vy, r: r, c: col, t: 0, life: life || rand(0.5, 0.9), g: -30 }); }
    function spark(x, y, vx, vy, col) { spit({ k: 2, x: x, y: y, vx: vx, vy: vy, r: rand(1.5, 3), c: col, t: 0, life: rand(0.25, 0.6), g: 500 }); }
    function smoke(dark) {
      var y = rigY() - 176;
      dust(-22, y, rand(-10, 8), rand(-46, -28), dark ? rand(9, 15) : rand(5, 8), dark ? '#3a4a48' : '#cfe8d0', rand(0.9, 1.5));
    }
    function drawBits(front) {
      var groups = {};
      bits.forEach(function (p) {
        if ((p.k > 0) !== front) return;
        var f = p.t / p.life;
        if (p.k === 0) { (groups[p.c] = groups[p.c] || []).push([p.x, p.y, p.r * (0.6 + f * 1.1) * Math.min(1, (1 - f) * 2.4)]); return; }
        if (p.k === 2) { stroke(trace([[p.x, p.y], [p.x - p.vx * 0.035, p.y - p.vy * 0.035]], false, 0), p.c, p.r * (1 - f * 0.6)); return; }
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); var r = p.r * Math.min(1, (1 - f) * 4);
        paint(trace([[-r, -r * 0.3], [-r * 0.1, -r * 0.9], [r, -r * 0.2], [r * 0.5, r * 0.8], [-r * 0.6, r * 0.7]], true, 0), p.c, 2.6); g.restore();
      });
      Object.keys(groups).forEach(function (c) { puffs(groups[c], c, 0.92); });
    }
    function burst(n, power, tier) {
      if (!reduced && SHOW[tier]) power *= 0.8; // its own smoke does the rest
      var i, own = SHOW[tier], c = own ? { s: ROCK[layerOf(rigY())].s, l: own.mid } : ROCK[layerOf(rigY())], a, y = rigY() - 8, d;
      for (i = 0; i < n; i++) {
        a = rand(-2.9, -0.25); chunk(rand(-30, 30), y - rand(0, 30), Math.cos(a) * rand(80, 260) * power, Math.sin(a) * rand(160, 460) * power, rand(4, 11), i % 3 ? c.s : c.l);
        if (i % 2) { a = rand(-3.1, -0.05); dust(rand(-46, 46), y - rand(0, 20), Math.cos(a) * rand(60, 190), Math.sin(a) * rand(20, 90), rand(9, 18) * power, mix(c.l, PARCH, 0.35)); }
        if (power > 0.8) { d = i % 2 ? 1 : -1; dust(d * rand(10, 40), y - rand(-6, 26), d * rand(90, 330) * power, -rand(10, 110), rand(12, 24) * power, i % 3 ? mix(c.l, PARCH, 0.45) : mix(c.l, PARCH, 0.2), rand(0.6, 1.15)); }
        a = rand(-2.8, -0.3); spark(rand(-14, 14), y, Math.cos(a) * rand(160, 460), Math.sin(a) * rand(200, 520), SPARK[tier]);
      }
    }

    /* ---------- the dig ---------- */
    var WIND = 0.32;
    function thud(power) { // down on a floor after a drop: dust to both sides, and the legs take it
      var c = ROCK[layerOf(rigY())], f = rigY() - BITE, n, d;
      kickY = 0; kickV = 330 * power; shake = Math.max(shake, 10 * power);
      for (n = 0; n < 16; n++) {
        d = n % 2 ? 1 : -1;
        dust(d * rand(20, 60), f - rand(0, 8), d * rand(90, 280) * power, -rand(6, 60), rand(9, 18), mix(c.l, PARCH, n % 3 ? 0.4 : 0.2), rand(0.4, 0.8));
        if (n % 3 === 0) chunk(d * rand(14, 50), f, d * rand(60, 240), -rand(120, 320), rand(3, 8), layerOf(rigY()) === 1 ? SLIME : c.s);
      }
    }
    function finish(j) {
      if (!j || j.over) return;
      j.over = true; clearTimeout(j.timer);
      if (job === j) job = null;
      settle(j.to); kickY = 0; if (Math.abs(rigY() - camRig) > H * 0.5) camRig = rigY();
      if (j.tier === 6 && !gem) gem = { y: rigY(), t: 0 };
      if (!reduced) landing(j); // skipped: it still arrives in style
      dirty = true;
      try { if (j.onDepth) j.onDepth(j.to); } catch (err) { report(err); }
      j.resolve();
    }
    function report(err) { if (window.console) console.error(err); }

    function dig(fromYards, toYards, tier, onDepth) {
      finish(job);
      var j = { tier: clamp(tier | 0, 0, 6), onDepth: onDepth, el: 0, over: false, rattle: 0, moving: false, puffs: 0 };
      j.from = clamp(+fromYards || 0, 0, 7000);
      j.to = j.tier === 0 ? j.from : clamp(+toYards || 0, 0, 7000);
      j.big = clamp((j.to - j.from) / 1000, 0.1, 1);
      j.quick = reduced; j.show = reduced ? null : SHOW[j.tier]; j.wind = j.show ? j.show.wind : WIND;
      j.way = route(rest(j.from).y, rest(j.to).y); j.leg = 0; j.end = j.wind + j.way.time;
      j.dur = j.tier === 0 ? 0.7 : reduced ? 0.7 : j.end + (j.show ? j.show.tail : 0.4);
      var done = new Promise(function (ok) { j.resolve = ok; });
      j.timer = setTimeout(function () { finish(j); }, j.dur * 1000 + 500);
      gem = null; if (!reduced && Math.abs(depth - j.from) > 1) camRig = rest(j.from).y;
      settle(j.from); job = j; light(j.tier);
      if (reduced && j.tier) { snapshot(0.6); settle(j.to); camRig = rigY(); if (j.tier === 6) gem = { y: rigY(), t: 0 }; }
      return { done: done, skip: function () { finish(j); } };
    }

    function stepJob(dt) {
      var j = job, u, f, n;
      j.el += dt;
      if (j.quick) { shown(j, lerp(j.from, j.to, smooth(0, j.dur * 0.85, j.el))); if (j.el >= j.dur) finish(j); return; }
      if (j.tier === 0) { // cough: three tries, black smoke, a bolt goes missing
        f = j.el / j.dur; j.rattle = 3.4 * Math.abs(Math.sin(f * 9.4)) * (1 - f);
        spin += Math.sin(f * 19) * dt * 2.2; kickY = -Math.abs(Math.sin(f * 9.4)) * 6 * (1 - f);
        if (j.el > j.puffs * 0.2) { j.puffs++; for (n = 0; n < 4; n++) smoke(true); if (j.puffs === 2) chunk(-50, rigY() - 84, -150, -260, 5, '#a89a86'); }
        shown(j, j.from); if (j.el >= j.dur) finish(j);
        return;
      }
      if (j.el < j.wind) { // wind-up: rear back, rev
        f = j.el / j.wind; kickY = -16 * (0.6 + 0.4 * j.big) * smooth(0, 0.85, f) + 16 * Math.pow(f, 9); j.rattle = f * 2.4; heat = f * 0.5;
        spin += dt * f * 9; cog += dt * f * 8; if (j.el > j.puffs * 0.08) { j.puffs++; if (!j.show) smoke(true); }
        if (j.show) charging(j, f, dt);
        shown(j, j.from); return;
      }
      if (j.el < j.end) {
        if (!j.moving) { j.moving = true; ground = ''; kickY = kickV = 0; shake = 5 + 4 * j.big + (j.show ? 8 * j.show.p : 0); burst(8, 0.7, j.tier); }
        u = (j.el - j.wind) / j.way.time; f = j.way.at(j.el - j.wind); var was = rig;
        for (; j.leg < f.leg; j.leg++) if (j.way.legs[j.leg].fall) { rig = j.way.legs[j.leg].b; thud(0.8); }
        rig = f.y; j.fall = !!j.way.legs[f.leg].fall;
        var a = j.way.legs[0].a, b = j.way.legs[j.way.legs.length - 1].b;
        depth = Math.max(depth, lerp(j.from, j.to, b > a ? (rig - a) / (b - a) : u));
        heat = 0.5 + 0.5 * u; j.rattle = 1.6 + 2 * j.big * u; shake = Math.max(shake, 1.5 + 5.5 * j.big * u);
        spin += dt * (9 + 16 * u); cog += dt * (8 + 14 * u);
        var c = ROCK[layerOf(rigY())], y = rigY(), sp = 200 + 500 * j.big * u;
        for (n = 0; n < (j.fall ? 0 : 2); n++) {
          if (prng() < 0.75) chunk(rand(-1, 1) > 0 ? rand(20, 44) : rand(-44, -20), y - 34, rand(-70, 70), -sp * rand(0.3, 0.9) + sp * 0.3, rand(3, 9), prng() < 0.5 ? c.s : c.l);
          if (!j.show && prng() < 0.5) dust(rand(-44, 44), y - 70 - rand(0, 40), rand(-26, 26), rand(-30, 60), rand(8, 15), mix(c.l, PARCH, 0.3), 0.7);
          spark(rand(-16, 16), y - 12, rand(-260, 260), -rand(80, 420), SPARK[j.tier]);
        }
        if (j.show) trailing(j, was);
        shown(j, depth); return;
      }
      if (!j.hit) { // hard stop
        j.hit = true; bits = bits.slice(-50); j.moving = j.fall = false; settle(j.to); if (j.way.legs[j.way.legs.length - 1].fall) thud(1); kickV = 150 + 260 * j.big; shake = 9 + 13 * j.big; heat = 1; j.rattle = 0;
        burst(Math.round(12 + 22 * j.big), 0.9 + 0.5 * j.big, j.tier);
        if (j.tier === 6) { gem = { y: rigY(), t: 0 }; flare(0.5); shake = 30; for (n = 0; n < 36; n++) spark(0, rigY() + 40, rand(-620, 620), rand(-700, 260), n % 2 ? '#ffd27a' : '#ff9a30'); }
        landing(j);
      }
      shown(j, j.to); if (j.el >= j.dur) finish(j);
    }
    function shown(j, yards) { if (j.onDepth) j.onDepth(Math.round(yards)); }

    function snapshot(time) {
      if (!ctx || !pw) return;
      var c = sheet(pw, ph); c.getContext('2d').drawImage(canvas, 0, 0);
      ghost = { c: c, a: 1, k: 1 / time };
    }

    function step(dt) {
      if (job) stepJob(dt);
      if (!reduced) clock += dt;
      stepShow(dt);
      var want = anchorWant();
      if (reduced) { anchor = want; camRig = rigY(); kickY = kickV = shake = heat = flash = 0; }
      else {
        anchor += (want - anchor) * (1 - Math.exp(-dt * (job ? 6 : 3.2)));
        camRig += (rigY() - camRig) * (1 - Math.exp(-dt * 10));
        camRig = Math.max(camRig, rigY() - H * 0.3);
        if (!job || job.hit || job.moving) { var k = spring(kickY, kickV, dt); kickY = k[0]; kickV = k[1]; }
        shake *= Math.exp(-dt * 7); flash *= Math.exp(-dt * 5);
        if (!job) { heat *= Math.exp(-dt * 2.5); spin += dt * (0.04 + tension * 0.5); cog += dt * 0.25; if (prng() < dt * (2.2 + tension * 4)) smoke(false); }
      }
      if (gem) { gem.t += dt; if (gem.t > gemTime()) gem = null; }
      if (ghost) { ghost.a -= dt * ghost.k; if (ghost.a <= 0) ghost = null; }
      bits = bits.filter(function (p) {
        p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 1 - dt * 1.5; p.a += p.va * dt;
        return p.t < p.life;
      });
    }

    function isBusy() {
      return !!(job || ghost || smokes.length || rings.length || embers.length || (aura && (reduced ? aura.out : aura.wide > 0)) || bits.length > 14 || Math.abs(anchorWant() - anchor) > 0.004);
    }
    function frame(now) {
      raf = 0;
      if (!running) return;
      raf = window.requestAnimationFrame(frame);
      var gap = (now - last) / 1000, busy = isBusy();
      odd = !odd;
      if (!busy && odd && gap < 0.03) return; // calm moments need only half the frames
      last = now;
      try {
        if (reduced && !busy && !gem && !dirty) return;
        if (aura && !reduced && aura.wide > 0) pace(gap); else times = [];
        step(Math.min(gap, job ? 0.1 : 0.05));
        draw();
        if (!busy) { // draw the ground ahead while nothing moves
          var i = Math.floor(camTop() / TILE), n;
          for (n = 0; n < 7; n++) if (!tiles[i + n]) { tile(i + n); break; }
          if (n === 7 && !reduced && kit(6, true)) kit(5, true); // then the pictures of the show, one at a time
        }
      } catch (err) { report(err); finish(job); }
    }
    function kick() { if (running && !raf && !document.hidden) { last = performance.now(); raf = window.requestAnimationFrame(frame); } }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (raf) window.cancelAnimationFrame(raf); raf = 0; } else kick();
    });

    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { dirty = true; });
    resize();
    return {
      resize: resize,
      setView: function (v) {
        if (v === view) return;
        var far = v === 'home' && depth > 0;
        view = v; dirty = true;
        if (far) { finish(job); snapshot(0.7); settle(0); camRig = 0; gem = null; bits = []; noShow(); anchor = anchorWant(); }
        else if (reduced) snapshot(0.3);
      },
      setDepth: function (yards) {
        finish(job);
        if (Math.abs(yards - depth) > 1) noShow(); else if (aura) aura.out = true; // the next question: the glow dies down, the smoke drifts on
        settle(clamp(+yards || 0, 0, 7000)); camRig = rigY(); kickY = kickV = shake = 0; gem = null; bits = []; dirty = true;
      },
      dig: dig,
      pose: function () { return { y: rig, feet: rig - BITE, on: ground, yards: depth }; },
      load: function () { return { smokes: smokes.length, embers: embers.length, rings: rings.length, bits: bits.length, busy: isBusy(), level: level }; },
      setTension: function (v) { tension = clamp(+v || 0, 0, 1); dirty = true; },
      setAnchor: function (f) { anchorSet = f === null || f === undefined ? null : clamp(+f, 0.1, 1); dirty = true; },
      setReduced: function (b) { reduced = !!b; finish(job); noShow(); ghost = null; bits = []; shake = flash = kickY = kickV = 0; dirty = true; },
      start: function () { if (!running) { running = true; anchor = anchorWant(); dirty = true; kick(); } },
      stop: function () { running = false; if (raf) window.cancelAnimationFrame(raf); raf = 0; }
    };
  }

  window.WT.scene = { create: create, rest: rest, route: route, open: OPEN, bite: BITE, scale: S, spring: spring };
})();
