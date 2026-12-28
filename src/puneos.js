// ---------- PuneOS — Interactive Android-Inspired Virtual Smartphone OS (19 Working Apps + Runtime + Store) ----------
(function(G) {
  "use strict";

  var D = G.PM_DATA;

  function loadStore() {
    try { return JSON.parse(localStorage.getItem('puneos_v1') || '{}'); } catch (_) { return {}; }
  }
  function saveStore(st) {
    try { localStorage.setItem('puneos_v1', JSON.stringify(st)); } catch (_) {}
  }

  var APPS = [
    { id: 'tubeplay',   name: 'TubePlay',   icon: '▶',  bg: '#d92626', cat: 'Media',   ver: '2.4', size: 84, pre: true,  perms: ['Audio', 'Network'] },
    { id: 'search',     name: 'Search',     icon: '🔍', bg: '#2563eb', cat: 'Web',     ver: '4.1', size: 42, pre: true,  perms: ['Network'] },
    { id: 'browser',    name: 'Browser',    icon: '🌐', bg: '#0ea5e9', cat: 'Web',     ver: '3.0', size: 68, pre: true,  perms: ['Network'] },
    { id: 'chatgpt',    name: 'GPT Chat',   icon: '💬', bg: '#0f766e', cat: 'AI',      ver: '1.8', size: 32, pre: true,  perms: ['Network'] },
    { id: 'claude',     name: 'Claude AI',  icon: '✨', bg: '#b45309', cat: 'AI',      ver: '1.5', size: 28, pre: true,  perms: ['Network'] },
    { id: 'gemini',     name: 'Gemini AI',  icon: '✦',  bg: '#6d28d9', cat: 'AI',      ver: '2.0', size: 30, pre: true,  perms: ['Network'] },
    { id: 'instalife',  name: 'InstaLife',  icon: '📸', bg: '#db2777', cat: 'Social',  ver: '5.2', size: 96, pre: true,  perms: ['Camera', 'Network'] },
    { id: 'snappic',    name: 'SnapPic',    icon: '👻', bg: '#eab308', cat: 'Social',  ver: '2.1', size: 54, pre: false, perms: ['Camera'] },
    { id: 'puneify',    name: 'Puneify',    icon: '🎵', bg: '#16a34a', cat: 'Media',   ver: '3.3', size: 58, pre: true,  perms: ['Audio'] },
    { id: 'camera',     name: 'Camera',     icon: '📷', bg: '#334155', cat: 'Tools',   ver: '1.9', size: 24, pre: true,  perms: ['Camera', 'Storage'] },
    { id: 'gallery',    name: 'Gallery',    icon: '🖼',  bg: '#0891b2', cat: 'Media',   ver: '2.0', size: 38, pre: true,  perms: ['Storage'] },
    { id: 'messages',   name: 'Messages',   icon: '✉️', bg: '#0284c7', cat: 'Social',  ver: '4.0', size: 22, pre: true,  perms: ['Network', 'Contacts'] },
    { id: 'phone',      name: 'Phone',      icon: '📞', bg: '#15803d', cat: 'Social',  ver: '3.2', size: 18, pre: true,  perms: ['Mic', 'Contacts'] },
    { id: 'maps',       name: 'Maps',       icon: '🗺',  bg: '#059669', cat: 'Transit', ver: '6.1', size: 74, pre: true,  perms: ['Location'] },
    { id: 'calendar',   name: 'Calendar',   icon: '📅', bg: '#dc2626', cat: 'Tools',   ver: '2.2', size: 16, pre: true,  perms: ['Storage'] },
    { id: 'notes',      name: 'Notes',      icon: '📝', bg: '#ca8a04', cat: 'Tools',   ver: '2.5', size: 12, pre: true,  perms: ['Storage'] },
    { id: 'calculator', name: 'Calc',       icon: '🧮', bg: '#475569', cat: 'Tools',   ver: '1.4', size: 8,  pre: true,  perms: [] },
    { id: 'settings',   name: 'Settings',   icon: '⚙️', bg: '#3f3f46', cat: 'System',  ver: '1.0', size: 14, pre: true,  perms: ['System'] },
    { id: 'store',      name: 'Pune Store', icon: '🛍',  bg: '#7c3aed', cat: 'System',  ver: '3.0', size: 36, pre: true,  perms: ['Network', 'Storage'] }
  ];

  // Background Puneify Web Audio Synth Player (independent per player!)
  var music = { playing: false, track: 0, timer: null, ctx: null, tracks: [
    { title: 'Lo-Fi Shivajinagar Rain', artist: 'Pune Beats', notes: [261.6, 329.6, 392.0, 493.9] },
    { title: 'Purple Line Night Ride',  artist: 'Deccan Synth', notes: [220.0, 261.6, 329.6, 392.0] },
    { title: 'Chai Tapri Acoustic',     artist: 'Pimpri Trio', notes: [293.7, 349.2, 440.0, 523.3] }
  ]};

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
      g.gain.setValueAtTime(0.035, music.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0005, music.ctx.currentTime + 0.65);
      osc.connect(g); g.connect(music.ctx.destination);
      osc.start(); osc.stop(music.ctx.currentTime + 0.7);
      step++;
    }, 700);
    return true;
  }

  function initPuneOS(game, net) {
    var saved = loadStore();
    var state = {
      open: false,
      locked: false,
      shade: false,
      drawer: false,
      recents: false,
      light: !!saved.light,
      wifi: saved.wifi !== false,
      bt: saved.bt !== false,
      wall: saved.wall || 'w1',
      battery: 88,
      activeApp: null,
      openApps: [],
      installed: saved.installed || APPS.filter(function(a) { return a.pre; }).map(function(a) { return a.id; }),
      notes: saved.notes || ['Check PCMC -> Swargate peak timings', 'Try Vaishali dosa near station!'],
      photos: saved.photos || [],
      notifs: saved.notifs || ['Welcome to PuneOS! Open Pune Store to manage apps.'],
      likes: saved.likes || {},
      subs: saved.subs || { 'Maha Metro': true },
      history: saved.history || [],
      calcExpr: '0',
      aiChats: saved.aiChats || {
        chatgpt: [{ me: false, t: 'Hi! Offline simulated GPT Chat ready. Ask about Pune Metro, PCMC shops, or schedules!' }],
        claude:  [{ me: false, t: 'Hello! Running offline simulated Claude mode locally (no API key exposed).' }],
        gemini:  [{ me: false, t: 'Hey! Offline Gemini helper active. Ask about lines, fares, or PCMC landmarks!' }]
      }
    };

    var root = document.createElement('div');
    root.className = 'pos-shell' + (state.light ? ' light' : '');
    root.id = 'puneosShell';
    root.hidden = true;
    document.body.appendChild(root);

    function persist() {
      saveStore({
        light: state.light, wifi: state.wifi, bt: state.bt, wall: state.wall,
        installed: state.installed, notes: state.notes, photos: state.photos.slice(-8),
        notifs: state.notifs.slice(-8), likes: state.likes, subs: state.subs,
        history: state.history.slice(-10), aiChats: state.aiChats
      });
    }

    function simClock() {
      return D.hms(game.getSimSec ? game.getSimSec() : 36000).slice(0, 5);
    }

    function el(p, tag, cls, txt, fn) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (txt != null) n.textContent = txt;
      if (fn) { n.type = 'button'; n.onclick = fn; }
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
      if (ql.indexOf('purple') >= 0 || ql.indexOf('pcmc') >= 0 || ql.indexOf('swargate') >= 0)
        return '[' + kind + ' · Offline] Purple Line 1 runs PCMC ↔ Swargate (13 stations, 6 min peak / 10 min off-peak). Exit via Skywalk to reach Vaishali Cafe & Shree Ganesh Kirana!';
      if (ql.indexOf('aqua') >= 0 || ql.indexOf('vanaz') >= 0)
        return '[' + kind + ' · Offline] Aqua Line 2 runs Vanaz ↔ Ramwadi across 16 stations.';
      if (ql.indexOf('rain') >= 0 || ql.indexOf('weather') >= 0)
        return '[' + kind + ' · Offline] Weather is currently ' + (game.S.weather || 'clear') + '. Toggle Rain in Quick Settings (tap the top status bar)!';
      if (ql.indexOf('server') >= 0 || ql.indexOf('multi') >= 0)
        return '[' + kind + ' · Offline] Run `node server/server.js` for 30 Hz authoritative WebSocket multiplayer (up to 5 players, distinct colors & respawn!).';
      return '[' + kind + ' · Offline Simulator] Got "' + q.slice(0, 60) + '". Try asking about Purple Line, PCMC shops, rain, or multiplayer!';
    }

    function renderAppBody(app, body) {
      if (app.id === 'calculator') {
        var disp = el(body, 'div', 'pos-card', state.calcExpr);
        disp.style.fontSize = '24px'; disp.style.fontWeight = '800'; disp.style.textAlign = 'right';
        var grid = el(body, 'div', 'pos-calc-grid');
        ['7','8','9','/','4','5','6','*','1','2','3','-','C','0','=','+'].forEach(function(ch) {
          el(grid, 'button', 'pos-calc-btn' + ('/*-+='.indexOf(ch) >= 0 ? ' op' : ''), ch, function() {
            if (ch === 'C') state.calcExpr = '0';
            else if (ch === '=') {
              try {
                if (/^[0-9+\-*/.() ]+$/.test(state.calcExpr)) {
                  state.calcExpr = String(Function('"use strict";return (' + state.calcExpr + ')')());
                }
              } catch (_) { state.calcExpr = 'Err'; }
            } else {
              state.calcExpr = state.calcExpr === '0' ? ch : state.calcExpr + ch;
            }
            render();
          });
        });
      } else if (app.id === 'notes') {
        var inp = el(body, 'input', 'pos-input');
        inp.placeholder = 'Write a note…';
        el(body, 'button', 'pos-btn', 'Save Note', function() {
          if (inp.value.trim()) { state.notes.unshift(inp.value.trim()); persist(); render(); }
        });
        state.notes.forEach(function(nt, idx) {
          var c = el(body, 'div', 'pos-card');
          c.style.display = 'flex'; c.style.justifyContent = 'space-between'; c.style.alignItems = 'center';
          el(c, 'span', '', nt);
          el(c, 'button', 'pos-btn alt', '✕', function() { state.notes.splice(idx, 1); persist(); render(); });
        });
      } else if (app.id === 'camera' || app.id === 'snappic') {
        el(body, 'div', 'pos-card', app.id === 'snappic' ? 'Capture a live SnapPic straight from the 3D Pune Metro camera!' : 'Live viewfinder connected to game canvas.');
        var preview = el(body, 'canvas');
        preview.width = 260; preview.height = 150;
        preview.style.width = '100%'; preview.style.borderRadius = '10px';
        try {
          var snapUrl0 = game.captureSnapshot ? game.captureSnapshot() : '';
          if (snapUrl0) {
            var tmpImg = new Image();
            tmpImg.onload = function() { preview.getContext('2d').drawImage(tmpImg, 0, 0, 260, 150); };
            tmpImg.src = snapUrl0;
          } else {
            var srcCanvas = document.getElementById('c');
            if (srcCanvas) preview.getContext('2d').drawImage(srcCanvas, 0, 0, 260, 150);
          }
        } catch (_) {}
        el(body, 'button', 'pos-btn teal', app.id === 'snappic' ? '📸 Snap & Save' : 'Take Photo', function() {
          try {
            var url = game.captureSnapshot ? game.captureSnapshot() : '';
            if (!url) {
              var srcCanvas2 = document.getElementById('c');
              url = srcCanvas2 ? srcCanvas2.toDataURL('image/jpeg', 0.55) : '';
            }
            if (url) {
              state.photos.unshift({ t: simClock(), url: url });
              state.notifs.unshift('Photo saved to Gallery at ' + simClock());
              persist();
              render();
            }
          } catch (_) {}
        });
      } else if (app.id === 'gallery') {
        if (!state.photos.length) el(body, 'div', 'pos-card', 'No photos yet. Open Camera or SnapPic to take a snapshot!');
        state.photos.forEach(function(ph) {
          var c = el(body, 'div', 'pos-card');
          var img = document.createElement('img');
          img.src = ph.url; img.style.width = '100%'; img.style.borderRadius = '8px';
          c.appendChild(img);
          el(c, 'div', '', 'Captured · ' + ph.t);
        });
      } else if (app.id === 'puneify') {
        var cur = music.tracks[music.track % music.tracks.length];
        var pc = el(body, 'div', 'pos-card');
        el(pc, 'div', '', '🎵 ' + cur.title).style.fontWeight = '700';
        el(pc, 'div', '', cur.artist).style.opacity = '0.7';
        var row = el(pc, 'div'); row.style.display = 'flex'; row.style.gap = '6px'; row.style.marginTop = '8px';
        el(row, 'button', 'pos-btn teal', music.playing ? 'Pause' : 'Play', function() { toggleMusic(); render(); });
        el(row, 'button', 'pos-btn alt', 'Next Track', function() { music.track = (music.track + 1) % music.tracks.length; render(); });
        el(body, 'div', 'pos-card', 'Music plays independently in the background while you explore PCMC or switch apps!');
      } else if (app.id === 'tubeplay') {
        var vids = [
          { id: 'v1', ch: 'Maha Metro', title: 'PCMC → Swargate Cab Ride', len: '02:14', col: '#8a3fae' },
          { id: 'v2', ch: 'Pune Foodies', title: 'Vaishali Dosa & Chai Short', len: '00:58', col: '#c84b2c' },
          { id: 'v3', ch: 'Tech Pimpri', title: 'Inside Titagarh Metro Coach', len: '04:05', col: '#0f766e' }
        ];
        var vc = el(body, 'canvas'); vc.width = 260; vc.height = 128; vc.style.width = '100%'; vc.style.borderRadius = '10px';
        var g = vc.getContext('2d');
        g.fillStyle = vids[0].col; g.fillRect(0, 0, 260, 128);
        g.fillStyle = '#fff'; g.font = '800 18px system-ui'; g.textAlign = 'center';
        g.fillText('▶ Playing Local Clip', 130, 56);
        g.font = '600 12px system-ui'; g.fillText('(Offline playable canvas preview)', 130, 80);
        vids.forEach(function(v) {
          var c = el(body, 'div', 'pos-card');
          el(c, 'div', '', v.title + ' · ' + v.len).style.fontWeight = '700';
          var r = el(c, 'div'); r.style.display = 'flex'; r.style.gap = '6px'; r.style.marginTop = '5px';
          el(r, 'button', 'pos-btn alt', (state.likes[v.id] ? '♥ Liked' : '♡ Like'), function() { state.likes[v.id] = !state.likes[v.id]; persist(); render(); });
          el(r, 'button', 'pos-btn alt', (state.subs[v.ch] ? 'Subscribed' : 'Subscribe'), function() { state.subs[v.ch] = !state.subs[v.ch]; persist(); render(); });
        });
      } else if (app.id === 'chatgpt' || app.id === 'claude' || app.id === 'gemini') {
        var hist = state.aiChats[app.id] || [];
        var note = el(body, 'div', '', 'Offline local AI simulator (no API keys required)');
        note.style.fontSize = '10px'; note.style.opacity = '0.68';
        hist.forEach(function(m) {
          el(body, 'div', 'pos-msg-bub ' + (m.me ? 'me' : 'them'), m.t);
        });
        var q = el(body, 'input', 'pos-input'); q.placeholder = 'Ask ' + app.name + '…';
        el(body, 'button', 'pos-btn', 'Send', function() {
          var txt = q.value.trim(); if (!txt) return;
          hist.push({ me: true, t: txt });
          hist.push({ me: false, t: offlineAiReply(app.name, txt) });
          if (hist.length > 18) hist.splice(0, hist.length - 18);
          state.aiChats[app.id] = hist;
          persist(); render();
        });
      } else if (app.id === 'instalife') {
        var pInp = el(body, 'input', 'pos-input'); pInp.placeholder = 'Share an update from PCMC…';
        el(body, 'button', 'pos-btn', 'Post to Feed', function() {
          var t = pInp.value.trim(); if (!t) return;
          if (net && net.connected) net.send({ type: 'instalife_post', text: t });
          else {
            state.notifs.unshift('Posted locally: ' + t);
            if (!state.localPosts) state.localPosts = [];
            state.localPosts.unshift({ id: 'lp_' + Date.now(), author: game.S.playerName || 'You', color: '#8a3fae', time: simClock(), text: t, likes: [], comments: [] });
          }
          render();
        });
        var posts = (net && net.posts && net.posts.length ? net.posts : []).concat(state.localPosts || []);
        if (!posts.length) el(body, 'div', 'pos-card', 'No posts yet. Share your Pune Metro journey!');
        posts.slice(0, 12).forEach(function(p) {
          var c = el(body, 'div', 'pos-card');
          var hdr = el(c, 'div', '', p.author + ' · ' + (p.time || ''));
          hdr.style.fontWeight = '700'; hdr.style.color = p.color || '#f4249a';
          el(c, 'div', '', p.text).style.margin = '4px 0';
          el(c, 'button', 'pos-btn alt', '♥ ' + (p.likes ? p.likes.length : 0), function() {
            if (net && net.connected) net.send({ type: 'instalife_like', postId: p.id });
          });
        });
      } else if (app.id === 'messages' || app.id === 'phone') {
        var players = (net && net.remoteList) ? net.remoteList() : [];
        el(body, 'div', 'pos-card', net && net.connected ? ('Connected: ' + (players.length + 1) + '/5 players in room ' + net.room) : 'Offline mode · Start `node server/server.js` for multiplayer DMs & calls!');
        if (app.id === 'phone') {
          el(body, 'button', 'pos-btn teal', net && net.micOn ? 'Mute Proximity Voice' : 'Enable Proximity Voice (WebRTC)', function() {
            if (net && net.toggleMic) net.toggleMic();
            render();
          });
        }
        var mInp = el(body, 'input', 'pos-input'); mInp.placeholder = 'Chat message to room…';
        el(body, 'button', 'pos-btn', 'Send Message', function() {
          var t = mInp.value.trim(); if (!t) return;
          if (net && net.connected) net.send({ type: 'chat', text: t });
          render();
        });
        var chatLog = (net && net.chat) ? net.chat.slice(-10) : [];
        chatLog.forEach(function(m) {
          el(body, 'div', 'pos-msg-bub ' + (m.fromId === (net && net.id) ? 'me' : 'them'), (m.from ? m.from + ': ' : '') + m.text);
        });
      } else if (app.id === 'search') {
        var sInp = el(body, 'input', 'pos-input'); sInp.placeholder = 'Search stations, shops, NPCs…';
        var resBox = el(body, 'div'); resBox.style.display = 'flex'; resBox.style.flexDirection = 'column'; resBox.style.gap = '6px';
        function doSearch() {
          resBox.innerHTML = '';
          var q = sInp.value.trim().toLowerCase();
          var items = [
            'PCMC Station · Purple Line 1', 'Vaishali Dosa & Cafe (Enterable)', 'Shree Ganesh Kirana (Enterable)',
            'PCMC Tech Hub Office (Enterable)', 'Sai Residency Flats (Enterable)', 'Aarav Deshmukh · Software Engineer',
            'Priya Kulkarni · UI Designer', 'Pune Store · Install/Uninstall Apps'
          ].filter(function(x) { return !q || x.toLowerCase().indexOf(q) >= 0; });
          items.forEach(function(it) { el(resBox, 'div', 'pos-card', it); });
        }
        sInp.oninput = doSearch; doSearch();
      } else if (app.id === 'browser') {
        el(body, 'div', 'pos-card', 'pune://metro/status — Purple, Aqua & Pink Lines operating normally. Weather: ' + (game.S.weather || 'clear'));
        el(body, 'div', 'pos-card', 'PCMC Concourse: AFC gates open, TVMs online, Lift & Skywalk open.');
        el(body, 'div', 'pos-card', 'Tip: Toggle Weather or Enter PCMC Buildings from the top bar!');
      } else if (app.id === 'maps') {
        var st = game.S.stations[Math.min(game.S.stationIdx, game.S.stations.length - 1)];
        el(body, 'div', 'pos-card', '📍 Current Line: ' + D.LINES[game.S.lineKey].label);
        el(body, 'div', 'pos-card', 'Next Stop: ' + st.name);
        el(body, 'div', 'pos-card', 'Player Position: X ' + game.S.px.toFixed(1) + ' · Z ' + game.S.pz.toFixed(1) + ' (' + (game.S.zone || 'platform') + ')');
        if (game.teleportZone) {
          var row = el(body, 'div'); row.style.display = 'flex'; row.style.flexWrap = 'wrap'; row.style.gap = '4px';
          [['platform','Platform'],['concourse','Concourse'],['street','Street'],['restaurant','Dosa Cafe'],['grocery','Kirana'],['office','Office'],['apartment','Apt 101']].forEach(function(z) {
            el(row, 'button', 'pos-btn alt', z[1], function() { game.teleportZone(z[0]); });
          });
        }
      } else if (app.id === 'calendar') {
        el(body, 'div', 'pos-card', 'Today · Monday, PCMC Schedule');
        el(body, 'div', 'pos-card', '08:30 · Morning Rush (6 min headway)');
        el(body, 'div', 'pos-card', '13:00 · Lunch at Vaishali Dosa & Cafe');
        el(body, 'div', 'pos-card', '18:00 · Evening Rush · Fountain Park');
      } else if (app.id === 'settings') {
        el(body, 'button', 'pos-btn alt', 'Theme: ' + (state.light ? 'Light Mode' : 'Dark Mode'), function() { state.light = !state.light; persist(); render(); });
        el(body, 'button', 'pos-btn alt', 'Switch Wallpaper', function() {
          state.wall = state.wall === 'w1' ? 'w2' : state.wall === 'w2' ? 'w3' : 'w1';
          persist(); render();
        });
        el(body, 'button', 'pos-btn alt', 'Lock Screen', function() { state.locked = true; goHome(); });
        el(body, 'button', 'pos-btn teal', 'Toggle Rain Weather', function() { if (game.toggleWeather) game.toggleWeather(); render(); });
      } else if (app.id === 'store') {
        var used = APPS.filter(function(a) { return state.installed.indexOf(a.id) >= 0; }).reduce(function(acc, a) { return acc + a.size; }, 0);
        el(body, 'div', 'pos-card', 'Storage: ' + used + ' MB / 1024 MB used');
        APPS.forEach(function(a) {
          var inst = state.installed.indexOf(a.id) >= 0;
          var c = el(body, 'div', 'pos-card');
          c.style.display = 'flex'; c.style.justifyContent = 'space-between'; c.style.alignItems = 'center';
          var info = el(c, 'div');
          el(info, 'div', '', a.icon + ' ' + a.name + ' (v' + a.ver + ')').style.fontWeight = '700';
          el(info, 'div', '', a.cat + ' · ' + a.size + ' MB · Perms: ' + (a.perms.join(', ') || 'None')).style.fontSize = '10px';
          if (a.id === 'store' || a.id === 'settings') {
            el(c, 'span', '', 'System');
          } else {
            el(c, 'button', 'pos-btn ' + (inst ? 'red' : 'teal'), inst ? 'Remove' : 'Install', function() {
              if (inst) state.installed = state.installed.filter(function(x) { return x !== a.id; });
              else { state.installed.push(a.id); state.notifs.unshift('Installed ' + a.name + ' from Pune Store!'); }
              persist(); render();
            });
          }
        });
      }
    }

    function render() {
      root.className = 'pos-shell' + (state.light ? ' light' : '');
      root.innerHTML = '';

      var status = el(root, 'div', 'pos-status', null, function() { state.shade = !state.shade; render(); });
      el(status, 'span', '', simClock());
      el(status, 'div', 'pos-island');
      el(status, 'span', '', (state.wifi ? '📶 ' : '') + state.battery + '%');

      var screen = el(root, 'div', 'pos-screen');

      if (state.shade) {
        var sh = el(screen, 'div', 'pos-shade');
        el(sh, 'div', '', 'Quick Settings & Notifications').style.fontWeight = '700';
        var qg = el(sh, 'div', 'pos-qs-grid');
        el(qg, 'button', 'pos-qs-tile' + (state.wifi ? ' on' : ''), 'Wi-Fi', function() { state.wifi = !state.wifi; persist(); render(); });
        el(qg, 'button', 'pos-qs-tile' + (state.bt ? ' on' : ''), 'Bluetooth', function() { state.bt = !state.bt; persist(); render(); });
        el(qg, 'button', 'pos-qs-tile' + (!state.light ? ' on' : ''), 'Dark Mode', function() { state.light = !state.light; persist(); render(); });
        el(qg, 'button', 'pos-qs-tile' + (game.S.weather === 'rain' ? ' on' : ''), 'Rain FX', function() { if (game.toggleWeather) game.toggleWeather(); render(); });
        el(qg, 'button', 'pos-qs-tile' + (music.playing ? ' on' : ''), 'Puneify', function() { toggleMusic(); render(); });
        el(qg, 'button', 'pos-qs-tile', 'Close', function() { state.shade = false; render(); });
        state.notifs.slice(0, 5).forEach(function(nt) { el(sh, 'div', 'pos-card', nt); });
      } else if (state.locked) {
        var lw = el(screen, 'div', 'pos-wall ' + state.wall);
        lw.style.justifyContent = 'center'; lw.style.alignItems = 'center';
        var cw = el(lw, 'div', 'pos-clock-w');
        el(cw, 'b', '', simClock());
        el(cw, 'span', '', 'PuneOS · Mon, PCMC Station');
        el(lw, 'button', 'pos-btn teal', 'Swipe / Tap to Unlock', function() { state.locked = false; render(); });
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
        el(hcw, 'span', '', (D.LINES[game.S.lineKey].label) + ' · ' + (game.S.weather === 'rain' ? '🌧 Rain' : '☀ Clear'));
        var list = APPS.filter(function(a) { return state.installed.indexOf(a.id) >= 0; });
        var gr = el(hw, 'div', 'pos-grid');
        list.forEach(function(a) {
          var btn = el(gr, 'button', 'pos-icon', null, function() { launchApp(a.id); });
          var ic = el(btn, 'i', '', a.icon); ic.style.background = a.bg;
          el(btn, 'span', '', a.name);
        });
        var dock = el(hw, 'div', 'pos-dock');
        ['phone','messages','camera','store'].forEach(function(did) {
          var a = APPS.filter(function(x) { return x.id === did; })[0];
          if (!a) return;
          var btn = el(dock, 'button', 'pos-icon', null, function() { launchApp(did); });
          var ic = el(btn, 'i', '', a.icon); ic.style.background = a.bg; ic.style.width = '38px'; ic.style.height = '38px';
        });
      }

      var nav = el(root, 'div', 'pos-navbar');
      el(nav, 'button', 'pos-nav-btn', '◀', goHome);
      el(nav, 'button', 'pos-nav-btn', '●', goHome);
      el(nav, 'button', 'pos-nav-btn', '▢', function() { state.recents = !state.recents; state.activeApp = null; render(); });
    }

    function setOpen(open) {
      state.open = !!open;
      root.hidden = !state.open;
      if (state.open) render();
    }

    return { setOpen: setOpen, render: render, launchApp: launchApp, isOpen: function() { return state.open; } };
  }

  G.PM_PUNEOS = { initPuneOS: initPuneOS, APPS: APPS };
})(window);
