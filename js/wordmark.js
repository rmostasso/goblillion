/* Our own wordmark: a bolted goblin sign with two long ears. Painted letters, one of them ends in a
   drill, the dots are light bulbs and the last o is a bomb. Drawn letter by letter, so it needs no font. */
(function () {
  'use strict';
  window.WT = window.WT || {};
  var NS = 'http://www.w3.org/2000/svg';
  var INK = '#071a1b', GREEN = '#a8ee4c', GOLD = '#ffc24a';

  // Each letter: width, then its pen strokes. Baseline y = 102, small letters start at y = 52.
  var PEN = {
    G: [61, 'M55 34C46 19 31 17 21 23C5 33 0 56 4 76C9 99 29 107 45 99C56 93 60 82 59 67L37 67'],
    b: [43, 'M7 18C9 50 6 80 7 101M8 76C12 52 39 49 40 76C41 100 20 108 8 95'],
    l: [14, 'M7 18C9 50 6 80 8 102'],
    L: [14, 'M7 18C9 50 6 84 8 116'],
    i: [13, 'M6 55C8 70 5 88 8 102'],
    o: [41, 'M21 53C7 53 3 66 3 78C3 94 10 103 21 103C34 103 39 91 39 77C39 63 33 53 21 53'],
    n: [40, 'M5 54C8 70 6 88 7 102M7 74C14 54 35 46 36 71C36 84 35 93 39 102']
  };
  var TEXT = ['G', 'o', 'b', 'l', 'i', 'L', 'l', 'i', 'o', 'n'];
  var LIFT = [0, 1, -2, 1, -1, 0, 2, -1, 1, -1]; // an unsteady baseline
  var GAP = 12.5, LEFT = 66;

  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }

  function create() {
    var x = LEFT, spots = TEXT.map(function (c, i) { var at = { c: c, x: x, y: LIFT[i] + 4, warm: i > 4 }; x += PEN[c][0] + GAP; return at; });
    var W = Math.round(x - GAP + LEFT);
    var svg = el('svg', { viewBox: '0 0 ' + W + ' 160', role: 'img', 'aria-label': window.WT.config.name, focusable: 'false' });
    var defs = el('defs', {}, svg);
    [['wm-plate', '#2f7d6b', '#0f3b38'], ['wm-rim', '#b4ecc8', '#2a7362'], ['wm-ear', '#a4de52', '#3f8a2c']].forEach(function (d) {
      var q = el('linearGradient', { id: d[0], x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el('stop', { offset: 0, 'stop-color': d[1] }, q); el('stop', { offset: 1, 'stop-color': d[2] }, q);
    });
    // Ears, then the sign itself, a little crooked
    [1, -1].forEach(function (d) {
      var ear = el('g', { transform: d < 0 ? 'translate(' + W + ' 0) scale(-1 1)' : 'translate(0 3)', stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' }, svg);
      el('path', { d: 'M54 24C34 26 14 34 3 48C12 52 15 57 14 64C22 62 27 66 28 74C38 72 46 80 54 88Z', fill: 'url(#wm-ear)' }, ear);
      el('path', { d: 'M52 40C38 42 28 46 20 52C30 54 40 62 52 72Z', fill: '#2c6a2a', stroke: 'none' }, ear);
    });
    var R = W - 34, plate = 'M44 9L' + (W * 0.45) + ' 5L' + (R - 10) + ' 10L' + R + ' 20L' + (R - 3) + ' 116L' + (R - 13) + ' 127L' + (W * 0.55) + ' 124L46 129L35 118L33 20Z';
    el('path', { d: plate, fill: INK, stroke: INK, 'stroke-width': 7, 'stroke-linejoin': 'round', transform: 'translate(0 6)' }, svg);
    el('path', { d: plate, fill: 'url(#wm-rim)', stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' }, svg);
    el('path', { d: 'M52 18L' + (R - 16) + ' 18L' + (R - 11) + ' 24L' + (R - 12) + ' 111L' + (R - 19) + ' 117L52 119L44 112L43 25Z', fill: 'url(#wm-plate)', stroke: INK, 'stroke-width': 2.5 }, svg);
    for (var k = 0; k < 9; k++) {
      el('circle', { cx: 56 + k * (W - 112) / 8, cy: 13, r: 2.6, fill: '#eafbe0', stroke: INK, 'stroke-width': 1.4 }, svg);
      el('circle', { cx: 56 + k * (W - 112) / 8, cy: 122, r: 2.6, fill: '#eafbe0', stroke: INK, 'stroke-width': 1.4 }, svg);
    }

    var all = el('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    function pass(color, width, dy) {
      spots.forEach(function (s) {
        el('path', { d: PEN[s.c][1], transform: 'translate(' + s.x + ' ' + (s.y + (dy || 0)) + ')', stroke: color || (s.warm ? GOLD : GREEN), 'stroke-width': width }, all);
      });
    }
    function drill(s, dy, shadow) {
      var g = el('g', { transform: 'translate(' + (s.x + 8) + ' ' + (114 + dy) + ')', stroke: INK, 'stroke-width': shadow ? 9 : 5 }, all);
      el('path', { d: 'M-15 0L15 0C12 14 6 26 0 36C-6 26 -12 14 -15 0Z', fill: shadow ? INK : '#c4d6cc' }, g);
      if (!shadow) el('path', { d: 'M-12 9C-4 14 6 14 13 7M-7 21C-2 25 4 24 8 18', 'stroke-width': 4 }, g);
    }
    var bit = spots.filter(function (s) { return s.c === 'L'; })[0];
    pass(INK, 23, 5);
    drill(bit, 3, true);
    pass(INK, 22);
    pass(null, 12.5);
    drill(bit, 0, false);
    spots.forEach(function (s) {
      if (s.c !== 'i') return; // a bulb for the dot
      el('circle', { cx: s.x + 6.5, cy: s.y + 33, r: 15, fill: '#ffd860', 'fill-opacity': 0.28 }, all);
      el('path', { d: 'M3 40L10 40L9.5 45L3.5 45Z', transform: 'translate(' + s.x + ' ' + s.y + ')', fill: '#8fb0a8', stroke: INK, 'stroke-width': 4 }, all);
      el('circle', { cx: s.x + 6.5, cy: s.y + 33, r: 8, fill: '#fff0a8', stroke: INK, 'stroke-width': 4 }, all);
      el('circle', { cx: s.x + 4.5, cy: s.y + 31, r: 2.4, fill: '#ffffff' }, all);
    });
    var o = spots[8]; // the fuse on the bomb
    [[INK, 9], ['#e8d9a6', 3.6]].forEach(function (w) { el('path', { d: 'M27 47C29 38 35 40 39 32', transform: 'translate(' + o.x + ' ' + o.y + ')', stroke: w[0], 'stroke-width': w[1] }, all); });
    el('path', { d: 'M0 -12L3 -4L11 -6L6 1L11 8L3 6L0 13L-3 6L-11 8L-6 1L-11 -6L-3 -4Z', transform: 'translate(' + (o.x + 40) + ' ' + (o.y + 27) + ')', fill: '#ff8a2a', stroke: INK, 'stroke-width': 3 }, all);
    el('circle', { cx: o.x + 40, cy: o.y + 27.5, r: 3.4, fill: '#fff6c8' }, all);
    // brush marks: a paler stroke along the left of each upright
    spots.forEach(function (s) {
      el('path', { d: PEN[s.c][1], transform: 'translate(' + (s.x - 1.8) + ' ' + (s.y - 1.8) + ')', stroke: s.warm ? '#fff0b8' : '#e8ffc0', 'stroke-width': 3, 'stroke-dasharray': '20 13 32 17', 'stroke-opacity': 0.9 }, all);
    });
    return svg;
  }

  window.WT.wordmark = { create: create };
})();
