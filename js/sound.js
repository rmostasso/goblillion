/* Small synthesized sounds. Nothing is created before the first click or key. ?silent=1 forces volume 0. */
(function (root) {
  'use strict';
  root.WT = root.WT || {};

  var VOLUME = 0.16;
  var silent = /[?&]silent=1(&|$)/.test(root.location.search);
  var ctx = null, master = null, noise = null, muted = false, digging = null;

  function level() { return silent || muted ? 0 : VOLUME; }

  // Call from a click or key handler.
  function wake() {
    try {
      if (!ctx) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = level();
        master.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        var d = noise.getChannelData(0), last = 0;
        for (var i = 0; i < d.length; i++) { last = last * 0.93 + (Math.random() * 2 - 1) * 0.25; d[i] = last; }
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    } catch (e) { ctx = null; }
  }

  function setMuted(on) {
    muted = on;
    if (ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
  }

  function note(freq, at, len, type, vol, slideTo) {
    var t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + len + 0.05);
  }

  // Every sound is optional: a sound card problem must never stop the game.
  function safe(fn) {
    return function (x) {
      if (!ctx || ctx.state === 'closed') return;
      try { fn(x); } catch (e) { /* no sound this time */ }
    };
  }

  var STINGS = [
    [[196, 0], [165, 0.13]],
    [[262, 0], [262, 0.11]],
    [[294, 0], [349, 0.1]],
    [[330, 0], [415, 0.09], [494, 0.18]],
    [[392, 0], [494, 0.08], [587, 0.16], [784, 0.24]],
    [[440, 0], [554, 0.08], [659, 0.16], [880, 0.24], [1109, 0.34]],
    [[392, 0], [523, 0.08], [659, 0.16], [784, 0.24], [1047, 0.34], [1319, 0.46], [1568, 0.6]]
  ];

  root.WT.sound = {
    wake: wake,
    setMuted: setMuted,
    tick: safe(function (left) { note(left <= 2 ? 1180 : 940, 0, 0.05, 'square', 0.16); }),
    wrong: safe(function () { note(170, 0, 0.16, 'triangle', 0.7, 105); note(120, 0.09, 0.18, 'triangle', 0.6, 80); }),
    sting: safe(function (tier) {
      if (tier === 7) { [392, 330, 262, 523].forEach(function (hz, i) { note(hz, i * 0.13, 0.4, 'triangle', 0.4); }); return; } // ba-dum-tss
      STINGS[tier].forEach(function (n) {
        note(n[0], n[1], 0.42 + tier * 0.09, 'triangle', tier > 4 ? 0.38 : 0.5); // room for the boom: together no louder than before
        note(n[0] * 2, n[1], 0.25 + tier * 0.06, 'sine', 0.13);
      });
      // The two best answers land with a boom; the best one also rings on, once the tune is over.
      if (tier >= 5) note(tier === 6 ? 92 : 104, 0, tier === 6 ? 1.1 : 0.6, 'sine', tier === 6 ? 0.4 : 0.26, 36);
      if (tier === 6) [784, 1047, 1319, 1568, 2093].forEach(function (hz, i) { note(hz, 1.05 + i * 0.05, 1.5, 'triangle', 0.1); note(hz * 2.003, 1.1 + i * 0.05, 1.1, 'sine', 0.03); });
    }),
    digStart: safe(function (tier) {
      stopDig();
      var t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      var wob = ctx.createOscillator(), depth = ctx.createGain();
      src.buffer = noise; src.loop = true;
      f.type = 'lowpass'; f.Q.value = 3;
      f.frequency.setValueAtTime(260, t);
      f.frequency.linearRampToValueAtTime(420 + tier * 130, t + 1.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.8, t + 0.12);
      wob.frequency.value = 13; depth.gain.value = 0.3;     // the rattle of the rig
      wob.connect(depth); depth.connect(g.gain);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t); wob.start(t);
      src.stop(t + 4); wob.stop(t + 4);
      digging = { src: src, wob: wob, g: g };
      if (tier === 5 || tier === 6) { note(70, 0, tier === 6 ? 0.85 : 0.5, 'sawtooth', tier === 6 ? 0.22 : 0.13, tier === 6 ? 330 : 240); note(140, 0, tier === 6 ? 0.85 : 0.5, 'triangle', 0.16, tier === 6 ? 990 : 560); } // charging up
    }),
    digStop: safe(stopDig),
    hush: safe(function () { // everything still sounding fades out at once
      var old = master;
      stopDig();
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      setTimeout(function () { old.disconnect(); }, 300);
      master = ctx.createGain();
      master.gain.value = level();
      master.connect(ctx.destination);
    })
  };

  function stopDig() {
    if (!digging) return;
    var d = digging, t = ctx.currentTime;
    digging = null;
    d.g.gain.cancelScheduledValues(t);
    d.g.gain.setTargetAtTime(0, t, 0.04);
    d.src.stop(t + 0.3); d.wob.stop(t + 0.3);
  }
})(self);
