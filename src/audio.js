// ---------- Realistic Human-Voiced PA (Acoustic Speaker EQ) + Gender-Differentiated NPC Voices + Metro SFX ----------
(function(G) {
  "use strict";

  var D = G.PM_DATA;

  var ANN = { on: true, sfx: true, npcVoice: true, ctx: null, busy: 0 };
  var LPA = {
    purple: { mel: { wait: [[880,0],[660,.42]], arrive: [[659,0],[523,.36],[784,.72]], depart: [[523,0],[659,.36],[784,.72]] }, mr: 'पर्पल लाइन', hi: 'पर्पल लाइन', paGender: 'female' },
    aqua:   { mel: { wait: [[988,0],[740,.42]], arrive: [[740,0],[587,.36],[880,.72]], depart: [[587,0],[740,.36],[880,.72]] }, mr: 'अक्वा लाइन', hi: 'अक्वा लाइन', paGender: 'male' },
    pink:   { mel: { wait: [[830,0],[622,.42]], arrive: [[622,0],[494,.36],[740,.72]], depart: [[494,0],[622,.36],[740,.72]] }, mr: 'पिंक लाइन', hi: 'पिंक लाइन', paGender: 'female' }
  };

  function ac() {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try {
      if (!ANN.ctx || ANN.ctx.state === 'closed') {
        ANN.ctx = new C();
        AU.ready = false;
      }
      if (ANN.ctx.state === 'suspended') {
        var rp = ANN.ctx.resume();
        if (rp && typeof rp.catch === 'function') rp.catch(function() {});
      }
      return ANN.ctx;
    } catch (e) { return null; }
  }

  var _nb = null;
  function noiseBuf() {
    var c = ac(); if (!c) return null;
    if (_nb) return _nb;
    var n = c.sampleRate * 2;
    var b = c.createBuffer(1, n, c.sampleRate);
    var d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    _nb = b;
    return b;
  }

  var AU = { ready: false, master: null, sfxGain: null, paGain: null, paSpeakerBus: null, rg: null, rf: null, mg: null, mOsc1: null, mOsc2: null, mGain: null };

  function auInit() {
    if (AU.ready) return;
    var c = ac(); if (!c) return;
    var nb = noiseBuf(); if (!nb) return;

    AU.master = c.createGain();
    AU.master.gain.value = 1;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;
    AU.master.connect(comp);
    comp.connect(c.destination);

    AU.paGain = c.createGain();
    AU.paGain.gain.value = ANN.on ? 1 : 0;
    AU.paGain.connect(AU.master);

    // Realistic Metro PA Intercom Acoustic Filter Chain (warm speaker EQ + subtle coach/platform echo)
    var paHP = c.createBiquadFilter(); paHP.type = 'highpass'; paHP.frequency.value = 160;
    var paPresence = c.createBiquadFilter(); paPresence.type = 'peaking'; paPresence.frequency.value = 2200; paPresence.Q.value = 0.9; paPresence.gain.value = 3.2;
    var paLP = c.createBiquadFilter(); paLP.type = 'lowpass'; paLP.frequency.value = 6400;
    var paDelay = c.createDelay(0.25); paDelay.delayTime.value = 0.085;
    var paDelayGain = c.createGain(); paDelayGain.gain.value = 0.16;

    AU.paSpeakerBus = paHP;
    paHP.connect(paPresence);
    paPresence.connect(paLP);
    paLP.connect(AU.paGain);
    paLP.connect(paDelay);
    paDelay.connect(paDelayGain);
    paDelayGain.connect(AU.paGain);

    AU.sfxGain = c.createGain();
    AU.sfxGain.gain.value = ANN.sfx ? 1 : 0;
    AU.sfxGain.connect(AU.master);

    var r = c.createBufferSource(); r.buffer = nb; r.loop = true;
    AU.rf = c.createBiquadFilter(); AU.rf.type = 'lowpass'; AU.rf.frequency.value = 110;
    AU.rg = c.createGain(); AU.rg.gain.value = 0;
    r.connect(AU.rf); AU.rf.connect(AU.rg); AU.rg.connect(AU.sfxGain);
    r.start();

    var m = c.createBufferSource(); m.buffer = nb; m.loop = true;
    var mf = c.createBiquadFilter(); mf.type = 'bandpass'; mf.frequency.value = 390; mf.Q.value = .7;
    AU.mg = c.createGain(); AU.mg.gain.value = 0;
    m.connect(mf); mf.connect(AU.mg); AU.mg.connect(AU.sfxGain);
    m.start();

    var o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = 'sine'; o2.type = 'triangle';
    o1.frequency.value = 120; o2.frequency.value = 240;
    var mf2 = c.createBiquadFilter(); mf2.type = 'bandpass'; mf2.frequency.value = 480; mf2.Q.value = 1.2;
    AU.mGain = c.createGain(); AU.mGain.gain.value = 0;
    o1.connect(mf2); o2.connect(mf2);
    mf2.connect(AU.mGain); AU.mGain.connect(AU.sfxGain);
    o1.start(); o2.start();
    AU.mOsc1 = o1; AU.mOsc2 = o2;

    AU.ready = true;
  }

  function unlockAudio() {
    ac(); auInit();
    if (AU.ready && typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', unlockAudio);
      document.removeEventListener('touchend', unlockAudio);
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('keydown', unlockAudio);
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', unlockAudio, { passive: true });
    document.addEventListener('touchend', unlockAudio, { passive: true });
    document.addEventListener('click', unlockAudio, { passive: true });
    document.addEventListener('keydown', unlockAudio, { passive: true });
  }

  function auSet(nd, v, t) {
    if (!AU.ready || !nd) return;
    if (!Number.isFinite(v)) v = 0;
    try { nd.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), ANN.ctx.currentTime, t == null ? .16 : t); } catch (e) {}
  }

  function auEnv(o) {
    if (!AU.ready) return;
    var dk = ANN.busy > 0 ? .35 : 1;
    auSet(AU.rg, dk * (o.rumble || 0) * .36, .12);
    auSet(AU.mg, dk * (o.murmur || 0) * .06, .3);
    try {
      AU.rf.frequency.setTargetAtTime(Number.isFinite(o.f) ? o.f : 110, ANN.ctx.currentTime, .2);
      var spd = Number.isFinite(o.speed) ? o.speed : 0, eff = Number.isFinite(o.effort) ? Math.max(0, o.effort) : 0;
      var baseFreq = 115 + Math.max(0, Math.min(1, spd / 18)) * 340 + (spd > 6 && spd < 12 ? 35 : 0);
      AU.mOsc1.frequency.setTargetAtTime(baseFreq, ANN.ctx.currentTime, .08);
      AU.mOsc2.frequency.setTargetAtTime(baseFreq * 1.98, ANN.ctx.currentTime, .08);
      auSet(AU.mGain, dk * eff * (o.inside ? 0.04 : 0.016), .1);
    } catch (e) {}
  }

  function auTone(c, t, f, dur, vol, type, dest) {
    var safeDur = Math.max(0.03, Number(dur) || 0.05);
    var safeVol = Math.max(0.0005, Math.min(1, Number(vol) || 0.1));
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(safeVol, t + .02);
    g.gain.exponentialRampToValueAtTime(.001, t + safeDur);
    o.connect(g); g.connect(dest || AU.paSpeakerBus);
    o.start(t); o.stop(t + safeDur + .05);
  }

  function paChime(kind, k) {
    if (!ANN.on) return;
    var c = ac(); if (!c) return; auInit(); if (!AU.ready) return;
    var p = LPA[k] || {};
    var ns = (p.mel && p.mel[kind]) || [[523, 0], [659, .36], [784, .72]];
    var t = c.currentTime;
    ns.forEach(function(n) { auTone(c, t + n[1], n[0], .62, .14, 'sine', AU.paSpeakerBus); });
  }

  function auBeeps(n) {
    if (!ANN.sfx) return;
    var c = ac(); if (!c) return; auInit(); if (!AU.ready) return;
    var t = c.currentTime;
    for (var i = 0; i < n; i++) auTone(c, t + i * .32, 780, .13, .1, 'square', AU.sfxGain);
  }

  function auHorn() {
    if (!ANN.sfx) return;
    var c = ac(); if (!c) return; auInit(); if (!AU.ready) return;
    var t = c.currentTime;
    auTone(c, t, 370, .48, .12, 'sawtooth', AU.sfxGain);
    auTone(c, t, 466, .48, .10, 'sawtooth', AU.sfxGain);
  }

  function auJointClack(inside) {
    if (!ANN.sfx || !AU.ready) return;
    var c = ANN.ctx, nb = noiseBuf(); if (!c || !nb) return;
    var s = c.createBufferSource(); s.buffer = nb;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = inside ? 220 : 340; f.Q.value = 2.2;
    var g = c.createGain(), t = c.currentTime;
    g.gain.setValueAtTime(.001, t);
    g.gain.linearRampToValueAtTime(inside ? .042 : .022, t + .01);
    g.gain.exponentialRampToValueAtTime(.0001, t + .08);
    s.connect(f); f.connect(g); g.connect(AU.sfxGain);
    s.start(t); s.stop(t + .1);
  }

  function auBurst(fq, q, vol, dur, shape) {
    var c = ANN.ctx, nb = noiseBuf();
    if (!c || !nb || !AU.ready) return null;
    var safeDur = Math.max(0.03, Number(dur) || 0.08);
    var safeVol = Math.max(0.0005, Math.min(1, Number(vol) || 0.1));
    var s = c.createBufferSource(); s.buffer = nb;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = q;
    var g = c.createGain(), t = c.currentTime;
    g.gain.setValueAtTime(.0001, t);
    g.gain.linearRampToValueAtTime(safeVol, t + (shape === 'rise' ? safeDur * .35 : safeDur * .15));
    g.gain.exponentialRampToValueAtTime(.0001, t + safeDur);
    s.connect(f); f.connect(g); g.connect(AU.sfxGain);
    s.start(t); s.stop(t + safeDur + .05);
    return { f: f, c: c };
  }

  function auDoors() { if (ANN.sfx) { auInit(); auBurst(900, .5, .1, .85); } }
  function auScreech() { if (ANN.sfx) { auInit(); auBurst(2100, 9, .04, 1.05); } }
  function auPassby() {
    if (!ANN.sfx) return;
    auInit();
    var p = auBurst(300, .8, .25, 1.85, 'rise');
    if (!p) return;
    try {
      p.f.frequency.setValueAtTime(240, p.c.currentTime);
      p.f.frequency.exponentialRampToValueAtTime(660, p.c.currentTime + .55);
      p.f.frequency.exponentialRampToValueAtTime(160, p.c.currentTime + 1.80);
    } catch (e) {}
  }

  function fileAB(name) {
    try {
      var b64 = G.PAF && G.PAF[name];
      if (!b64) return null;
      var bin = atob(b64), n = bin.length, ab = new Uint8Array(n);
      for (var i = 0; i < n; i++) ab[i] = bin.charCodeAt(i);
      return ab.buffer;
    } catch (e) { return null; }
  }

  // ---------- Natural Human Voice Selector & Gender-Matched Routing ----------
  var _voices = [];
  var _voiceWaiters = [];
  function loadVoices() {
    try {
      var list = (speechSynthesis.getVoices() || []).slice();
      if (list.length) {
        _voices = list;
        if (_voiceWaiters.length) {
          var q = _voiceWaiters.splice(0);
          q.forEach(function(cb) { try { cb(); } catch (e) {} });
        }
      }
    } catch (e) {}
  }
  function whenVoicesReady(cb, maxWaitMs) {
    loadVoices();
    if (_voices.length) { cb(); return; }
    var fired = false;
    var go = function() { if (!fired) { fired = true; cb(); } };
    _voiceWaiters.push(go);
    setTimeout(go, maxWaitMs || 450);
  }
  if ('speechSynthesis' in window) {
    loadVoices();
    try {
      if (speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', loadVoices);
      else speechSynthesis.onvoiceschanged = loadVoices;
    } catch (e) {}
  }

  var FEMALE_RE = /\b(female|woman|neerja|lekha|veena|aditi|raveena|swara|heera|kalpana|priya|kavya|ananya|isha|meera|dhwani|sapna|neha|pallavi|shruti|swati|kajal|samantha|victoria|karen|fiona|moira|tessa|zira|hazel|susan|jenny|aria|sonia|libby|serena|kate|amelie|kathy|alice|sara|emma|amy|joanna|salli|kimberly|kendra|ivy|nicole|nora|ava|allison|nicky)\b/i;
  var MALE_RE = /\b(male|man|prabhat|rishi|madhur|ravi|hemant|aarav|arjun|kabir|rehaan|kunal|mohan|niranjan|daniel|alex|david|mark|george|ryan|oliver|thomas|arthur|brian|matthew|joey|justin|russell|lee|aaron|fred|jorge|diego|luca|carlos|liam|james)\b/i;
  var NATURAL_RE = /(natural|neural|online|enhanced|premium|google|siri|microsoft|wavenet|studio)/i;
  var ROBOTIC_RE = /(espeak|mbrola|festival|flite|pico|eloquence)/i;

  function guessGender(v) {
    var nm = v.name || '';
    if (FEMALE_RE.test(nm)) return 'female';
    if (MALE_RE.test(nm)) return 'male';
    return 'unknown';
  }

  function scoreVoice(v, lang, gender) {
    var vl = (v.lang || '').replace('_', '-').toLowerCase();
    var tl = (lang || 'en-in').toLowerCase();
    var pre = tl.split('-')[0];
    var s = 0;

    if (vl === tl) s += 80;
    else if (vl.indexOf(pre + '-') === 0 || vl === pre) s += 45;
    else if (tl === 'mr-in' && vl.indexOf('hi') === 0) s += 38;
    else if (vl.indexOf('en') === 0 && pre === 'en') s += 28;
    else return -999;

    if (NATURAL_RE.test(v.name)) s += 120;
    if (ROBOTIC_RE.test(v.name)) s -= 160;
    if (!v.localService) s += 20;

    var g = guessGender(v);
    if (gender) {
      if (g === gender) s += 180;
      else if (g !== 'unknown') s -= 160;
    }
    return s;
  }

  function pickRankedVoices(lang, gender) {
    if (!_voices.length) loadVoices();
    var scored = [];
    for (var i = 0; i < _voices.length; i++) {
      var sc = scoreVoice(_voices[i], lang, gender);
      if (sc > -150) scored.push({ v: _voices[i], sc: sc });
    }
    scored.sort(function(a, b) { return b.sc - a.sc; });
    return scored.map(function(x) { return x.v; });
  }

  function hasNativeVoiceFor(lang) {
    if (!_voices.length) loadVoices();
    var pre = lang.split('-')[0].toLowerCase();
    for (var i = 0; i < _voices.length; i++) {
      var vl = (_voices[i].lang || '').toLowerCase();
      if (vl.indexOf(pre) === 0 || (pre === 'mr' && vl.indexOf('hi') === 0)) return true;
    }
    return false;
  }

  var _ctxState = { lineKey: 'purple', dir: 1, stations: [] };
  function setLineContext(k, dir, stations) {
    _ctxState.lineKey = k;
    _ctxState.dir = dir;
    _ctxState.stations = stations || [];
  }

  var PAQ = { tok: 0, seq: null, idx: 0, activeSrc: null };
  var _abCache = {};
  var _chipCb = null;
  function onChipUpdate(cb) { _chipCb = cb; }
  function emitChip() { if (_chipCb) _chipCb(ANN.on, ANN.busy > 0, _ctxState.lineKey); }

  function paCancel() {
    PAQ.tok++; PAQ.seq = null;
    if (PAQ.activeSrc) {
      try { PAQ.activeSrc.onended = null; PAQ.activeSrc.stop(0); } catch (e) {}
      PAQ.activeSrc = null;
    }
    try { if (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) window.speechSynthesis.cancel(); } catch (e) {}
    ANN.busy = 0;
    emitChip();
  }

  // Sequential natural-paced speech chain (token-guarded so cancelled queues never bleed over!)
  function say(list, done) {
    var myTok = PAQ.tok;
    var fin = function() {
      if (myTok !== PAQ.tok) return;
      try { ANN.busy = Math.max(0, ANN.busy - 1); } catch (e) {}
      emitChip();
      if (done) done();
    };
    if (!ANN.on || !window.speechSynthesis || !window.SpeechSynthesisUtterance) { fin(); return; }

    whenVoicesReady(function() {
      if (myTok !== PAQ.tok) return;
      try {
        var filtered = list.filter(function(it) {
          return it.l.indexOf('en') === 0 || (_voices.length && hasNativeVoiceFor(it.l));
        });
        if (!filtered.length) { fin(); return; }

        var needCancel = window.speechSynthesis.speaking || window.speechSynthesis.pending;
        if (needCancel) { try { window.speechSynthesis.cancel(); } catch (e) {} }
        ANN.busy++; emitChip();

        var k = _ctxState.lineKey;
        var p = LPA[k] || {};
        var paGen = p.paGender || 'female';
        var idx = 0, doneF = false;
        var guard = setTimeout(function() { if (!doneF && myTok === PAQ.tok) { doneF = true; fin(); } }, 26000);
        var finOnce = function() { if (!doneF && myTok === PAQ.tok) { doneF = true; clearTimeout(guard); fin(); } };

        function speakNext() {
          if (doneF || myTok !== PAQ.tok) return;
          if (idx >= filtered.length) { finOnce(); return; }
          var it = filtered[idx++];
          var u = new SpeechSynthesisUtterance(String(it.t || '').replace(/[…·—]/g, ', '));
          u.lang = it.l;
          u.rate = 0.95;
          u.pitch = paGen === 'male' ? 0.95 : 1.02;
          u.volume = 0.90;

          var cands = pickRankedVoices(it.l, paGen);
          if (cands.length) u.voice = cands[0];

          u.onend = function() { if (myTok === PAQ.tok) setTimeout(speakNext, 260); };
          u.onerror = function() { if (myTok === PAQ.tok) setTimeout(speakNext, 120); };
          window.speechSynthesis.speak(u);
        }
        setTimeout(speakNext, needCancel ? 60 : 10);
      } catch (e) { fin(); }
    }, 450);
  }

  // Gender-Differentiated Natural NPC Voice Engine (strictly separates female/male voices across en-IN/en-GB/en-US!)
  var lastNpcVoiceAt = 0;
  function speakNPC(info) {
    if (!ANN.npcVoice || ANN.busy > 0 || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    var now = performance.now();
    if (now - lastNpcVoiceAt < 5200) return;
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return;

      loadVoices();
      var gender = info.gender === 'female' ? 'female' : 'male';
      var oppGender = gender === 'female' ? 'male' : 'female';
      var cleanTxt = String(info.text || '').replace(/^[^:]{1,22}:\s*/, '').replace(/[…·—]/g, ', ').trim();
      if (!cleanTxt) return;

      var u = new SpeechSynthesisUtterance(cleanTxt);
      var pitchShift = 0;

      if (_voices.length) {
        var cands = pickRankedVoices('en-IN', gender)
          .concat(pickRankedVoices('en-GB', gender))
          .concat(pickRankedVoices('en-US', gender))
          .concat(pickRankedVoices('en', gender));
        // Deduplicate by voiceURI/name while preserving rank order
        var seen = {}, uniq = [];
        for (var i = 0; i < cands.length; i++) {
          var key = (cands[i].voiceURI || cands[i].name);
          if (!seen[key]) { seen[key] = 1; uniq.push(cands[i]); }
        }
        var exact = uniq.filter(function(v) { return guessGender(v) === gender; });
        var safe = exact.length ? exact : uniq.filter(function(v) { return guessGender(v) !== oppGender; });
        var pool = safe.length ? safe : uniq;
        if (pool.length) {
          var chosen = pool[Math.abs(info.voiceId || 0) % Math.min(3, pool.length)];
          u.voice = chosen;
          u.lang = chosen.lang || 'en-IN';
          if (guessGender(chosen) === oppGender) {
            pitchShift = gender === 'female' ? 0.22 : -0.18;
          }
        } else {
          u.lang = 'en-IN';
          pitchShift = gender === 'female' ? 0.14 : -0.12;
        }
      } else {
        // Proceed with browser default voice if voices haven't populated asynchronously yet
        u.lang = 'en-IN';
        pitchShift = gender === 'female' ? 0.14 : -0.12;
      }

      // Gentle natural vocal register by gender & age
      var isElderly = info.ageGroup === 'elderly';
      var isYouth = info.ageGroup === 'youth';
      var vOff = ((info.voiceId || 0) % 5) * 0.015;
      if (gender === 'female') {
        u.pitch = Math.max(0.7, Math.min(1.5, (isElderly ? 0.96 : (1.03 + vOff)) + pitchShift));
        u.rate = isElderly ? 0.89 : (isYouth ? 1.03 : 0.97);
      } else {
        u.pitch = Math.max(0.62, Math.min(1.3, (isElderly ? 0.86 : (0.89 + vOff)) + pitchShift));
        u.rate = isElderly ? 0.88 : (isYouth ? 1.02 : 0.96);
      }

      var d = (typeof info.dist === 'number' && Number.isFinite(info.dist)) ? Math.max(0, info.dist) : 2;
      var atten = Math.max(0.24, Math.min(0.66, 0.68 * (1 - d / 11)));
      u.volume = atten;

      lastNpcVoiceAt = now;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  function playDecodedBuffer(tok, buf) {
    if (tok !== PAQ.tok || !AU.ready || !ANN.ctx || ANN.ctx.state !== 'running') {
      if (tok === PAQ.tok) setTimeout(function() { paStep(tok); }, 60);
      return;
    }
    var s = ANN.ctx.createBufferSource(); s.buffer = buf;
    var g = ANN.ctx.createGain(); g.gain.value = 0.92;
    s.connect(g); g.connect(AU.paSpeakerBus);
    PAQ.activeSrc = s;
    ANN.busy++; emitChip();
    s.onended = function() {
      if (PAQ.activeSrc === s) PAQ.activeSrc = null;
      if (tok !== PAQ.tok) return;
      ANN.busy = Math.max(0, ANN.busy - 1); emitChip();
      setTimeout(function() { paStep(tok); }, 280);
    };
    s.start();
  }

  function paStep(tok) {
    if (tok !== PAQ.tok || !PAQ.seq) return;
    var it = PAQ.seq[PAQ.idx++];
    if (!it) { PAQ.seq = null; return; }
    if (it.chime) {
      paChime(it.chime, _ctxState.lineKey);
      var waitMs = (it.chime === 'wait') ? 720 : 1100;
      setTimeout(function() { paStep(tok); }, waitMs);
      return;
    }
    if (it.f) {
      auInit(); var c = ac();
      if (!c || !AU.ready || c.state !== 'running') { paStep(tok); return; }
      if (_abCache[it.f]) { playDecodedBuffer(tok, _abCache[it.f]); return; }
      var ab = ANN.on ? fileAB(it.f) : null;
      if (!ab) { paStep(tok); return; }
      try {
        c.decodeAudioData(ab, function(buf) {
          _abCache[it.f] = buf;
          playDecodedBuffer(tok, buf);
        }, function() { paStep(tok); });
      } catch (e) { paStep(tok); }
      return;
    }
    if (it.say) { say(it.say, function() { paStep(tok); }); return; }
    paStep(tok);
  }

  function paPlay(seq) {
    paCancel();
    if (!ANN.on || !seq || !seq.length) return;
    PAQ.seq = seq; PAQ.idx = 0; paStep(++PAQ.tok);
  }

  function paWelcome() {
    if (!ANN.on) return;
    var k = _ctxState.lineKey, dir = _ctxState.dir;
    paPlay([
      { chime: 'depart' },
      { f: k + (dir > 0 ? '_up' : '_down') },
      { say: [
        { l: 'en-IN', t: 'Please keep your belongings with you at all times.' },
        { l: 'mr-IN', t: 'कृपया आपल्या वस्तू आपल्यासोबत ठेवा.' },
        { l: 'hi-IN', t: 'कृपया अपना सामान अपने पास रखें.' }
      ] }
    ]);
  }

  function paNext(i, withWel) {
    if (!ANN.on || !_ctxState.stations.length) return;
    var ST = _ctxState.stations;
    i = Math.min(i, ST.length - 1);
    var n = ST[i].name, d = D.dname(n), k = _ctxState.lineKey, dir = _ctxState.dir;
    var L = D.LINES[k], P = LPA[k] || {}, term = ST[ST.length - 1].name;
    var seq = [{ chime: 'depart' }];
    if (withWel) seq.push({ f: k + (dir > 0 ? '_up' : '_down') });
    seq.push({ say: [
      { l: 'en-IN', t: 'Next station, ' + n + '. This is the ' + L.label + ' towards ' + term + '. Doors will open on the ' + (dir > 0 ? 'right' : 'left') + '.' },
      { l: 'mr-IN', t: 'पुढील स्थानक ' + d + '. ही ' + P.mr + ' आहे, ' + D.dname(term) + 'कडे जाणारी. दरवाजे ' + (dir > 0 ? 'उजवीकडे' : 'डावीकडे') + ' उघडतील.' },
      { l: 'hi-IN', t: 'अगला स्थानक ' + d + '. यह ' + P.hi + ' है, ' + D.dname(term) + ' की ओर. दरवाज़े ' + (dir > 0 ? 'दाहिनी' : 'बाईं') + ' ओर खुलेंगे.' }
    ] });
    paPlay(seq);
  }

  function paArrive(i) {
    if (!ANN.on || !_ctxState.stations.length) return;
    var ST = _ctxState.stations;
    i = Math.min(i, ST.length - 1);
    var n = ST[i].name, d = D.dname(n), k = _ctxState.lineKey, P = LPA[k] || {}, term = ST[ST.length - 1].name;
    paPlay([{ chime: 'arrive' }, { say: [
      { l: 'en-IN', t: 'This station is ' + n + '. ' + D.LINES[k].label + ' towards ' + term + '. Please mind the gap between the train and the platform.' },
      { l: 'mr-IN', t: 'हे स्थानक ' + d + '. ही ' + P.mr + ' आहे, ' + D.dname(term) + 'कडे जाणारी. कृपया गाडी आणि फलाट यांतील अंतर लक्षात ठेवा.' },
      { l: 'hi-IN', t: 'यह स्थानक ' + d + ' है. यह ' + P.hi + ' है, ' + D.dname(term) + ' की ओर. कृपया सावधान रहें.' }
    ] }]);
  }

  function paTerminate() {
    if (!ANN.on) return;
    paPlay([{ chime: 'arrive' }, { say: [
      { l: 'en-IN', t: 'This train terminates here. Thank you for travelling with Maha Metro.' },
      { l: 'mr-IN', t: 'ही गाडी येथे समाप्त होते. महामेट्रोमध्ये प्रवास केल्याबद्दल धन्यवाद.' },
      { l: 'hi-IN', t: 'यह गाडी यहाँ समाप्त होती है. महामेट्रो में यात्रा के लिए धन्यवाद.' }
    ] }]);
  }

  function paWait(i, arr) {
    if (!ANN.on || !_ctxState.stations.length) return;
    var ST = _ctxState.stations;
    var n = ST[i].name, term = ST[ST.length - 1].name;
    paPlay([{ chime: 'wait' }, { say: [
      { l: 'en-IN', t: 'Attention please. The ' + D.LINES[_ctxState.lineKey].label + ' train to ' + term + ' arrives at ' + D.hms(arr).slice(0, 5) + ' on platform 1. Please stand behind the yellow line.' },
      { l: 'mr-IN', t: 'कृपया लक्ष द्या. ' + D.dname(term) + 'कडे जाणारी गाडी पहिल्या फलाटावर येईल. पिवळी रेषेमागे उभे रहा.' },
      { l: 'hi-IN', t: 'कृपया ध्यान दें. ' + D.dname(term) + ' की ओर जाने वाली गाडी पहले प्लेटफार्म पर आएगी. कृपया पीली रेखा के पीछे खड़े रहें.' }
    ] }]);
  }

  function paArriving() {
    if (!ANN.on) return;
    paPlay([{ chime: 'arrive' }, { say: [
      { l: 'en-IN', t: 'Train arriving on platform 1. Please stand behind the yellow line.' },
      { l: 'mr-IN', t: 'गाडी पहिल्या फलाटावर येत आहे. कृपया पिवळी रेषेमागे उभे रहा.' },
      { l: 'hi-IN', t: 'गाडी प्लेटफार्म नंबर 1 पर आ रही है. कृपया पीली रेखा के पीछे खड़े रहें.' }
    ] }]);
  }

  function togglePA() {
    ANN.on = !ANN.on;
    paCancel();
    if (ANN.on) auInit();
    if (AU.paGain) auSet(AU.paGain, ANN.on ? 1 : 0, 0.04);
    emitChip();
    return ANN.on;
  }

  function toggleSFX() {
    ANN.sfx = !ANN.sfx;
    if (ANN.sfx) auInit();
    if (AU.sfxGain) auSet(AU.sfxGain, ANN.sfx ? 1 : 0, 0.04);
    return ANN.sfx;
  }

  function toggleNpcVoice() {
    ANN.npcVoice = !ANN.npcVoice;
    return ANN.npcVoice;
  }

  G.PM_AUDIO = {
    ANN: ANN,
    auInit: auInit,
    auEnv: auEnv,
    auBeeps: auBeeps,
    auDoors: auDoors,
    auScreech: auScreech,
    auPassby: auPassby,
    auHorn: auHorn,
    auJointClack: auJointClack,
    setLineContext: setLineContext,
    onChipUpdate: onChipUpdate,
    paCancel: paCancel,
    paWelcome: paWelcome,
    paNext: paNext,
    paArrive: paArrive,
    paTerminate: paTerminate,
    paWait: paWait,
    paArriving: paArriving,
    speakNPC: speakNPC,
    togglePA: togglePA,
    toggleSFX: toggleSFX,
    toggleNpcVoice: toggleNpcVoice
  };
})(window);
