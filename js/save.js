/* Saved data. Everything read back is checked field by field; anything odd is dropped. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else { root.WT = root.WT || {}; root.WT.save = factory(root.WT.config); }
})(typeof self !== 'undefined' ? self : this, function (config) {
  'use strict';

  var MAX_REJECTED = 200, MAX_WAITING = 200, MAX_SEEN = 400, MAX_TEXT = 80; // names in the game data can be this long

  function fresh() {
    return {
      v: 1, mute: false,
      stats: { streak: 0, bestStreak: 0, lastDay: 0, best: 0, games: 0, tiers: [0, 0, 0, 0, 0, 0, 0, 0] },
      days: {},      // day number -> { r: results so far, s: start time (ms) of the open prompt or 0, d: 1 if begun on its own date,
                     //   i: the day's 7 prompt ids while it is half played }
      seen: [],      // prompt ids, oldest first
      rejected: [],  // { p: prompt id, x: text, d: day or 0 for endless (older ones have none), s: 1 once submitted }
      waiting: []    // { p, x, d }: submitted while there was no server, sent on a later visit
    };
  }

  function int(v, lo, hi, or) {
    return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= lo && v <= hi ? v : or;
  }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isId(v) { return typeof v === 'string' && /^[a-z0-9-]{1,60}$/.test(v); }
  function text(v) { return typeof v === 'string' ? v.slice(0, MAX_TEXT) : ''; }

  // One result: { p: prompt id, t: tier 0-7, a: official answer name ('' for a miss) }
  function result(r) {
    if (!isObj(r) || !isId(r.p)) return null;
    var t = int(r.t, 0, 7, -1);
    if (t < 0) return null;
    var out = { p: r.p, t: t, a: text(r.a) };
    return t > 0 && !out.a ? null : out;
  }

  function clean(raw) {
    var s = fresh();
    if (!isObj(raw) || raw.v !== 1) return s;
    s.mute = raw.mute === true;
    if (isObj(raw.stats)) {
      var q = raw.stats, big = 1000000;
      s.stats.streak = int(q.streak, 0, big, 0);
      s.stats.bestStreak = Math.max(s.stats.streak, int(q.bestStreak, 0, big, 0));
      s.stats.lastDay = int(q.lastDay, 0, big, 0);
      s.stats.best = int(q.best, 0, 7000, 0);
      s.stats.games = int(q.games, 0, big, 0);
      if (Array.isArray(q.tiers)) s.stats.tiers = s.stats.tiers.map(function (z, i) { return int(q.tiers[i], 0, big * 7, 0); });
    }
    if (isObj(raw.days)) {
      Object.keys(raw.days).forEach(function (k) {
        var d = raw.days[k];
        if (!/^[1-9][0-9]{0,5}$/.test(k) || !isObj(d) || !Array.isArray(d.r) || d.r.length > 7) return;
        var r = d.r.map(result);
        if (r.indexOf(null) >= 0) return;
        s.days[k] = { r: r, s: r.length < 7 ? int(d.s, 0, 9e15, 0) : 0 };
        if (d.d === 1) s.days[k].d = 1;
        if (r.length < 7 && Array.isArray(d.i) && d.i.length === 7 && d.i.every(isId)) s.days[k].i = d.i.slice();
      });
    }
    if (Array.isArray(raw.seen)) {
      raw.seen.forEach(function (x) { if (isId(x) && s.seen.indexOf(x) < 0) s.seen.push(x); });
      s.seen = s.seen.slice(-MAX_SEEN);
    }
    if (Array.isArray(raw.rejected)) {
      s.rejected = raw.rejected.filter(function (x) { return isObj(x) && isId(x.p) && text(x.x); })
        .map(function (x) {
          var out = { p: x.p, x: text(x.x) }, d = int(x.d, 0, 999999, -1);
          if (d >= 0) out.d = d;
          if (x.s === 1) out.s = 1;
          return out;
        }).slice(-MAX_REJECTED);
    }
    if (Array.isArray(raw.waiting)) {
      s.waiting = raw.waiting.filter(function (x) { return isObj(x) && isId(x.p) && text(x.x); })
        .map(function (x) { return { p: x.p, x: text(x.x), d: int(x.d, 0, 999999, 0) }; }).slice(-MAX_WAITING);
    }
    return s;
  }

  // An unreadable save is about to be replaced: a copy stays under another key, and the first copy wins.
  function keepRaw(store, raw) {
    var key = config.saveKey + '.broken';
    try { if (raw && store.getItem(key) === null) store.setItem(key, raw); } catch (e) { /* no room, no copy */ }
  }
  function load(store) {
    var raw = null;
    try { raw = store.getItem(config.saveKey); var got = JSON.parse(raw); if (!isObj(got) || got.v !== 1) keepRaw(store, raw); return clean(got); } catch (e) { keepRaw(store, raw); return fresh(); }
  }
  function write(store, s) {
    try { store.setItem(config.saveKey, JSON.stringify(s)); return true; } catch (e) { return false; }
  }

  function addSeen(s, id) {
    s.seen = s.seen.filter(function (x) { return x !== id; }).concat(id).slice(-MAX_SEEN);
  }
  // The same answer to the same question, in whatever game.
  function same(a, b) { return a.p === b.p && a.x.toLowerCase() === b.x.toLowerCase(); }
  function inList(list, a) { return list.some(function (b) { return same(a, b); }); }

  // Keeps an answer that was not on the list, once per game day (0 for endless).
  function addRejected(s, id, typed, day) {
    var a = { p: id, x: text(String(typed).trim()) };
    if (!a.x) return;
    if (day !== undefined) a.d = day;
    if (inList(s.rejected.filter(function (r) { return r.d === undefined || r.d === a.d; }), a)) return;
    s.rejected = s.rejected.concat(a).slice(-MAX_REJECTED);
  }
  // The player does not want to submit this one.
  function dropRejected(s, a) {
    s.rejected = s.rejected.filter(function (r) { return !(same(r, a) && (r.d === undefined || r.d === a.d)); });
  }
  // '' while it can still be submitted, 'sent', or 'wait' while it waits for a server.
  function submitted(s, a) {
    return inList(s.waiting, a) ? 'wait' : inList(s.rejected.filter(function (r) { return r.s === 1; }), a) ? 'sent' : '';
  }
  function markSent(s, list) {
    s.waiting = s.waiting.filter(function (w) { return !inList(list, w); });
    s.rejected.forEach(function (r) { if (inList(list, r)) r.s = 1; });
  }
  function keepWaiting(s, list) {
    list.forEach(function (a) { if (!inList(s.waiting, a)) s.waiting.push({ p: a.p, x: a.x, d: a.d || 0 }); });
    s.waiting = s.waiting.slice(-MAX_WAITING);
  }

  /* Counts a finished game. mode: 'daily' | 'endless' | 'past'. Only a daily moves the streak.
     Call it once per finished game. */
  function finish(s, mode, day, results, yards) {
    var q = s.stats;
    q.games++;
    q.best = Math.max(q.best, yards);
    results.forEach(function (r) { q.tiers[r.t]++; });
    if (mode === 'daily' && day > q.lastDay) {
      q.streak = day === q.lastDay + 1 ? q.streak + 1 : 1;
      q.lastDay = day;
      q.bestStreak = Math.max(q.bestStreak, q.streak);
    } else if (mode === 'daily' && q.streak && day === q.lastDay - q.streak) {
      // Begun on its date, finished after the next day's game: it closes the gap before the running streak.
      do { q.streak++; day--; } while (s.days[day] && s.days[day].d === 1 && s.days[day].r.length === 7);
      q.bestStreak = Math.max(q.bestStreak, q.streak);
    }
  }

  function liveStreak(s, today) { return s.stats.lastDay >= today - 1 ? s.stats.streak : 0; }

  return { fresh: fresh, clean: clean, load: load, write: write, addSeen: addSeen, addRejected: addRejected, dropRejected: dropRejected,
    submitted: submitted, markSent: markSent, keepWaiting: keepWaiting, finish: finish, liveStreak: liveStreak };
});
