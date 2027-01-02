// ---------- Lightweight Colyseus 0.18 REST + Matchmaking + Handoff Adapter for Pune Metro ----------
// Connects the browser game straight to metro-multiplayer (apps/game-server + apps/city-world-service)!
(function(G) {
  "use strict";

  var DEFAULT_BASE_URL = 'http://localhost:2567';
  var DEFAULT_WORLD_URL = 'http://localhost:2570';
  var DEFAULT_TIMEOUT_MS = 8000;

  var HTTP_STATUS_TEXT = {
    401: 'Unauthorized — session token missing or expired',
    403: 'Forbidden — access denied for this room or action',
    409: 'Conflict — duplicate session, nonce, or room state conflict',
    429: 'Too Many Requests — rate limited, please wait and retry'
  };

  function normalizeHttpUrl(raw, fallback) {
    var input = (typeof raw === 'string' && raw.trim()) ? raw.trim() : fallback;
    if (/^ws(s)?:\/\//i.test(input)) {
      input = input.replace(/^ws/i, 'http');
    }
    if (typeof URL === 'function') {
      var parsed;
      try {
        parsed = new URL(input);
      } catch (_) {
        throw new Error('Invalid server URL: ' + input);
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Unsupported URL protocol: ' + parsed.protocol);
      }
      return (parsed.origin + parsed.pathname).replace(/\/+$/, '');
    }
    if (!/^https?:\/\//i.test(input)) {
      throw new Error('Invalid server URL: ' + input);
    }
    return input.split('#')[0].split('?')[0].replace(/\/+$/, '');
  }

  function buildHttpError(label, res) {
    var status = res.status;
    var reason = HTTP_STATUS_TEXT[status] || '';
    return res.text().then(function(txt) {
      var detail = '';
      if (txt) {
        try {
          var body = JSON.parse(txt);
          if (body && typeof body === 'object') {
            detail = String(body.message || body.error || '').trim().slice(0, 160);
          }
        } catch (_) {}
      }
      var msg = label + ' HTTP ' + status;
      if (reason) msg += ': ' + reason;
      if (detail) msg += ' (' + detail + ')';
      var err = new Error(msg);
      err.status = status;
      return err;
    }, function() {
      var msg = label + ' HTTP ' + status + (reason ? ': ' + reason : '');
      var err = new Error(msg);
      err.status = status;
      return err;
    });
  }

  function createColyseusBridge(opts) {
    opts = opts || {};
    var timeoutMs = (typeof opts.timeoutMs === 'number' && isFinite(opts.timeoutMs) && opts.timeoutMs > 0)
      ? opts.timeoutMs
      : DEFAULT_TIMEOUT_MS;
    var state = {
      baseUrl: DEFAULT_BASE_URL,
      worldUrl: DEFAULT_WORLD_URL,
      token: '',
      joinNonce: '',
      accountId: '',
      username: '',
      roomId: '',
      connected: false,
      handoffTicket: null,
      worldConfig: null,
      publicEvents: []
    };

    function makeNonce() {
      if (typeof crypto !== 'undefined') {
        if (typeof crypto.randomUUID === 'function') return crypto.randomUUID().replace(/-/g, '');
        if (typeof crypto.getRandomValues === 'function') {
          var bytes = new Uint8Array(16);
          crypto.getRandomValues(bytes);
          var out = '';
          for (var i = 0; i < bytes.length; i++) out += ('0' + bytes[i].toString(16)).slice(-2);
          return out;
        }
      }
      return String(Date.now()) + Math.random().toString(16).slice(2, 12);
    }

    function requestJson(url, fetchOpts, label) {
      if (typeof fetch !== 'function') {
        return Promise.reject(new Error(label + ': fetch API unavailable'));
      }
      var reqOpts = Object.assign({}, fetchOpts || {});
      var ctrl = (typeof AbortController === 'function' && !reqOpts.signal) ? new AbortController() : null;
      var timer = null;
      if (ctrl) {
        reqOpts.signal = ctrl.signal;
        timer = setTimeout(function() { ctrl.abort(); }, timeoutMs);
      }
      function clearTimer() {
        if (timer != null) {
          clearTimeout(timer);
          timer = null;
        }
      }
      return fetch(url, reqOpts).then(function(r) {
        clearTimer();
        if (!r.ok) {
          return buildHttpError(label, r).then(function(err) { throw err; });
        }
        return r.json().catch(function() {
          throw new Error(label + ': invalid JSON response');
        });
      }, function(err) {
        clearTimer();
        if (err && err.name === 'AbortError') {
          var timeoutErr = new Error(label + ' timed out after ' + timeoutMs + 'ms');
          timeoutErr.name = 'TimeoutError';
          throw timeoutErr;
        }
        throw err;
      });
    }

    function authHeaders() {
      var h = { 'Content-Type': 'application/json' };
      if (state.token) h['Authorization'] = 'Bearer ' + state.token;
      return h;
    }

    function authLogin(baseUrl, username, avatar) {
      var normalized;
      try {
        normalized = normalizeHttpUrl(baseUrl, state.baseUrl || DEFAULT_BASE_URL);
      } catch (err) {
        return Promise.reject(err);
      }
      state.baseUrl = normalized;
      state.token = '';
      state.roomId = '';
      state.handoffTicket = null;
      state.connected = false;
      state.username = (typeof username === 'string' && username.trim() ? username.trim() : 'Rider').slice(0, 20);
      return requestJson(state.baseUrl + '/api/auth/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: state.username, avatar: avatar === 'female' ? 'female' : 'male' })
      }, 'Auth').then(function(data) {
        if (!data || typeof data !== 'object' || !data.token) {
          throw new Error('Auth response missing token');
        }
        state.token = String(data.token);
        state.joinNonce = '';
        state.accountId = data.accountId ? String(data.accountId) : '';
        if (opts.onAuth) opts.onAuth(data);
        return data;
      });
    }

    function fetchCityWorld(worldUrl) {
      var normalized;
      try {
        normalized = normalizeHttpUrl(worldUrl, state.worldUrl || DEFAULT_WORLD_URL);
      } catch (err) {
        return Promise.reject(err);
      }
      state.worldUrl = normalized;
      return requestJson(state.worldUrl + '/api/world/bootstrap', {}, 'World').then(function(data) {
        if (!data || typeof data !== 'object') {
          throw new Error('World response invalid');
        }
        state.worldConfig = data.world || null;
        state.publicEvents = Array.isArray(data.events) ? data.events : [];
        if (opts.onWorldData) opts.onWorldData(data);
        return data;
      });
    }

    // Query live server player count & mode availability (max 100 players)
    function fetchServerStatus(baseUrl) {
      var normalized;
      try {
        normalized = normalizeHttpUrl(baseUrl, state.baseUrl || DEFAULT_BASE_URL);
      } catch (err) {
        return Promise.reject(err);
      }
      state.baseUrl = normalized;
      return requestJson(state.baseUrl + '/api/server/status', {}, 'Status');
    }

    // Reserve a seat in Colyseus 0.18 metro_city via official HTTP Matchmaker API
    function reserveColyseusSeat(roomOptions) {
      if (!state.token) {
        return Promise.reject(new Error('Authenticate before reserving a seat'));
      }
      var normalized;
      try {
        normalized = normalizeHttpUrl(state.baseUrl, DEFAULT_BASE_URL);
      } catch (err) {
        return Promise.reject(err);
      }
      state.baseUrl = normalized;
      var body = Object.assign({
        cityId: 'pune-pcmc',
        zoneId: 'platform',
        mode: 'squad'
      }, roomOptions || {}, {
        token: state.token,
        joinNonce: (roomOptions && roomOptions.joinNonce) || makeNonce()
      });
      return requestJson(state.baseUrl + '/matchmake/joinOrCreate/metro_city', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }, 'Matchmake').then(function(seat) {
        if (!seat || typeof seat !== 'object') {
          throw new Error('Matchmake response invalid');
        }
        state.roomId = seat.roomId || (seat.room && seat.room.roomId) || '';
        if (opts.onSeatReserved) opts.onSeatReserved(seat);
        return seat;
      });
    }

    // Request a versioned cross-room handoff ticket (schemaVersion: 1)
    function requestHandoff(targetZone, playerSnapshot) {
      if (!state.token || !state.roomId) {
        return Promise.reject(new Error('Active session and room required for handoff'));
      }
      var normalized;
      try {
        normalized = normalizeHttpUrl(state.baseUrl, DEFAULT_BASE_URL);
      } catch (err) {
        return Promise.reject(err);
      }
      state.baseUrl = normalized;
      return requestJson(state.baseUrl + '/api/handoff/prepare', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          schemaVersion: 1,
          sourceRoomId: state.roomId,
          targetZoneId: targetZone,
          snapshot: playerSnapshot
        })
      }, 'Handoff').then(function(ticket) {
        state.handoffTicket = ticket;
        return ticket;
      });
    }

    function commitHandoff(ticketId, destinationRoomId) {
      if (!state.token || !ticketId || !destinationRoomId) {
        return Promise.reject(new Error('Token, ticketId, and destinationRoomId required'));
      }
      var normalized;
      try {
        normalized = normalizeHttpUrl(state.baseUrl, DEFAULT_BASE_URL);
      } catch (err) {
        return Promise.reject(err);
      }
      state.baseUrl = normalized;
      return requestJson(state.baseUrl + '/api/handoff/commit', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ ticketId: ticketId, destinationRoomId: destinationRoomId })
      }, 'Commit').then(function(res) {
        state.roomId = destinationRoomId;
        state.handoffTicket = null;
        return res;
      });
    }

    function buildRoomWsUrl(seat) {
      if (!seat || typeof seat !== 'object') return '';
      var rid = seat.roomId || (seat.room && seat.room.roomId) || '';
      var sid = seat.sessionId || '';
      var pid = (seat.room && seat.room.processId) || seat.processId || '';
      if (!rid || !sid) return '';
      var base = (state.baseUrl || DEFAULT_BASE_URL).replace(/^http/i, 'ws').replace(/\/+$/, '');
      return base + (pid ? ('/' + encodeURIComponent(pid)) : '') + '/' + encodeURIComponent(rid) + '?sessionId=' + encodeURIComponent(sid);
    }

    return {
      state: state,
      authLogin: authLogin,
      fetchCityWorld: fetchCityWorld,
      fetchServerStatus: fetchServerStatus,
      reserveColyseusSeat: reserveColyseusSeat,
      buildRoomWsUrl: buildRoomWsUrl,
      requestHandoff: requestHandoff,
      commitHandoff: commitHandoff
    };
  }

  G.PM_COLYSEUS = { createColyseusBridge: createColyseusBridge };
})(window);
