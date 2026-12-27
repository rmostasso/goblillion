/* Builds the screens. Only createElement and textContent: typed or saved text can never become markup.
   Each function gets plain data plus callbacks and returns { el, ... }. No game rules here. */
(function (root) {
  'use strict';
  var WT = root.WT = root.WT || {};
  var R = WT.rules, F = WT.flow, config = WT.config;
  var NS = 'http://www.w3.org/2000/svg';

  // h('p.msg', { type: 'x', onclick: fn }, child, 'text', ...)
  function h(sel, props) {
    var parts = sel.split('.'), el = document.createElement(parts[0]), i;
    if (parts.length > 1) el.className = parts.slice(1).join(' ');
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    });
    for (i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, kid) {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) kid.forEach(function (k) { add(el, k); });
    else el.appendChild(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  function s(tag, props) {
    var el = document.createElementNS(NS, tag), i;
    Object.keys(props || {}).forEach(function (k) { el.setAttribute(k, props[k]); });
    for (i = 2; i < arguments.length; i++) el.appendChild(arguments[i]);
    return el;
  }

  /* ---------- riveted plates ---------- */

  var CUT = { tag: 4, chip: 6, strip: 8, sign: 11, notice: 15, board: 15, parch: 17 }; // how much of each corner is sawn off
  var seed = 11;

  // A metal plate nobody measured: every corner is cut a little differently. The looks are in css/style.css.
  function frame(kind) {
    var rand = R.rng(seed += 7), size = CUT[kind];
    function cut() { return (size * (0.55 + rand() * 0.9)).toFixed(1) + 'px'; }
    function off() { return (rand() * Math.min(3, size / 4)).toFixed(1) + 'px'; }
    function far(v) { return 'calc(100% - ' + v + ')'; }
    var clip = 'polygon(' + [cut() + ' ' + off(), far(cut()) + ' ' + off(), far(off()) + ' ' + cut(), far(off()) + ' ' + far(cut()),
      far(cut()) + ' ' + far(off()), cut() + ' ' + far(off()), off() + ' ' + far(cut()), off() + ' ' + cut()].join(',') + ')';
    return h('span.fr.fr-' + kind, { 'aria-hidden': 'true' }, ['shade', 'ink', 'rim', 'face'].map(function (n) {
      var i = h('i.fr-' + n);
      i.style.clipPath = clip;
      return i;
    }));
  }

  // One drawn stone per tier: rubble for a miss, more facets the rarer it is.
  var STONES = [
    ['M7 27 11 17 20 14 30 19 33 28 22 32 11 31Z', 'M11 17 18 23 30 19M18 23 17 31'],
    ['M7 26 10 14 22 10 33 17 32 28 19 33Z', 'M10 14 19 20 33 17M19 20 19 33'],
    ['M8 25 11 12 23 8 33 16 31 29 17 33Z', 'M11 12 20 18 33 16M20 18 17 33'],
    ['M12 7 28 7 33 20 28 33 12 33 7 20Z', 'M12 7 20 15 28 7M20 15 20 33M7 20 20 15 33 20'],
    ['M20 4 33 14 30 31 20 36 10 31 7 14Z', 'M7 14 20 17 33 14M20 17 20 36M20 4 20 17'],
    ['M12 6 28 6 36 16 20 36 4 16Z', 'M4 16 36 16M12 6 14 16 20 36 26 16 28 6M14 16 20 6 26 16'],
    ['M20 2 27 10 37 13 32 23 32 33 20 38 8 33 8 23 3 13 13 10Z', 'M13 10 20 15 27 10M20 15 30 21 20 38 10 21ZM3 13 10 21M37 13 30 21M20 2 20 15'],
    ['M8 9 32 7 34 22 27 33 14 34 6 23Z', 'M13 15 16 17M27 14 24 17M12 23C17 29 24 29 29 22M14 25 27 25'] // a grinning rock
  ];
  function stone(t) {
    return s('svg', { 'class': 'stone t' + t, viewBox: '0 0 40 40', 'aria-hidden': 'true', focusable: 'false' },
      s('path', { 'class': 'st-body', d: STONES[t][0] }), s('path', { 'class': 'st-cut', d: STONES[t][1] }));
  }

  function tag(t, text) { return h('span.tag.t' + t, null, frame('tag'), h('span', null, text || R.TIERS[t].name)); }
  function button(sel, text, fn, props) {
    var label = h('span.label', null, text);
    var b = h('button.' + sel, Object.assign({ type: 'button', onclick: fn }, props), frame('sign'), label);
    b.setLabel = function (x) { label.textContent = x; };
    return b;
  }
  function link(text, fn, props) { return h('button.link', Object.assign({ type: 'button', onclick: fn }, props), text); }
  function num(n) { return n.toLocaleString('en-US'); }
  function yards(results) { return R.total(results) * R.YARDS; }
  function dateText(day) { return R.dateOf(day).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }
  function catName(c) { return c.charAt(0).toUpperCase() + c.slice(1); }
  function title(text) { return h('h1.title', { tabindex: -1 }, text); }
  function back(on) { return link('Back to the surface', on.home); }

  // Shown by the game only while Blizzard's data is in use, which the website never does.
  function creditLine() { return config.online ? null : h('p.credit', { hidden: true }, config.dataNotice); }

  function muteIcon(on) {
    return s('svg', { viewBox: '0 0 40 40', 'aria-hidden': 'true', focusable: 'false' },
      s('path', { 'class': 'mi-body', d: 'M6 16 13 15 23 7 24 33 13 25 6 25Z' }),
      s('path', { 'class': 'mi-line', d: on ? 'M28 14C31 17 31 23 28 26M32 10C37 16 37 25 32 30' : 'M28 15 37 26M37 15 28 26' }));
  }

  /* ---------- home ---------- */

  function home(d, on) {
    var mark;
    try { mark = WT.wordmark.create(); } catch (e) { mark = null; }
    var start = button('start', d.label, on.start), arrow;
    try { arrow = WT.arrow.create(); } catch (e) { arrow = null; }
    var panel = filters(d, on, function (f) { if (toggle) toggle.textContent = topicText(f); });
    var toggle = link(topicText(d.filters), function () {
      var open = panel.hasAttribute('hidden');
      if (open) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
      toggle.setAttribute('aria-expanded', open);
    }, { 'aria-expanded': 'false', 'aria-controls': 'filters', 'class': 'link quiet' });

    var q = d.stats, facts = [];
    if (d.streak > 0) facts.push([num(d.streak), d.streak === 1 ? 'day in a row' : 'days in a row']);
    if (q.games > 0) {
      facts.push([num(q.best), 'yards at best']);
      facts.push([num(q.games), q.games === 1 ? 'expedition' : 'expeditions']);
      facts.push([num(q.tiers[6]), q.tiers[6] === 1 ? 'gem found' : 'gems found']);
    }
    var next = d.status === 'done' ? h('p.soon') : null, credit = creditLine();

    var el = h('section.home', null,
      h('h1.mark', { 'aria-label': config.name }, mark || h('span.mark-text', null, config.name)),
      h('p.rule', null, 'Seven quick questions. The rarer your answer, the deeper you dig.'),
      d.note && h('p.note.board', null, frame('strip'), h('span', null, d.note)),
      h('div.launch', null, arrow, start),
      next,
      h('nav.more.board', { 'aria-label': 'Other ways to play' }, frame('strip'),
        link('Endless', on.endless), toggle, link('Past expeditions', on.past)),
      panel,
      facts.length > 0 && h('ul.facts.board', { 'aria-label': 'Your digging so far' }, frame('strip'), facts.map(function (f) {
        return h('li', null, h('b', null, f[0]), ' ', h('span', null, f[1]));
      })),
      h('footer.foot', null, link('How it works', on.about), h('span', null, config.shortNotice), link('Legal', on.legal),
        h('p', null, config.privacy), credit)
    );
    return { el: el, focus: start, next: next, credit: credit };
  }

  // The link says what is ticked, so a choice never works unseen.
  function topicText(f) {
    var all = f.cats.map(catName).concat(f.classic ? ['Classic era'] : []);
    return !all.length ? 'Choose topics' : 'Topics: ' + (all.length > 2 ? all.length + ' chosen' : all.join(', '));
  }
  function filters(d, on, chosen) {
    var boxes = d.cats.map(function (c) {
      return h('input', { type: 'checkbox', value: c, checked: d.filters.cats.indexOf(c) >= 0 });
    });
    var classic = h('input', { type: 'checkbox', checked: d.filters.classic });
    var count = h('p.count', { role: 'status' });
    function read() {
      return { cats: boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; }), classic: classic.checked };
    }
    function update() {
      var n = on.count(read());
      count.textContent = n === 0 ? 'No questions match. Try another topic.' : n < R.PER_DAY ? 'Only ' + n + (n === 1 ? ' question matches.' : ' questions match.') : num(n) + ' questions match.';
      if (n) go.removeAttribute('disabled'); else go.setAttribute('disabled', '');
      on.topics(read());
      if (chosen) chosen(read());
    }
    var go = button('small', 'Dig these', function () { on.endlessWith(read()); });
    var el = h('div.filters.board', { id: 'filters', hidden: true, onchange: update }, frame('parch'),
      h('fieldset', null, h('legend', null, 'Topics for Endless (none ticked means all)'),
        h('div.checks', null, boxes.map(function (b) { return h('label', null, b, ' ', catName(b.value)); }))),
      h('label.classic', null, classic, ' Classic era only'),
      count, go);
    el.recount = update;
    update();
    return el;
  }

  /* ---------- play ---------- */

  function play(d, on) {
    var depth = h('b', null, num(d.yards)), score = h('b', null, num(d.score));
    var left = h('span.fuse-n', { 'aria-hidden': 'true' }, R.SECONDS), rope = h('i.fuse-left'), spark = h('i.fuse-spark');
    var fuse = h('div.fuse', null, left, h('div.fuse-rope', null, rope, spark));
    var input = h('input.box', {
      type: 'text', 'aria-labelledby': 'q', 'aria-describedby': 'msg', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
      spellcheck: 'false', enterkeyhint: 'go', maxlength: 80, placeholder: 'Type your answer'
    });
    var msg = h('p.msg', { id: 'msg', role: 'alert' });
    var form = h('form', { onsubmit: function (e) { e.preventDefault(); on.submit(input.value); } },
      input, button('go', 'Dig', null, { type: 'submit' }));
    var plank = h('div.plank.board', null, frame('notice'), fuse, h('h1.q', { id: 'q' }, d.q), form,
      h('div.under', null, msg, link('Skip', on.skip, { 'class': 'link skip' })));
    var slot = h('div.slot', null, plank);
    var el = h('section.play', { onclick: on.tap },
      h('div.hud.board', null, frame('strip'),
        h('span', null, h('b', null, d.n), ' of ' + d.of),
        h('span', null, depth, ' yards'),
        h('span', null, score, ' points')),
      slot);

    return {
      el: el, input: input,
      time: function (ms) {
        var part = Math.max(0, Math.min(1, ms / (R.SECONDS * 1000)));
        left.textContent = Math.ceil(ms / 1000);
        rope.style.transform = 'scaleX(' + part + ')';
        spark.style.left = part * 100 + '%';
        fuse.classList.toggle('hot', ms <= 5000);
      },
      wrong: function (text) {
        msg.textContent = '';
        msg.textContent = text;
        plank.classList.remove('shake');
        void plank.offsetWidth; // restart the animation
        plank.classList.add('shake');
        input.focus();
        input.select();
      },
      depth: function (y) { depth.textContent = num(Math.round(y)); },
      // Swaps the plank for the reveal. r: { t, name, typed, line, last }
      reveal: function (r) {
        var t = R.TIERS[r.t], big = h('p.roll', { 'aria-hidden': 'true' });
        var next = button('next', r.last ? 'See how deep you got' : 'Next question', on.next);
        var card = h('div.reveal.board.t' + r.t, { tabindex: -1 }, frame('board'),
          h('p.said', null, r.t ? (r.typed ? '\u201c' + r.typed + '\u201d counts as' : 'You said') : r.timeout ? 'The fuse ran out' : 'Skipped'),
          h('h2.name', null, r.t ? r.name : 'No answer this time'),
          h('div.landing', null,
            h('div.verdict', null, stone(r.t), h('strong.tier', null, r.t ? t.name : 'No dig'), h('span.pts', null, r.t ? '+' + t.points : '0')),
            h('p.line', null, r.line), next),
          big);
        input.blur();
        plank.classList.add('gone');
        plank.setAttribute('inert', '');
        plank.setAttribute('aria-hidden', 'true');
        slot.appendChild(card);
        card.focus({ preventScroll: true });
        return {
          roll: function (y) { big.textContent = num(Math.round(y)) + ' yards'; },
          land: function (total) {
            score.textContent = num(total);
            card.classList.add('landed');
            next.focus({ preventScroll: true });
          }
        };
      }
    };
  }

  // Asks before leaving a game. A real dialog: the page behind it cannot be reached, but its clock runs on.
  function quit(text, on) {
    var stay = button('small main', 'Keep playing', on.stay);
    return h('dialog.ask', { 'aria-labelledby': 'ask-t', 'aria-describedby': 'ask-d' }, h('div.ask-in.board', null, frame('board'),
      h('h2.name', { id: 'ask-t' }, 'Quit to the main menu?'), h('p.line', { id: 'ask-d' }, text),
      h('div.acts', null, stay, button('small', 'Quit', on.quit))));
  }

  /* ---------- results ---------- */

  function results(d, on) {
    var y = yards(d.results), layer = R.LAYERS[R.layerAt(y)], deep = 0;
    var next = d.mode === 'daily' ? h('p.soon') : null;
    var manual = h('textarea.manual', { readonly: true, rows: 3, hidden: true, 'aria-label': 'Text to copy' });
    function copier(label, text) {
      var b = button('small', label, function () {
        copy(text, function (ok) {
          if (ok) {
            b.setLabel('Copied');
            on.say('Copied');
            setTimeout(function () { b.setLabel(label); }, 1800);
          } else {
            manual.value = text;
            manual.removeAttribute('hidden');
            manual.focus();
            manual.select();
            on.say('Copy the selected text');
          }
        });
      });
      return b;
    }
    var rows = d.results.map(function (r, i) {
      deep += R.TIERS[r.t].points * R.YARDS;
      return row(r, d.prompts[i], deep, i, d.full);
    });
    var again = d.mode === 'endless' ? button('small main', 'Dig another seven', on.again) : null;
    var share = copier('Share', R.shareText(d.label, d.results));
    if (!again) share.classList.add('main');

    var el = h('section.page.results', null,
      h('div.sheet.board', null, frame('parch'),
        h('p.kicker', null, d.kicker),
        h('h1.deep', { tabindex: -1 }, h('b', null, num(y)), ' yards deep'),
        h('p.reached', null, 'You reached ', h('b', null, layer.name), '. Around here they call you ', h('b', null, layer.title), '.'),
        h('p.sum', null, num(R.total(d.results)) + ' of ' + num(d.results.length * 100) + ' points',
          d.mode === 'daily' && d.streak > 1 ? ' \u00b7 ' + d.streak + ' days in a row' : ''),
        h('div.acts', null, again, share, back(on)),
        manual,
        next,
        h('h2.sub', null, 'What you could have said'),
        h('p.hint', null, 'Open a question to see its gems and other good answers.'),
        h('ol.log', null, rows),
        d.answers.length > 0 && (config.online ? onlyShown(d.answers) : notListed(d, on))
      ));
    return { el: el, focus: el.querySelector('h1'), next: next };
  }

  function count(n) { return n + (n === 1 ? ' answer' : ' answers'); }

  // The website cannot take answers: what was not on the list is plain text there.
  function onlyShown(answers) {
    var asked = [];
    answers.forEach(function (a) { if (asked.indexOf(a.q) < 0) asked.push(a.q); });
    return h('section.rejected', { 'aria-labelledby': 'not-listed' }, h('h2.sub', { id: 'not-listed' }, 'Not on the list'),
      h('p.hint', null, 'What you typed that did not count. It stays in this browser.'),
      asked.map(function (q) {
        return h('div.group', null, h('h3.chip-q', null, q), h('p.chip-t', null,
          answers.filter(function (a) { return a.q === q; }).map(function (a) { return '\u201c' + a.x + '\u201d'; }).join(', ')));
      }));
  }

  /* What was typed and not on the list. Every answer is a button that takes it out; the rest can be submitted.
     d.answers: [{ p, x, d, q, state: '' | 'sent' | 'wait' }] */
  function notListed(d, on) {
    var open = d.answers.filter(function (a) { return !a.state; }).map(function (a) { return { a: a, out: false }; });
    var last = null, busy = false, waits = d.file ? KEPT : WAIT;
    var hint = h('p.hint', null, d.file ? 'This copy of the game was opened as a file and cannot send answers. Start the game with Node.js installed to submit them.'
      : 'Think these are right? Tap one to leave it out, then submit the rest.');
    var chips = h('div.chips'), note = h('p.sent-note', { tabindex: -1, hidden: true });
    var undo = link('Undo', putBack), go = button('small main', '', send);

    function inIt() { return open.filter(function (i) { return !i.out; }); }
    function tell(text, now) {
      note.textContent = text;
      note.hidden = !text;
      if (text && now) on.say(text);
    }
    function chip(i) {
      i.el = h('button.chip', { type: 'button', 'aria-label': 'Remove ' + i.a.x, title: 'Leave this one out', onclick: function () { takeOut(i); } },
        frame('chip'), h('span.chip-x', { 'aria-hidden': 'true' }, '\u00d7'), h('span.chip-t', null, i.a.x));
      return h('li', null, i.el);
    }
    function draw() {
      var asked = [], list = inIt();
      list.forEach(function (i) { if (asked.indexOf(i.a.q) < 0) asked.push(i.a.q); });
      chips.replaceChildren();
      asked.forEach(function (q) {
        chips.appendChild(h('div.asked', null, h('h3.chip-q', null, q),
          h('ul', { 'aria-label': q }, list.filter(function (i) { return i.a.q === q; }).map(chip))));
      });
      hint.hidden = !list.length;
      go.hidden = !list.length || d.file; // no button that cannot keep its word
      go.setLabel('Submit ' + count(list.length));
      undo.hidden = !last;
      undo.setAttribute('aria-label', last ? 'Undo, put back ' + last.a.x : 'Undo');
    }
    function takeOut(i) {
      if (busy || i.out) return;
      var at = inIt().indexOf(i), had = document.activeElement === i.el;
      i.out = true;
      last = i;
      on.leaveOut(i.a);
      i.el.classList.add('out');
      on.say('Removed ' + i.a.x);
      setTimeout(function () {
        if (!i.out || busy) return;
        var rest = inIt();
        draw();
        tell(rest.length ? '' : 'You left them all out. Nothing to submit.');
        if (had || document.activeElement === document.body) (rest.length ? rest[Math.min(at, rest.length - 1)].el : undo).focus();
      }, d.calm ? 0 : 200);
    }
    function putBack() {
      if (busy || !last) return;
      var i = last;
      last = null;
      i.out = false;
      on.putBack(i.a);
      tell('');
      draw();
      on.say('Put back ' + i.a.x);
      i.el.focus();
    }
    function send() {
      var list = inIt();
      if (busy || !list.length) return;
      busy = true;
      last = null;
      draw();
      chips.setAttribute('inert', '');
      go.setAttribute('aria-disabled', 'true');
      go.setLabel('Sending\u2026');
      tell('');
      on.send(list.map(function (i) { return i.a; }), function (how, left) {
        busy = false;
        chips.removeAttribute('inert');
        go.removeAttribute('aria-disabled');
        open = list.filter(function (i) { return left.indexOf(i.a) >= 0; });
        draw();
        if (how === 'fail') {
          go.setLabel('Try again: submit ' + count(open.length));
          tell('That did not go through. Your answers are still here.', true);
        } else {
          tell(how === 'ok' ? SENT : waits, true);
          note.focus({ preventScroll: true });
        }
      });
    }

    var gone = d.answers.filter(function (a) { return a.state; }), wait = gone.some(function (a) { return a.state === 'wait'; });
    draw();
    if (gone.length) tell((open.length ? count(gone.length) + ' from this game: ' : '') + (wait ? waits : SENT));
    return h('section.rejected', { 'aria-labelledby': 'not-listed' }, h('h2.sub', { id: 'not-listed' }, 'Not on the list'), hint, chips, h('div.acts', null, go, undo), note);
  }
  var SENT = 'Sent. The goblins will look into it.', WAIT = 'Saved here, will be sent when the game is connected.', KEPT = 'Saved in this copy of the game, which cannot send answers.';

  // The other answers are looked up when the row is opened: a wide prompt can have thousands.
  function row(r, prompt, deep, i, full) {
    var id = 'could-' + i;
    var could = h('div.could', { id: id, hidden: true });
    function fill() {
      if (could.firstChild) return;
      if (!prompt) return could.appendChild(h('p', null, 'This question has left the mine.'));
      F.samples(full(prompt), 5).forEach(function (g) {
        could.appendChild(h('div.group', null, tag(g.t, g.t === R.JOKE ? 'Jokes we accept' : null),
          h('p', null, g.names.map(function (n, k) {
            return [k ? ', ' : '', n === r.a ? h('mark', null, n) : n];
          }), g.more ? h('span.andmore', null, ' and ' + g.more + ' more') : null)));
      });
    }
    var b = h('button.row', {
      type: 'button', 'aria-expanded': 'false', 'aria-controls': id, onclick: function () {
        var open = could.hasAttribute('hidden');
        fill();
        if (open) could.removeAttribute('hidden'); else could.setAttribute('hidden', '');
        b.setAttribute('aria-expanded', open);
      }
    },
      stone(r.t),
      h('span.mid', null, h('span.rq', null, prompt ? prompt.q : 'A retired question'), h('span.ra', null, r.a || 'No answer')),
      h('span.end', null, tag(r.t, r.t ? null : 'Miss'), h('span.rp', null, '+' + R.TIERS[r.t].points)),
      h('span.sr', null, num(deep) + ' yards after this one'));
    return h('li', null, b, could);
  }

  function copy(text, done) {
    function old() {
      var t = h('textarea.offscreen', { readonly: true }), was = document.activeElement, ok = false;
      t.value = text;
      document.body.appendChild(t);
      t.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      t.remove();
      if (was && was.focus) was.focus();
      done(ok);
    }
    try { navigator.clipboard.writeText(text).then(function () { done(true); }, old); } catch (e) { old(); }
  }

  /* ---------- past expeditions, how it works, legal ---------- */

  function past(d, on) {
    var head = title('Past expeditions');
    return {
      focus: head, el: h('section.page', null, h('div.sheet.board', null, frame('parch'), head,
        d.days.length ? h('p.hint', null, 'Dig up any day you missed. These do not count for your streak.')
          : h('p.lead', null, 'None yet: today is the very first expedition. Come back tomorrow and this page starts to fill.'),
        h('ul.days', null, d.days.map(function (x) {
          return h('li', null, h('button.day', { type: 'button', onclick: function () { on.day(x.day); } },
            h('b', null, '#' + x.day), h('span', null, dateText(x.day)),
            h('span.got', null, x.status === 'done' ? num(yards(x.r)) + ' yards' : x.status === 'half' ? x.r.length + ' of ' + R.PER_DAY + ' done' : 'Not dug yet')));
        })),
        h('div.acts', null, back(on))))
    };
  }

  function about(d, on) {
    var head = title('How it works');
    return {
      focus: head, el: h('section.page', null, h('div.sheet.board', null, frame('parch'), head,
        h('p', null, 'Every day brings seven questions, the same seven for everyone. You have ' + R.SECONDS + ' seconds for each.'),
        h('p', null, 'Type any answer that fits. A wrong one costs nothing but time, and the first right one counts. Small typos and nicknames are fine.'),
        h('p', null, 'The rarer the answer, the more points, and every point digs you ' + R.YARDS + ' yards down. At 7,000 yards the World-Soul is waiting.'),
        h('ul.tiers', null, R.TIERS.slice(1).map(function (t, i) {
          return h('li', null, stone(i + 1), tag(i + 1), h('b', null, t.points + ' points'));
        })),
        h('p', null, 'Some wrong answers are too good to refuse. A joke we like counts as /silly.'),
        h('p', null, 'How rare an answer is was decided by hand, not by counting players, so feel free to disagree loudly. ' + config.gems + ' A nearly right answer can still earn 10 points.'),
        h('p', null, 'You get one try at each day. Leaving or reloading does not stop the clock. Your streak and results stay on this device and nowhere else.'),
        h('p', null, config.missed + ' ' + config.privacy),
        h('div.acts', null, back(on))))
    };
  }

  function legal(d, on) {
    var head = title('Legal'), credit = creditLine();
    return {
      focus: head, credit: credit, el: h('section.page', null, h('div.sheet.board', null, frame('parch'), head,
        h('p', null, config.notice),
        h('p', null, config.art),
        h('p', null, config.format),
        credit,
        h('h2.sub', null, 'Privacy'),
        h('p', null, config.storage),
        h('div.acts', null, back(on))))
    };
  }

  function sorry(text, on) {
    var head = title('The drill will not start');
    return { focus: head, el: h('section.page', null, h('div.sheet.board', null, frame('parch'), head, h('p', null, text), h('div.acts', null, on.home && back(on)))) };
  }

  WT.screens = { home: home, play: play, results: results, past: past, about: about, legal: legal, sorry: sorry, muteIcon: muteIcon, quit: quit, dateText: dateText };
})(self);
