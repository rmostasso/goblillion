/* Answer matching: decides whether what the player typed is on the list.
   Works as a plain browser script (window.WT.match) and in node (require).
   Built for lists of 20,000 answers: near misses are looked up by length and by which letters a name has. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.WT = root.WT || {}; root.WT.match = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Words that are a rank or filler, never enough on their own to name a person.
  var TITLES = Object.create(null);
  ('the a an of and lord lady king queen high prince princess archmage general grand captain commander ' +
   'warlord warchief chief overlord baron baroness count countess emperor empress sir dame saint ' +
   'mother father brother sister old elder great black red blue green dark blood fire frost iron ' +
   'shadow stone death doctor dr mr mrs professor champion guardian keeper master mistress priest ' +
   'priestess prophet admiral magister highlord mechanic boss big little young twin ' +
   'council army lost first last one two three').split(' ').forEach(function (w) { TITLES[w] = true; });

  // Words too plain to stand for a longer answer.
  var PLAIN = Object.create(null);
  ('with your from that this they them their there then than what when where which while have been were will would could ' +
   'should does dont cant isnt wont just only some more most much many very into onto over under after before about again ' +
   'other every each none nothing something anything everything someone somebody everyone thing things being doing getting ' +
   'going make makes made take takes taking give gives need needs want wants like name know also around away back down here ' +
   'even ever never always still same such good best better less world warcraft people player players').split(' ').forEach(function (w) { PLAIN[w] = true; });

  // Kinds of things. In a list with game data (see index) one of these alone never stands for some item or creature.
  var KINDS = Object.create(null);
  ('sword axe mace dagger staff wand bow gun crossbow polearm spear shield weapon blade hammer club knife rifle glaive warglaive armor armour helm helmet ' +
   'hat hood crown mask shoulder shoulders shoulderpads chest chestplate breastplate robe shirt tabard cloak cape belt girdle bracer bracers glove gloves ' +
   'gauntlets legs leggings pants boots shoes ring necklace amulet pendant trinket bag potion elixir flask food drink bread meat fish water herb flower ore ' +
   'bar stone gem jewel cloth leather hide scale feather bone skull claw fang tooth horn egg heart eye essence dust shard crystal scroll book tome recipe ' +
   'pattern plans key box totem idol relic banner token coin gold silver copper bandage bomb arrow bullet toy mount pet horse wolf bear cat tiger lion boar ' +
   'raptor spider snake serpent bird hawk eagle owl bat rat rabbit whale shark crab turtle dog hound dragon drake whelp wyrm dragonkin demon imp undead ' +
   'skeleton zombie ghoul ghost spirit elemental beast critter humanoid mechanical giant ogre troll orc human dwarf gnome goblin elf tauren murloc gnoll ' +
   'kobold naga pirate bandit guard soldier warrior mage hunter rogue shaman druid paladin warlock monk knight wizard witch cultist vendor merchant trainer ' +
   'farmer villager worker peon npc mob monster enemy boss miniboss raid dungeon quest item loot drop spell ability attack buff debuff heal shout aura ' +
   'curse poison fire frost ice nature arcane holy light magic power storm wind earth thunder lightning night sun moon star bolt ball strike slash ' +
   'achievement title faction zone city town war battle hero legend horde alliance').split(' ').forEach(function (w) { KINDS[w] = true; });
  var WORD_TYPO = 7;     // a lone word of a longer answer forgives one slip from this length on

  var MIN_TYPO = 4;     // shorter names must be typed exactly
  var START = 8;         // an unfinished answer counts from this many letters on
  var GENERIC_MIN = 3;   // a plain word counts when this many answers end in it
  var COMMON = 20;       // in a list with game data, a word in this many answers is an everyday word
  var BIG = 1000;        // from this many answers on, one slip is refused when another real name is one slip away too

  function words(text) {
    var s = String(text == null ? '' : text).toLowerCase();
    if (/[^\x00-\x7f]/.test(s)) {
      s = s.replace(/\u00e6/g, 'ae').replace(/\u0153/g, 'oe').replace(/\u00df/g, 'ss').replace(/\u00f8/g, 'o');
      if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    s = s.replace(/&/g, ' and ');
    s = s.replace(/['`\u2018\u2019\u02bc\u00b4.]/g, '');        // apostrophes and dots join: Kel'Thuzad, 3.3.5
    s = s.replace(/[^a-z0-9]+/g, ' ').trim();                   // everything else splits
    if (!s) return [];
    var list = s.split(' ');
    if (list.length > 1 && (list[0] === 'the' || list[0] === 'a' || list[0] === 'an')) list.shift();
    return list;
  }

  function singular(w) {
    if (w.length < 4) return w;
    if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (/ie$/.test(w)) return w.slice(0, -2) + 'y';
    if (/(ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
    if (/s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }

  // Two spellings of the same text: as typed, and with simple plurals removed.
  function forms(text) { return wordForms(words(text)); }
  function wordForms(w) {
    var raw = w.join('');
    var stem = w.map(singular).join('');
    return raw === stem ? [raw] : [raw, stem];
  }

  function digits(s) { return s.replace(/[^0-9]/g, ''); }

  // Edit distance where swapping two neighbours counts as one slip. Above max it just says max + 1.
  var row0 = [], row1 = [], row2 = []; // reused: this runs thousands of times per guess
  function distance(a, b, max) {
    if (a === b) return 0;
    var m = a.length, n = b.length, over = max + 1, i, j;
    if (Math.abs(m - n) > max) return over;
    var prev2 = row0, prev = row1, cur = row2, swap;
    for (j = 0; j <= Math.min(n, over); j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      // Cells further than max from the diagonal can never matter.
      var lo = Math.max(1, i - max), hi = Math.min(n, i + max), ca = a.charCodeAt(i - 1);
      cur[lo - 1] = lo === 1 ? i : over;
      var best = cur[lo - 1];
      for (j = lo; j <= hi; j++) {
        var cb = b.charCodeAt(j - 1), v = prev[j - 1] + (ca === cb ? 0 : 1);
        if (prev[j] + 1 < v) v = prev[j] + 1;
        if (cur[j - 1] + 1 < v) v = cur[j - 1] + 1;
        if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb && prev2[j - 2] + 1 < v) v = prev2[j - 2] + 1;
        cur[j] = v;
        if (v < best) best = v;
      }
      if (hi < n) cur[hi + 1] = over;
      if (best > max) return over;
      swap = prev2; prev2 = prev; prev = cur; cur = swap;
    }
    return Math.min(prev[n], over);
  }

  function allowed(len) { return len <= 4 ? 0 : len <= 7 ? 1 : len <= 13 ? 2 : 3; }
  // A question that takes parts of answers (lw) also gives long names a little more room.
  function room(len, loose) { return loose ? (len <= 4 ? 0 : len <= 6 ? 1 : len <= 10 ? 2 : 3) : allowed(len); }

  // Which letters (26 bits) and digits (6 bits) a form has. One slip adds at most one and removes at most one.
  function letters(s) {
    var m = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      m |= 1 << (c >= 97 ? c - 97 : 26 + (c - 48) % 6);
    }
    return m;
  }
  function moreThan(bits, max) { // more than max bits set?
    while (bits) { if (--max < 0) return true; bits &= bits - 1; }
    return false;
  }

  /* A shelf keeps forms by length, each with its letters, so a search only measures the few that can be near.
     data is whatever belongs to a form. */
  function put(shelf, form, data) {
    var s = shelf[form.length] || (shelf[form.length] = { forms: [], masks: [], data: [] });
    s.forms.push(form); s.masks.push(letters(form)); s.data.push(data);
  }
  // Calls visit(form, slips, data) for every form at most max slips away. Stops when visit returns true, and returns true.
  function near(shelf, typed, max, visit) {
    var mask = letters(typed);
    for (var len = Math.max(1, typed.length - max); len <= typed.length + max; len++) {
      var s = shelf[len];
      if (!s) continue;
      for (var i = 0; i < s.forms.length; i++) {
        if (moreThan(mask & ~s.masks[i], max) || moreThan(s.masks[i] & ~mask, max)) continue;
        var d = distance(typed, s.forms[i], max);
        if (d <= max && visit(s.forms[i], d, s.data[i])) return true;
      }
    }
    return false;
  }

  // Short names for a person or boss: "Jaina Proudmoore" gives "jaina" and "proudmoore".
  function shortNames(name) {
    var out = [];
    var head = String(name).split(/,| the /i)[0];
    if (head !== name) out.push(head);
    var w = head.replace(/["()]/g, ' ').split(/\s+/).filter(Boolean);
    if (w.length > 1) {
      [w[0], w[w.length - 1]].forEach(function (part) {
        var plain = words(part).join('');
        if (plain.length >= 3 && !TITLES[plain]) out.push(part);
      });
    }
    return out;
  }

  /* prompt: { a: [[name, tier, [aliases]]...], p: 1 when answers are people, n: [filler words], gen: plain words count,
     lw: a part of an answer counts, x: [wordings that never count as a part] }
     prompt.a.own (set by pool.js): the answers from this place on come from the game data. Players must name those
     properly: a lone everyday word, a first name or a surname is not enough.
     Returns a lookup used by check(). */
  function index(prompt) {
    var exact = Object.create(null);  // form -> answer index
    var short = Object.create(null);  // form -> [answer indexes]
    var own = prompt.a.own >= 0 ? prompt.a.own : prompt.a.length, pooled = own < prompt.a.length, count = Object.create(null);
    var shelf = [];                   // every form for typo search, data { i: answer index, w: its words, lone: 1 for a lone surname }
    prompt.a.forEach(function (ans, i) {
      [ans[0]].concat(ans[2] || []).forEach(function (t) {
        var w = words(t);
        if (pooled) w.forEach(function (x, k) { if (w.indexOf(x) === k) { x = singular(x); count[x] = (count[x] || 0) + 1; } });
        wordForms(w).forEach(function (f, n) {
          if (f && !(f in exact)) { exact[f] = i; put(shelf, f, { i: i, w: n === 0 && w.length > 1 ? w : null, lone: 0 }); }
        });
      });
    });
    function daily(w) { return everyday(w) || count[singular(w)] >= COMMON; }
    if (prompt.p) {
      prompt.a.slice(0, own).forEach(function (ans, i) {
        shortNames(ans[0]).forEach(function (t) {
          forms(t).forEach(function (f) {
            if (!f || f in exact) return;
            var l = short[f] || (short[f] = []);
            if (l.indexOf(i) < 0) l.push(i);
          });
        });
      });
      // From the game data only the name before "the ..." or a comma: "Garalon" for Garalon the Deep. Never when it could be two.
      var heads = Object.create(null);
      if (pooled) prompt.a.slice(own).forEach(function (ans, n) {
        var head = ans[0].split(/,| the /i)[0];
        if (head !== ans[0] && !words(head).every(daily)) forms(head).forEach(function (f) { heads[f] = f in heads && heads[f] !== own + n ? -1 : own + n; });
      });
      Object.keys(heads).forEach(function (f) { if (f.length >= 4 && !(f in exact) && !(f in short) && heads[f] >= 0) short[f] = [heads[f]]; });
      Object.keys(short).forEach(function (f) {
        if (short[f].length === 1) put(shelf, f, { i: short[f][0], w: null, lone: 1 }); // a lone surname forgives one slip at most
      });
    }
    var noise = (prompt.n || []).map(function (t) { return words(t).join(' '); });
    return { exact: exact, short: short, shelf: shelf, big: prompt.a.length >= BIG, noise: noise, tails: prompt.gen ? tails(prompt.a) : null,
      loose: !!prompt.lw, parts: prompt.lw ? parts(prompt, exact, short, shelf, own) : null, own: own, daily: pooled ? daily : null };
  }

  // Too plain to stand for one item or creature: a rank, a filler word or a kind of thing.
  function everyday(w) { var s = singular(w); return !!(TITLES[w] || PLAIN[w] || KINDS[w] || TITLES[s] || PLAIN[s] || KINDS[s] || singles(w).some(function (x) { return KINDS[x]; })) || /^[0-9]+$/.test(w); }
  // "the big sword": at most one word that says anything, and that one is a kind of thing or in many names.
  function saysNothing(w, daily) {
    var left = w.filter(function (x) { return !TITLES[x] && !PLAIN[x]; });
    return w.length > 0 && left.length < 2 && left.every(daily);
  }
  // One slip away from a kind of thing: "swrod", "potoin".
  function nearKind(w) {
    if (w.length < MIN_TYPO) return false;
    for (var k in KINDS) if (distance(w, k, 1) <= 1) return true;
    return false;
  }

  /* "argus" for Argus the Unmaker, "blessed blade" for Thunderfury. Answers are sorted by tier, so the first one that
     has the words is the most famous. Words of the question itself say nothing. */
  function parts(prompt, exact, short, shelf, own) {
    var skip = Object.create(null), never = Object.create(null), one = Object.create(null), sets = [], names = [];
    words(prompt.q).concat(words((prompt.n || []).join(' '))).forEach(function (w) { skip[w] = skip[singular(w)] = true; });
    (prompt.x || []).forEach(function (t) { forms(t).forEach(function (f) { never[f] = true; }); });
    function strong(w) { return w.length >= 4 && !TITLES[w] && !PLAIN[w] && !skip[w] && !skip[singular(w)] && !/^[0-9]+$/.test(w); }
    prompt.a.forEach(function (ans, i) {
      [ans[0]].concat(ans[2] || []).forEach(function (t) {
        var w = words(t), has = Object.create(null);
        names.push({ i: i, t: w.join(' ') });
        if (w.length < 2) return;
        w.forEach(function (x) {
          has[x] = has[singular(x)] = true;
          if (i < own && strong(x)) [x, singular(x)].forEach(function (f) {
            if (f in one || never[f]) return;
            one[f] = i;
            if (f.length >= WORD_TYPO && !(f in exact) && !(f in short)) put(shelf, f, { i: i, w: null, lone: 1 });
          });
        });
        sets.push({ i: i, n: w.length, has: has });
      });
    });
    return { one: one, sets: sets, names: names, strong: strong, never: never };
  }

  // The answer a part of a name stands for, or -1.
  function partOf(text, idx) {
    var w = words(text), p = idx.parts, one = singular(w[0] || '');
    if (!w.length || p.never[w.join('')] || !w.some(p.strong)) return -1;
    if (w.length === 1) return w[0] in p.one ? p.one[w[0]] : one in p.one ? p.one[one] : -1;
    // An answer from the game data needs two telling words, and must be the only one that has them.
    var telling = !idx.daily || w.filter(function (x) { return p.strong(x) && !idx.daily(x); }).length > 1, found = -1;
    for (var i = 0; i < p.sets.length; i++) {
      var s = p.sets[i];
      if (s.i >= idx.own && !telling) break;
      if (s.n <= w.length || !w.every(function (x) { return s.has[x] || s.has[singular(x)]; })) continue;
      if (s.i < idx.own) return s.i;
      if (found >= 0 && found !== s.i) return -1;
      found = s.i;
    }
    return found;
  }

  // "instructor ra": the unfinished start of exactly one answer, from 8 letters on.
  function startOf(text, idx) {
    var w = words(text), typed = w.join(' '), found = -1;
    if (typed.replace(/ /g, '').length < START || idx.parts.never[w.join('')] || !w.some(function (x) { return x.length >= 4 && !PLAIN[x]; })) return -1;
    for (var k = 0; k < idx.parts.names.length; k++) {
      var n = idx.parts.names[k];
      if (n.t.slice(0, typed.length) !== typed || n.i === found) continue;
      if (found >= 0) return -1;
      found = n.i;
    }
    return found >= idx.own && (w.length < 2 || w.slice(0, -1).every(idx.daily)) ? -1 : found;
  }

  // How many answers end in each word, and in each pair of words. "Sword of the Whale" is a sword, not a whale.
  function tails(answers) {
    var count = Object.create(null);
    answers.forEach(function (ans) {
      var w = words(ans[0]), of = w.indexOf('of'), n = of > 0 ? of : w.length;
      if (!n) return;
      count[w[n - 1]] = (count[w[n - 1]] || 0) + 1;
      if (n > 1) { var two = w[n - 2] + ' ' + w[n - 1]; count[two] = (count[two] || 0) + 1; }
    });
    return count;
  }

  // The singular spellings a plural may come from: "wolves" gives wolve, wolv, wolf and wolfe. Only real ones are ever looked at.
  function singles(w) {
    if (!/[^s]s$/.test(w)) return [];
    var out = [w.slice(0, -1)];
    if (/es$/.test(w)) out.push(w.slice(0, -2));
    if (/ies$/.test(w)) out.push(w.slice(0, -3) + 'y');
    if (/ves$/.test(w)) out.push(w.slice(0, -3) + 'f', w.slice(0, -3) + 'fe');
    if (/staves$/.test(w)) out.push(w.slice(0, -3) + 'ff');
    return out;
  }
  function plurals(w) {
    var out = [w + 'es'];
    if (!/s$/.test(w)) out.push(w + 's');
    if (/y$/.test(w)) out.push(w.slice(0, -1) + 'ies');
    if (/f$/.test(w)) out.push(w.replace(/ff?$/, 'ves'));
    if (/fe$/.test(w)) out.push(w.slice(0, -2) + 'ves');
    return out;
  }

  /* "wolf", "a wolf", "wolves" or "dire wolf" when three or more answers are one. Returns the word to show, or ''.
     Things that nearly always come in pairs keep their plural: gloves, boots. */
  function generic(text, idx) {
    var w = words(text), typed = w.join(' '), n = w.length;
    if (!idx.tails || n < 1 || n > 2 || !/[a-z]{3}/.test(w[n - 1]) || idx.noise.indexOf(typed) >= 0) return '';
    if (TITLES[w[n - 1]] && (n === 1 || TITLES[w[0]]) || /^(of|and|the|a|an) /.test(typed)) return '';
    function total(list) { return list.reduce(function (sum, x) { return sum + (idx.tails[x] || 0); }, 0); }
    function most(list) { return list.reduce(function (a, b) { return (idx.tails[b] || 0) > (idx.tails[a] || 0) ? b : a; }); }
    var one = most([typed].concat(singles(typed)));
    var isPlural = one === typed && singles(typed).length > 0;
    var ones = isPlural ? singles(typed) : [one], base = most(ones);
    var many = plurals(base);
    if (isPlural && many.indexOf(typed) < 0) many.push(typed);
    if (total([base].concat(many)) < GENERIC_MIN) return '';
    return total([base]) * 10 >= total(many) ? base : most(many);
  }

  // "swift spectral tiger mount" also counts as "swift spectral tiger" when "mount" is filler.
  function stripNoise(text, noise) {
    var s = words(text).join(' '), out = [];
    noise.forEach(function (n) {
      if (s.length > n.length + 1) {
        if (s.slice(-n.length - 1) === ' ' + n) out.push(s.slice(0, -n.length - 1));
        if (s.slice(0, n.length + 1) === n + ' ') out.push(s.slice(n.length + 1));
      }
    });
    return out;
  }

  /* known: every form in the whole bank, made by knownSet().
     Returns { ok:true, i, exact }, with part:true when only a part of the answer was typed, { ok:true, exact:true, generic:'wolf' } for a plain word that fits many answers,
     or { ok:false, why:'empty'|'vague'|'close'|'no' }. 'close' is a near miss, or a slip that could mean two answers. */
  function check(text, idx, known) {
    var tries = [text].concat(stripNoise(text, idx.noise));
    var fs = [], vague = false, k, f;
    tries.forEach(function (t) { forms(t).forEach(function (x) { if (x && fs.indexOf(x) < 0) fs.push(x); }); });
    if (!fs.length) return { ok: false, why: 'empty' };
    for (k = 0; k < fs.length; k++) if (fs[k] in idx.exact) return { ok: true, i: idx.exact[fs[k]], exact: true };
    for (k = 0; k < fs.length; k++) {
      f = idx.short[fs[k]];
      if (f && f.length === 1) return { ok: true, i: f[0], exact: true };
      if (f && idx.loose) return { ok: true, i: Math.min.apply(null, f), exact: true, part: true };
      if (f) vague = true;
    }
    for (k = 0; k < tries.length; k++) {
      f = generic(tries[k], idx);
      if (f) return { ok: true, exact: true, generic: f };
    }
    if (vague) return { ok: false, why: 'vague' };
    // It names some other real thing: never bend it into an answer.
    for (k = 0; k < fs.length; k++) if (known && known.has[fs[k]]) return { ok: false, why: 'no' };

    if (idx.daily && tries.every(function (t) { return saysNothing(words(t), idx.daily); })) return { ok: false, why: 'no' };

    if (idx.parts) for (k = 0; k < tries.length; k++) {
      f = partOf(tries[k], idx);
      if (f < 0) f = startOf(tries[k], idx);
      if (f >= 0) return { ok: true, i: f, exact: true, part: true };
    }

    // Slips needed to reach each answer: any at all, and only those that are allowed.
    var slips = {}, fine = {}, i, best = null, almost = false;
    var typedWords = tries.map(words).filter(function (w) { return w.length > 1; });
    function keep(o, i, d) { if (!(i in o) || d < o[i]) o[i] = d; }
    fs.forEach(function (typed) {
      if (typed.length < MIN_TYPO) return;
      var nums = digits(typed);
      near(idx.shelf, typed, room(typed.length, idx.loose) + 1, function (form, d, key) {
        var len = Math.min(typed.length, form.length), max = Math.min(room(len, idx.loose), key.lone || 3);
        if (len < MIN_TYPO || nums !== digits(form)) return;
        keep(slips, key.i, d);
        if (d <= max) keep(fine, key.i, d);
        else if (d === max + 1) almost = true;
        if (key.w) typedWords.forEach(function (w) {
          var off = oneWordOff(w, key.w);
          if (off) { keep(slips, key.i, off); keep(fine, key.i, off); }
        });
      });
    });
    for (i in fine) if (best === null || fine[i] < fine[best]) best = i;
    if (best === null) return { ok: false, why: almost ? 'close' : 'no' };
    // The answer must be clearly nearest: one slip beats two, but two do not beat three.
    var d = fine[best];
    for (i in slips) if (i !== best && slips[i] <= (d > 1 ? d + 1 : d)) return { ok: false, why: 'close' };
    if (best >= idx.own && tries.some(function (t) { var w = words(t); return w.length === 1 && nearKind(w[0]); })) return { ok: false, why: 'no' };
    if (known && closerKnown(fs, known, d > 1 || idx.big ? d : 0, idx, Number(best))) return { ok: false, why: 'no' };
    return { ok: true, i: Number(best), exact: false };
  }

  // All words the same but one, and that one up to 3 slips off. Little words and short ones do not carry a match.
  function oneWordOff(a, b) {
    if (a.length !== b.length) return 0;
    var off = 0, same = 0;
    for (var i = 0; i < a.length; i++) {
      if (a[i] === b[i]) { if (!TITLES[a[i]]) same += a[i].length; continue; }
      if (off || a[i].length < 5 || b[i].length < 5 || digits(a[i]) !== digits(b[i])) return 0;
      off = distance(a[i], b[i], 3);
      if (off > 3 || off * 2 > Math.max(a[i].length, b[i].length)) return 0;
    }
    return same >= 5 ? off : 0;
  }

  // True when some other real name is at least as near to the text as the answer it would be bent into.
  function closerKnown(fs, known, d, idx, answer) {
    return fs.some(function (typed) {
      return near(known.shelf, typed, d, function (form) {
        return idx.exact[form] !== answer && !(idx.short[form] && idx.short[form].indexOf(answer) >= 0);
      });
    });
  }

  // Is this text a real name, or a slip away from one?
  function nearKnown(text, known) {
    return forms(text).some(function (typed) {
      return known.has[typed] || near(known.shelf, typed, allowed(typed.length), function (form, d) {
        return d <= allowed(Math.min(typed.length, form.length));
      });
    });
  }

  // Every form worth remembering as "a real thing" for one name (used by the bank build).
  function knownForms(name, aliases, isPerson) {
    var out = [];
    [name].concat(aliases || [], isPerson ? shortNames(name) : []).forEach(function (t) {
      forms(t).forEach(function (f) { if (f && f.length > 4 && out.indexOf(f) < 0) out.push(f); });
    });
    return out;
  }

  // All the forms that name a real thing, ready for check() and nearKnown(). More can join later with addKnown().
  function knownSet(list) { return addKnown({ has: Object.create(null), shelf: [] }, list); }
  function addKnown(known, list) {
    list.forEach(function (f) {
      if (!f || known.has[f]) return;
      known.has[f] = true;
      put(known.shelf, f, null);
    });
    return known;
  }

  return { everyday: everyday, words: words, forms: forms, distance: distance, index: index, check: check, nearKnown: nearKnown, knownForms: knownForms, knownSet: knownSet, addKnown: addKnown, shortNames: shortNames };
});
