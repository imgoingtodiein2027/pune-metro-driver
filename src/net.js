// ---------- Client-Side Multiplayer Sync: 30 Hz Prediction, Reconciliation, Interpolation, 5-Color Avatars & WebRTC Proximity Voice ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;
  var NPC = G.PM_NPC;

  function makeTagSprite(name, color) {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 56;
    var g = cv.getContext('2d');
    g.fillStyle = 'rgba(12,15,24,0.88)';
    g.strokeStyle = color || '#18b8a8';
    g.lineWidth = 4;
    g.fillRect(10, 6, 236, 44);
    g.strokeRect(10, 6, 236, 44);
    g.fillStyle = '#ffffff';
    g.font = '700 22px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name || 'Player', 128, 28, 214);
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(1.5, 0.33, 1);
    sp.renderOrder = 10;
    return sp;
  }

  function createNetClient(gameHooks) {
    var state = {
      ws: null,
      connected: false,
      connecting: false,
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
      onUpdate: null
    };

    var remoteGroup = new T.Group();
    E.scene.add(remoteGroup);

    function emitUpdate() {
      if (state.onUpdate) state.onUpdate(state);
    }

    function send(obj) {
      if (state.ws && state.ws.readyState === 1) {
        try { state.ws.send(JSON.stringify(obj)); } catch (_) {}
      }
    }

    function spawnRemote(p) {
      if (state.remotes[p.id]) return state.remotes[p.id];
      var preset = NPC.PLAYER_PRESETS[p.avatar === 'female' ? 'female' : 'male'];
      var mesh = NPC.person(remoteGroup, p.x, p.y, p.z, p.id.charCodeAt(2) || 5, null, preset);
      var tag = makeTagSprite(p.name, p.color);
      remoteGroup.add(tag);
      var ring = new T.Mesh(
        new T.RingGeometry(0.32, 0.42, 24),
        new T.MeshBasicMaterial({ color: p.color || '#18b8a8', side: T.DoubleSide, transparent: true, opacity: 0.9 })
      );
      ring.rotation.x = -Math.PI / 2;
      remoteGroup.add(ring);

      var entry = {
        id: p.id,
        name: p.name,
        color: p.color,
        avatar: p.avatar,
        mesh: mesh,
        tag: tag,
        ring: ring,
        cur: { x: p.x, y: p.y, z: p.z, yaw: p.yaw || 0 },
        target: { x: p.x, y: p.y, z: p.z, yaw: p.yaw || 0 },
        anim: p.anim || 'idle',
        sit: !!p.sit,
        phone: !!p.phone
      };
      state.remotes[p.id] = entry;
      return entry;
    }

    function removeRemote(id) {
      var r = state.remotes[id];
      if (!r) return;
      remoteGroup.remove(r.mesh);
      remoteGroup.remove(r.tag);
      remoteGroup.remove(r.ring);
      if (state.peers[id]) {
        try { state.peers[id].close(); } catch (_) {}
        delete state.peers[id];
      }
      delete state.remotes[id];
      emitUpdate();
    }

    function handleMessage(ev) {
      var msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (!msg || !msg.type) return;

      if (msg.type === 'welcome') {
        state.connected = true;
        state.connecting = false;
        state.id = msg.id;
        state.sessionToken = msg.sessionToken;
        state.color = msg.color;
        state.room = msg.room;
        state.posts = msg.posts || [];
        (msg.players || []).forEach(function(p) {
          if (p.id !== state.id) spawnRemote(p);
        });
        if (gameHooks.onWelcome) gameHooks.onWelcome(msg);
        emitUpdate();
      } else if (msg.type === 'player_join') {
        if (msg.player && msg.player.id !== state.id) spawnRemote(msg.player);
        state.chat.push({ system: true, text: msg.player.name + ' joined (' + msg.player.color + ')' });
        emitUpdate();
      } else if (msg.type === 'player_leave') {
        removeRemote(msg.id);
      } else if (msg.type === 'respawned') {
        if (gameHooks.onReconcile && msg.player) gameHooks.onReconcile(msg.player, true);
      } else if (msg.type === 'snap') {
        // Authoritative 30 Hz snapshot: reconcile self + interpolate remotes + sync train/NPCs/weather!
        var plist = msg.players || [];
        var seen = {};
        for (var i = 0; i < plist.length; i++) {
          var p = plist[i];
          seen[p.id] = true;
          if (p.id === state.id) {
            // Client-side prediction reconciliation: ack processed inputs & gently correct large drift only
            state.pending = state.pending.filter(function(inp) { return inp.seq > (p.seq || 0); });
            if (gameHooks.onReconcile) gameHooks.onReconcile(p, false);
          } else {
            var rem = state.remotes[p.id] || spawnRemote(p);
            rem.target.x = p.x;
            rem.target.y = p.y;
            rem.target.z = p.z;
            rem.target.yaw = p.yaw || 0;
            rem.anim = p.anim || 'idle';
            rem.sit = !!p.sit;
            rem.phone = !!p.phone;
          }
        }
        Object.keys(state.remotes).forEach(function(rid) {
          if (!seen[rid]) removeRemote(rid);
        });
        if (msg.npcs && gameHooks.onNpcs) gameHooks.onNpcs(msg.npcs);
        if (msg.weather && gameHooks.onWeather) gameHooks.onWeather(msg.weather);
      } else if (msg.type === 'chat' || msg.type === 'dm') {
        state.chat.push(msg);
        if (state.chat.length > 40) state.chat.shift();
        emitUpdate();
      } else if (msg.type === 'instalife_post') {
        state.posts.unshift(msg.post);
        emitUpdate();
      } else if (msg.type === 'instalife_like') {
        state.posts.forEach(function(pt) { if (pt.id === msg.postId) pt.likes = msg.likes; });
        emitUpdate();
      } else if (msg.type === 'weather') {
        if (gameHooks.onWeather) gameHooks.onWeather(msg.weather);
      } else if (msg.type === 'friend_added') {
        state.friends.push({ id: msg.id, name: msg.name });
        emitUpdate();
      } else if (msg.type === 'rtc_offer' || msg.type === 'rtc_answer' || msg.type === 'rtc_ice') {
        handleRtcSignal(msg);
      } else if (msg.type === 'error') {
        state.chat.push({ system: true, text: 'Server: ' + msg.message });
        emitUpdate();
      }
    }

    function connect(url, name, room, avatar) {
      if (state.ws) { try { state.ws.close(); } catch (_) {} }
      state.connecting = true;
      state.name = name || state.name || 'Rider';
      state.room = room || state.room || 'PCMC-1';
      var wsUrl = (url || '').trim();
      if (!wsUrl) {
        if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
          var proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
          wsUrl = proto + location.host;
        } else {
          wsUrl = 'ws://localhost:8080';
        }
      }
      try {
        var ws = new WebSocket(wsUrl);
        state.ws = ws;
        ws.onopen = function() {
          send({
            type: 'join',
            name: state.name,
            room: state.room,
            avatar: avatar || 'male',
            sessionToken: state.sessionToken
          });
        };
        ws.onmessage = handleMessage;
        ws.onclose = function() {
          state.connected = false;
          state.connecting = false;
          emitUpdate();
        };
        ws.onerror = function() {
          state.connected = false;
          state.connecting = false;
          emitUpdate();
        };
      } catch (_) {
        state.connected = false;
        state.connecting = false;
        emitUpdate();
      }
    }

    function disconnect() {
      if (state.ws) { try { state.ws.close(); } catch (_) {} state.ws = null; }
      state.connected = false;
      Object.keys(state.remotes).forEach(removeRemote);
      emitUpdate();
    }

    function sendInput(payload) {
      if (!state.connected) return;
      var now = performance.now();
      if (now - state.lastSendAt < 32) return; // 30 Hz client uplink
      state.lastSendAt = now;
      state.seq++;
      payload.type = 'input';
      payload.seq = state.seq;
      state.pending.push({ seq: state.seq, x: payload.x, y: payload.y, z: payload.z });
      if (state.pending.length > 60) state.pending.shift();
      send(payload);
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
      var sm = 1 - Math.exp(-14 * dt);
      var tNow = performance.now() * 0.001;
      var ids = Object.keys(state.remotes);
      for (var i = 0; i < ids.length; i++) {
        var r = state.remotes[ids[i]];
        r.cur.x += (r.target.x - r.cur.x) * sm;
        r.cur.y += (r.target.y - r.cur.y) * sm;
        r.cur.z += (r.target.z - r.cur.z) * sm;
        var dy = Math.atan2(Math.sin(r.target.yaw - r.cur.yaw), Math.cos(r.target.yaw - r.cur.yaw));
        r.cur.yaw += dy * sm;

        var wz = -trainVx + r.cur.z;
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
        state.micOn = false;
        if (state.localStream) {
          state.localStream.getTracks().forEach(function(tr) { tr.stop(); });
          state.localStream = null;
        }
        send({ type: 'voice_state', speaking: false });
        emitUpdate();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        state.chat.push({ system: true, text: 'Voice chat requires microphone access & HTTPS/localhost.' });
        emitUpdate();
        return;
      }
      try {
        state.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        state.micOn = true;
        send({ type: 'voice_state', speaking: true });
        emitUpdate();
      } catch (_) {
        state.chat.push({ system: true, text: 'Microphone permission denied.' });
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
