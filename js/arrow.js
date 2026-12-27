/* The big sign arrow on the start screen. It stands on a coil spring and rocks, so its tip swings
   along a curve like "(". One of the bulbs round its edge has a loose wire.
   Drawn in code; only the spring's path and one transform change per frame. */
(function () {
  'use strict';
  window.WT = window.WT || {};
  var NS = 'http://www.w3.org/2000/svg', INK = '#071a1b';
  var SWING = 0.36, PERIOD = 3.4, COILS = 6.5, LOOSE = 9; // radians, seconds, turns, which bulb flickers
  // x runs along the arrow towards the tip, y towards its underside
  var SHAPE = [[-58, -23], [46, -23], [46, -55], [138, 0], [46, 55], [46, 23], [-58, 23], [-43, 0]];
  var LIE = 'matrix(-0.866 0.5 0.5 0.866 -26 -45)'; // lays it pointing down to the left, just above the spring

  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }
  function path(pts) { return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L') + 'Z'; }
  function gradient(defs, kind, id, attrs, stops) {
    var q = el(kind, Object.assign({ id: id }, attrs), defs);
    stops.forEach(function (s) { el('stop', { offset: s[0], 'stop-color': s[1], 'stop-opacity': s[2] === undefined ? 1 : s[2] }, q); });
  }

  // Where everything is at one moment of the swing (u in radians). Pure, so the curve can be checked.
  function pose(u) {
    var turn = SWING * Math.sin(u), mid = Math.cos(u) * Math.cos(u);
    var len = 84 - 11 * mid, lean = turn * 0.28; // the spring is stretched at both ends of the swing
    var x = len * Math.sin(lean) - 10 * mid, y = -len * Math.cos(lean), c = Math.cos(turn), s = Math.sin(turn);
    return { turn: turn, len: len, x: x, y: y, tip: [x - 145.5 * c - 24 * s, y - 145.5 * s + 24 * c] };
  }

  // The coil: points round a bent middle line, front halves and back halves apart.
  function coil(p) {
    var y1 = -p.len * 0.45, x2 = p.x - Math.sin(p.turn) * p.len * 0.35, y2 = p.y + Math.cos(p.turn) * p.len * 0.35;
    var out = ['', ''], was = -1, spot = '', n = 110, i, t, m, x, y, dx, dy, d, a, side, at;
    for (i = 0; i <= n; i++) {
      t = i / n; m = 1 - t;
      x = 3 * m * t * t * x2 + t * t * t * p.x; y = 3 * m * t * (m * y1 + t * y2) + t * t * t * p.y;
      dx = 6 * m * t * x2 + 3 * t * t * (p.x - x2); dy = 3 * m * m * y1 + 6 * m * t * (y2 - y1) + 3 * t * t * (p.y - y2);
      d = Math.sqrt(dx * dx + dy * dy) || 1; a = t * COILS * 2 * Math.PI;
      side = Math.sin(a) >= 0 ? 0 : 1;
      x += (-dy * 17 * Math.cos(a) - dx * 4 * Math.sin(a)) / d; y += (dx * 17 * Math.cos(a) - dy * 4 * Math.sin(a)) / d;
      at = x.toFixed(1) + ' ' + y.toFixed(1);
      out[side] += (side === was ? 'L' : spot ? 'M' + spot + 'L' : 'M') + at;
      was = side; spot = at;
    }
    return out;
  }

  function create() {
    var svg = el('svg', { 'class': 'arrow', viewBox: '-184 -204 256 240', 'aria-hidden': 'true', focusable: 'false' });
    var defs = el('defs', {}, svg);
    gradient(defs, 'linearGradient', 'ar-face', { x1: 0, y1: 0, x2: 1, y2: 0 }, [[0, '#8f1f14'], [0.55, '#d8401f'], [1, '#ff8a2a']]);
    gradient(defs, 'linearGradient', 'ar-rim', { x1: 0, y1: 1, x2: 0, y2: 0 }, [[0, '#1d5a50'], [0.5, '#4fae90'], [1, '#b8f0cc']]);
    gradient(defs, 'linearGradient', 'ar-steel', { x1: 0, y1: 0, x2: 1, y2: 0 }, [[0, '#4c6a66'], [0.35, '#d8e8dc'], [1, '#2f4a48']]);
    gradient(defs, 'radialGradient', 'ar-halo', {}, [[0, '#ffe08a', 0.95], [0.35, '#ffc040', 0.45], [1, '#ff9a20', 0]]);
    gradient(defs, 'radialGradient', 'ar-wash', {}, [[0, '#ffc850', 0.42], [1, '#ff9a20', 0]]);

    // The bracket it is bolted to on wide screens
    var arm = el('g', { 'class': 'arrow-arm' }, svg);
    el('path', { d: 'M-207 25L44 25L44 34L-207 34Z', fill: 'url(#ar-rim)', stroke: INK, 'stroke-width': 3 }, arm);
    var back = [[INK, 7], ['#4c6a66', 3]].map(function (w) { return el('path', { fill: 'none', stroke: w[0], 'stroke-width': w[1], 'stroke-linecap': 'round' }, svg); });
    var sign = el('g', {}, svg), lie = el('g', { transform: LIE, 'stroke-linejoin': 'round' }, sign);

    // Sign: thickness, rim, enamel face, painted chevrons, neon tube
    el('path', { d: path(SHAPE), fill: INK, stroke: INK, 'stroke-width': 24, transform: 'translate(3 9)' }, lie);
    el('path', { d: path(SHAPE), fill: '#16463f', stroke: '#16463f', 'stroke-width': 16, transform: 'translate(3 8)' }, lie);
    el('path', { d: path(SHAPE), fill: INK, stroke: INK, 'stroke-width': 23 }, lie);
    el('path', { d: path(SHAPE), fill: 'url(#ar-rim)', stroke: 'url(#ar-rim)', 'stroke-width': 17 }, lie);
    el('path', { d: path(SHAPE), fill: 'url(#ar-face)', stroke: INK, 'stroke-width': 2.5 }, lie);
    [-30, -8, 14].forEach(function (x) { el('path', { d: path([[x, -13], [x + 8, -13], [x + 18, 0], [x + 8, 13], [x, 13], [x + 10, 0]]), fill: '#ffd860', stroke: INK, 'stroke-width': 1.5 }, lie); });
    [['#ff9a20', 9, 0.35], ['#ffd860', 4.5, 1], ['#fffbe0', 1.8, 1]].forEach(function (w) {
      el('path', { d: path([[56, -35], [115, 0], [56, 35]]), fill: 'none', stroke: w[0], 'stroke-width': w[1], 'stroke-opacity': w[2] }, lie);
    });
    el('ellipse', { cx: 40, cy: 0, rx: 120, ry: 78, fill: 'url(#ar-wash)' }, lie);

    // Bulbs, evenly along the whole outline
    var loose = null, count = 0;
    SHAPE.forEach(function (a, i) {
      var b = SHAPE[(i + 1) % SHAPE.length], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.max(1, Math.round(Math.sqrt(dx * dx + dy * dy) / 17.5)), k, x, y, on;
      for (k = 0; k < n; k++) {
        x = a[0] + dx * k / n; y = a[1] + dy * k / n;
        el('circle', { cx: x, cy: y, r: 5.6, fill: '#3a2a12', stroke: INK, 'stroke-width': 1.5 }, lie);
        on = el('g', {}, lie);
        el('circle', { cx: x, cy: y, r: 14, fill: 'url(#ar-halo)' }, on);
        el('circle', { cx: x, cy: y, r: 4.4, fill: '#ffe9a0' }, on);
        el('circle', { cx: x + 0.8, cy: y - 1.4, r: 1.9, fill: '#ffffff' }, on);
        if (count++ === LOOSE) { loose = on; on.setAttribute('class', 'arrow-loose'); }
      }
    });
    var front = [[INK, 9], ['#8fb0a8', 5], ['#f0fff0', 1.6]].map(function (w) { return el('path', { fill: 'none', stroke: w[0], 'stroke-width': w[1], 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg); });
    // The joint: a steel cup the top coil sits in, a web plate, and a strip bolted along the sign's lower edge.
    // Drawn over the spring and moved with the sign.
    var joint = el('g', { stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }, svg);
    el('path', { d: 'M-19 -3L-24 -12L14 -34L20 -3Z', fill: '#3c5a56' }, joint);
    el('path', { d: 'M-24 -5L24 -5L20 14L-20 14Z', fill: 'url(#ar-steel)' }, joint);
    el('path', { d: 'M-27 -8L27 -8L27 -1L-27 -1Z', fill: 'url(#ar-steel)' }, joint);
    [-13, 0, 13].forEach(function (x) { el('circle', { cx: x, cy: 6.5, r: 2, fill: '#eafbe8', 'stroke-width': 1.2 }, joint); });
    var strip = el('g', { transform: LIE }, joint);
    el('path', { d: 'M-32 29.5L32 29.5L32 41L-32 41Z', fill: 'url(#ar-steel)' }, strip);
    [-24, 24].forEach(function (x) { el('circle', { cx: x, cy: 35.2, r: 3, fill: '#eafbe8', 'stroke-width': 1.5 }, strip); });
    // The foot, bolted down, with a hazard stripe
    el('path', { d: 'M-24 -5L24 -5L31 27L-31 27Z', fill: 'url(#ar-steel)', stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }, svg);
    el('path', { d: 'M-27 8L-16 8L-22 18L-29 18ZM-5 8L6 8L0 18L-11 18ZM17 8L27 8L29 15L27 18L11 18Z', fill: '#ffc24a', stroke: INK, 'stroke-width': 1.2 }, svg);
    [-18, 18].forEach(function (x) { el('circle', { cx: x, cy: 1, r: 2.4, fill: '#eafbe8', stroke: INK, 'stroke-width': 1.2 }, svg); });

    function place(u) {
      var p = pose(u), c = coil(p), at = 'translate(' + p.x.toFixed(2) + ' ' + p.y.toFixed(2) + ') rotate(' + (p.turn * 57.2958).toFixed(2) + ')';
      sign.setAttribute('transform', at); joint.setAttribute('transform', at);
      front.forEach(function (f) { f.setAttribute('d', c[0]); });
      back.forEach(function (f) { f.setAttribute('d', c[1]); });
    }

    /* Movement. The browser pauses this by itself while the tab is hidden. */
    var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    var u = 0, last = 0, next = 2.5, dips = null, raf = 0;
    function lit(v) { loose.setAttribute('opacity', v); }
    function frame(now) {
      raf = 0;
      if (!svg.isConnected) { if (calm.removeEventListener) calm.removeEventListener('change', wake); return; } // the player moved on
      if (calm.matches) { lit(1); place(0); return; }
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now; u += dt * 2 * Math.PI / PERIOD;
      place(u);
      // The loose bulb: every few seconds two or three quick dips, never faster than 3 a second.
      next -= dt;
      if (next <= 0) { dips = { n: Math.random() < 0.5 ? 2 : 3, t: 0 }; next = 4 + 5 * Math.random(); }
      if (dips) {
        dips.t += dt;
        lit(dips.t % 0.38 < 0.13 ? 0.08 : 1);
        if (dips.t > dips.n * 0.38 - 0.03) { dips = null; lit(1); }
      }
      wake();
    }
    function wake() { if (!raf) raf = window.requestAnimationFrame(frame); }
    if (calm.addEventListener) calm.addEventListener('change', wake);
    place(0);
    wake();
    return svg;
  }

  window.WT.arrow = { create: create, pose: pose };
})();
