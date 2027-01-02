// ---------- PuneOS Mobile 2.0 — Flagship Android-Inspired Virtual Smartphone OS (28 Working Apps + Hardware Controls + Economy) ----------
(function(G) {
  "use strict";

  var D = G.PM_DATA;

  function loadStore() {
    try { return JSON.parse(localStorage.getItem('puneos_v2') || '{}'); } catch (_) { return {}; }
  }
  function saveStore(st) {
    try { localStorage.setItem('puneos_v2', JSON.stringify(st)); } catch (_) {}
  }

  var APPS = [
    { id: 'maps',       name: 'PuneMaps',   icon: '🗺',  bg: '#059669', cat: 'Transit', ver: '6.2', size: 74, pre: true,  perms: ['Location'] },
    { id: 'metro_qr',   name: 'MetroPass',  icon: '🎫', bg: '#7c3aed', cat: 'Transit', ver: '1.4', size: 18, pre: true,  perms: ['Wallet', 'Camera'] },
    { id: 'wallet',     name: 'PunePay',    icon: '₹',  bg: '#0284c7', cat: 'Finance', ver: '3.1', size: 32, pre: true,  perms: ['Wallet', 'Camera'] },
    { id: 'food',       name: 'PuneriEats', icon: '🍛', bg: '#ea580c', cat: 'Life',    ver: '2.6', size: 44, pre: true,  perms: ['Location', 'Wallet'] },
    { id: 'rides',      name: 'PuneCab',    icon: '🛺', bg: '#ca8a04', cat: 'Transit', ver: '2.0', size: 36, pre: true,  perms: ['Location', 'Wallet'] },
    { id: 'camera',     name: 'Camera',     icon: '📷', bg: '#334155', cat: 'Media',   ver: '2.4', size: 28, pre: true,  perms: ['Camera', 'Storage'] },
    { id: 'gallery',    name: 'Gallery',    icon: '🖼',  bg: '#0891b2', cat: 'Media',   ver: '2.1', size: 38, pre: true,  perms: ['Storage'] },
    { id: 'instalife',  name: 'PuneGram',   icon: '📸', bg: '#db2777', cat: 'Social',  ver: '5.4', size: 96, pre: true,  perms: ['Camera', 'Network'] },
    { id: 'snappic',    name: 'SnapPulse',  icon: '⚡', bg: '#eab308', cat: 'Social',  ver: '2.2', size: 54, pre: true,  perms: ['Camera'] },
    { id: 'tubeplay',   name: 'PuneTube',   icon: '▶',  bg: '#dc2626', cat: 'Media',   ver: '2.8', size: 84, pre: true,  perms: ['Audio', 'Network'] },
    { id: 'puneify',    name: 'Puneify',    icon: '🎵', bg: '#16a34a', cat: 'Media',   ver: '3.6', size: 58, pre: true,  perms: ['Audio', 'BT'] },
    { id: 'messages',   name: 'Charcha',    icon: '💬', bg: '#15803d', cat: 'Social',  ver: '4.2', size: 26, pre: true,  perms: ['Network', 'Contacts'] },
    { id: 'phone',      name: 'Phone',      icon: '📞', bg: '#047857', cat: 'Social',  ver: '3.5', size: 18, pre: true,  perms: ['Mic', 'Contacts'] },
    { id: 'contacts',   name: 'Contacts',   icon: '👥', bg: '#4f46e5', cat: 'Social',  ver: '1.9', size: 14, pre: true,  perms: ['Contacts'] },
    { id: 'jobs',       name: 'PuneWork',   icon: '💼', bg: '#1e3a8a', cat: 'Life',    ver: '1.6', size: 22, pre: true,  perms: ['Wallet'] },
    { id: 'property',   name: 'PuneHomes',  icon: '🏠', bg: '#9333ea', cat: 'Life',    ver: '1.5', size: 28, pre: true,  perms: ['Location'] },
    { id: 'weather',    name: 'Weather',    icon: '🌦',  bg: '#0ea5e9', cat: 'Tools',   ver: '2.0', size: 16, pre: true,  perms: ['Location'] },
    { id: 'clock',      name: 'Clock',      icon: '⏱',  bg: '#475569', cat: 'Tools',   ver: '2.1', size: 10, pre: true,  perms: [] },
    { id: 'calculator', name: 'Calc',       icon: '🧮', bg: '#3f3f46', cat: 'Tools',   ver: '1.5', size: 8,  pre: true,  perms: [] },
    { id: 'notes',      name: 'Notes',      icon: '📝', bg: '#d97706', cat: 'Tools',   ver: '2.6', size: 12, pre: true,  perms: ['Storage'] },
    { id: 'calendar',   name: 'Calendar',   icon: '📅', bg: '#b91c1c', cat: 'Tools',   ver: '2.2', size: 16, pre: true,  perms: ['Storage'] },
    { id: 'files',      name: 'Files',      icon: '📁', bg: '#2563eb', cat: 'System',  ver: '1.8', size: 14, pre: true,  perms: ['Storage'] },
    { id: 'search',     name: 'Search',     icon: '🔍', bg: '#1d4ed8', cat: 'Web',     ver: '4.2', size: 42, pre: true,  perms: ['Network'] },
    { id: 'browser',    name: 'Browser',    icon: '🌐', bg: '#0284c7', cat: 'Web',     ver: '3.2', size: 68, pre: true,  perms: ['Network'] },
    { id: 'chatgpt',    name: 'GPT Local',  icon: '🤖', bg: '#0f766e', cat: 'AI',      ver: '2.0', size: 32, pre: true,  perms: ['Network'] },
    { id: 'claude',     name: 'Claude Loc', icon: '✨', bg: '#b45309', cat: 'AI',      ver: '1.8', size: 28, pre: true,  perms: ['Network'] },
    { id: 'gemini',     name: 'Gemini Loc', icon: '✦',  bg: '#6d28d9', cat: 'AI',      ver: '2.2', size: 30, pre: true,  perms: ['Network'] },
    { id: 'settings',   name: 'Settings',   icon: '⚙',  bg: '#3f3f46', cat: 'System',  ver: '2.0', size: 14, pre: true,  perms: ['System'] },
    { id: 'store',      name: 'Pune Store', icon: '🛍',  bg: '#6d28d9', cat: 'System',  ver: '3.2', size: 36, pre: true,  perms: ['Network', 'Storage'] }
  ];

  var NPC_CONTACTS = [
    { name: 'Aarav Deshmukh', role: 'Software Engineer · Hinjawadi', num: '+91 98220 11204' },
    { name: 'Priya Kulkarni', role: 'Architect · Deccan Gymkhana', num: '+91 98501 44519' },
    { name: 'Soham Patil',    role: 'Cafe Owner · Koregaon Park',  num: '+91 97642 30871' },
    { name: 'Ananya Joshi',   role: 'Student · FC Road',           num: '+91 99230 88412' }
  ];

  // Background Puneify Web Audio Synth Player (Royalty-free procedural chords, independent per player!)
  var music = {
    playing: false, track: 0, shuffle: false, repeat: false, volume: 0.7, output: 'Speaker', timer: null, ctx: null,
    tracks: [
      { title: 'Lo-Fi Shivajinagar Rain', artist: 'Pune Beats',   notes: [261.6, 329.6, 392.0, 493.9] },
      { title: 'Purple Line Night Ride',  artist: 'Deccan Synth', notes: [220.0, 261.6, 329.6, 392.0] },
      { title: 'Chai Tapri Acoustic',     artist: 'Pimpri Trio',  notes: [293.7, 349.2, 440.0, 523.3] },
      { title: 'Sinhagad Mist Ambient',   artist: 'Sahyadri Lo',  notes: [196.0, 246.9, 293.7, 392.0] },
      { title: 'KP Rooftop Sunset',       artist: 'Koregaon FM',  notes: [246.9, 311.1, 370.0, 493.9] }
    ]
  };

  function toggleMusic() {
    if (music.playing) {
      music.playing = false;
      clearInterval(music.timer);
      return false;
    }
    try {
      if (!music.ctx) music.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (music.ctx.state === 'suspended') music.ctx.resume();
    } catch (_) { return false; }
    music.playing = true;
    var step = 0;
    music.timer = setInterval(function() {
      if (!music.playing || !music.ctx) return;
      var tr = music.tracks[music.track % music.tracks.length];
      var osc = music.ctx.createOscillator();
      var g = music.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = tr.notes[step % tr.notes.length];
      var amp = Math.max(0.002, 0.045 * music.volume);
      g.gain.setValueAtTime(amp, music.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0005, music.ctx.currentTime + 0.62);
      osc.connect(g); g.connect(music.ctx.destination);
      osc.start(); osc.stop(music.ctx.currentTime + 0.68);
      step++;
      if (step >= 16 && !music.repeat) {
        step = 0;
        music.track = music.shuffle ? Math.floor(Math.random() * music.tracks.length) : (music.track + 1) % music.tracks.length;
      }
    }, 680);
    return true;
  }

  function haptic() {
    try { if (navigator.vibrate) navigator.vibrate(14); } catch (_) {}
  }

  function drawPseudoQR(cv, text) {
    var g = cv.getContext('2d');
    var sz = cv.width;
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, sz, sz);
    g.fillStyle = '#0f172a';
    var n = 21, cell = sz / n;
    function finder(ox, oy) {
      g.fillRect(ox * cell, oy * cell, 7 * cell, 7 * cell);
      g.fillStyle = '#fff'; g.fillRect((ox + 1) * cell, (oy + 1) * cell, 5 * cell, 5 * cell);
      g.fillStyle = '#0f172a'; g.fillRect((ox + 2) * cell, (oy + 2) * cell, 3 * cell, 3 * cell);
    }
    finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
    var seed = 0;
    for (var i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) >>> 0;
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if ((r < 8 && c < 8) || (r < 8 && c >= n - 8) || (r >= n - 8 && c < 8)) continue;
        seed = (seed * 1664525 + 1013904223) >>> 0;
        if ((seed & 3) === 0 || (seed & 3) === 1) g.fillRect(c * cell, r * cell, cell - 0.3, cell - 0.3);
      }
    }
  }

  function initPuneOS(game, net) {
    var saved = loadStore();
    var state = {
      open: false,
      locked: false,
      pinCode: saved.pinCode || '1234',
      pinEntry: '',
      requirePin: !!saved.requirePin,
      shade: false,
      drawer: false,
      recents: false,
      landscape: false,
      brightness: saved.brightness != null ? saved.brightness : 100,
      volume: saved.volume != null ? saved.volume : 70,
      charging: false,
      airplane: false,
      light: !!saved.light,
      wifi: saved.wifi !== false,
      bt: saved.bt !== false,
      wall: saved.wall || 'w1',
      battery: saved.battery != null ? saved.battery : 88,
      activeApp: null,
      openApps: [],
      toast: '',
      incomingCall: null,
      camFront: false,
      camFlash: false,
      camZoom: 1,
      camFilter: 'none',
      instaTab: 'feed',
      tubeTab: 'feed',
      cart: [],
      orders: saved.orders || [],
      balance: saved.balance != null ? saved.balance : 12500,
      txns: saved.txns || [{ t: 'Opening Credit', amt: 12500, kind: 'in' }],
      activeJob: saved.activeJob || null,
      tickets: saved.tickets || [],
      swRunning: false,
      swStart: 0,
      swAccum: 0,
      installed: saved.installed || APPS.filter(function(a) { return a.pre; }).map(function(a) { return a.id; }),
      notes: saved.notes || ['Check PCMC → Swargate peak timings', 'Try Vaishali dosa on FC Road!'],
      photos: saved.photos || [],
      notifs: saved.notifs || ['Welcome to PuneOS Mobile 2.0! Tap status bar for Quick Settings.'],
      likes: saved.likes || {},
      subs: saved.subs || { 'Maha Metro': true },
      calcExpr: '0',
      localPosts: saved.localPosts || [
        { id: 'p_init', author: 'Aarav Deshmukh', color: '#18b8a8', time: '09:15', text: 'Smooth morning ride on Purple Line from PCMC to Shivajinagar!', likes: ['u1'], comments: ['Totally beats traffic!'] }
      ],
      aiChats: saved.aiChats || {
        chatgpt: [{ me: false, t: 'Offline local assistant ready! Ask about any Pune zone, Shaniwar Wada, Metro lines, or PunePay.' }],
        claude:  [{ me: false, t: 'Offline Claude local simulator (no external API keys exposed).' }],
        gemini:  [{ me: false, t: 'Offline Gemini local helper active! Try asking about railway stations or nightlife.' }]
      }
    };

    var root = document.createElement('div');
    root.className = 'pos-shell';
    root.id = 'puneosShell';
    root.hidden = true;
    document.body.appendChild(root);

    function showToast(txt) {
      state.toast = txt;
      haptic();
      render();
      setTimeout(function() { if (state.toast === txt) { state.toast = ''; if (state.open) render(); } }, 1800);
    }

    function persist() {
      saveStore({
        light: state.light, wifi: state.wifi, bt: state.bt, wall: state.wall,
        brightness: state.brightness, volume: state.volume, battery: state.battery,
        pinCode: state.pinCode, requirePin: state.requirePin,
        balance: state.balance, txns: state.txns.slice(0, 15), orders: state.orders.slice(0, 8),
        activeJob: state.activeJob, tickets: state.tickets.slice(0, 6),
        installed: state.installed, notes: state.notes,
        events: Array.isArray(state.events) ? state.events.slice(0, 20) : undefined,
        photos: state.photos.filter(function(p) { return p && p.url && String(p.url).indexOf('blob:') !== 0; }).slice(0, 8),
        notifs: state.notifs.slice(0, 10), likes: state.likes, subs: state.subs,
        localPosts: state.localPosts.slice(0, 12), aiChats: state.aiChats
      });
    }

    function chargeWallet(label, amount, isCredit) {
      if (!isCredit && state.balance < amount) {
        showToast('Insufficient PunePay balance!');
        return false;
      }
      state.balance += isCredit ? amount : -amount;
      state.txns.unshift({ t: label, amt: amount, kind: isCredit ? 'in' : 'out' });
      state.notifs.unshift((isCredit ? '+₹' : '-₹') + amount + ' · ' + label);
      persist();
      return true;
    }

    var unread = 0;
    function syncBadge() {
      var b = document.getElementById('phoneBadge');
      if (!b) return;
      b.hidden = unread <= 0;
      b.textContent = unread > 9 ? '9+' : String(unread);
    }
    function pushNotif(msg) {
      state.notifs.unshift(simClock() + ' · ' + msg);
      if (state.notifs.length > 16) state.notifs.pop();
      if (!state.open) { unread++; syncBadge(); }
      persist();
    }

    // Persistent Background OS Event & Battery Tick (runs even when phone is tucked away!)
    var _bgTick = 0;
    var BG_EVENTS = [
      'Aarav: Reaching Shivajinagar Metro in 5 min!',
      'PuneriEats: 20% off Vaishali Dosa near FC Road',
      'Maha Metro: Purple & Aqua Lines running on schedule',
      'PuneWeather: Clear Deccan skies ahead'
    ];
    setInterval(function() {
      _bgTick++;
      if (state.charging && state.battery < 100) {
        state.battery = Math.min(100, state.battery + 2);
        persist();
        if (state.open) render();
      } else if (!state.charging && state.battery > 5) {
        state.battery = Math.max(5, state.battery - 0.08);
        if (Math.round(state.battery) === 20 && _bgTick % 10 === 0) pushNotif('Low battery (20%) — open Settings to plug USB-C charger');
      }
      if (_bgTick % 6 === 0 && !state.airplane && game && game.S && game.S.phase !== 'intro') {
        pushNotif(BG_EVENTS[Math.floor(_bgTick / 6) % BG_EVENTS.length]);
      }
    }, 6000);

    function simClock() {
      return D.hms(game.getSimSec ? game.getSimSec() : 36000).slice(0, 5);
    }

    function el(p, tag, cls, txt, fn) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (txt != null) n.textContent = txt;
      if (fn) { n.type = 'button'; n.onclick = function(ev) { haptic(); fn(ev); }; }
      p.appendChild(n);
      return n;
    }

    function launchApp(id) {
      if (state.installed.indexOf(id) < 0) return;
      state.activeApp = id;
      state.drawer = false;
      state.recents = false;
      state.shade = false;
      if (state.openApps.indexOf(id) < 0) state.openApps.push(id);
      render();
    }

    function goHome() {
      state.activeApp = null;
      state.drawer = false;
      state.recents = false;
      state.shade = false;
      render();
    }

    function offlineAiReply(kind, q) {
      var ql = q.toLowerCase();
      if (ql.indexOf('purple') >= 0 || ql.indexOf('pcmc') >= 0) return '[' + kind + '] Purple Line 1 runs PCMC ↔ Swargate (13 stations). Use MetroPass QR inside PuneOS to issue a simulated ticket!';
      if (ql.indexOf('aqua') >= 0 || ql.indexOf('vanaz') >= 0) return '[' + kind + '] Aqua Line 2 runs Vanaz ↔ Ramwadi (16 stations), intersecting at District Court.';
      if (ql.indexOf('shaniwar') >= 0 || ql.indexOf('landmark') >= 0) return '[' + kind + '] Visit Shaniwar Wada, Dagdusheth Ganpati, Aga Khan Palace, Saras Baug, Parvati Hill & Sinhagad Fort via PuneMaps or Atlas!';
      if (ql.indexOf('rail') >= 0) return '[' + kind + '] 7 Central Railway stations are modeled: Pune Junction, Shivajinagar, Hadapsar, Khadki, Dapodi, Pimpri, and Chinchwad.';
      if (ql.indexOf('night') >= 0 || ql.indexOf('club') >= 0) return '[' + kind + '] Check Koregaon Park & Balewadi High Street for breweries, lounges, bowling, and multiplex cinemas.';
      if (ql.indexOf('wallet') >= 0 || ql.indexOf('money') >= 0) return '[' + kind + '] Current PunePay balance: ₹' + state.balance + '. Earn more in PuneWork Jobs!';
      return '[' + kind + ' · Offline] "' + q.slice(0, 52) + '" — Ask about Pune zones, landmarks, Metro, railways, nightlife, or PunePay!';
    }

    function renderAppBody(app, body) {
      if (app.id === 'maps') {
        var mTabs = el(body, 'div'); mTabs.style.display = 'flex'; mTabs.style.gap = '4px'; mTabs.style.flexWrap = 'wrap';
        var mapMode = state.mapMode || 'game';
        el(mTabs, 'button', 'pos-btn ' + (mapMode === 'game' ? 'teal' : 'alt'), 'Game GPS', function() { state.mapMode = 'game'; render(); });
        el(mTabs, 'button', 'pos-btn ' + (mapMode === 'osm' ? 'teal' : 'alt'), '🌐 Live OSM', function() { state.mapMode = 'osm'; render(); });
        el(mTabs, 'button', 'pos-btn alt', 'Google Maps ↗', function() {
          window.open('https://www.google.com/maps/search/?api=1&query=PCMC+Metro+Station+Pune', '_blank', 'noopener,noreferrer');
        });
        if (mapMode === 'osm') {
          if (!state.wifi || state.airplane) {
            el(body, 'div', 'pos-card', 'Turn on Wi-Fi in Quick Settings to load live OpenStreetMap.');
          } else {
            var mIfr = document.createElement('iframe');
            mIfr.src = 'https://www.openstreetmap.org/export/embed.html?bbox=73.74%2C18.51%2C73.88%2C18.67&layer=mapnik';
            mIfr.style.cssText = 'width:100%;height:260px;border:0;border-radius:10px;background:#e5e7eb';
            mIfr.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
            mIfr.setAttribute('referrerpolicy', 'no-referrer');
            body.appendChild(mIfr);
            el(body, 'div', '', 'Live real-world map: Pimpri-Chinchwad & Pune (© OpenStreetMap contributors)').style.fontSize = '9.5px';
          }
          return;
        }
        var sInp = el(body, 'input', 'pos-input'); sInp.placeholder = 'Search Pune zones, landmarks, stations…';
        var mc = el(body, 'canvas'); mc.width = 276; mc.height = 175;
        mc.style.width = '100%'; mc.style.borderRadius = '10px'; mc.style.background = '#0a1420';
        var mg = mc.getContext('2d');
        function drawMiniMap() {
          mg.fillStyle = '#0d1926'; mg.fillRect(0, 0, 276, 175);
          // Grid
          mg.strokeStyle = 'rgba(255,255,255,0.06)'; mg.lineWidth = 1;
          for (var gx = 0; gx < 276; gx += 28) { mg.beginPath(); mg.moveTo(gx, 0); mg.lineTo(gx, 175); mg.stroke(); }
          for (var gy = 0; gy < 175; gy += 28) { mg.beginPath(); mg.moveTo(0, gy); mg.lineTo(276, gy); mg.stroke(); }
          function mapPt(x, z) { return [138 + x * 0.115, 76 + z * 0.082]; }
          // Metro corridors
          mg.strokeStyle = '#9b59d0'; mg.lineWidth = 2.5;
          mg.beginPath(); var p1 = mapPt(0, 0), p2 = mapPt(0, 720); mg.moveTo(p1[0], p1[1]); mg.lineTo(p2[0], p2[1]); mg.stroke();
          mg.strokeStyle = '#00bcd4';
          mg.beginPath(); var a1 = mapPt(-210, 420), a2 = mapPt(570, 420); mg.moveTo(a1[0], a1[1]); mg.lineTo(a2[0], a2[1]); mg.stroke();
          // Landmarks
          if (G.PM_OPENWORLD) {
            mg.fillStyle = '#facc15';
            G.PM_OPENWORLD.LANDMARKS.forEach(function(lm) {
              var lp = mapPt(lm.x, lm.z);
              mg.beginPath(); mg.arc(lp[0], lp[1], 2.2, 0, Math.PI * 2); mg.fill();
            });
          }
          // Live Player GPS dot
          var pp = mapPt(game.S.px || 0, game.S.pz || 0);
          mg.fillStyle = '#22d3ee'; mg.beginPath(); mg.arc(pp[0], pp[1], 4.5, 0, Math.PI * 2); mg.fill();
          mg.strokeStyle = '#fff'; mg.lineWidth = 1.5; mg.stroke();
        }
        drawMiniMap();
        var listBox = el(body, 'div'); listBox.style.display = 'flex'; listBox.style.flexDirection = 'column'; listBox.style.gap = '4px';
        function fillPlaces() {
          listBox.innerHTML = '';
          var q = sInp.value.trim().toLowerCase();
          var targets = [];
          if (G.PM_OPENWORLD) {
            G.PM_OPENWORLD.LANDMARKS.forEach(function(l) { targets.push({ name: l.name, sub: l.zone, x: l.x, z: l.z - 38 }); });
            G.PM_OPENWORLD.RAIL_STATIONS.forEach(function(r) { targets.push({ name: r.name, sub: 'Railway', x: r.x + 12, z: r.z + 18 }); });
            G.PM_OPENWORLD.ZONES.forEach(function(z) { targets.push({ name: z.name, sub: z.group, x: z.x, z: z.z }); });
          }
          targets.filter(function(t) { return !q || t.name.toLowerCase().indexOf(q) >= 0 || t.sub.toLowerCase().indexOf(q) >= 0; })
            .slice(0, 8).forEach(function(t) {
              var c = el(listBox, 'div', 'pos-card');
              c.style.display = 'flex'; c.style.justifyContent = 'space-between'; c.style.alignItems = 'center';
              var info = el(c, 'div');
              el(info, 'div', '', t.name).style.fontWeight = '700';
              el(info, 'div', '', t.sub).style.opacity = '0.68';
              el(c, 'button', 'pos-btn teal', 'Go', function() {
                if (game.teleportTo) game.teleportTo(t.x, t.z, t.name);
                drawMiniMap(); showToast('Navigating to ' + t.name);
              });
            });
        }
        sInp.oninput = fillPlaces; fillPlaces();
      } else if (app.id === 'metro_qr') {
        var st = game.S.stations[Math.min(game.S.stationIdx, game.S.stations.length - 1)];
        el(body, 'div', 'pos-card', 'Maha Metro Simulated Pass · ' + D.LINES[game.S.lineKey].label + '\nStop: ' + st.name);
        el(body, 'button', 'pos-btn teal', 'Buy Single QR Ticket (₹25)', function() {
          if (chargeWallet('Pune Metro Ticket · ' + st.name, 25, false)) {
            state.tickets.unshift({ code: 'PM-' + Math.floor(100000 + Math.random() * 899999), st: st.name, t: simClock() });
            persist(); render();
          }
        });
        state.tickets.slice(0, 2).forEach(function(tk) {
          var c = el(body, 'div', 'pos-card'); c.style.textAlign = 'center';
          var qcv = document.createElement('canvas'); qcv.width = 136; qcv.height = 136;
          qcv.style.borderRadius = '8px';
          drawPseudoQR(qcv, tk.code + '|' + tk.st);
          c.appendChild(qcv);
          el(c, 'div', '', tk.code + ' · ' + tk.st + ' (' + tk.t + ')').style.marginTop = '4px';
        });
      } else if (app.id === 'wallet') {
        var balCard = el(body, 'div', 'pos-card');
        balCard.style.background = 'linear-gradient(135deg, #0284c7, #6d28d9)';
        el(balCard, 'div', '', 'Simulated PunePay Balance').style.fontSize = '10px';
        var bTxt = el(balCard, 'div', '', '₹' + state.balance.toLocaleString('en-IN'));
        bTxt.style.fontSize = '24px'; bTxt.style.fontWeight = '800';
        var qrRow = el(body, 'div'); qrRow.style.display = 'flex'; qrRow.style.gap = '6px';
        el(qrRow, 'button', 'pos-btn teal', 'Scan & Pay ₹40 Chai', function() { chargeWallet('Chai Tapri QR', 40, false); render(); });
        el(qrRow, 'button', 'pos-btn green', '+₹500 Demo Credit', function() { chargeWallet('Demo Top-Up', 500, true); render(); });
        el(body, 'div', '', 'Recent Transactions').style.fontWeight = '700';
        state.txns.slice(0, 6).forEach(function(tx) {
          var r = el(body, 'div', 'pos-card');
          r.style.display = 'flex'; r.style.justifyContent = 'space-between';
          el(r, 'span', '', tx.t);
          var amt = el(r, 'b', '', (tx.kind === 'in' ? '+₹' : '-₹') + tx.amt);
          amt.style.color = tx.kind === 'in' ? '#4ade80' : '#f87171';
        });
      } else if (app.id === 'food') {
        var menu = [
          { n: 'Vaishali Mysore Masala Dosa', p: 165, place: 'FC Road' },
          { n: 'Bedekar Special Misal Pav',   p: 110, place: 'Narayan Peth' },
          { n: 'Garden Vada Pav (2 pcs)',     p: 50,  place: 'Camp' },
          { n: 'Chitale Bakarwadi (250g)',    p: 140, place: 'Sadashiv Peth' },
          { n: 'Kayani Shrewsbury Biscuits',  p: 180, place: 'Camp' }
        ];
        menu.forEach(function(it) {
          var c = el(body, 'div', 'pos-card');
          c.style.display = 'flex'; c.style.justifyContent = 'space-between'; c.style.alignItems = 'center';
          var d = el(c, 'div'); el(d, 'div', '', it.n).style.fontWeight = '700'; el(d, 'div', '', it.place + ' · ₹' + it.p);
          el(c, 'button', 'pos-btn teal', 'Order', function() {
            if (chargeWallet('PuneriEats: ' + it.n, it.p, false)) {
              state.orders.unshift({ n: it.n, p: it.p, t: simClock() });
              persist(); showToast('Order placed! Delivering to ' + (game.S.curZoneName || 'PCMC'));
            }
          });
        });
        if (state.orders.length) {
          var oc = el(body, 'div', 'pos-card');
          el(oc, 'div', '', 'Active Order: ' + state.orders[0].n + ' · Arriving soon').style.fontWeight = '700';
          var bar = el(oc, 'div', 'pos-bar'); el(bar, 'div').style.width = '72%';
        }
      } else if (app.id === 'rides') {
        el(body, 'div', 'pos-card', 'Book a simulated Auto-Rickshaw or AC Cab across Pune + PCMC:');
        [
          ['Shaniwar Wada', 118, 520, 65],
          ['Aga Khan Palace', 495, 323, 120],
          ['Koregaon Park', 330, 420, 110],
          ['Pune Junction', 257, 463, 95],
          ['Hinjawadi Ph 1', -690, -20, 155],
          ['PCMC Station', 16, 26, 40]
        ].forEach(function(dst) {
          var c = el(body, 'div', 'pos-card');
          c.style.display = 'flex'; c.style.justifyContent = 'space-between'; c.style.alignItems = 'center';
          el(c, 'span', '', '🛺 ' + dst[0] + ' · ₹' + dst[3]);
          el(c, 'button', 'pos-btn teal', 'Book', function() {
            if (chargeWallet('PuneCab to ' + dst[0], dst[3], false)) {
              if (game.teleportTo) game.teleportTo(dst[1], dst[2], dst[0]);
              showToast('Auto dropped you at ' + dst[0]);
            }
          });
        });
      } else if (app.id === 'jobs') {
        [
          { r: 'Metro Motorman Shift', co: 'Maha Metro', pay: 1200 },
          { r: 'Full-Stack Dev Sprint', co: 'Hinjawadi Tech', pay: 1800 },
          { r: 'Barista Evening Shift', co: 'KP Roasters', pay: 650 },
          { r: 'Store Inventory Audit', co: 'Ganesh Kirana', pay: 480 }
        ].forEach(function(j) {
          var c = el(body, 'div', 'pos-card');
          el(c, 'div', '', j.r).style.fontWeight = '700';
          el(c, 'div', '', j.co + ' · Pays ₹' + j.pay);
          el(c, 'button', 'pos-btn green', state.activeJob === j.r ? 'Complete & Collect ₹' + j.pay : 'Apply & Work', function() {
            if (state.activeJob === j.r) {
              state.activeJob = null;
              chargeWallet(j.co + ' Payout', j.pay, true);
              showToast('Earned ₹' + j.pay + '!');
            } else {
              state.activeJob = j.r;
              persist(); render();
            }
          });
        });
      } else if (app.id === 'property') {
        [
          ['2BHK Koregaon Park Flat', '₹42,000/mo', 330, 420],
          ['1BHK Sai Residency PCMC', '₹16,500/mo', -32, -2],
          ['3BHK Baner High St Loft', '₹38,000/mo', -340, 280],
          ['Classic Old Pune Wada',   '₹24,000/mo', 110, 615]
        ].forEach(function(pr) {
          var c = el(body, 'div', 'pos-card');
          el(c, 'div', '', pr[0]).style.fontWeight = '700';
          el(c, 'div', '', pr[1]);
          el(c, 'button', 'pos-btn teal', 'Tour Property', function() {
            if (game.teleportTo) game.teleportTo(pr[2], pr[3], pr[0]);
            showToast('Visiting ' + pr[0]);
          });
        });
      } else if (app.id === 'camera' || app.id === 'snappic') {
        var filters = { none: 'none', bw: 'grayscale(100%) contrast(1.1)', warm: 'sepia(32%) saturate(1.2)', cyber: 'hue-rotate(190deg) saturate(1.3)' };
        var ctrl = el(body, 'div'); ctrl.style.display = 'flex'; ctrl.style.gap = '4px'; ctrl.style.flexWrap = 'wrap';
        el(ctrl, 'button', 'pos-btn alt', state.camFront ? 'Selfie (Front)' : 'Rear Cam', function() {
          state.camFront = !state.camFront;
          if (game.S) game.S.faceZoom = state.camFront;
          render();
        });
        el(ctrl, 'button', 'pos-btn alt', 'Zoom ' + state.camZoom + '×', function() { state.camZoom = state.camZoom === 1 ? 1.5 : state.camZoom === 1.5 ? 2 : 1; render(); });
        el(ctrl, 'button', 'pos-btn alt', 'Flash: ' + (state.camFlash ? 'ON' : 'OFF'), function() { state.camFlash = !state.camFlash; render(); });
        var fRow = el(body, 'div'); fRow.style.display = 'flex'; fRow.style.gap = '4px';
        Object.keys(filters).forEach(function(fk) {
          el(fRow, 'button', 'pos-btn ' + (state.camFilter === fk ? 'teal' : 'alt'), fk.toUpperCase(), function() { state.camFilter = fk; render(); });
        });
        var preview = el(body, 'canvas'); preview.width = 272; preview.height = 160;
        preview.style.width = '100%'; preview.style.borderRadius = '10px';
        preview.style.filter = filters[state.camFilter] || 'none';
        try {
          var snapUrl0 = game.captureSnapshot ? game.captureSnapshot() : '';
          if (snapUrl0) {
            var tmpImg = new Image();
            tmpImg.onload = function() {
              var pg = preview.getContext('2d');
              var z = state.camZoom || 1, sw = tmpImg.width / z, sh = tmpImg.height / z;
              pg.filter = filters[state.camFilter] || 'none';
              pg.drawImage(tmpImg, (tmpImg.width - sw) * 0.5, (tmpImg.height - sh) * 0.5, sw, sh, 0, 0, 272, 160);
            };
            tmpImg.src = snapUrl0;
          }
        } catch (_) {}
        el(body, 'button', 'pos-btn teal', '📸 Capture & Save to Gallery', function() {
          try {
            var url = preview.toDataURL('image/jpeg', 0.72);
            state.photos.unshift({ t: simClock(), url: url, filter: state.camFilter });
            state.notifs.unshift('Photo saved to Gallery at ' + simClock());
            persist();
            showToast('Photo saved!');
          } catch (_) {}
        });
        el(body, 'button', 'pos-btn ' + (state.recVideo ? 'red' : 'alt'), state.recVideo ? '⏹ Stop Video Rec' : '🎥 Record 3s Clip', function() {
          var srcC = document.getElementById('c');
          if (!srcC || typeof MediaRecorder === 'undefined' || !srcC.captureStream) {
            showToast('Video recording unsupported in this browser.');
            return;
          }
          if (state.recVideo) return;
          state.recVideo = true;
          render();
          try {
            var chunks = [];
            var stream = srcC.captureStream(15);
            var mr = new MediaRecorder(stream);
            mr.ondataavailable = function(e) { if (e.data && e.data.size) chunks.push(e.data); };
            mr.onstop = function() {
              state.recVideo = false;
              try {
                var blob = new Blob(chunks, { type: 'video/webm' });
                var vurl = URL.createObjectURL(blob);
                state.photos.unshift({ t: simClock(), url: vurl, isVideo: true, filter: 'WEBM' });
                showToast('Saved video clip to Gallery!');
              } catch (_) {}
              render();
            };
            mr.start();
            setTimeout(function() { if (mr.state === 'recording') mr.stop(); }, 2800);
          } catch (_) {
            state.recVideo = false;
            showToast('Unable to start canvas recorder.');
            render();
          }
        });
      } else if (app.id === 'gallery') {
        if (!state.photos.length) el(body, 'div', 'pos-card', 'No photos yet. Use Camera or SnapPulse to capture live 3D views!');
        state.photos.forEach(function(ph, idx) {
          var c = el(body, 'div', 'pos-card');
          if (ph.isVideo) {
            var vid = document.createElement('video');
            vid.src = ph.url; vid.controls = true; vid.style.width = '100%'; vid.style.borderRadius = '8px';
            c.appendChild(vid);
          } else {
            var img = document.createElement('img');
            img.src = ph.url; img.style.width = '100%'; img.style.borderRadius = '8px';
            c.appendChild(img);
          }
          var r = el(c, 'div'); r.style.display = 'flex'; r.style.justifyContent = 'space-between'; r.style.marginTop = '5px';
          el(r, 'span', '', ph.t + ' · ' + (ph.filter || 'RAW'));
          el(r, 'button', 'pos-btn alt', 'Share', function() {
            state.localPosts.unshift({ id: 'ph_' + Date.now(), author: game.S.playerName || 'You', color: '#22d3ee', time: ph.t, text: 'Shot from PuneOS Camera!', img: ph.url, likes: [], comments: [] });
            persist(); showToast('Shared to PuneGram!');
          });
          el(r, 'button', 'pos-btn red', 'Del', function() { state.photos.splice(idx, 1); persist(); render(); });
        });
      } else if (app.id === 'puneify') {
        var cur = music.tracks[music.track % music.tracks.length];
        var pc = el(body, 'div', 'pos-card');
        el(pc, 'div', '', '🎵 ' + cur.title).style.fontWeight = '700';
        el(pc, 'div', '', cur.artist + ' · Output: ' + music.output).style.opacity = '0.72';
        var row = el(pc, 'div'); row.style.display = 'flex'; row.style.gap = '4px'; row.style.marginTop = '8px'; row.style.flexWrap = 'wrap';
        el(row, 'button', 'pos-btn teal', music.playing ? 'Pause' : 'Play', function() { toggleMusic(); render(); });
        el(row, 'button', 'pos-btn alt', 'Next', function() { music.track = (music.track + 1) % music.tracks.length; render(); });
        el(row, 'button', 'pos-btn ' + (music.shuffle ? 'teal' : 'alt'), 'Shuf', function() { music.shuffle = !music.shuffle; render(); });
        el(row, 'button', 'pos-btn ' + (music.repeat ? 'teal' : 'alt'), 'Rpt', function() { music.repeat = !music.repeat; render(); });
        el(row, 'button', 'pos-btn alt', music.output === 'Speaker' ? 'BT Earbuds' : 'Speaker', function() { music.output = music.output === 'Speaker' ? 'BT Earbuds' : 'Speaker'; render(); });
        var vr = el(body, 'input'); vr.type = 'range'; vr.min = 0; vr.max = 100; vr.value = Math.round(music.volume * 100);
        vr.oninput = function() { music.volume = Number(vr.value) / 100; };
        // Third-party Streaming (Spotify Embed + Song Search on Spotify / YouTube Music)
        el(body, 'div', '', 'Stream Any Song (Spotify / YouTube Music)').style.fontSize = '10.5px';
        var spInp = el(body, 'input', 'pos-input'); spInp.placeholder = 'Song name OR Spotify link (open.spotify.com/…)';
        if (state.spotifyQuery) spInp.value = state.spotifyQuery;
        function toSpotifyEmbed(raw) {
          var s = String(raw || '').trim();
          var m = s.match(/open\.spotify\.com\/(track|album|playlist|episode)\/([A-Za-z0-9]+)/i);
          if (m) return 'https://open.spotify.com/embed/' + m[1].toLowerCase() + '/' + m[2];
          var m2 = s.match(/^spotify:(track|album|playlist|episode):([A-Za-z0-9]+)$/i);
          if (m2) return 'https://open.spotify.com/embed/' + m2[1].toLowerCase() + '/' + m2[2];
          return '';
        }
        var spRow = el(body, 'div'); spRow.style.display = 'flex'; spRow.style.gap = '4px'; spRow.style.flexWrap = 'wrap';
        el(spRow, 'button', 'pos-btn green', 'Embed Link', function() {
          var q = spInp.value.trim();
          var emb = toSpotifyEmbed(q);
          if (emb) { state.spotifyEmbed = emb; state.spotifyQuery = q; render(); }
          else {
            window.open('https://open.spotify.com/search/' + encodeURIComponent(q || 'Pune Lo-Fi'), '_blank', 'noopener,noreferrer');
          }
        });
        el(spRow, 'button', 'pos-btn alt', 'Spotify ↗', function() {
          var q = spInp.value.trim();
          window.open(q ? ('https://open.spotify.com/search/' + encodeURIComponent(q)) : 'https://open.spotify.com', '_blank', 'noopener,noreferrer');
        });
        el(spRow, 'button', 'pos-btn alt', 'YT Music ↗', function() {
          var q = spInp.value.trim();
          window.open(q ? ('https://music.youtube.com/search?q=' + encodeURIComponent(q)) : 'https://music.youtube.com', '_blank', 'noopener,noreferrer');
        });
        if (state.spotifyEmbed) {
          var spIfr = document.createElement('iframe');
          spIfr.src = state.spotifyEmbed;
          spIfr.style.cssText = 'width:100%;height:152px;border:0;border-radius:10px;margin-top:4px;background:#121212';
          spIfr.setAttribute('allow', 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture');
          spIfr.setAttribute('loading', 'lazy');
          body.appendChild(spIfr);
          el(body, 'button', 'pos-btn alt', 'Close Spotify Player', function() { state.spotifyEmbed = ''; render(); });
        }
      } else if (app.id === 'instalife') {
        var stStrip = el(body, 'div', 'pos-stories');
        [['You','🧑'],['Aarav','🧑‍💻'],['Priya','👩'],['KP','🍸'],['PCMC','🚇']].forEach(function(s) {
          var sd = el(stStrip, 'div', 'pos-story'); el(sd, 'i', '', s[1]); el(sd, 'span', '', s[0]);
        });
        var pInp = el(body, 'input', 'pos-input'); pInp.placeholder = 'Share an update from Pune…';
        el(body, 'button', 'pos-btn', 'Post to PuneGram', function() {
          var t = pInp.value.trim(); if (!t) return;
          if (net && net.connected) net.send({ type: 'instalife_post', text: t });
          state.localPosts.unshift({ id: 'lp_' + Date.now(), author: game.S.playerName || 'You', color: '#f4249a', time: simClock(), text: t, likes: [], comments: [] });
          persist(); render();
        });
        var posts = (net && net.posts && net.posts.length ? net.posts : []).concat(state.localPosts || []);
        posts.slice(0, 10).forEach(function(p) {
          var c = el(body, 'div', 'pos-card');
          var hdr = el(c, 'div', '', p.author + ' · ' + (p.time || '')); hdr.style.fontWeight = '700';
          hdr.style.color = /^#[0-9a-f]{3,6}$/i.test(String(p.color || '')) ? p.color : '#f4249a';
          if (p.img && /^data:image\/(png|jpeg|webp);base64,/i.test(String(p.img))) {
            var im = document.createElement('img'); im.src = p.img; im.style.width = '100%'; im.style.borderRadius = '7px'; im.style.marginTop = '4px'; c.appendChild(im);
          }
          el(c, 'div', '', p.text).style.margin = '4px 0';
          var liked = Array.isArray(p.likes) && p.likes.indexOf('me') >= 0;
          el(c, 'button', 'pos-btn alt', (liked ? '♥ ' : '♡ ') + (p.likes ? p.likes.length : 0), function() {
            if (!p.likes) p.likes = [];
            var li = p.likes.indexOf('me');
            if (li >= 0) p.likes.splice(li, 1);
            else {
              p.likes.push('me');
              if (net && net.connected) net.send({ type: 'instalife_like', postId: p.id });
            }
            persist(); render();
          });
        });
      } else if (app.id === 'tubeplay') {
        var ytInp = el(body, 'input', 'pos-input'); ytInp.placeholder = 'Paste YouTube link / ID or search…';
        if (state.ytQuery) ytInp.value = state.ytQuery;
        function extractYtId(raw) {
          var s = String(raw || '').trim();
          if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
          var m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
          return m ? m[1] : '';
        }
        var ytBtns = el(body, 'div'); ytBtns.style.display = 'flex'; ytBtns.style.gap = '4px'; ytBtns.style.flexWrap = 'wrap';
        el(ytBtns, 'button', 'pos-btn red', '▶ Watch YT', function() {
          var q = ytInp.value.trim();
          var id = extractYtId(q);
          if (id) { state.ytId = id; state.ytQuery = q; render(); }
          else {
            window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(q || 'Pune Metro'), '_blank', 'noopener,noreferrer');
          }
        });
        el(ytBtns, 'button', 'pos-btn alt', 'YouTube ↗', function() {
          var q = ytInp.value.trim();
          window.open(q ? ('https://www.youtube.com/results?search_query=' + encodeURIComponent(q)) : 'https://www.youtube.com', '_blank', 'noopener,noreferrer');
        });
        if (state.ytId) {
          var ytIfr = document.createElement('iframe');
          ytIfr.src = 'https://www.youtube-nocookie.com/embed/' + state.ytId + '?rel=0';
          ytIfr.style.cssText = 'width:100%;height:175px;border:0;border-radius:10px;background:#000';
          ytIfr.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
          ytIfr.setAttribute('allowfullscreen', 'true');
          body.appendChild(ytIfr);
          el(body, 'button', 'pos-btn alt', 'Close YouTube Player', function() { state.ytId = ''; render(); });
        }
        var tTabs = el(body, 'div'); tTabs.style.display = 'flex'; tTabs.style.gap = '6px';
        el(tTabs, 'button', 'pos-btn ' + (state.tubeTab === 'feed' ? 'teal' : 'alt'), 'Videos', function() { state.tubeTab = 'feed'; render(); });
        el(tTabs, 'button', 'pos-btn ' + (state.tubeTab === 'shorts' ? 'teal' : 'alt'), 'Shorts', function() { state.tubeTab = 'shorts'; render(); });
        var vids = [
          { id: 'v1', ch: 'Maha Metro', title: 'PCMC → Swargate Cab Ride', len: '02:14', col: '#6d28d9' },
          { id: 'v2', ch: 'Pune Foodies', title: 'Vaishali Dosa & Chai Short', len: '00:58', col: '#c84b2c' },
          { id: 'v3', ch: 'Tech Pimpri', title: 'Inside Titagarh Metro Coach', len: '04:05', col: '#0f766e' }
        ];
        var curIdx = typeof state.tubeIdx === 'number' ? state.tubeIdx : (state.tubeTab === 'shorts' ? 1 : 0);
        var curVid = vids[curIdx % vids.length];
        var vc = el(body, 'canvas'); vc.width = 260; vc.height = state.tubeTab === 'shorts' ? 175 : 122; vc.style.width = '100%'; vc.style.borderRadius = '10px'; vc.style.cursor = 'pointer';
        var vg = vc.getContext('2d');
        var vgrad = vg.createLinearGradient(0, 0, 260, vc.height);
        vgrad.addColorStop(0, curVid.col); vgrad.addColorStop(1, '#0f172a');
        vg.fillStyle = vgrad; vg.fillRect(0, 0, 260, vc.height);
        vg.fillStyle = '#fff'; vg.font = '800 14px system-ui'; vg.textAlign = 'center';
        vg.fillText((state.tubePaused ? '⏸ ' : '▶ ') + curVid.title.slice(0, 26), 130, vc.height * 0.44);
        vg.font = '600 10.5px system-ui'; vg.fillStyle = 'rgba(255,255,255,0.82)';
        vg.fillText(curVid.ch + ' · ' + curVid.len + (state.tubePaused ? ' (Paused)' : ' · Playing'), 130, vc.height * 0.62);
        var prog = state.tubeProg || 0.32;
        vg.fillStyle = 'rgba(255,255,255,0.22)'; vg.fillRect(14, vc.height - 12, 232, 4);
        vg.fillStyle = '#ef4444'; vg.fillRect(14, vc.height - 12, 232 * prog, 4);
        vc.onclick = function() {
          state.tubePaused = !state.tubePaused;
          if (!state.tubePaused) state.tubeProg = ((state.tubeProg || 0.32) + 0.14) % 1;
          render();
        };
        vids.forEach(function(v, vi) {
          var c = el(body, 'div', 'pos-card');
          if (vi === curIdx) c.style.borderColor = '#22d3ee';
          var ttl = el(c, 'div', '', (vi === curIdx ? '▶ ' : '') + v.title + ' · ' + v.len);
          ttl.style.fontWeight = '700'; ttl.style.cursor = 'pointer';
          ttl.onclick = function() { state.tubeIdx = vi; state.tubePaused = false; state.tubeProg = 0.08; render(); };
          var r = el(c, 'div'); r.style.display = 'flex'; r.style.gap = '6px'; r.style.marginTop = '5px';
          el(r, 'button', 'pos-btn alt', (state.likes[v.id] ? '♥ Liked' : '♡ Like'), function() { state.likes[v.id] = !state.likes[v.id]; persist(); render(); });
          el(r, 'button', 'pos-btn alt', (state.subs[v.ch] ? 'Subscribed' : 'Subscribe'), function() { state.subs[v.ch] = !state.subs[v.ch]; persist(); render(); });
        });
      } else if (app.id === 'contacts') {
        NPC_CONTACTS.forEach(function(ct) {
          var c = el(body, 'div', 'pos-card');
          c.style.display = 'flex'; c.style.justifyContent = 'space-between'; c.style.alignItems = 'center';
          var d = el(c, 'div'); el(d, 'div', '', ct.name).style.fontWeight = '700'; el(d, 'div', '', ct.role).style.fontSize = '10px';
          el(c, 'button', 'pos-btn green', 'Call', function() { state.incomingCall = ct; render(); });
        });
      } else if (app.id === 'messages' || app.id === 'phone') {
        var players = (net && net.remoteList) ? net.remoteList() : [];
        var modeLbl = (game.S && game.S.partyMode) ? game.S.partyMode.toUpperCase() : 'SQUAD';
        el(body, 'div', 'pos-card', net && net.connected ? ('Online: ' + (players.length + 1) + ' in ' + net.room + ' (' + modeLbl + ')') : 'Offline · Open Multi to join Duo/Trio/Squad (max 100 players/server).');
        if (app.id === 'phone') {
          el(body, 'button', 'pos-btn teal', net && net.micOn ? 'Mute Proximity Voice' : 'Toggle Proximity Voice', function() { if (net && net.toggleMic) net.toggleMic(); render(); });
          el(body, 'button', 'pos-btn green', 'WebRTC Audio Call (Peer)', function() {
            if (game.callManager && players.length) game.callManager.startCall(players[0].id, false);
            else showToast('Connect to multiplayer with a friend to start WebRTC call.');
          });
          el(body, 'button', 'pos-btn alt', 'Test Incoming Call Screen', function() { state.incomingCall = NPC_CONTACTS[0]; render(); });
        }
        el(body, 'button', 'pos-btn alt', state.recVoice ? '⏹ Recording Voice…' : '🎙 Record Voice Note (2s)', function() {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
            showToast('Mic recording unavailable (requires HTTPS/mic).');
            return;
          }
          if (state.recVoice) return;
          state.recVoice = true; render();
          navigator.mediaDevices.getUserMedia({ audio: true }).then(function(stream) {
            var mr = new MediaRecorder(stream), chunks = [];
            mr.ondataavailable = function(e) { if (e.data && e.data.size) chunks.push(e.data); };
            mr.onstop = function() {
              stream.getTracks().forEach(function(t) { t.stop(); });
              state.recVoice = false;
              if (net && net.connected) net.send({ type: 'chat', text: '🎙 [Voice message clip]' });
              state.notifs.unshift('Voice note recorded (' + chunks.length + ' chunk)');
              showToast('Voice note saved!');
            };
            mr.start();
            setTimeout(function() { if (mr.state === 'recording') mr.stop(); }, 2000);
          }).catch(function() {
            state.recVoice = false;
            showToast('Microphone permission denied.');
            render();
          });
        });
        var mInp = el(body, 'input', 'pos-input'); mInp.placeholder = 'CharchaChat message…';
        el(body, 'button', 'pos-btn', 'Send', function() {
          var t = mInp.value.trim(); if (!t) return;
          if (net && net.connected) net.send({ type: 'chat', text: t });
          else state.notifs.unshift('Sent offline: ' + t);
          render();
        });
        ((net && net.chat) ? net.chat.slice(-8) : []).forEach(function(m) {
          el(body, 'div', 'pos-msg-bub ' + (m.fromId === (net && net.id) ? 'me' : 'them'), (m.from ? m.from + ': ' : '') + m.text);
        });
      } else if (app.id === 'weather') {
        var isRain = game.S.weather === 'rain';
        var wc = el(body, 'div', 'pos-card'); wc.style.textAlign = 'center';
        var lw = state.liveWeather;
        if (lw && typeof lw.temp === 'number') {
          el(wc, 'div', '', lw.temp.toFixed(1) + '°C').style.fontSize = '28px';
          el(wc, 'div', '', 'LIVE Pune/PCMC · Wind ' + lw.wind + ' km/h (Open-Meteo)').style.fontSize = '10.5px';
        } else {
          el(wc, 'div', '', isRain ? '🌧 24°C' : '☀ 31°C').style.fontSize = '28px';
          el(wc, 'div', '', (isRain ? 'Pune Monsoon Showers' : 'Clear Deccan Sky') + ' · ' + (game.S.curZoneName || 'PCMC'));
        }
        el(body, 'button', 'pos-btn green', '🌐 Fetch Live Pune Weather', function() {
          if (!state.wifi || state.airplane) { showToast('Turn on Wi-Fi in Quick Settings first!'); return; }
          showToast('Fetching live weather…');
          fetch('https://api.open-meteo.com/v1/forecast?latitude=18.6298&longitude=73.7997&current_weather=true')
            .then(function(r) { return r.json(); })
            .then(function(d) {
              if (d && d.current_weather) {
                state.liveWeather = { temp: d.current_weather.temperature, wind: d.current_weather.windspeed };
                showToast('Live PCMC: ' + d.current_weather.temperature + '°C');
                render();
              } else showToast('Live weather unavailable');
            })
            .catch(function() { showToast('Offline / network blocked'); });
        });
        el(body, 'button', 'pos-btn teal', isRain ? 'Clear Game Weather' : 'Start Monsoon Rain', function() { if (game.toggleWeather) game.toggleWeather(); render(); });
      } else if (app.id === 'clock') {
        var swEl = el(body, 'div', 'pos-card', simClock()); swEl.style.fontSize = '26px'; swEl.style.fontWeight = '800'; swEl.style.textAlign = 'center';
        var curMs = state.swAccum + (state.swRunning ? (performance.now() - state.swStart) : 0);
        el(body, 'div', 'pos-card', 'Stopwatch: ' + (curMs / 1000).toFixed(1) + ' s').style.textAlign = 'center';
        var r2 = el(body, 'div'); r2.style.display = 'flex'; r2.style.gap = '6px';
        el(r2, 'button', 'pos-btn teal', state.swRunning ? 'Pause' : 'Start', function() {
          if (state.swRunning) { state.swAccum += performance.now() - state.swStart; state.swRunning = false; }
          else { state.swStart = performance.now(); state.swRunning = true; }
          render();
        });
        el(r2, 'button', 'pos-btn alt', 'Reset', function() { state.swAccum = 0; state.swRunning = false; render(); });
      } else if (app.id === 'calculator') {
        var disp = el(body, 'div', 'pos-card', state.calcExpr);
        disp.style.fontSize = '22px'; disp.style.fontWeight = '800'; disp.style.textAlign = 'right';
        var grid = el(body, 'div', 'pos-calc-grid');
        function safeEvalCalc(expr) {
          var s = String(expr || '').replace(/\s+/g, '');
          if (!/^[0-9+\-*/().]+$/.test(s)) return 'Err';
          var pos = 0;
          function parseExpr() {
            var v = parseTerm();
            while (pos < s.length && (s[pos] === '+' || s[pos] === '-')) {
              var op = s[pos++]; var r = parseTerm();
              v = op === '+' ? v + r : v - r;
            }
            return v;
          }
          function parseTerm() {
            var v = parseFactor();
            while (pos < s.length && (s[pos] === '*' || s[pos] === '/')) {
              var op = s[pos++]; var r = parseFactor();
              v = op === '*' ? v * r : (r === 0 ? NaN : v / r);
            }
            return v;
          }
          function parseFactor() {
            if (s[pos] === '(') { pos++; var v = parseExpr(); if (s[pos] === ')') pos++; return v; }
            if (s[pos] === '-') { pos++; return -parseFactor(); }
            if (s[pos] === '+') { pos++; return parseFactor(); }
            var st = pos;
            while (pos < s.length && /[0-9.]/.test(s[pos])) pos++;
            if (st === pos) return NaN;
            return parseFloat(s.slice(st, pos));
          }
          var out = parseExpr();
          return (pos === s.length && Number.isFinite(out)) ? String(+out.toPrecision(10)) : 'Err';
        }
        ['7','8','9','/','4','5','6','*','1','2','3','-','C','0','=','+'].forEach(function(ch) {
          el(grid, 'button', 'pos-calc-btn' + ('/*-+='.indexOf(ch) >= 0 ? ' op' : ''), ch, function() {
            if (ch === 'C') state.calcExpr = '0';
            else if (ch === '=') state.calcExpr = safeEvalCalc(state.calcExpr);
            else state.calcExpr = (state.calcExpr === '0' || state.calcExpr === 'Err' || state.calcExpr === 'NaN' || state.calcExpr === 'Infinity') ? ch : state.calcExpr + ch;
            render();
          });
        });
      } else if (app.id === 'notes') {
        var inp = el(body, 'input', 'pos-input'); inp.placeholder = 'Write a note…';
        el(body, 'button', 'pos-btn', 'Save Note', function() { if (inp.value.trim()) { state.notes.unshift(inp.value.trim()); persist(); render(); } });
        state.notes.forEach(function(nt, idx) {
          var c = el(body, 'div', 'pos-card'); c.style.display = 'flex'; c.style.justifyContent = 'space-between'; c.style.alignItems = 'center';
          el(c, 'span', '', nt); el(c, 'button', 'pos-btn alt', '✕', function() { state.notes.splice(idx, 1); persist(); render(); });
        });
      } else if (app.id === 'files') {
        var used = APPS.filter(function(a) { return state.installed.indexOf(a.id) >= 0; }).reduce(function(acc, a) { return acc + a.size; }, 0);
        el(body, 'div', 'pos-card', 'App Storage: ' + used + ' MB / 1024 MB');
        var fBar = el(body, 'div', 'pos-bar'); el(fBar, 'div').style.width = Math.min(100, Math.round(used / 10.24)) + '%';
        [
          ['🖼 Photos & Clips', state.photos.length + ' items', 'gallery'],
          ['📝 Saved Notes', state.notes.length + ' notes', 'notes'],
          ['🎫 Metro QR Tickets', state.tickets.length + ' passes', 'metro_qr'],
          ['🍛 PuneriEats Orders', state.orders.length + ' orders', 'food']
        ].forEach(function(row) {
          var fc = el(body, 'div', 'pos-card'); fc.style.display = 'flex'; fc.style.justifyContent = 'space-between'; fc.style.alignItems = 'center';
          var fi = el(fc, 'div'); el(fi, 'div', '', row[0]).style.fontWeight = '700'; el(fi, 'div', '', row[1]).style.fontSize = '10px';
          el(fc, 'button', 'pos-btn teal', 'Open', function() { launchApp(row[2]); });
        });
      } else if (app.id === 'chatgpt' || app.id === 'claude' || app.id === 'gemini') {
        var hist = state.aiChats[app.id] || [];
        el(body, 'div', '', 'Offline local AI simulator (no API keys exposed)').style.fontSize = '10px';
        hist.forEach(function(m) { el(body, 'div', 'pos-msg-bub ' + (m.me ? 'me' : 'them'), m.t); });
        var q = el(body, 'input', 'pos-input'); q.placeholder = 'Ask ' + app.name + '…';
        el(body, 'button', 'pos-btn', 'Send', function() {
          var txt = q.value.trim(); if (!txt) return;
          hist.push({ me: true, t: txt });
          hist.push({ me: false, t: offlineAiReply(app.name, txt) });
          if (hist.length > 16) hist.splice(0, hist.length - 16);
          state.aiChats[app.id] = hist; persist(); render();
        });
      } else if (app.id === 'search') {
        var s2 = el(body, 'input', 'pos-input'); s2.placeholder = 'Search the REAL web or Pune places…';
        if (state.lastSearchQ) s2.value = state.lastSearchQ;
        var sBtns = el(body, 'div'); sBtns.style.display = 'flex'; sBtns.style.gap = '4px'; sBtns.style.flexWrap = 'wrap';
        el(sBtns, 'button', 'pos-btn teal', '🌐 Search Web', function() {
          var q = s2.value.trim(); if (!q) return;
          if (!state.wifi || state.airplane) { showToast('Turn on Wi-Fi first!'); return; }
          state.lastSearchQ = q;
          showToast('Searching live web…');
          fetch('https://en.wikipedia.org/w/api.php?action=opensearch&limit=5&namespace=0&format=json&origin=*&search=' + encodeURIComponent(q))
            .then(function(r) { return r.json(); })
            .then(function(data) {
              var titles = (data && data[1]) || [], urls = (data && data[3]) || [];
              state.webResults = titles.map(function(t, i) { return { title: t, url: urls[i] || '' }; });
              if (!state.webResults.length) showToast('No Wikipedia matches found');
              render();
            })
            .catch(function() { showToast('Web search blocked/offline'); });
        });
        el(sBtns, 'button', 'pos-btn alt', 'Google ↗', function() {
          var q = s2.value.trim() || 'Pune Metro';
          window.open('https://www.google.com/search?q=' + encodeURIComponent(q), '_blank', 'noopener,noreferrer');
        });
        s2.onkeydown = function(e) {
          if (e.key === 'Enter') {
            var q = s2.value.trim(); if (!q) return;
            state.lastSearchQ = q;
            sBtns.firstChild.click();
          }
        };
        if (Array.isArray(state.webResults) && state.webResults.length) {
          el(body, 'div', '', 'Live Internet Results (Wikipedia)').style.fontSize = '10px';
          state.webResults.forEach(function(wr) {
            var wc2 = el(body, 'div', 'pos-card'); wc2.style.display = 'flex'; wc2.style.justifyContent = 'space-between'; wc2.style.alignItems = 'center';
            el(wc2, 'span', '', wr.title).style.fontWeight = '700';
            var wActs = el(wc2, 'div'); wActs.style.display = 'flex'; wActs.style.gap = '4px';
            el(wActs, 'button', 'pos-btn teal', 'Open', function() {
              state.browserUrl = wr.url;
              launchApp('browser');
            });
            el(wActs, 'button', 'pos-btn alt', '↗', function() {
              window.open(wr.url, '_blank', 'noopener,noreferrer');
            });
          });
        }
        var rb = el(body, 'div'); rb.style.display = 'flex'; rb.style.flexDirection = 'column'; rb.style.gap = '4px';
        function runSearch() {
          rb.innerHTML = '';
          var q = s2.value.trim().toLowerCase();
          var items = [
            { name: 'PCMC Station', sub: 'Metro Hub', x: 16, z: 26 },
            { name: 'Shaniwar Wada', sub: 'Heritage Fort', x: 118, z: 520 },
            { name: 'Aga Khan Palace', sub: 'Landmark', x: 495, z: 323 },
            { name: 'Dagdusheth Ganpati', sub: 'Temple', x: 145, z: 590 },
            { name: 'Pune Junction Railway', sub: 'Railway', x: 257, z: 463 },
            { name: 'Koregaon Park', sub: 'Nightlife', x: 330, z: 420 },
            { name: 'Hinjawadi IT Park', sub: 'West Pune', x: -690, z: -20 }
          ];
          if (G.PM_OPENWORLD && G.PM_OPENWORLD.ZONES) {
            G.PM_OPENWORLD.ZONES.slice(0, 12).forEach(function(z) {
              items.push({ name: z.name, sub: z.group || 'Pune', x: z.x, z: z.z });
            });
          }
          items.filter(function(x) { return !q || x.name.toLowerCase().indexOf(q) >= 0 || x.sub.toLowerCase().indexOf(q) >= 0; })
            .slice(0, 5).forEach(function(it) {
              var sc = el(rb, 'div', 'pos-card'); sc.style.display = 'flex'; sc.style.justifyContent = 'space-between'; sc.style.alignItems = 'center';
              var sd = el(sc, 'div'); el(sd, 'div', '', it.name).style.fontWeight = '700'; el(sd, 'div', '', it.sub).style.fontSize = '10px';
              el(sc, 'button', 'pos-btn teal', 'Go', function() {
                if (game.teleportTo) game.teleportTo(it.x, it.z, it.name);
                showToast('Navigated to ' + it.name);
              });
            });
        }
        s2.oninput = runSearch; runSearch();
      } else if (app.id === 'browser') {
        if (!Array.isArray(state.browserHist)) state.browserHist = [];
        var bUrl = state.browserUrl || 'https://en.m.wikipedia.org/wiki/Pune_Metro';
        var uInp = el(body, 'input', 'pos-input'); uInp.value = bUrl; uInp.placeholder = 'Enter https:// website or pune://status';
        function normUrl(raw) {
          var s = String(raw || '').trim();
          if (!s) return 'pune://status';
          if (/^(https?:|pune:)\/\//i.test(s)) return s;
          if (s.indexOf('.') >= 0 && s.indexOf(' ') < 0) return 'https://' + s;
          return 'https://en.m.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(s);
        }
        function navBrowser(nextUrl) {
          if (bUrl && nextUrl !== bUrl) state.browserHist.push(bUrl);
          if (state.browserHist.length > 20) state.browserHist.shift();
          state.browserUrl = nextUrl;
          render();
        }
        var bActs = el(body, 'div'); bActs.style.display = 'flex'; bActs.style.gap = '4px'; bActs.style.flexWrap = 'wrap';
        el(bActs, 'button', 'pos-btn alt', '◀ Back', function() {
          if (state.browserHist.length) { state.browserUrl = state.browserHist.pop(); render(); }
          else showToast('No previous page');
        });
        el(bActs, 'button', 'pos-btn teal', 'Go', function() { navBrowser(normUrl(uInp.value)); });
        el(bActs, 'button', 'pos-btn green', 'Open Tab ↗', function() {
          var target = normUrl(uInp.value);
          if (/^https?:\/\//i.test(target)) window.open(target, '_blank', 'noopener,noreferrer');
          else showToast('Only https:// sites open externally');
        });
        uInp.onkeydown = function(e) { if (e.key === 'Enter') navBrowser(normUrl(uInp.value)); };
        var bRow = el(body, 'div'); bRow.style.display = 'flex'; bRow.style.gap = '4px'; bRow.style.flexWrap = 'wrap';
        [
          ['Wiki Pune', 'https://en.m.wikipedia.org/wiki/Pune_Metro'],
          ['OSM', 'https://www.openstreetmap.org/export/embed.html?bbox=73.76%2C18.59%2C73.84%2C18.66&layer=mapnik'],
          ['Google ↗', 'EXT:https://www.google.com'],
          ['YouTube ↗', 'EXT:https://www.youtube.com'],
          ['Spotify ↗', 'EXT:https://open.spotify.com'],
          ['Status', 'pune://status']
        ].forEach(function(bm) {
          el(bRow, 'button', 'pos-btn ' + (bUrl === bm[1] ? 'teal' : 'alt'), bm[0], function() {
            if (bm[1].indexOf('EXT:') === 0) window.open(bm[1].slice(4), '_blank', 'noopener,noreferrer');
            else navBrowser(bm[1]);
          });
        });
        if (/^https?:\/\//i.test(bUrl)) {
          if (!state.wifi || state.airplane) {
            el(body, 'div', 'pos-card', 'No internet — turn on Wi-Fi in Quick Settings.');
          } else {
            var ifr = document.createElement('iframe');
            ifr.src = bUrl;
            ifr.style.cssText = 'width:100%;height:265px;border:0;border-radius:10px;background:#fff';
            ifr.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
            ifr.setAttribute('referrerpolicy', 'no-referrer');
            body.appendChild(ifr);
            el(body, 'div', '', 'Note: Sites like Google/YouTube/Instagram block iframe embedding — tap "Open Tab ↗" to view them directly.').style.fontSize = '9.5px';
          }
        } else if (bUrl === 'pune://metro') {
          var line = D && D.LINES && D.LINES[game.S.lineKey];
          el(body, 'div', 'pos-card', 'Line: ' + (line ? line.label : 'Purple') + ' · Speed: ' + Math.round(Math.abs(game.S.v || 0) * 3.6) + ' km/h');
          el(body, 'div', 'pos-card', 'Next Stop: ' + ((game.S.stations && game.S.stations[game.S.stationIdx]) ? game.S.stations[game.S.stationIdx].name : 'PCMC'));
          el(body, 'div', 'pos-card', 'Driver Rank: ' + (game.S.driverRank || 'Trainee') + ' (' + (game.S.driverXp || 0) + ' XP)');
        } else {
          el(body, 'div', 'pos-card', 'pune://status — Purple, Aqua & Pink corridors active.');
          el(body, 'div', 'pos-card', 'District: ' + (game.S.curZoneName || 'PCMC') + ' · Party Mode: ' + ((game.S.partyMode || 'squad').toUpperCase()));
          el(body, 'div', 'pos-card', 'Wallet: ₹' + state.balance.toLocaleString('en-IN') + ' · Photos: ' + state.photos.length + ' · Notes: ' + state.notes.length);
        }
      } else if (app.id === 'calendar') {
        if (!Array.isArray(state.events)) {
          state.events = saved.events || ['08:30 · Morning Rush (6 min headway)', '13:00 · Vaishali Dosa Lunch', '18:00 · KP Sunset & Live Music'];
        }
        var dNow = new Date();
        el(body, 'div', 'pos-card', dNow.toDateString() + ' · Pune Time ' + simClock()).style.fontWeight = '700';
        var evInp = el(body, 'input', 'pos-input'); evInp.placeholder = 'Add event (e.g. 19:00 Chai at PCMC)…';
        el(body, 'button', 'pos-btn teal', 'Add Event', function() {
          var t = evInp.value.trim(); if (!t) return;
          state.events.unshift(t); persist(); render();
        });
        state.events.forEach(function(ev, ei) {
          var ec = el(body, 'div', 'pos-card'); ec.style.display = 'flex'; ec.style.justifyContent = 'space-between'; ec.style.alignItems = 'center';
          el(ec, 'span', '', ev);
          el(ec, 'button', 'pos-btn alt', '✕', function() { state.events.splice(ei, 1); persist(); render(); });
        });
      } else if (app.id === 'settings') {
        el(body, 'button', 'pos-btn alt', 'Theme: ' + (state.light ? 'Light' : 'Dark'), function() { state.light = !state.light; persist(); render(); });
        el(body, 'button', 'pos-btn alt', 'Wallpaper: ' + state.wall.toUpperCase(), function() { state.wall = state.wall === 'w1' ? 'w2' : state.wall === 'w2' ? 'w3' : 'w1'; persist(); render(); });
        el(body, 'button', 'pos-btn ' + (state.charging ? 'green' : 'alt'), state.charging ? '⚡ Charging (Unplug)' : 'Plug USB-C Charger', function() { state.charging = !state.charging; render(); });
        el(body, 'button', 'pos-btn ' + (state.requirePin ? 'teal' : 'alt'), 'PIN Lock (1234): ' + (state.requirePin ? 'ON' : 'OFF'), function() { state.requirePin = !state.requirePin; persist(); render(); });
        el(body, 'button', 'pos-btn alt', state.landscape ? 'Rotate: Portrait' : 'Rotate: Landscape', function() { state.landscape = !state.landscape; render(); });
        el(body, 'button', 'pos-btn alt', 'Lock Phone Now', function() { state.locked = true; goHome(); });
        el(body, 'div', '', 'Screen Brightness (' + state.brightness + '%)');
        var br = el(body, 'input'); br.type = 'range'; br.min = 35; br.max = 100; br.value = state.brightness;
        br.oninput = function() { state.brightness = Number(br.value); root.style.filter = 'brightness(' + (state.brightness / 100) + ')'; persist(); };
        el(body, 'button', 'pos-btn red', 'Reset Phone Data', function() {
          try { localStorage.removeItem('puneos_v2'); } catch (_) {}
          showToast('PuneOS data cleared — reload to reset');
        });
      } else if (app.id === 'store') {
        var usedS = APPS.filter(function(a) { return state.installed.indexOf(a.id) >= 0; }).reduce(function(acc, a) { return acc + a.size; }, 0);
        el(body, 'div', 'pos-card', 'Pune Store · ' + usedS + ' / 1024 MB');
        APPS.forEach(function(a) {
          var inst = state.installed.indexOf(a.id) >= 0;
          var c = el(body, 'div', 'pos-card'); c.style.display = 'flex'; c.style.justifyContent = 'space-between'; c.style.alignItems = 'center';
          var info = el(c, 'div'); el(info, 'div', '', a.icon + ' ' + a.name).style.fontWeight = '700';
          el(info, 'div', '', a.cat + ' · ' + a.size + ' MB').style.fontSize = '9.5px';
          if (a.id === 'store' || a.id === 'settings') el(c, 'span', '', 'Sys');
          else el(c, 'button', 'pos-btn ' + (inst ? 'red' : 'teal'), inst ? 'Remove' : 'Install', function() {
            if (inst) state.installed = state.installed.filter(function(x) { return x !== a.id; });
            else { state.installed.push(a.id); showToast('Installed ' + a.name); }
            persist(); render();
          });
        });
      }
    }

    function render() {
      root.className = 'pos-shell' + (state.light ? ' light' : '') + (state.landscape ? ' landscape' : '');
      root.style.filter = 'brightness(' + (state.brightness / 100) + ')';
      root.innerHTML = '';

      // Physical Side Hardware Buttons (Power + Vol+/Vol-)
      el(root, 'button', 'pos-hw-btn pos-hw-power', '', function() { state.locked = !state.locked; state.pinEntry = ''; render(); });
      el(root, 'button', 'pos-hw-btn pos-hw-volup', '', function() { state.volume = Math.min(100, state.volume + 10); music.volume = state.volume / 100; showToast('Volume ' + state.volume + '%'); });
      el(root, 'button', 'pos-hw-btn pos-hw-voldn', '', function() { state.volume = Math.max(0, state.volume - 10); music.volume = state.volume / 100; showToast('Volume ' + state.volume + '%'); });

      var bezel = el(root, 'div', 'pos-bezel-inner');
      el(bezel, 'div', 'pos-led');
      el(bezel, 'div', 'pos-glass-sheen');

      var status = el(bezel, 'div', 'pos-status', null, function() { state.shade = !state.shade; render(); });
      el(status, 'span', '', simClock());
      var isl = el(status, 'div', 'pos-island'); el(isl, 'div', 'pos-cam-lens');
      el(status, 'span', '', (state.airplane ? '✈ ' : state.wifi ? '5G ' : '') + (state.charging ? '⚡' : '') + Math.round(state.battery) + '%');

      var screen = el(bezel, 'div', 'pos-screen');

      if (state.toast) el(screen, 'div', 'pos-toast', state.toast);

      if (state.incomingCall) {
        var cb = el(screen, 'div', 'pos-call-banner');
        el(cb, 'div', '', 'Incoming Call').style.color = '#22d3ee';
        el(cb, 'div', '', state.incomingCall.name).style.fontSize = '20px';
        el(cb, 'div', '', state.incomingCall.role).style.opacity = '0.75';
        var cr = el(cb, 'div'); cr.style.display = 'flex'; cr.style.gap = '12px';
        el(cr, 'button', 'pos-btn red', 'Decline', function() { state.incomingCall = null; render(); });
        el(cr, 'button', 'pos-btn green', 'Answer', function() {
          var cname = state.incomingCall ? state.incomingCall.name : 'Caller';
          state.incomingCall = null;
          showToast('Connected audio call with ' + cname);
        });
      }

      if (state.shade) {
        var sh = el(screen, 'div', 'pos-shade');
        el(sh, 'div', '', 'Quick Settings & Notifications').style.fontWeight = '700';
        var qg = el(sh, 'div', 'pos-qs-grid');
        el(qg, 'button', 'pos-qs-tile' + (state.wifi ? ' on' : ''), 'Wi-Fi', function() { state.wifi = !state.wifi; render(); });
        el(qg, 'button', 'pos-qs-tile' + (state.bt ? ' on' : ''), 'BT', function() { state.bt = !state.bt; render(); });
        el(qg, 'button', 'pos-qs-tile' + (state.airplane ? ' on' : ''), 'Airplane', function() { state.airplane = !state.airplane; render(); });
        el(qg, 'button', 'pos-qs-tile' + (state.charging ? ' on' : ''), 'Charge', function() { state.charging = !state.charging; render(); });
        el(qg, 'button', 'pos-qs-tile' + (game.S.weather === 'rain' ? ' on' : ''), 'Rain FX', function() { if (game.toggleWeather) game.toggleWeather(); render(); });
        el(qg, 'button', 'pos-qs-tile', 'Rotate', function() { state.landscape = !state.landscape; render(); });
        state.notifs.slice(0, 4).forEach(function(nt) { el(sh, 'div', 'pos-card', nt); });
        el(sh, 'button', 'pos-btn alt', 'Close Shade', function() { state.shade = false; render(); });
      } else if (state.locked) {
        var lw = el(screen, 'div', 'pos-wall ' + state.wall);
        lw.style.justifyContent = 'center'; lw.style.alignItems = 'center';
        var cw = el(lw, 'div', 'pos-clock-w');
        el(cw, 'b', '', simClock());
        el(cw, 'span', '', (game.S.curZoneName || 'PCMC') + ' · PuneOS Mobile 2.0');
        if (state.requirePin) {
          var dots = el(lw, 'div', 'pos-pin-dots');
          for (var p = 0; p < 4; p++) el(dots, 'div', 'pos-pin-dot' + (p < state.pinEntry.length ? ' fill' : ''));
          var pg = el(lw, 'div', 'pos-pin-grid');
          ['1','2','3','4','5','6','7','8','9','C','0','✓'].forEach(function(k) {
            el(pg, 'button', 'pos-calc-btn', k, function() {
              if (k === 'C') state.pinEntry = '';
              else if (k === '✓' || state.pinEntry.length === 3) {
                if (k !== '✓') state.pinEntry += k;
                if (state.pinEntry === state.pinCode) { state.locked = false; state.pinEntry = ''; }
                else { showToast('PIN is ' + state.pinCode); state.pinEntry = ''; }
              } else state.pinEntry += k;
              render();
            });
          });
        } else {
          // 3x3 Pattern Lock (default L-pattern: 1-2-3-6-9 -> '01258')
          if (!state.patEntry) state.patEntry = '';
          el(lw, 'div', '', 'Pattern (tap 1→2→3→6→9)').style.fontSize = '9.5px';
          var patGrid = el(lw, 'div', 'pos-pin-grid');
          for (var pt = 0; pt < 9; pt++) {
            (function(idx) {
              var sel = state.patEntry.indexOf(String(idx)) >= 0;
              var pb = el(patGrid, 'button', 'pos-calc-btn', sel ? '●' : String(idx + 1), function() {
                if (sel) return;
                state.patEntry += String(idx);
                if (state.patEntry === '01258') { state.locked = false; state.patEntry = ''; showToast('Pattern unlocked!'); }
                else if (state.patEntry.length >= 5) { state.patEntry = ''; showToast('Try L-pattern: 1-2-3-6-9'); }
                render();
              });
              if (sel) { pb.style.background = '#22d3ee'; pb.style.color = '#062026'; }
            })(pt);
          }
        }
        el(lw, 'button', 'pos-fp-pad', '☝', function() { state.locked = false; state.pinEntry = ''; state.patEntry = ''; render(); });
        el(lw, 'div', '', state.requirePin ? 'Tap Fingerprint or enter PIN' : 'Tap Fingerprint or draw Pattern').style.fontSize = '10px';
      } else if (state.recents) {
        var rw = el(screen, 'div', 'pos-app');
        el(el(rw, 'div', 'pos-app-head'), 'span', '', 'Recent Apps (' + state.openApps.length + ')');
        var rb = el(rw, 'div', 'pos-app-body');
        if (!state.openApps.length) el(rb, 'div', 'pos-card', 'No background apps open.');
        state.openApps.forEach(function(aid) {
          var a = APPS.filter(function(x) { return x.id === aid; })[0];
          if (!a) return;
          var c = el(rb, 'div', 'pos-card'); c.style.display = 'flex'; c.style.justifyContent = 'space-between';
          el(c, 'button', 'pos-btn alt', a.icon + ' ' + a.name, function() { launchApp(aid); });
          el(c, 'button', 'pos-btn red', '✕', function() { state.openApps = state.openApps.filter(function(x) { return x !== aid; }); render(); });
        });
      } else if (state.activeApp) {
        var app = APPS.filter(function(x) { return x.id === state.activeApp; })[0];
        if (!app) { state.activeApp = null; goHome(); return; }
        var aw = el(screen, 'div', 'pos-app');
        var ah = el(aw, 'div', 'pos-app-head');
        el(ah, 'span', '', app.icon + ' ' + app.name);
        el(ah, 'button', 'pos-btn alt', 'Home', goHome);
        var ab = el(aw, 'div', 'pos-app-body');
        renderAppBody(app, ab);
      } else {
        var hw = el(screen, 'div', 'pos-wall ' + state.wall);
        var hcw = el(hw, 'div', 'pos-clock-w');
        el(hcw, 'b', '', simClock());
        el(hcw, 'span', '', (game.S.curZoneName || 'PCMC') + ' · ₹' + state.balance.toLocaleString('en-IN'));
        var list = APPS.filter(function(a) { return state.installed.indexOf(a.id) >= 0; });
        var gr = el(hw, 'div', 'pos-grid');
        list.forEach(function(a) {
          var btn = el(gr, 'button', 'pos-icon', null, function() { launchApp(a.id); });
          var ic = el(btn, 'i', '', a.icon); ic.style.background = a.bg;
          el(btn, 'span', '', a.name);
        });
        var dock = el(hw, 'div', 'pos-dock');
        ['phone','messages','camera','maps'].forEach(function(did) {
          var a = APPS.filter(function(x) { return x.id === did && state.installed.indexOf(did) >= 0; })[0];
          if (!a) return;
          var btn = el(dock, 'button', 'pos-icon', null, function() { launchApp(did); });
          var ic = el(btn, 'i', '', a.icon); ic.style.background = a.bg; ic.style.width = '36px'; ic.style.height = '36px';
        });
      }

      var nav = el(bezel, 'div', 'pos-navbar');
      el(nav, 'button', 'pos-nav-btn', '◀', goHome);
      el(nav, 'button', 'pos-nav-btn', '●', goHome);
      el(nav, 'button', 'pos-nav-btn', '▢', function() { state.shade = false; state.recents = !state.recents; state.activeApp = null; render(); });
    }

    function setOpen(open) {
      state.open = !!open;
      root.hidden = !state.open;
      if (!state.open && state.camFront) {
        state.camFront = false;
        if (game.S) game.S.faceZoom = false;
      }
      if (state.open) {
        unread = 0;
        syncBadge();
        render();
      }
    }

    return {
      setOpen: setOpen,
      render: render,
      launchApp: launchApp,
      pushNotif: pushNotif,
      getUnread: function() { return unread; },
      isOpen: function() { return state.open; }
    };
  }

  G.PM_PUNEOS = { initPuneOS: initPuneOS, APPS: APPS };
})(window);
