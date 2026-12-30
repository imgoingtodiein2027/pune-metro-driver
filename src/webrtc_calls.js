// ---------- Real WebRTC Peer-to-Peer Audio/Video Call Manager (Signaled over WS / Colyseus) ----------
(function(G) {
  "use strict";

  var ICE_CFG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  function createCallManager(sendSignal, onEvent) {
    var MAX_QUEUED_ICE = 128;
    var pc = null;
    var localStream = null;
    var remoteStream = null;
    var peerId = null;
    var muted = false;
    var videoEnabled = false;
    var state = 'idle'; // idle | calling | ringing | connecting | connected
    var pendingIce = [];
    var remoteDescSet = false;
    var callGen = 0;

    function emit(type, payload) {
      if (onEvent) onEvent(type, Object.assign({ state: state, peerId: peerId, muted: muted, videoEnabled: videoEnabled }, payload || {}));
    }

    function stopStream(stream) {
      if (!stream || typeof stream.getTracks !== 'function') return;
      try {
        stream.getTracks().forEach(function(t) {
          try { t.stop(); } catch (_) {}
        });
      } catch (_) {}
    }

    function toSessionDesc(sdp) {
      return (typeof RTCSessionDescription === 'function' && !(sdp instanceof RTCSessionDescription))
        ? new RTCSessionDescription(sdp)
        : sdp;
    }

    function addIceCandidateSafe(conn, candidate) {
      if (!conn || !candidate) return;
      try {
        var ice = (typeof RTCIceCandidate === 'function' && !(candidate instanceof RTCIceCandidate))
          ? new RTCIceCandidate(candidate)
          : candidate;
        var res = conn.addIceCandidate(ice);
        if (res && typeof res.catch === 'function') res.catch(function() {});
      } catch (_) {}
    }

    function drainPendingIce(conn) {
      if (!conn || conn !== pc || !remoteDescSet || !pendingIce.length) return;
      var queued = pendingIce;
      pendingIce = [];
      for (var i = 0; i < queued.length; i++) {
        addIceCandidateSafe(conn, queued[i]);
      }
    }

    function closePC() {
      if (!pc) return;
      var oldPc = pc;
      pc = null;
      oldPc.onicecandidate = null;
      oldPc.ontrack = null;
      oldPc.onconnectionstatechange = null;
      oldPc.oniceconnectionstatechange = null;
      try {
        if (typeof oldPc.getSenders === 'function') {
          oldPc.getSenders().forEach(function(sender) {
            if (sender && sender.track) {
              try { sender.track.stop(); } catch (_) {}
            }
          });
        }
      } catch (_) {}
      try { oldPc.close(); } catch (_) {}
    }

    function cleanup() {
      var wasActive = state !== 'idle' || !!pc || !!localStream || !!peerId;
      callGen++;
      closePC();
      if (localStream) {
        stopStream(localStream);
        localStream = null;
      }
      remoteStream = null;
      pendingIce = [];
      remoteDescSet = false;
      peerId = null;
      muted = false;
      videoEnabled = false;
      state = 'idle';
      if (wasActive) emit('ended');
    }

    function ensurePC(targetId) {
      if (typeof RTCPeerConnection !== 'function') {
        throw new Error('WebRTC is not supported in this browser');
      }
      closePC();
      peerId = targetId;
      remoteDescSet = false;
      var conn = new RTCPeerConnection(ICE_CFG);
      pc = conn;
      conn.onicecandidate = function(ev) {
        if (pc === conn && ev.candidate && peerId && sendSignal) {
          sendSignal({ type: 'webrtc_ice', to: peerId, candidate: ev.candidate });
        }
      };
      conn.ontrack = function(ev) {
        if (pc !== conn) return;
        remoteStream = ev.streams && ev.streams[0];
        emit('remote_stream', { stream: remoteStream });
      };
      conn.onconnectionstatechange = function() {
        if (pc !== conn) return;
        if (conn.connectionState === 'disconnected' || conn.connectionState === 'failed' || conn.connectionState === 'closed') {
          cleanup();
        } else if (conn.connectionState === 'connected') {
          state = 'connected';
          emit('connected');
        }
      };
      conn.oniceconnectionstatechange = function() {
        if (pc !== conn) return;
        if (conn.iceConnectionState === 'failed' || conn.iceConnectionState === 'closed') {
          cleanup();
        }
      };
      return conn;
    }

    function acquireMedia(withVideo, gen) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return Promise.reject(new Error('Mic/Camera API unavailable (needs HTTPS or localhost)'));
      }
      return navigator.mediaDevices.getUserMedia({ audio: true, video: !!withVideo }).then(function(s) {
        if (gen !== callGen) {
          stopStream(s);
          return null;
        }
        if (localStream && localStream !== s) stopStream(localStream);
        localStream = s;
        s.getAudioTracks().forEach(function(t) { t.enabled = !muted; });
        videoEnabled = !!withVideo;
        return s;
      });
    }

    function startCall(targetId, withVideo) {
      if (state !== 'idle' || !targetId) return Promise.resolve(false);
      var gen = ++callGen;
      peerId = targetId;
      pendingIce = [];
      remoteDescSet = false;
      state = 'calling';
      emit('calling');
      var conn = null;
      return acquireMedia(withVideo, gen).then(function(stream) {
        if (!stream || gen !== callGen) return null;
        conn = ensurePC(targetId);
        stream.getTracks().forEach(function(t) { conn.addTrack(t, stream); });
        return conn.createOffer();
      }).then(function(offer) {
        if (!offer || !conn || pc !== conn || gen !== callGen) return null;
        return conn.setLocalDescription(offer).then(function() { return offer; });
      }).then(function(offer) {
        if (!offer || !conn || pc !== conn || gen !== callGen) return false;
        if (sendSignal) sendSignal({ type: 'webrtc_offer', to: targetId, sdp: offer, video: !!withVideo });
        return true;
      }).catch(function(err) {
        if (gen !== callGen) return false;
        emit('error', { message: err && err.message ? err.message : 'Call failed' });
        cleanup();
        return false;
      });
    }

    function handleSignal(msg) {
      if (!msg || !msg.type) return;
      if (msg.type === 'webrtc_offer') {
        if (!msg.sdp || state !== 'idle') return;
        pendingIce = [];
        remoteDescSet = false;
        state = 'ringing';
        peerId = msg.from || 'peer';
        emit('incoming', { offer: msg.sdp, video: !!msg.video, fromName: msg.fromName || peerId });
      } else if (msg.type === 'webrtc_answer') {
        if (!pc || !msg.sdp) return;
        if (msg.from && peerId && msg.from !== peerId) return;
        var conn = pc;
        var gen = callGen;
        conn.setRemoteDescription(toSessionDesc(msg.sdp)).then(function() {
          if (pc !== conn || gen !== callGen) return;
          remoteDescSet = true;
          drainPendingIce(conn);
          state = 'connected';
          emit('connected');
        }).catch(function(err) {
          if (pc !== conn || gen !== callGen) return;
          emit('error', { message: err && err.message ? err.message : 'Failed to apply remote answer' });
          cleanup();
        });
      } else if (msg.type === 'webrtc_ice' && msg.candidate) {
        if (msg.from && peerId && msg.from !== peerId) return;
        if (pc && remoteDescSet && pc.remoteDescription) {
          addIceCandidateSafe(pc, msg.candidate);
        } else if (state === 'calling' || state === 'ringing' || state === 'connecting' || state === 'connected') {
          if (pendingIce.length < MAX_QUEUED_ICE) pendingIce.push(msg.candidate);
        }
      } else if (msg.type === 'webrtc_hangup') {
        if (msg.from && peerId && msg.from !== peerId) return;
        cleanup();
      }
    }

    function acceptCall(offer, withVideo) {
      if (!offer || state !== 'ringing') return Promise.resolve(false);
      var target = peerId;
      var gen = ++callGen;
      state = 'connecting';
      var conn = null;
      return acquireMedia(withVideo, gen).then(function(stream) {
        if (!stream || gen !== callGen) return null;
        conn = ensurePC(target);
        stream.getTracks().forEach(function(t) { conn.addTrack(t, stream); });
        return conn.setRemoteDescription(toSessionDesc(offer));
      }).then(function(res) {
        if (!conn || pc !== conn || gen !== callGen) return null;
        remoteDescSet = true;
        drainPendingIce(conn);
        return conn.createAnswer();
      }).then(function(ans) {
        if (!ans || !conn || pc !== conn || gen !== callGen) return null;
        return conn.setLocalDescription(ans).then(function() { return ans; });
      }).then(function(ans) {
        if (!ans || !conn || pc !== conn || gen !== callGen) return false;
        if (sendSignal) sendSignal({ type: 'webrtc_answer', to: target, sdp: ans });
        state = 'connected';
        emit('connected');
        return true;
      }).catch(function(err) {
        if (gen !== callGen) return false;
        emit('error', { message: err && err.message ? err.message : 'Accept failed' });
        cleanup();
        return false;
      });
    }

    function hangup() {
      if (peerId && sendSignal) {
        try { sendSignal({ type: 'webrtc_hangup', to: peerId }); } catch (_) {}
      }
      cleanup();
    }

    function toggleMute() {
      muted = !muted;
      if (localStream) {
        localStream.getAudioTracks().forEach(function(t) { t.enabled = !muted; });
      }
      emit('mute_changed');
      return muted;
    }

    function onPageHide() {
      if (state !== 'idle' || pc || localStream || peerId) hangup();
    }
    if (G && typeof G.addEventListener === 'function') {
      G.addEventListener('pagehide', onPageHide);
    }

    return {
      startCall: startCall,
      acceptCall: acceptCall,
      hangup: hangup,
      toggleMute: toggleMute,
      handleSignal: handleSignal,
      getState: function() { return state; },
      isMuted: function() { return muted; }
    };
  }

  G.PM_WEBRTC = { createCallManager: createCallManager };
})(window);
