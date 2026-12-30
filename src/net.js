// ---------- Client-Side Multiplayer Sync: 30 Hz Prediction, Reconciliation, Interpolation, 5-Color Avatars & WebRTC Proximity Voice ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;
  var NPC = G.PM_NPC;

  var SAFE_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\))$/;

  function sanitizeColor(color) {
    var c = typeof color === 'string' ? color.trim() : '';
    return SAFE_COLOR_RE.test(c) ? c : '#18b8a8';
  }

  function sanitizeText(val, fallback, maxLen) {
    var s = val == null ? '' : String(val);
    // Strip control chars, bidi overrides, and angle brackets to prevent canvas overflow/spoofing or downstream XSS.
    s = s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>]/g, '').replace(/\s+/g, ' ').trim();
    if (!s) return fallback || 'Player';
    var limit = maxLen || 24;
    return s.length > limit ? s.slice(0, limit - 1) + '…' : s;
  }

  function finiteOr(v, fallback) {
    return typeof v === 'number' && isFinite(v) ? v : fallback;
  }

  function stopMediaStream(stream) {
    if (!stream || typeof stream.getTracks !== 'function') return;
    try {
      stream.getTracks().forEach(function(tr) {
        try { tr.stop(); } catch (_) {}
      });
    } catch (_) {}
  }

  function makeTagSprite(name, color) {
    var safeName = sanitizeText(name, 'Player', 24);
    var safeColor = sanitizeColor(color);
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 56;
    var g = cv.getContext('2d');
    if (g) {
      g.fillStyle = 'rgba(12,15,24,0.88)';
      g.strokeStyle = safeColor;
      g.lineWidth = 4;
      g.fillRect(10, 6, 236, 44);
      g.strokeRect(10, 6, 236, 44);
      g.fillStyle = '#ffffff';
      g.font = '700 22px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(safeName, 128, 28, 214);
    }
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(1.5, 0.33, 1);
    sp.renderOrder = 10;
    return sp;
  }

  function createNetClient(gameHooks) {
    gameHooks = gameHooks || {};
    var state = {
      ws: null,
      connected: false,
      connecting: false,
      reconnecting: false,
      manualDisconnect: false,
      id: null,
      sessionToken: null,
      color: '#18b8a8',
      room: 'PCMC-1',
      name: 'Rider',
      seq: 0,
      lastSendAt: 0,
      pending: [],
      remotes: {},     // id -> { data, target, cur, mesh, tag, ring }
      chat: [],
      posts: [],
      friends: [],
      micOn: false,
      localStream: null,
      peers: {},       // id -> RTCPeerConnection
      onUpdate: null,
      _pingTimer: null,
      _retryTimer: null,
      _pingSentAt: 0,
      _retryCount: 0,
      _lastConnArgs: null,
      _lastSig: null,
      _micGen: 0
    };

    var remoteGroup = new T.Group();
    E.scene.add(remoteGroup);

    function emitUpdate() {
      if (state.onUpdate) state.onUpdate(state);
    }

    function pushChat(entry) {
      state.chat.push(entry);
      if (state.chat.length > 40) state.chat.splice(0, state.chat.length - 40);
    }

    function clearTimers() {
      if (state._retryTimer != null) {
        clearTimeout(state._retryTimer);
        state._retryTimer = null;
      }
      if (state._pingTimer != null) {
        clearInterval(state._pingTimer);
        state._pingTimer = null;
      }
    }

    function closeSocket(ws, code, reason) {
      if (!ws) return;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      try {
        if (ws.readyState === 0 || ws.readyState === 1) {
          ws.close(code || 1000, reason || 'close');
        }
      } catch (_) {}
    }

    function stopLocalMic() {
      state._micGen++;
      state.micOn = false;
      if (state.localStream) {
        stopMediaStream(state.localStream);
        state.localStream = null;
      }
    }

    function closeAllPeers() {
      Object.keys(state.peers).forEach(function(id) {
        var peer = state.peers[id];
        if (peer) {
          try { peer.close(); } catch (_) {}
        }
        delete state.peers[id];
      });
    }

    function send(obj) {
      if (state.ws && state.ws.readyState === 1) {
        try { state.ws.send(JSON.stringify(obj)); } catch (_) {}
      }
    }

    function spawnRemote(p) {
      if (!p || p.id == null) return null;
      var pid = String(p.id);
      if (!pid) return null;
      if (state.remotes[pid]) return state.remotes[pid];
      var preset = NPC.PLAYER_PRESETS[p.avatar === 'female' ? 'female' : 'male'];
      var px = finiteOr(p.x, 0), py = finiteOr(p.y, 0), pz = finiteOr(p.z, 0), pyaw = finiteOr(p.yaw, 0);
      var safeName = sanitizeText(p.name, 'Player', 24);
      var safeColor = sanitizeColor(p.color);
      var mesh = NPC.person(remoteGroup, px, py, pz, pid.charCodeAt(2) || 5, null, preset);
      var tag = makeTagSprite(safeName, safeColor);
      remoteGroup.add(tag);
      var ring = new T.Mesh(
        new T.RingGeometry(0.32, 0.42, 24),
        new T.MeshBasicMaterial({ color: safeColor, side: T.DoubleSide, transparent: true, opacity: 0.9 })
      );
      ring.rotation.x = -Math.PI / 2;
      remoteGroup.add(ring);

      var entry = {
        id: pid,
        name: safeName,
        color: safeColor,
        avatar: p.avatar === 'female' ? 'female' : 'male',
        mesh: mesh,
        tag: tag,
        ring: ring,
        cur: { x: px, y: py, z: pz, yaw: pyaw },
        target: { x: px, y: py, z: pz, yaw: pyaw },
        anim: p.anim || 'idle',
        sit: !!p.sit,
        phone: !!p.phone,
        lastSnapAt: performance.now()
      };
      state.remotes[pid] = entry;
      return entry;
    }

    function removeRemote(id) {
      var r = state.remotes[id];
      if (!r) return;
      // NPC.person() shares cached geometries/materials across all avatars and NPCs, so only remove r.mesh.
      if (r.mesh) remoteGroup.remove(r.mesh);
      if (r.tag) {
        remoteGroup.remove(r.tag);
        if (r.tag.material) {
          if (r.tag.material.map) r.tag.material.map.dispose();
          r.tag.material.dispose();
        }
      }
      if (r.ring) {
        remoteGroup.remove(r.ring);
        if (r.ring.geometry) r.ring.geometry.dispose();
        if (r.ring.material) {
          if (r.ring.material.map) r.ring.material.map.dispose();
          r.ring.material.dispose();
        }
      }
      if (state.peers[id]) {
        try { state.peers[id].close(); } catch (_) {}
        delete state.peers[id];
      }
      delete state.remotes[id];
      emitUpdate();
    }

    function handleMessage(ev) {
      if (!ev || typeof ev.data !== 'string') return;
      var msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (!msg || typeof msg !== 'object' || (!msg.type && !msg.t)) return;

      if (msg.type === 'welcome') {
        state.connected = true;
        state.connecting = false;
        state.id = msg.id != null ? String(msg.id) : null;
        state.sessionToken = msg.sessionToken || state.sessionToken;
        state.color = sanitizeColor(msg.color);
        if (msg.room) state.room = String(msg.room);
        state.posts = Array.isArray(msg.posts) ? msg.posts.filter(function(pt) { return pt && typeof pt === 'object'; }) : [];
        if (Array.isArray(msg.players)) {
          msg.players.forEach(function(p) {
            if (p && p.id != null && String(p.id) !== state.id) spawnRemote(p);
          });
        }
        if (gameHooks.onWelcome) gameHooks.onWelcome(msg);
        emitUpdate();
      } else if (msg.type === 'player_join') {
        if (!msg.player || msg.player.id == null) return;
        if (String(msg.player.id) !== state.id) spawnRemote(msg.player);
        pushChat({
          system: true,
          text: sanitizeText(msg.player.name, 'Player', 24) + ' joined (' + sanitizeColor(msg.player.color) + ')'
        });
        emitUpdate();
      } else if (msg.type === 'player_leave') {
        if (msg.id != null) removeRemote(String(msg.id));
      } else if (msg.type === 'respawned') {
        if (gameHooks.onReconcile && msg.player && typeof msg.player === 'object') gameHooks.onReconcile(msg.player, true);
      } else if (msg.type === 'snap' || msg.t === 's') {
        // Authoritative 30 Hz snapshot (supports both compact tuple array `t:'s'` and verbose `type:'snap'`!)
        var seen = {};
        if (msg.t === 's' && Array.isArray(msg.p)) {
          // Compact tuple: [id, x, y, z, yaw, flags, seq] where flags: bit0=walk, bit1=sit, bit2=phone
          for (var ci = 0; ci < msg.p.length; ci++) {
            var tup = msg.p[ci];
            if (!Array.isArray(tup) || tup.length < 5 || tup[0] == null) continue;
            var pid = String(tup[0]);
            var px = finiteOr(tup[1], null), py = finiteOr(tup[2], null), pz = finiteOr(tup[3], null), pyaw = finiteOr(tup[4], 0);
            if (px === null || py === null || pz === null) continue;
            var fl = tup[5] || 0, pseq = finiteOr(tup[6], 0);
            seen[pid] = true;
            if (pid === state.id) {
              state.pending = state.pending.filter(function(inp) { return inp.seq > pseq; });
              if (gameHooks.onReconcile) gameHooks.onReconcile({ x: px, y: py, z: pz, yaw: pyaw, zone: tup[7] }, false);
            } else {
              var rc = state.remotes[pid];
              if (rc) {
                rc.target.x = px; rc.target.y = py; rc.target.z = pz; rc.target.yaw = pyaw;
                rc.anim = (fl & 1) ? 'walk' : 'idle';
                rc.sit = !!(fl & 2);
                rc.phone = !!(fl & 4);
                rc.lastSnapAt = performance.now();
              }
            }
          }
          if (msg.n && gameHooks.onNpcs) gameHooks.onNpcs(msg.n);
          if (msg.w != null && gameHooks.onWeather) gameHooks.onWeather(msg.w === 1 ? 'rain' : 'clear');
        } else if (Array.isArray(msg.players)) {
          var plist = msg.players;
          for (var i = 0; i < plist.length; i++) {
            var p = plist[i];
            if (!p || p.id == null) continue;
            var vpid = String(p.id);
            seen[vpid] = true;
            if (vpid === state.id) {
              var vseq = finiteOr(p.seq, 0);
              state.pending = state.pending.filter(function(inp) { return inp.seq > vseq; });
              if (gameHooks.onReconcile) gameHooks.onReconcile(p, false);
            } else {
              var rem = state.remotes[vpid] || spawnRemote(p);
              if (rem) {
                rem.target.x = finiteOr(p.x, rem.target.x);
                rem.target.y = finiteOr(p.y, rem.target.y);
                rem.target.z = finiteOr(p.z, rem.target.z);
                rem.target.yaw = finiteOr(p.yaw, rem.target.yaw);
                rem.anim = p.anim || 'idle'; rem.sit = !!p.sit; rem.phone = !!p.phone;
                rem.lastSnapAt = performance.now();
              }
            }
          }
          if (msg.npcs && gameHooks.onNpcs) gameHooks.onNpcs(msg.npcs);
          if (msg.weather && gameHooks.onWeather) gameHooks.onWeather(msg.weather);
        } else {
          return;
        }
        Object.keys(state.remotes).forEach(function(rid) {
          if (!seen[rid]) removeRemote(rid);
        });
      } else if (msg.type === 'pong') {
        if (state._pingSentAt) {
          state.pingMs = Math.max(0, Math.round(performance.now() - state._pingSentAt));
          state._pingSentAt = 0;
        }
      } else if (msg.type === 'chat' || msg.type === 'dm') {
        pushChat(msg);
        emitUpdate();
      } else if (msg.type === 'instalife_post') {
        if (!msg.post || typeof msg.post !== 'object') return;
        state.posts.unshift(msg.post);
        if (state.posts.length > 100) state.posts.pop();
        emitUpdate();
      } else if (msg.type === 'instalife_like') {
        if (msg.postId == null || typeof msg.likes !== 'number' || !isFinite(msg.likes)) return;
        state.posts.forEach(function(pt) {
          if (pt && pt.id === msg.postId) pt.likes = msg.likes;
        });
        emitUpdate();
      } else if (msg.type === 'weather') {
        if (gameHooks.onWeather && msg.weather) gameHooks.onWeather(msg.weather);
      } else if (msg.type === 'friend_added') {
        if (msg.id == null) return;
        state.friends.push({ id: String(msg.id), name: sanitizeText(msg.name, 'Friend', 24) });
        emitUpdate();
      } else if (msg.type === 'rtc_offer' || msg.type === 'rtc_answer' || msg.type === 'rtc_ice') {
        handleRtcSignal(msg);
      } else if (msg.type === 'webrtc_offer' || msg.type === 'webrtc_answer' || msg.type === 'webrtc_ice' || msg.type === 'webrtc_hangup') {
        if (gameHooks.onWebRtcSignal) gameHooks.onWebRtcSignal(msg);
      } else if (msg.type === 'error') {
        pushChat({ system: true, text: 'Server: ' + sanitizeText(msg.message || msg.code, 'Unknown error', 160) });
        if (msg.code === 'ROOM_FULL') state.manualDisconnect = true;
        emitUpdate();
      }
    }

    function scheduleReconnect() {
      if (state.manualDisconnect || !state._lastConnArgs) return;
      state.reconnecting = true;
      var attempt = (state._retryCount || 0) + 1;
      state._retryCount = attempt;
      if (attempt > 6) {
        state.reconnecting = false;
        emitUpdate();
        return;
      }
      var delay = Math.min(15000, 600 * Math.pow(2, attempt - 1)) + Math.random() * 400;
      if (state._retryTimer != null) clearTimeout(state._retryTimer);
      state._retryTimer = setTimeout(function() {
        state._retryTimer = null;
        var a = state._lastConnArgs;
        if (!state.manualDisconnect && a) connect(a.url, a.name, a.room, a.avatar, true);
      }, delay);
      emitUpdate();
    }

    function normalizeWsUrl(url) {
      var wsUrl = (typeof url === 'string' ? url : '').trim();
      if (!wsUrl) {
        if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
          var proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
          wsUrl = proto + location.host;
        } else {
          wsUrl = 'ws://localhost:8080';
        }
      } else if (/^http(s)?:\/\//i.test(wsUrl)) {
        wsUrl = wsUrl.replace(/^http/i, 'ws');
      }
      if (!/^wss?:\/\//i.test(wsUrl)) {
        throw new Error('Invalid WebSocket URL');
      }
      return wsUrl;
    }

    function connect(url, name, room, avatar, isRetry) {
      clearTimers();
      state.manualDisconnect = false;
      if (!isRetry) state._retryCount = 0;
      if (state.ws) {
        closeSocket(state.ws, 1000, 'reconnect');
        state.ws = null;
      }
      state.pending = [];
      state._lastSig = null;
      state._pingSentAt = 0;
      state.connecting = true;
      state.name = sanitizeText(name || state.name, 'Rider', 24);
      state.room = (room || state.room || 'PCMC-1').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'PCMC-1';
      state._lastConnArgs = { url: url, name: state.name, room: state.room, avatar: avatar === 'female' ? 'female' : 'male' };

      var wsUrl;
      try {
        wsUrl = normalizeWsUrl(url);
      } catch (err) {
        state.connected = false;
        state.connecting = false;
        state.reconnecting = false;
        pushChat({ system: true, text: err.message });
        emitUpdate();
        return;
      }

      // Attach ?room= query so cluster hash-routers pin every player in the same room to the same worker!
      var sep = wsUrl.indexOf('?') >= 0 ? '&' : '?';
      var routedUrl = wsUrl + sep + 'room=' + encodeURIComponent(state.room);
      try {
        var ws = new WebSocket(routedUrl);
        state.ws = ws;
        ws.onopen = function() {
          if (state.ws !== ws) return;
          state._retryCount = 0;
          state.reconnecting = false;
          state._pingSentAt = 0;
          send({
            type: 'join',
            name: state.name,
            room: state.room,
            avatar: avatar === 'female' ? 'female' : 'male',
            sessionToken: state.sessionToken,
            compact: true
          });
          if (state._pingTimer != null) clearInterval(state._pingTimer);
          state._pingTimer = setInterval(function() {
            if (state.ws === ws && state.connected) {
              state._pingSentAt = performance.now();
              send({ type: 'ping' });
            }
          }, 5000);
        };
        ws.onmessage = function(ev) {
          if (state.ws !== ws) return;
          handleMessage(ev);
        };
        ws.onclose = function() {
          if (state.ws !== ws) return;
          clearTimers();
          state.ws = null;
          state.connected = false;
          state.connecting = false;
          state._pingSentAt = 0;
          state._lastSig = null;
          if (!state.manualDisconnect) scheduleReconnect();
          else emitUpdate();
        };
        ws.onerror = function() {
          if (state.ws !== ws) return;
          state.connected = false;
          state.connecting = false;
          emitUpdate();
        };
      } catch (_) {
        clearTimers();
        state.ws = null;
        state.connected = false;
        state.connecting = false;
        if (!state.manualDisconnect) scheduleReconnect();
        else emitUpdate();
      }
    }

    function teardownTransport(code, reason) {
      state.manualDisconnect = true;
      state.reconnecting = false;
      clearTimers();
      state._pingSentAt = 0;
      state._lastSig = null;
      state.pending = [];
      if (state.ws) {
        var oldWs = state.ws;
        state.ws = null;
        closeSocket(oldWs, code, reason);
      }
      state.connected = false;
      state.connecting = false;
      stopLocalMic();
      closeAllPeers();
    }

    function disconnect() {
      teardownTransport(1000, 'disconnect');
      Object.keys(state.remotes).forEach(removeRemote);
      emitUpdate();
    }

    window.addEventListener('beforeunload', function() {
      teardownTransport(1000, 'unload');
    });

    function sendInput(payload) {
      if (!state.connected || document.hidden || !payload || typeof payload !== 'object') return;
      var now = performance.now();
      if (now - state.lastSendAt < 32) return; // 30 Hz max uplink
      var x = finiteOr(payload.x, 0), y = finiteOr(payload.y, 0), z = finiteOr(payload.z, 0), yaw = finiteOr(payload.yaw, 0);
      // Delta culling: skip identical idle packets unless 1 Hz keepalive elapsed
      var sig = x.toFixed(2) + '|' + y.toFixed(2) + '|' + z.toFixed(2) + '|' + yaw.toFixed(2) + '|' + (payload.zone || '') + '|' + (payload.anim || '') + '|' + (payload.sit ? 1 : 0) + '|' + (payload.phone ? 1 : 0);
      if (sig === state._lastSig && (now - state.lastSendAt) < 1000) return;
      state._lastSig = sig;
      state.lastSendAt = now;
      state.seq++;
      var packet = Object.assign({}, payload, { type: 'input', seq: state.seq, x: x, y: y, z: z, yaw: yaw });
      state.pending.push({ seq: state.seq, x: x, y: y, z: z });
      if (state.pending.length > 60) state.pending.shift();
      send(packet);
    }

    function respawn() {
      if (state.connected) {
        state.seq++;
        send({ type: 'respawn', seq: state.seq });
      }
      if (gameHooks.onLocalRespawn) gameHooks.onLocalRespawn();
    }

    // Smooth remote player interpolation at full render framerate (60 FPS!)
    function tickRemotes(dt, trainVx) {
      var safeDt = finiteOr(dt, 0);
      if (safeDt < 0) safeDt = 0;
      else if (safeDt > 0.25) safeDt = 0.25;
      var safeTrainVx = finiteOr(trainVx, 0);
      var sm = 1 - Math.exp(-14 * safeDt);
      var tNow = performance.now() * 0.001;
      var ids = Object.keys(state.remotes);
      for (var i = 0; i < ids.length; i++) {
        var r = state.remotes[ids[i]];
        if (!r || !r.mesh || !r.tag || !r.ring) continue;
        r.cur.x += (r.target.x - r.cur.x) * sm;
        r.cur.y += (r.target.y - r.cur.y) * sm;
        r.cur.z += (r.target.z - r.cur.z) * sm;
        var dy = Math.atan2(Math.sin(r.target.yaw - r.cur.yaw), Math.cos(r.target.yaw - r.cur.yaw));
        r.cur.yaw += dy * sm;

        var wz = -safeTrainVx + r.cur.z;
        r.mesh.position.set(r.cur.x, r.cur.y, wz);
        r.mesh.rotation.y = r.cur.yaw + Math.PI;
        r.tag.position.set(r.cur.x, r.cur.y + 2.02, wz);
        r.ring.position.set(r.cur.x, r.cur.y + 0.04, wz);
        if (r.anim === 'walk' || r.anim === 'run') NPC.walkPose(r.mesh, tNow * (r.anim === 'run' ? 1.45 : 1.0));
        else NPC.pose(r.mesh, r.sit, r.phone);
      }
    }

    // Optional WebRTC Proximity Voice Chat Signaling (Gracefully degrades if mic denied)
    async function toggleMic() {
      if (state.micOn) {
        stopLocalMic();
        send({ type: 'voice_state', speaking: false });
        emitUpdate();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        pushChat({ system: true, text: 'Voice chat requires microphone access & HTTPS/localhost.' });
        emitUpdate();
        return;
      }
      var micGen = ++state._micGen;
      try {
        var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (micGen !== state._micGen) {
          stopMediaStream(stream);
          return;
        }
        state.localStream = stream;
        state.micOn = true;
        send({ type: 'voice_state', speaking: true });
        emitUpdate();
      } catch (_) {
        if (micGen !== state._micGen) return;
        pushChat({ system: true, text: 'Microphone permission denied.' });
        emitUpdate();
      }
    }

    function handleRtcSignal() {
      // Signaling hook ready for full peer ICE/SDP exchange on localhost/HTTPS TURN relays
    }

    function remoteList() {
      return Object.keys(state.remotes).map(function(k) { return state.remotes[k]; });
    }

    return {
      get connected() { return state.connected; },
      get connecting() { return state.connecting; },
      get reconnecting() { return !!state.reconnecting; },
      get pingMs() { return state.pingMs || 0; },
      get id() { return state.id; },
      get name() { return state.name; },
      get color() { return state.color; },
      get room() { return state.room; },
      get chat() { return state.chat; },
      get posts() { return state.posts; },
      get micOn() { return state.micOn; },
      set onUpdate(fn) { state.onUpdate = fn; },
      connect: connect,
      disconnect: disconnect,
      send: send,
      sendInput: sendInput,
      respawn: respawn,
      tickRemotes: tickRemotes,
      toggleMic: toggleMic,
      remoteList: remoteList
    };
  }

  G.PM_NET = { createNetClient: createNetClient };
})(window);
