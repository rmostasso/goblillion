/* The flow of a game as plain functions: clocks, resuming, what Enter does. No screen code here. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'), require('./match.js'));
  else { root.WT = root.WT || {}; root.WT.flow = factory(root.WT.rules, root.WT.match); }
})(typeof self !== 'undefined' ? self : this, function (rules, match) {
  'use strict';

  var LEAD = 450;          // ms a prompt takes to appear; the clock starts after it
  var GUARD = 250;         // ms before Enter counts again after a change of phase
  var GUARD_TIMEOUT = 800; // longer after a time out: the player may be in the middle of pressing Enter

  // Start time for a prompt being opened. A stored start is kept, so a reload never gives time back.
  function openAt(stored, now) {
    // A start far in the future means the computer's clock was changed: begin again.
    return stored > 0 && stored <= now + LEAD + 1000 ? stored : now + LEAD;
  }

  // A stored day whose open prompt ran out of time while the page was closed. Adds the miss. True if it did.
  function settle(rec, ids, now) {
    if (!rec || !rec.s || rec.r.length >= ids.length || rules.remaining(rec.s, now) > 0) return false;
    rec.r.push(miss(ids[rec.r.length]));
    rec.s = 0;
    return true;
  }

  function miss(id) { return { p: id, t: 0, a: '' }; }

  // A day counts for the streak when it is played on its own date.
  // rec.d remembers that, so passing midnight changes nothing. Saves from before it existed go by the open prompt.
  function modeOf(day, rec) {
    return rec.d || rules.dayNumber(new Date(rec.s || 0)) === day && rec.s ? 'daily' : 'past';
  }

  // The mode for opening a day now: a day begun on its own date stays that day's daily, however late it is finished.
  function modeFor(day, today, rec) { return day === today || rec && modeOf(day, rec) === 'daily' ? 'daily' : 'past'; }

  function status(rec) {
    if (!rec || (!rec.r.length && !rec.s)) return 'new';
    return rec.r.length >= rules.PER_DAY ? 'done' : 'half';
  }

  /* A joke answer, or null. Only asked when the text is not exactly a real answer. Typed exactly, a joke beats
     a mere near miss of a real answer, and a plain word like "wolf". Misspelled, it counts only when it is not close to anything real. */
  function joke(text, prompt, known, real) {
    var c = match.check(text, match.index({ a: prompt.j.map(function (j) { return [j[0], rules.JOKE, j[2]]; }), n: prompt.n }), known);
    if (!c.ok) return null;
    if (!c.exact && (real.ok || real.why !== 'no' || match.nearKnown(text, known))) return null;
    return prompt.j[c.i];
  }

  // An answer that is nearly right or loosely true (prompt.l: [[name, 1, [wordings]]...]) scores the lowest tier.
  function loosely(text, prompt, known) {
    return prompt.l ? match.check(text, match.index({ a: prompt.l, n: prompt.n, lw: prompt.lw, q: prompt.q, x: prompt.x }), known) : { ok: false, why: 'no' };
  }

  /* Questions of opinion (prompt.o): a short sentence with a good answer in it counts too, at the lowest tier:
     "my alarm did not ring" for Alarm. Returns the answer's name or ''. */
  function inside(text, prompt, idx) {
    var w = String(text).toLowerCase().split(/\s+/), i, f;
    if (!prompt.o || w.length < 2 || w.length > 8) return '';
    var l = prompt.l ? match.index({ a: prompt.l }) : null;
    for (i = 0; i < w.length; i++) {
      if (!idx.parts || !idx.parts.strong(w[i]) || prompt.d && prompt.d.indexOf(w[i]) >= 0) continue; // "fish tank" is no tank
      f = match.forms(w[i])[0];
      if (f in idx.exact) return prompt.a[idx.exact[f]][0];
      if (l && f in l.exact) return prompt.l[l.exact[f]][0];
    }
    return '';
  }

  /* "dh artifact power ability", "dk in wrath", "frost mage legendary": without the words that only describe it
     (prompt.d) it is exactly an answer. Returns that answer's name or ''. */
  var LINKS = /^(in|on|of|from|during|back|with|the|and|for|s) | (in|on|of|from|during|back|with|the|and|for|s)$/;
  function described(text, prompt, idx) {
    if (!prompt.d) return '';
    var s = match.words(text).join(' '), l = prompt.l ? match.index({ a: prompt.l }) : null, cut = false, before, i, w, f;
    do {
      before = s;
      for (i = 0; i < prompt.d.length; i++) {
        w = prompt.d[i];
        if (s.length <= w.length + 1) continue;
        if (s.slice(-w.length - 1) === ' ' + w) s = s.slice(0, -w.length - 1);
        else if (s.slice(0, w.length + 1) === w + ' ') s = s.slice(w.length + 1);
      }
      if (s !== before) cut = true;
      if (cut) s = s.replace(LINKS, '');
      if (cut) {
        f = match.forms(s);
        for (i = 0; i < f.length; i++) {
          if (f[i] in idx.exact) return prompt.a[idx.exact[f[i]]][0];
          if (l && f[i] in l.exact) return prompt.l[l.exact[f[i]]][0];
        }
      }
    } while (s !== before);
    return '';
  }

  // What a submitted text does. Time is checked first: a late answer is a time out, even in a slow tab.
  function judge(text, left, prompt, idx, known) {
    if (left <= 0) return { type: 'timeout' };
    var c = match.check(text, idx, known);
    if (!c.exact || c.generic || c.part) {
      var l = loosely(text, prompt, known), j = prompt.j && joke(text, prompt, known, l.ok ? l : c);
      if (j) return { type: 'hit', result: { p: prompt.id, t: rules.JOKE, a: j[0] }, line: j[1] };
      var found = !(l.ok && l.exact && !l.part) && described(text, prompt, idx);
      // A description never makes the same answer worth less than it already was.
      var same = c.ok && !c.generic && prompt.a[c.i][0], easy = found || l.ok && (l.exact && !l.part || !c.ok) && prompt.l[l.i][0];
      if (easy && easy === same) return { type: 'hit', result: { p: prompt.id, t: prompt.a[c.i][1], a: same }, line: prompt.s && prompt.s[same] };
      if (found) return { type: 'hit', result: { p: prompt.id, t: 1, a: found } };
      if (l.ok && (l.exact && !l.part || !c.ok)) return { type: 'hit', result: { p: prompt.id, t: 1, a: prompt.l[l.i][0] } };
      found = c.ok ? '' : inside(text, prompt, idx);
      if (found) return { type: 'hit', result: { p: prompt.id, t: 1, a: found } };
    }
    if (!c.ok) return { type: 'wrong', why: c.why };
    if (c.generic) {
      // A plain word: "A wolf", "An axe", "Some gloves". Words like chaos and colossus are not plurals.
      var article = /s$/.test(c.generic) && !/(ss|us|is|os)$/.test(c.generic) ? 'Some ' : /^[aeiou]/.test(c.generic) && !/^(uni|eu)/.test(c.generic) ? 'An ' : 'A ';
      return { type: 'hit', result: { p: prompt.id, t: 1, a: article + c.generic } };
    }
    var a = prompt.a[c.i];
    return { type: 'hit', result: { p: prompt.id, t: a[1], a: a[0] }, line: prompt.s && prompt.s[a[0]] }; // a few answers have their own line
  }

  // A key that writes something: a letter, a digit, a sign, or the start of an accent.
  function typing(e) { return !e.ctrlKey && !e.metaKey && !e.altKey && (e.key.length === 1 || e.key === 'Dead' || e.key === 'Process'); }

  // What Enter does outside the answer box. A held key never counts twice.
  function enterAction(phase, age, repeat, timedOut) {
    if (repeat || age < (timedOut ? GUARD_TIMEOUT : GUARD)) return null;
    return phase === 'dig' ? 'skip' : phase === 'reveal' ? 'next' : null;
  }

  // "What you could have said": every gem first, then a few answers per tier. Always the same few for a prompt.
  function samples(prompt, max) {
    var seed = 0, i, out = [];
    for (i = 0; i < prompt.id.length; i++) seed = (seed * 31 + prompt.id.charCodeAt(i)) >>> 0;
    var rand = rules.rng(seed);
    for (var t = 6; t >= 1; t--) {
      var names = prompt.a.filter(function (a) { return a[1] === t; }).map(function (a) { return a[0]; });
      // prompt.h: crude names. They count when typed but are only ever part of "and 12 more".
      var open = prompt.h ? names.filter(function (n) { return prompt.h.indexOf(n) < 0; }) : names, show = Math.min(open.length, t === 6 ? open.length : max);
      if (open.length) out.push({ t: t, names: rules.shuffle(open, rand).slice(0, show), more: names.length - show });
    }
    // Two jokes at most and no count: the rest stay a surprise.
    if (prompt.j) out.push({ t: rules.JOKE, names: rules.shuffle(prompt.j.filter(function (j) { return !j[3]; }).map(function (j) { return j[0]; }), rand).slice(0, 2), more: 0 });
    return out;
  }

  function categories(prompts) {
    var out = [];
    prompts.forEach(function (p) { if (out.indexOf(p.cat) < 0) out.push(p.cat); });
    return out.sort();
  }

  // Milliseconds until the next local midnight.
  function untilNext(now) {
    var d = new Date(now);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d;
  }
  function untilText(ms) {
    var m = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(m / 60);
    return h ? h + ' h ' + (m % 60) + ' min' : m + ' min';
  }

  return {
    LEAD: LEAD, openAt: openAt, settle: settle, miss: miss, modeOf: modeOf, modeFor: modeFor, status: status, judge: judge,
    typing: typing, enterAction: enterAction, samples: samples, categories: categories, untilNext: untilNext, untilText: untilText
  };
});
