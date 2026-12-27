/* Game rules: tiers, depth, layers, the calendar and the share text. No screen code here. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else { root.WT = root.WT || {}; root.WT.rules = factory(root.WT.config); }
})(typeof self !== 'undefined' ? self : this, function (config) {
  'use strict';

  var SECONDS = 25, PER_DAY = 7, YARDS = 10, LAUNCH = [2026, 11, 21]; // month is 0-based
  var OWN_ENOUGH = 40;  // a wide prompt with this many answers of its own is fair without game data

  // Index = tier number. 0 is a miss (skip or out of time).
  var TIERS = [
    { key: 'miss', name: 'Nothing', points: 0, square: '\u2B1B' },
    { key: 'trash', name: 'Vendor Trash', points: 10, square: '\uD83D\uDFEB' },
    { key: 'chat', name: 'Barrens Chat', points: 20, square: '\u2B1C' },
    { key: 'quest', name: 'Quest Reward', points: 40, square: '\uD83D\uDFE9' },
    { key: 'rare', name: 'Rare Spawn', points: 60, square: '\uD83D\uDFE6' },
    { key: 'epic', name: 'Epic Drop', points: 85, square: '\uD83D\uDFEA' },
    { key: 'gem', name: config.topTier, points: 100, square: '\uD83D\uDFE7' },
    { key: 'silly', name: '/silly', points: 50, square: '\uD83D\uDFE5' } // a joke answer, outside the rarity ladder
  ];

  var LAYERS = [
    { from: 0, name: 'Rustgutter Street', title: 'Street Hustler' },
    { from: 700, name: 'The Glow Sewers', title: 'Sludge Paddler' },
    { from: 1800, name: 'The Old Mine', title: 'Fuse Lighter' },
    { from: 3000, name: 'The Boom Foundry', title: 'Soot-Faced Boss' },
    { from: 4200, name: 'The Coin Vaults', title: 'Vault Cracker' },
    { from: 5400, name: 'The Whispering Dark', title: 'Friend of the Whispers' },
    { from: 6500, name: 'The World-Soul', title: 'Hand on the World-Soul' }
  ];

  function layerAt(yards) {
    var found = 0;
    LAYERS.forEach(function (l, i) { if (yards >= l.from) found = i; });
    return found;
  }

  function total(results) {
    return results.reduce(function (sum, r) { return sum + TIERS[r.t].points; }, 0);
  }

  // Calendar days between two local dates, safe across daylight-saving changes.
  function dayNumber(date) {
    var a = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    var b = Date.UTC(LAUNCH[0], LAUNCH[1], LAUNCH[2]);
    return Math.max(1, Math.round((a - b) / 86400000) + 1);
  }

  function dateOf(day) { return new Date(LAUNCH[0], LAUNCH[1], LAUNCH[2] + day - 1); }

  function remaining(startedAt, now) {
    var gone = Math.max(0, now - startedAt);
    return Math.max(0, SECONDS * 1000 - gone);
  }

  // Small seeded random generator, so a computed day is the same for everyone.
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* Deals days of 6 game + 1 community with varied categories.
     prompts: [{id, k:'g'|'c', cat}]. Returns arrays of 7 ids; no prompt is used twice.
     When there are wide prompts among them, a day gets 1 narrow game prompt at most. */
  function deal(prompts, seed) {
    var rand = rng(seed);
    var game = shuffle(prompts.filter(function (p) { return p.k === 'g'; }), rand);
    var com = shuffle(prompts.filter(function (p) { return p.k === 'c'; }), rand);
    var wide = game.some(function (p) { return p.wide; });
    var narrow = wide ? game.filter(function (p) { return !p.wide; }) : [];
    var narrowOld = narrow.filter(function (p) { return p.e === 'c'; });
    narrow = narrow.filter(function (p) { return p.e !== 'c'; });
    if (wide) game = game.filter(function (p) { return p.wide; });
    var retail = game.filter(function (p) { return p.e === 'r'; });
    var old = game.filter(function (p) { return p.e === 'c'; });
    var rest = game.filter(function (p) { return !p.e; });
    var size = PER_DAY - 1, count = wide ? com.length : Math.min(Math.floor(game.length / size), com.length), d, days = [];
    // Prompts with an era: 3 or more modern ones and 1 old one at most on every day.
    if (retail.length || old.length) count = Math.min(count, Math.floor(retail.length / 3));
    // How many days get an old prompt, a narrow old one, or another narrow one: 1 old and 1 narrow at most each.
    var olds, narrowOlds, narrows;
    function share() {
      olds = Math.min(old.length, count);
      narrowOlds = Math.min(narrowOld.length, count - olds);
      narrows = Math.min(narrow.length, count - narrowOlds);
      return retail.length + rest.length + olds + narrowOlds + narrows;
    }
    while (share() < size * count) count--;
    function left(list, cat) { return list.filter(function (p) { return p.cat === cat; }).length; }
    // Takes the prompt whose category the day has least of, and the pile has most of.
    function take(list, day) {
      var best = 0, score = -1e9;
      list.forEach(function (p, i) {
        var s = left(list, p.cat) - 1000 * left(day, p.cat);
        if (s > score) { score = s; best = i; }
      });
      day.push(list.splice(best, 1)[0]);
    }
    for (d = 0; d < count; d++) days.push([]);
    if (retail.length) days.forEach(function (day) { take(retail, day); take(retail, day); take(retail, day); });
    shuffle(days, rand).forEach(function (day, i) {
      if (i < olds) take(old, day);
      if (i >= count - narrowOlds) take(narrowOld, day);
      if (i < narrows) take(narrow, day);
    });
    rest = rest.concat(retail);
    days.forEach(function (day) { while (day.length < size) take(rest, day); });
    days = days.map(function (day, i) {
      day = shuffle(day, rand).map(function (p) { return p.id; });
      day.splice(2 + Math.floor(rand() * 4), 0, com[i].id);
      return day;
    });
    return days;
  }

  /* The 7 prompt ids of a day. Stored days come straight from the schedule. Later days are
     dealt again from every scheduled prompt, a full round at a time. Once wide prompts are scheduled,
     only those, the community prompts and the few narrow ones marked keep come back. */
  function dayIds(bank, day) {
    var stored = bank.schedule;
    if (day <= stored.length) return stored[day - 1];
    var used = {};
    stored.forEach(function (ids) { ids.forEach(function (id) { used[id] = true; }); });
    var pool = bank.prompts.filter(function (p) { return used[p.id] && !p.old; });
    if (pool.some(function (p) { return p.wide; })) pool = pool.filter(function (p) { return p.wide || p.keep || p.k === 'c'; });
    // Fixed order, so moving prompts around in the bank never changes a computed day.
    pool.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    var past = day - stored.length - 1;
    var size = deal(pool, 1).length;
    return deal(pool, 7919 * (Math.floor(past / size) + 1) + stored.length)[past % size];
  }

  /* May this prompt be asked? tables: the opened game data, or null. A wide prompt needs every table it names,
     or enough answers of its own. */
  function playable(prompt, tables) {
    if (!prompt.wide || prompt.a.length >= OWN_ENOUGH) return true;
    return !!(tables && prompt.w && prompt.w.every(function (f) { return tables[f.from]; }));
  }

  /* The ids of a day with a stand-in for every prompt that cannot be asked: the same kind (game or community),
     the same category if there is one, not already in that day, and playable without game data. So everyone who
     needs one gets the same. The first `held` ids are answered or open already and never change. */
  function standIns(ids, prompts, tables, day, held) {
    var byId = Object.create(null), out = ids.slice();
    prompts.forEach(function (p) { byId[p.id] = p; });
    ids.forEach(function (id, i) {
      var p = byId[id], seed = day, c;
      if (i < held || p && playable(p, tables)) return;
      var kind = p ? p.k : ids.some(function (x) { return byId[x] && byId[x].k === 'c'; }) ? 'g' : 'c';
      var able = prompts.filter(function (x) { return x.k === kind && !x.old && playable(x, null) && ids.indexOf(x.id) < 0 && out.indexOf(x.id) < 0; });
      var same = able.filter(function (x) { return p && x.cat === p.cat; });
      if (same.length) able = same;
      if (!able.length) return;
      able.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
      for (c = 0; c < id.length; c++) seed = (Math.imul(seed, 31) + id.charCodeAt(c)) >>> 0;
      out[i] = able[Math.floor(rng(seed)() * able.length)].id;
    });
    return out;
  }

  /* The ids a player gets for a day. rec: what the save holds of that day, if anything. What was answered or is
     open stays, whatever the schedule or the game data say now. */
  function dayPlan(bank, day, rec, tables) {
    var done = rec ? rec.r.map(function (r) { return r.p; }) : [];
    if (done.length >= PER_DAY) return done;
    var ids = done.concat((rec && rec.i || dayIds(bank, day)).slice(done.length));
    return standIns(ids, bank.prompts, tables, day, done.length + (rec && rec.s ? 1 : 0));
  }

  // Two questions that feel the same: of one group (prompt.g, set by the bank build), or with much the same answers.
  function alike(a, b) {
    if ((a.g || []).some(function (x) { return (b.g || []).indexOf(x) >= 0; })) return true;
    if (!a.a || !b.a) return false;
    var small = a.a.length < b.a.length ? a : b, names = Object.create(null), same = 0;
    (small === a ? b : a).a.forEach(function (x) { names[x[0]] = true; });
    small.a.forEach(function (x) { if (names[x[0]]) same++; });
    return same > 0 && same >= 0.4 * small.a.length;
  }

  function pickEndless(prompts, cats, classicOnly, seen, rand) {
    var pool = prompts.filter(function (p) {
      return !p.old && (!cats.length || cats.indexOf(p.cat) >= 0) && (!classicOnly || p.cl);
    });
    var age = {};
    seen.forEach(function (id, i) { age[id] = i + 1; });
    // Never-seen prompts first, then the ones seen longest ago.
    var line = shuffle(pool, rand).sort(function (a, b) { return (age[a.id] || 0) - (age[b.id] || 0); }), out = [], spare = [];
    line.forEach(function (p) {
      if (out.length < PER_DAY) (out.some(function (q) { return alike(p, q); }) ? spare : out).push(p);
    });
    return out.concat(spare).slice(0, PER_DAY); // a small topic may have nothing else left
  }

  // label: "#12" for a daily, "Endless" otherwise.
  function shareText(label, results) {
    var yards = total(results) * YARDS;
    return config.name + ' ' + label + '\n' +
      yards.toLocaleString('en-US') + ' yards deep: ' + LAYERS[layerAt(yards)].name + '\n' +
      results.map(function (r) { return TIERS[r.t].square; }).join('');
  }

  return {
    JOKE: 7, OWN_ENOUGH: OWN_ENOUGH, SECONDS: SECONDS, PER_DAY: PER_DAY, YARDS: YARDS, TIERS: TIERS, LAYERS: LAYERS,
    layerAt: layerAt, total: total, dayNumber: dayNumber, dateOf: dateOf, remaining: remaining,
    rng: rng, shuffle: shuffle, deal: deal, dayIds: dayIds, playable: playable, standIns: standIns, dayPlan: dayPlan, alike: alike, pickEndless: pickEndless, shareText: shareText
  };
});
