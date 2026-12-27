/* Runs the game: moves between screens, keeps the clock, saves, and talks to the scene and the sound. */
(function (root) {
  'use strict';
  var WT = root.WT, R = WT.rules, F = WT.flow, V = WT.save, UI = WT.screens, bank = WT.bank;
  var stage = document.getElementById('stage'), muteButton = document.getElementById('mute'), quitButton = document.getElementById('quit');
  var DIG_LIMIT = 4400; // a dig never holds the game longer than this
  var DATA_WAIT = 1500; // a game waits this long at most for game data that is still loading

  /* ---------- saved data ---------- */

  var store = null, kept = false, S;
  try { store = root.localStorage; } catch (e) { store = null; }
  S = V.load(store);
  function commit() { kept = V.write(store, S); }
  // Another tab may have played on: read again before anything that counts.
  function sync() { if (kept) S = V.load(store); }
  function dayRec(day) { return S.days[day] || (S.days[day] = { r: [], s: 0 }); }
  commit();

  /* ---------- scene ---------- */

  var calm = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var canvas = document.getElementById('scene'), sc = null;
  try { sc = WT.scene.create(canvas, { reduced: calm.matches }); sc.resize(); sc.start(); } catch (e) { noScene(); }
  function noScene() { sc = null; canvas.hidden = true; }
  function scene(name, arg) { if (sc) try { sc[name](arg); } catch (e) { noScene(); } }
  function onCalm() { scene('setReduced', calm.matches); }
  if (calm.addEventListener) calm.addEventListener('change', onCalm); else if (calm.addListener) calm.addListener(onCalm);

  // Runs one dig. Always calls landed() exactly once, whatever the scene does.
  function dig(from, to, tier, onDepth, landed) {
    var over = false, handle = null, limit, began = Date.now(), beat = null;
    function end() {
      if (over) return;
      over = true;
      clearTimeout(limit); clearInterval(beat);
      onDepth(to);
      landed();
    }
    function step(y) { if (!over) onDepth(y); }
    limit = setTimeout(end, DIG_LIMIT);
    if (sc) {
      try { handle = sc.dig(from, to, tier, step); handle.done.then(end, end); } catch (e) { handle = null; noScene(); }
    }
    if (!handle) {
      var len = calm.matches ? 300 : 1500;
      beat = setInterval(function () {
        var p = Math.min(1, (Date.now() - began) / len);
        step(from + (to - from) * (1 - Math.pow(1 - p, 3)));
        if (p === 1) end();
      }, 33);
    }
    return { skip: function () { if (handle) try { handle.skip(); } catch (e) { noScene(); } end(); } };
  }

  /* ---------- small helpers ---------- */

  var byId = Object.create(null), known = null;
  function today() { return R.dayNumber(new Date()); }
  function say(text, now) {
    var el = document.getElementById(now ? 'say-now' : 'say');
    el.textContent = '';
    setTimeout(function () { el.textContent = text; }, 30);
  }
  var told = []; // the goblin's last lines, newest last
  function pick(list) { return WT.lines.pick(list, told, Math.random); }

  /* ---------- game data ---------- */

  var data = null; // the loader, see js/gamedata.js
  function tables() { return data ? data.tables() : null; }
  function askable(list, t) { return list.filter(function (p) { return R.playable(p, t); }); }
  function isWide(id) { return !!byId[id] && !!byId[id].wide; }
  // The prompt with every answer the game data adds to it.
  function full(prompt, t) { return t && prompt.w ? Object.assign({}, prompt, { a: WT.pool.answers(prompt, t) }) : prompt; }
  function credit() {
    if (view && view.credit) view.credit.hidden = !tables();
    var f = document.getElementById('filters');
    if (f && f.recount) f.recount(); // more questions may be askable now
  }

  // Runs go() now, or as soon as the game data is in when this game could use it.
  var waiting = false;
  function whenReady(wide, go) {
    if (waiting) return;
    if (!wide || !data || !data.loading()) return go();
    var at = view;
    waiting = true;
    document.body.classList.add('waiting');
    say('One moment.');
    data.wait(DATA_WAIT, function () {
      waiting = false;
      document.body.classList.remove('waiting');
      if (view === at) go();
    });
  }

  var view = null; // { name, day, next }: what is on screen
  function show(name, screen, extra) {
    closeAsk();
    quitButton.hidden = name !== 'play';
    document.body.className = 'at-' + name;
    stage.replaceChildren(screen.el);
    root.scrollTo(0, 0);
    view = Object.assign({ name: name, next: screen.next, credit: screen.credit, day: today() }, extra);
    credit();
    if (screen.focus && !(extra && extra.boot)) screen.focus.focus({ preventScroll: true });
    updateNext();
  }
  function updateNext() {
    if (!view || !view.next) return;
    view.next.textContent = today() !== view.day ? 'A new expedition is open.' : 'The next expedition opens in ' + F.untilText(F.untilNext(Date.now())) + '.';
  }

  // The browser's Back button returns to the first screen.
  function away() { try { if (!root.history.state) root.history.pushState({ away: 1 }, ''); } catch (e) { /* no history, no problem */ } }
  function goHome() {
    var state = null;
    try { state = root.history.state; } catch (e) { state = null; }
    if (state) root.history.back(); else showHome();
  }

  /* ---------- screens without a clock ---------- */

  var filters = { cats: [], classic: false };
  var on = {
    home: goHome,
    about: function () { away(); show('about', UI.about({}, on)); },
    legal: function () { away(); show('legal', UI.legal({}, on)); },
    past: function () { away(); showPast(); },
    endless: function () { startEndless(filters); },
    topics: function (f) { filters = f; },
    endlessWith: function (f) { filters = f; startEndless(f); },
    again: function () { startEndless(game.filters); },
    count: function (f) { return askable(pool(f), tables()).length; },
    start: function () {
      if (today() !== view.day) return showHome(); // midnight passed: show the new day first
      startDay(today());
    },
    day: function (day) { startDay(day); },
    say: say,
    leaveOut: leaveOut, putBack: putBack, send: sendAnswers
  };
  function pool(f) {
    return bank.prompts.filter(function (p) { return !p.old && (!f.cats.length || f.cats.indexOf(p.cat) >= 0) && (!f.classic || p.cl); });
  }

  // Counts a prompt whose time ran out while nobody was looking. True if there was one.
  function settleDay(day) {
    var rec = S.days[day], ids, mode;
    if (!rec || !rec.s) return false;
    ids = R.dayPlan(bank, day, rec, null);
    mode = F.modeOf(day, rec);
    if (!F.settle(rec, ids, Date.now())) return false;
    if (rec.r.length === ids.length) delete rec.i;
    if (rec.r.length === ids.length) V.finish(S, mode, day, rec.r, R.total(rec.r) * R.YARDS);
    commit();
    return true;
  }

  var moved = ''; // why the player is back on the first screen, said once
  function playedElsewhere() { moved = 'This expedition went on in another tab, so it stopped here.'; goHome(); }
  function showHome(boot) {
    sync();
    var why = moved;
    moved = '';
    if (game) WT.sound.hush();
    game = null;
    var day = today(), late = settleDay(day), rec = S.days[day], status = F.status(rec);
    settleDay(day - 1);
    // A half-played expedition waits where it stopped, not at the surface.
    scene('setView', 'home'); scene('setDepth', status === 'half' ? R.total(rec.r) * R.YARDS : 0); scene('setTension', 0);
    show('home', UI.home({
      label: status === 'done' ? 'See today\u2019s results' : status === 'half' ? 'Carry on: question ' + (rec.r.length + 1) + ' of ' + R.PER_DAY : 'Start today\u2019s expedition',
      status: status, stats: S.stats, streak: V.liveStreak(S, day), cats: F.categories(bank.prompts), filters: filters,
      note: why || late && 'The clock ran out on your last question while you were away.' || ''
    }, on), { boot: boot === true });
  }

  function showPast() {
    sync();
    var days = [];
    for (var d = today() - 1; d >= 1; d--) days.push({ day: d, status: F.status(S.days[d]), r: S.days[d] ? S.days[d].r : [] });
    scene('setView', 'results');
    show('past', UI.past({ days: days }, on));
  }

  /* ---------- answers for the goblins ---------- */

  // What the player typed that was not on the list, in this game, with where each one stands.
  function answersOf(g) {
    var asked = {};
    g.results.forEach(function (r) { asked[r.p] = true; });
    return (g.day ? S.rejected.filter(function (x) { return asked[x.p] && (x.d === undefined || x.d === g.day); }) : g.rejected)
      .filter(function (x) { return byId[x.p]; })
      .map(function (x) { return { p: x.p, x: x.x, d: g.day, q: byId[x.p].q, state: V.submitted(S, x) }; });
  }
  function leaveOut(a) {
    sync();
    V.dropRejected(S, a);
    commit();
    if (game) game.rejected = game.rejected.filter(function (x) { return x.p !== a.p || x.x !== a.x; });
  }
  function putBack(a) {
    sync();
    V.addRejected(S, a.p, a.x, a.d);
    commit();
    if (game) game.rejected.push({ p: a.p, x: a.x });
  }

  // The website has neither js/send.js nor js/gamedata.js: nothing is sent or fetched there.
  var online = WT.config.online, mail = online ? null : WT.send.create(WT.send.browserEnv(root)), mailing = false;
  function deliver(list, done) {
    mail.all(list, function (part) { sync(); V.markSent(S, part); commit(); }, done);
  }
  // done(how, left): 'ok', 'wait' (kept here for a later visit) or 'fail', and the answers that still can be submitted.
  function sendAnswers(list, done) {
    deliver(list, function (how) {
      function left() { return list.filter(function (a) { return !V.submitted(S, a); }); }
      sync();
      if (how === 'off') {
        var before = S.waiting.slice();
        V.keepWaiting(S, left());
        commit();
        how = 'wait';
        if (!kept) { S.waiting = before; how = 'fail'; } // this browser keeps nothing: do not promise it
      }
      done(how, left());
      if (how === 'ok') sendWaiting();
    });
  }
  function sendWaiting() {
    if (mailing) return;
    // Answers to questions that have left the game stay here: they are not sent, and never marked as sent.
    var list = S.waiting.filter(function (a) { return byId[a.p]; });
    if (!list.length) return;
    mailing = true;
    deliver(list, function () { mailing = false; });
  }

  function showResults() {
    var g = game, y = R.total(g.results) * R.YARDS;
    g.phase = 'over';
    scene('setTension', 0); scene('setView', 'results'); scene('setDepth', y);
    show('results', UI.results({
      mode: g.mode, results: g.results, prompts: g.results.map(function (r) { return byId[r.p]; }), streak: V.liveStreak(S, today()),
      full: function (p) { return full(p, g.tables); },
      label: g.day ? '#' + g.day : 'Endless', kicker: g.day ? 'Expedition #' + g.day + ', ' + UI.dateText(g.day) : 'Endless expedition',
      answers: answersOf(g), calm: calm.matches, file: root.location.protocol === 'file:'
    }, on));
  }

  /* ---------- the game ---------- */

  // tables is decided once, when the game starts: null means this game is played without game data.
  // { mode, day (0 for endless), ids, tables, results, phase: 'ask'|'dig'|'reveal'|'over', phaseAt, start, prompt, idx, ui, ... }
  var game = null;
  function phase(name) { game.phase = name; game.phaseAt = Date.now(); }

  function startDay(day, mode) {
    whenReady(R.dayPlan(bank, day, S.days[day], null).concat(R.dayIds(bank, day)).some(isWide), function () { openDay(day, mode); });
  }
  function openDay(day, mode) {
    away();
    sync();
    settleDay(day);
    var rec = dayRec(day), t = tables();
    game = { mode: mode || F.modeFor(day, today(), rec), day: day, ids: R.dayPlan(bank, day, rec, t), tables: t, results: rec.r.slice(), rejected: [] };
    ask();
  }

  function startEndless(f) {
    whenReady(pool(f).some(function (p) { return p.wide; }), function () { openEndless(f); });
  }
  function openEndless(f) {
    var t = tables();
    sync();
    var day = today(), seen = S.seen;
    // Today's questions come up last while today's expedition is still open.
    if (F.status(S.days[day]) !== 'done') seen = seen.concat(R.dayPlan(bank, day, S.days[day], t));
    var picked = R.pickEndless(askable(bank.prompts, t), f.cats, f.classic, seen, Math.random);
    if (!picked.length) return say('No questions match. Try another topic.');
    away();
    game = { mode: 'endless', day: 0, ids: picked.map(function (p) { return p.id; }), tables: t, results: [], rejected: [], filters: f };
    ask();
  }

  // Everything needed to judge question n. Made ahead while the player reads the last answer: with game data it is work.
  function prepare(g, n) {
    var prompt = byId[g.ids[n]];
    if (!prompt) return null;
    if (!g.made || g.made.n !== n) {
      prompt = full(prompt, g.tables);
      g.made = { n: n, prompt: prompt, idx: WT.match.index(prompt) };
    }
    return g.made;
  }

  function ask() {
    var g = game, n = g.results.length, yards = R.total(g.results) * R.YARDS;
    if (n >= g.ids.length) return showResults();
    var made = prepare(g, n), now = Date.now();
    if (!made) return record(F.miss(g.ids[n])) && ask();
    var prompt = made.prompt;
    sync();
    if (g.day) {
      var rec = dayRec(g.day);
      if (rec.r.length !== n) return playedElsewhere();
      if (!n && g.mode === 'daily') rec.d = 1;
      rec.i = g.ids;
      rec.s = g.start = F.openAt(rec.s, now);
    } else g.start = now + F.LEAD;
    V.addSeen(S, prompt.id);
    commit();

    g.prompt = prompt;
    g.idx = made.idx;
    g.told = {};
    phase('ask');
    g.ui = UI.play({ q: prompt.q, n: n + 1, of: g.ids.length, yards: yards, score: R.total(g.results) },
      { submit: submit, skip: function () { finishPrompt(F.miss(prompt.id), ''); }, next: next, tap: tap });
    scene('setTension', 0); scene('setView', 'play'); scene('setDepth', yards);
    show('play', { el: g.ui.el });
    fit();
    g.ui.input.focus({ preventScroll: true });
    tick();
  }

  function left() { return R.remaining(game.start, Date.now()); }

  function tick() {
    if (!game || game.phase !== 'ask') return;
    var ms = left(), sec = Math.ceil(ms / 1000), g = game;
    if (ms <= 0) return finishPrompt(F.miss(g.prompt.id), '', true);
    g.ui.time(ms);
    scene('setTension', ms < 5000 ? 1 - ms / 5000 : 0);
    if (sec <= 5 && !g.told[sec]) { g.told[sec] = true; WT.sound.tick(sec); }
    if ((sec === 10 || sec === 5) && !g.told['say' + sec]) { g.told['say' + sec] = true; say(sec + ' seconds left', true); }
  }
  setInterval(tick, 100);

  var WHY = { vague: 'Which one? Be more specific.', close: 'So close! Check the spelling.', no: 'Not on the list.', empty: 'Type an answer first.' };

  function submit(text) {
    var g = game;
    if (!g || g.phase !== 'ask') return;
    var out = F.judge(text, left(), g.prompt, g.idx, known);
    if (out.type === 'timeout') return finishPrompt(F.miss(g.prompt.id), '', true);
    if (out.type === 'hit') return finishPrompt(out.result, text.trim(), false, out.line);
    if (out.why === 'no' || out.why === 'close') {
      sync();
      V.addRejected(S, g.prompt.id, text, g.day);
      commit();
      var x = text.trim();
      if (!g.rejected.some(function (r) { return r.p === g.prompt.id && r.x.toLowerCase() === x.toLowerCase(); })) g.rejected.push({ p: g.prompt.id, x: x });
    }
    WT.sound.wrong();
    g.ui.wrong(WHY[out.why]);
  }

  // Stores a result at once, before anything moves. False if this day was already played on elsewhere.
  function record(res) {
    var g = game;
    sync();
    if (g.day) {
      var rec = dayRec(g.day);
      if (rec.r.length !== g.results.length) { playedElsewhere(); return false; }
      rec.r.push(res);
      rec.s = 0;
      if (rec.r.length === g.ids.length) delete rec.i;
    }
    g.results.push(res);
    if (g.results.length === g.ids.length) V.finish(S, g.mode, g.day, g.results, R.total(g.results) * R.YARDS);
    commit();
    return true;
  }

  function finishPrompt(res, typed, timedOut, punchline) {
    var g = game, from = R.total(g.results) * R.YARDS;
    if (g.phase !== 'ask') return;
    phase('dig');
    if (!record(res)) return;
    if (asking) asking.querySelector('#ask-d').textContent = quitText(); // the clock ran out behind the box
    var points = R.total(g.results), to = points * R.YARDS, tier = R.TIERS[res.t];
    var line = punchline || pick(res.t ? WT.lines.tiers[res.t] : timedOut ? WT.lines.timeout : WT.lines.skipped);
    var card = g.ui.reveal({
      t: res.t, name: res.a, typed: typed.toLowerCase() === res.a.toLowerCase() ? '' : typed,
      line: line, timeout: timedOut, last: g.results.length === g.ids.length
    });
    g.timedOut = !!timedOut;
    scene('setTension', 0);
    function land() {
      if (game !== g) return;
      phase('reveal');
      WT.sound.digStop();
      WT.sound.sting(res.t);
      card.land(points);
      setTimeout(function () { if (game === g && g.phase === 'reveal' && g.results.length < g.ids.length) prepare(g, g.results.length); }, 200);
      say(res.t ? tier.name + '. ' + res.a + '. ' + tier.points + ' points. ' + to.toLocaleString('en-US') + ' yards deep. ' + line
        : (timedOut ? 'Out of time. ' : 'Skipped. ') + line);
    }
    if (!res.t) return land();
    WT.sound.digStart(res.t);
    g.dig = dig(from, to, Math.min(res.t, 6) === res.t ? res.t : 3, function (y) { g.ui.depth(y); card.roll(y); }, land);
  }

  // The same short pause as for Enter, so a Space typed as time runs out does not press the button.
  function next() { if (game && F.enterAction(game.phase, Date.now() - game.phaseAt, false, game.timedOut) === 'next') ask(); }
  function act(repeat) {
    var what = F.enterAction(game.phase, Date.now() - game.phaseAt, repeat, game.timedOut);
    if (what === 'skip') game.dig.skip();
    else if (what === 'next') next();
  }
  function tap() { if (game && game.phase === 'dig') act(false); }

  /* ---------- quitting ---------- */

  // Leaving works like closing the page: what is stored stays, an open question keeps its clock, nothing is counted.
  var asking = null;
  function closeAsk() { var d = asking; asking = null; if (d) { d.close(); d.remove(); } }
  function stay() {
    closeAsk();
    var next = document.querySelector('.reveal.landed .next');
    if (game && game.phase === 'ask') game.ui.input.focus({ preventScroll: true }); else if (next) next.focus({ preventScroll: true });
  }
  function quitText() {
    return game.results.length === game.ids.length ? 'Your result is already in.' : !game.day ? 'This run ends here and does not count.'
      : 'You can pick it up later.' + (game.phase === 'ask' ? ' The clock on this question keeps running.' : '');
  }
  function askQuit() {
    if (asking || !game || !view || view.name !== 'play') return;
    asking = UI.quit(quitText(), { stay: stay, quit: function () { closeAsk(); goHome(); } });
    asking.addEventListener('cancel', function (e) { e.preventDefault(); stay(); });
    document.body.appendChild(asking);
    asking.showModal();
  }
  quitButton.addEventListener('click', askQuit);

  /* ---------- keys, clock and window ---------- */

  document.addEventListener('keydown', function (e) {
    WT.sound.wake();
    if (e.key === 'Escape' && !e.isComposing && (asking || view && view.name === 'play')) {
      e.preventDefault();
      if (!e.repeat) { if (asking) stay(); else askQuit(); }
      return;
    }
    if (F.typing(e) && open() && !(e.key === ' ' && e.target.closest && e.target.closest('button'))) game.ui.input.focus({ preventScroll: true }); // the letter still lands in the box
    if (e.key !== 'Enter' || e.isComposing || asking) return;
    if (view && view.name === 'home' && document.activeElement === document.body && !e.repeat) { e.preventDefault(); return on.start(); }
    if (!game || !view || view.name !== 'play') return;
    if (game.phase === 'ask') { if (e.repeat) e.preventDefault(); return; } // the form handles a real press
    if (e.target === muteButton) return;
    e.preventDefault(); // so the focused button does not also click
    act(e.repeat);
  });
  // A click beside the box, or the second half of a double click on Start, does not take the cursor out of it.
  function open() { return !asking && !!game && game.phase === 'ask' && !!view && view.name === 'play'; }
  document.addEventListener('mousedown', function (e) {
    if (open() && e.target !== document.documentElement && !(e.target.closest && e.target.closest('button, input, a, textarea'))) e.preventDefault();
  });
  document.addEventListener('pointerdown', function () { WT.sound.wake(); });

  function drawMute() {
    muteButton.replaceChildren(UI.muteIcon(!S.mute));
    muteButton.setAttribute('aria-pressed', String(!S.mute));
    WT.sound.setMuted(S.mute);
  }
  muteButton.addEventListener('click', function () {
    sync();
    S.mute = !S.mute;
    commit();
    drawMute();
    if (game && game.phase === 'ask') game.ui.input.focus({ preventScroll: true });
  });

  // Sound on or off holds for every open tab.
  root.addEventListener('storage', function (e) {
    if (e.key !== WT.config.saveKey || !kept) return;
    var was = S.mute;
    sync();
    if (S.mute !== was) drawMute();
  });

  function wakeUp() {
    if (document.hidden) return;
    tick();
    if (view && view.name === 'home' && view.day !== today()) showHome(true);
    updateNext();
  }
  document.addEventListener('visibilitychange', wakeUp);
  root.addEventListener('pageshow', wakeUp);
  setInterval(wakeUp, 20000);

  // Keeps the play screen inside the part of the page the on-screen keyboard leaves free.
  function fit() {
    var vv = root.visualViewport, st = document.documentElement.style;
    st.setProperty('--seen', Math.round(vv ? vv.height : root.innerHeight) + 'px');
    st.setProperty('--slid', Math.round(vv ? vv.offsetTop : 0) + 'px');
  }
  if (root.visualViewport) {
    root.visualViewport.addEventListener('resize', fit);
    root.visualViewport.addEventListener('scroll', fit);
  }
  root.addEventListener('resize', function () { fit(); scene('resize'); });
  root.addEventListener('popstate', function () { showHome(); });

  /* ---------- begin ---------- */

  document.title = WT.config.name;
  drawMute();
  fit();
  if (!bank || !bank.prompts || !bank.prompts.length) {
    muteButton.hidden = true;
    return show('sorry', UI.sorry(WT.config.broken, {}));
  }
  bank.prompts.forEach(function (p) { byId[p.id] = p; });
  known = WT.match.knownSet(bank.known);

  // A question was open when the page closed: go straight back to it if there is time left.
  var begun = [today(), today() - 1].filter(function (d) { var r = S.days[d]; return r && r.s && r.r.length < R.PER_DAY && R.remaining(r.s, Date.now()) > 0; })[0];
  if (!online) {
    data = WT.gamedata.create(WT.gamedata.browserEnv(root, known, credit));
    setTimeout(data.start, 50); // after the first screen is on
    setTimeout(sendWaiting, 1000);
  }
  var mode = begun && F.modeOf(begun, S.days[begun]);
  showHome(true);
  if (begun) startDay(begun, mode);
})(self);
