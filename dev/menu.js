/* The DEV menu. Only the dev version has this file in its page, just before js/app.js: on this computer the server adds it
   when asked to, on the website it is a page of its own, with a save of its own.
   It plays the real game: it wraps the public functions of the other scripts and presses the game's own buttons,
   so a forced outcome goes the same way as a typed answer. The game's own files know nothing about it.
   From the first forced outcome the game is a dev game: the save is swapped for a copy in memory until the
   player is back at the surface (or opens a real day), so nothing of it reaches the browser's storage. */
(function (root) {
  'use strict';
  var WT = root.WT, R = WT.rules, UI = WT.screens, V = WT.save, F = WT.flow, S = WT.sound, doc = document;
  var NAME = 'Dev answer', TITLE = WT.config.online ? 'DEV VERSION' : 'DEV';
  var real = { load: V.load, write: V.write, judge: F.judge, total: R.total, home: UI.home, play: UI.play, results: UI.results, past: UI.past, create: WT.scene.create };
  var dev = false, on = null, scene = null, q = null; // q = the question on screen: { act, ui, n, phase: ask, dig or reveal }
  var forced = null, todo = null, asked = 0, extra = 0, sum = 0, last = null, sure = 0;
  var faked = {}; // the questions of this game, by number from 1, that a dev button answered

  /* ---------- the save, swapped for a copy ---------- */

  var copy = {}, box = {
    getItem: function (k) { return k in copy ? copy[k] : null; },
    setItem: function (k, v) { copy[k] = String(v); },
    removeItem: function (k) { delete copy[k]; }
  }, store = null;
  V.load = function (s) { store = s; return real.load(dev ? box : s); };
  V.write = function (s, data) { store = s; return real.write(dev ? box : s, data); };

  function enter() {
    if (dev) return;
    var key = WT.config.saveKey, raw = null;
    try { raw = store && store.getItem(key); } catch (e) { raw = null; }
    copy = {};
    if (raw) copy[key] = raw;
    dev = true; extra = 0;
    pace(); mark();
  }
  function leave() {
    if (!dev) return;
    dev = false; extra = 0; todo = forced = q = null; faked = {};
    pace(); mark();
  }
  root.addEventListener('popstate', leave); // runs before the game's own listener, which shows the first screen

  /* ---------- the game's own functions, wrapped ---------- */

  F.judge = function () {
    if (!forced) return real.judge.apply(F, arguments);
    var f = forced, prompt = arguments[2];
    forced = null;
    if (!f.why) faked[q.n] = true; // after a forced wrong answer the question is still open
    if (f.t) return { type: 'hit', result: { p: prompt.id, t: f.t, a: NAME }, line: f.t === R.JOKE ? 'A joke answer brings its own line. This is it.' : undefined };
    return f.why ? { type: 'wrong', why: f.why } : { type: 'timeout' };
  };
  R.total = function (results) { // a jump to a depth counts as points already won
    sum = real.total(results);
    return dev && extra ? Math.max(0, Math.min(700, sum + extra)) : sum;
  };
  function before(handlers, name) { var fn = handlers[name]; handlers[name] = function (x) { leave(); return fn(x); }; }
  UI.home = function (d, handlers) {
    if (!on) { on = handlers; before(on, 'start'); before(on, 'day'); before(on, 'past'); }
    q = null;
    return real.home(d, handlers);
  };
  UI.past = function (d, handlers) { q = null; return real.past(d, handlers); };
  UI.play = function (d, act) {
    var ui = real.play(d, act), reveal = ui.reveal, me = q = { act: act, ui: ui, n: d.n, phase: 'ask' };
    delete faked[d.n]; // left over from the game before
    asked = 0;
    ui.reveal = function (r) {
      var card = reveal(r), land = card.land;
      me.phase = 'dig';
      card.land = function (n) { me.phase = 'reveal'; land(n); };
      return card;
    };
    return ui;
  };
  UI.results = function (d, handlers) {
    q = null;
    if (!dev) return real.results(d, handlers);
    // Nothing to submit, and no answers for what a dev button answered: the game fills a list only while it is empty.
    var page = real.results(Object.assign({}, d, { label: 'DEV', kicker: 'Dev game: nothing of it is saved', answers: [] }), handlers);
    page.el.querySelectorAll('.could').forEach(function (could, i) {
      if (faked[i + 1]) could.appendChild(el('p', '', 'Hidden: the dev menu answered this one.'));
    });
    return page;
  };
  WT.scene.create = function (canvas, opts) {
    var dig;
    scene = real.create.call(WT.scene, canvas, opts);
    dig = scene.dig;
    scene.dig = function (from, to, tier, step) { last = [from, to, tier]; return dig(from, to, tier, step); };
    scene.redo = dig;
    return scene;
  };

  /* ---------- slow motion: the page's clock runs slower, only in a dev game ---------- */

  var speed = 1, want = 1, t0 = 0, v0 = 0, perf = performance.now.bind(performance), date = Date.now, raf = root.requestAnimationFrame.bind(root), wait = root.setTimeout.bind(root);
  var ahead = 0; // how far the slowed clock is behind, in ms
  function slowed(t) { return speed === 1 && !ahead ? t : v0 + (t - t0) * speed; }
  performance.now = function () { return slowed(perf()); };
  Date.now = function () { var p = perf(); return Math.round(date.call(Date) - (p - slowed(p))); };
  root.requestAnimationFrame = function (fn) { return raf(function (t) { fn(slowed(t)); }); };
  root.setTimeout = function (fn, ms) { return speed === 1 ? wait(fn, ms) : wait(fn, ms / speed); };
  function pace() {
    var p = perf();
    if (!dev) { speed = 1; ahead = t0 = v0 = 0; return; } // back to the real clock
    v0 = slowed(p); t0 = p; ahead = 1; speed = want;
  }

  /* ---------- pressing the game's buttons ---------- */

  // A real day has its own clock in the save, and that clock keeps running: ask twice.
  function realDay() {
    if (dev || !q) return false;
    var s = real.load(store);
    return Object.keys(s.days).some(function (d) { var r = s.days[d]; return r.s > 0 && r.r.length < R.PER_DAY && R.remaining(r.s, Date.now()) > 0; });
  }
  function act(job) {
    if (realDay() && Date.now() - sure > 6000) { sure = Date.now(); return note('This is a real expedition and its clock keeps running. Press again to turn it into a dev game.'); }
    note('');
    enter();
    if (Object.keys(job).length) todo = job; // an empty job only asks and enters
    push();
  }
  // Moves the game on until it can take what was asked, then does it, through the game's own handlers.
  function push() {
    if (!todo) return;
    if (!q) { // no question on screen: start an endless game
      if (on && Date.now() - asked > 4000 * speed) { asked = Date.now(); on.endless(); }
      return;
    }
    if (q.phase === 'dig') return q.act.tap();
    if (q.phase === 'reveal') { if (todo.next) todo.next = 'done'; return q.act.next(); }
    var job = todo;
    if (job.next === 'done') { todo = null; return; }
    if (job.next) { job.next = 'done'; faked[q.n] = true; return q.act.skip(); }
    todo = null;
    if (job.skip) { faked[q.n] = true; return q.act.skip(); }
    forced = job;
    q.act.submit(job.typed || NAME);
    forced = null;
  }
  root.setInterval(push, 80);

  function restart() { enter(); extra = 0; todo = null; S.digStop(); q = null; asked = Date.now(); on.endless(); }
  function replay() {
    if (!last || !scene) return note('Nothing to replay yet.');
    if (q && q.phase === 'dig') return;
    var was = last, me = q;
    S.wake(); S.digStart(was[2]);
    scene.redo(was[0], was[1], was[2], function () {}).done.then(function () { S.digStop(); if (q === me) S.sting(was[2]); });
  }
  function jump(yards) {
    if (!q) return note('Start a game first.');
    if (q.phase === 'dig') return;
    if (realDay()) { act({}); if (!dev) return; }
    enter();
    extra = yards / R.YARDS - sum;
    scene.setDepth(yards);
    q.ui.depth(yards);
  }

  /* ---------- the panel ---------- */

  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function button(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  var panel = el('aside', 'dev'), head = el('div', 'dev-head'), title = el('span', '', TITLE), body = el('div', 'dev-body'), says = el('p', 'dev-note'), fold;
  function note(text) { says.textContent = text; }
  function mark() { title.textContent = dev ? 'DEV GAME, not saved' : TITLE; panel.classList.toggle('dev-on', dev); }
  function group(name, list) {
    var box = el('div', 'dev-group');
    list.forEach(function (b) { box.appendChild(b); });
    body.appendChild(el('p', 'dev-title', name)); body.appendChild(box);
  }
  function outcome(text, cls, job) { return button(text, cls, function () { act(Object.assign({}, job)); }); }

  panel.setAttribute('aria-label', 'Developer menu');
  fold = button('\u2013', 'dev-fold', function () { var shut = panel.classList.toggle('dev-shut'); fold.textContent = shut ? '+' : '\u2013'; keep(); });
  fold.setAttribute('aria-label', 'Fold or unfold the developer menu');
  head.appendChild(title); head.appendChild(fold); panel.appendChild(head); panel.appendChild(body);
  group('Play as if I answered', [6, 5, 4, 3, 2, 1, 7].map(function (t) { return outcome(R.TIERS[t].name + ' ' + R.TIERS[t].points, 'dev-t' + t, { t: t }); })
    .concat(outcome('Nearly right 10', 'dev-t1', { t: 1, typed: 'dev anser' })));
  group('Misses', [outcome('Not on the list', '', { why: 'no' }), outcome('So close', '', { why: 'close' }), outcome('Which one?', '', { why: 'vague' }),
    outcome('Time runs out', '', { late: true }), outcome('Skip', '', { skip: true })]);
  group('Game', [outcome('Next question', '', { next: 'go' }), button('Restart', '', restart), button('Replay effect', '', replay)]);
  var slide = el('input'), far = el('output', '', '0'), row = el('label', 'dev-row', 'Depth ');
  slide.type = 'range'; slide.min = 0; slide.max = 7000; slide.step = 50; slide.value = 0;
  slide.addEventListener('input', function () { far.textContent = slide.value; });
  slide.addEventListener('change', function () { jump(+slide.value); });
  row.appendChild(slide); row.appendChild(far); body.appendChild(row);
  var pick = el('select'), row2 = el('label', 'dev-row', 'Speed ');
  [['1', 'normal'], ['0.5', 'half'], ['0.25', 'quarter'], ['0.1', 'a tenth']].forEach(function (o) { var x = el('option', '', o[1]); x.value = o[0]; pick.appendChild(x); });
  pick.addEventListener('change', function () { want = +pick.value; if (dev) pace(); else note('Slow motion starts with the first dev outcome.'); });
  row2.appendChild(pick); body.appendChild(row2); body.appendChild(says);

  // The buttons never take the typing focus away from the answer box.
  panel.addEventListener('mousedown', function (e) { if (!/^(INPUT|SELECT|OPTION)$/.test(e.target.tagName)) e.preventDefault(); });
  // Drag by the head; it always stays inside the window.
  function place(x, y) {
    panel.style.left = Math.max(0, Math.min(root.innerWidth - panel.offsetWidth, x)) + 'px';
    panel.style.top = Math.max(0, Math.min(root.innerHeight - panel.offsetHeight, y)) + 'px';
    panel.style.bottom = 'auto';
  }
  function keep() { if (panel.style.top) place(panel.offsetLeft, panel.offsetTop); }
  head.addEventListener('pointerdown', function (e) {
    if (e.target === fold) return;
    var dx = e.clientX - panel.offsetLeft, dy = e.clientY - panel.offsetTop;
    function move(m) { place(m.clientX - dx, m.clientY - dy); }
    function up() { root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up); }
    root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  });
  root.addEventListener('resize', keep);

  var label = doc.querySelector('.dev'), css = el('link'); // the website's page has a plain label and the style already
  css.rel = 'stylesheet'; css.href = 'dev/menu.css';
  if (label) label.remove(); else doc.head.appendChild(css);
  if (root.innerWidth < 1240) { panel.classList.add('dev-shut'); fold.textContent = '+'; } // no room beside the answer box
  doc.body.appendChild(panel);
  if (WT.config.online) root.addEventListener('load', function () { doc.title = WT.config.name + ' DEV'; });
})(self);
