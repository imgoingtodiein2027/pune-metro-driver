// ---------- Dirty-Checked Glassmorphic HUD, Modals, Network Map & Phone App ----------
(function(G) {
  "use strict";

  var D = G.PM_DATA;
  var A = G.PM_AUDIO;
  var E = G.PM_3D;

  function el(p, tag, cls, txt, fn) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    if (fn) { e.type = 'button'; e.onclick = fn; }
    p.appendChild(e);
    return e;
  }

  function initUI(game) {
    var S = game.S;
    var shell = document.getElementById('shell');

    // Cache DOM nodes
    var lineDot = document.getElementById('lineDot');
    var lineLabelEl = document.getElementById('lineLabel');
    var nextStopEl = document.getElementById('nextStop');
    var nextStopLabelEl = nextStopEl && nextStopEl.previousElementSibling && nextStopEl.previousElementSibling.classList.contains('stat-label')
      ? nextStopEl.previousElementSibling
      : null;
    var clockValEl = document.getElementById('clockVal');
    var sigLampEl = document.getElementById('sigLamp');
    var sigTextEl = document.getElementById('sigText');
    var paPillEl = document.getElementById('paPill');
    var fpsBadgeEl = document.getElementById('fpsBadge');

    var speedValEl = document.getElementById('speedVal');
    var notchValEl = document.getElementById('notchVal');
    var loadValEl = document.getElementById('loadVal');
    var scorePillEl = document.getElementById('scorePill');
    var scoreValEl = document.getElementById('scoreVal');

    var msgEl = document.getElementById('msg');
    var stopGuideEl = document.getElementById('stopGuide');
    var stopDistEl = document.getElementById('stopDist');
    var stopNeedleEl = document.getElementById('stopNeedle');

    var railLabelEl = document.getElementById('railLabel');
    var railMetaEl = document.getElementById('railMeta');
    var railEl = document.getElementById('rail');
    var railFill = document.getElementById('railFill');

    var ctrlDock = document.getElementById('ctrlDock');
    var phoneCard = document.getElementById('phoneCard');
    var phoneBody = document.getElementById('phoneBody');

    // Top Buttons
    var btnCam = document.getElementById('btnCam');
    var btnPA = document.getElementById('btnPA');
    var btnMap = document.getElementById('btnMap');
    var btnStats = document.getElementById('btnStats');
    var btnSettings = document.getElementById('btnSettings');
    var btnMenu = document.getElementById('btnMenu');

    // Overlays
    var startOverlay = document.getElementById('startOverlay');
    var metroOverlay = document.getElementById('metroOverlay');
    var mapOverlay = document.getElementById('mapOverlay');
    var statsOverlay = document.getElementById('statsOverlay');
    var settingsOverlay = document.getElementById('settingsOverlay');
    var endOverlay = document.getElementById('endOverlay');

    // Build Start Screen Line Picker
    var startLines = document.getElementById('startLines');
    var vk = 'purple', vd = 1;
    Object.keys(D.LINES).forEach(function(k) {
      var l = D.LINES[k];
      var st = l.st;
      var b = el(startLines, 'button', 'line-btn', null, null);
      b.style.background = 'linear-gradient(135deg, ' + l.edge + 'dd, #1a1c26 88%)';
      b.style.borderLeft = '5px solid ' + l.band;
      el(b, 'b', '', l.label + ' · ' + st[0].name + ' → ' + st[st.length - 1].name);
      el(b, 'span', '', l.info);
      b.onclick = function() {
        vk = k; vd = 1;
        startOverlay.hidden = true;
        openMetroModal(k, 1);
      };
    });

    document.getElementById('btnStartDrive').onclick = function() {
      startOverlay.hidden = true;
      game.startDrive(vk, vd);
    };
    document.getElementById('btnStartMap').onclick = function() {
      startOverlay.hidden = true;
      openNetworkMap();
    };

    function syncAvatarButtons() {
      document.querySelectorAll('[data-avatar]').forEach(function(b) {
        b.classList.toggle('active', b.dataset.avatar === S.avatar);
        b.onclick = function() {
          game.setAvatar(b.dataset.avatar);
          syncAvatarButtons();
        };
      });
    }
    syncAvatarButtons();

    // Context-Sensitive Bottom Control Dock + Dirty-Check Cache
    var cache = {};
    var dockMode = '';
    var pwrBtnEl = null, brkBtnEl = null, atoBtnEl = null, skipWaitBtn = null, boardBtn = null, depBtn = null;
    var driveBtnEl = null;
    var vehBtnEls = {};

    function bindHold(elBtn, onDown, onUp) {
      var active = false;
      function down(ev) { ev.preventDefault(); active = true; elBtn.classList.add('active'); onDown(); }
      function up(ev) { if (ev) ev.preventDefault(); if (!active) return; active = false; elBtn.classList.remove('active'); onUp(); }
      elBtn.addEventListener('pointerdown', down);
      elBtn.addEventListener('pointerup', up);
      elBtn.addEventListener('pointerleave', up);
      elBtn.addEventListener('pointercancel', up);
    }

    function buildDock(mode) {
      if (dockMode === mode) return;
      dockMode = mode;
      ctrlDock.innerHTML = '';
      pwrBtnEl = brkBtnEl = atoBtnEl = skipWaitBtn = boardBtn = depBtn = driveBtnEl = null;
      vehBtnEls = {};
      // Invalidate dock button dirty-check keys so freshly created nodes sync cleanly
      cache.auto = null;
      cache.bTxt = null;
      cache.driving = null;
      cache.vehActive = null;
      cache.skipHidden = null;
      cache.boardHidden = null;
      cache.depHidden = null;

      if (mode === 'walk') {
        function holdKey(lbl, keyName) {
          var b = el(ctrlDock, 'button', 'dock-btn', lbl);
          bindHold(b, function() { game.keys[keyName] = 1; }, function() { game.keys[keyName] = 0; });
          return b;
        }
        holdKey('◀', 'left');
        holdKey('▲ Walk', 'up');
        holdKey('▼ Back', 'down');
        holdKey('▶', 'right');
        el(ctrlDock, 'div', 'dock-sep');
        el(ctrlDock, 'button', 'dock-btn', 'Sit / Stand', game.toggleSit);
        el(ctrlDock, 'button', 'dock-btn', 'Face Zoom', function() { if (game.toggleFaceZoom) game.toggleFaceZoom(); });
        el(ctrlDock, 'button', 'dock-btn', 'PuneOS', function() { if (game.togglePuneOS) game.togglePuneOS(); else S.phone = !S.phone; });
        el(ctrlDock, 'button', 'dock-btn', 'Greet [G]', function() { if (game.greetNPC) game.greetNPC(); });
        el(ctrlDock, 'button', 'dock-btn', '1st / 3rd', function() { S.faceZoom = false; S.fp = !S.fp; });
        el(ctrlDock, 'button', 'dock-btn', 'Atlas', openAtlasModal);
        driveBtnEl = el(ctrlDock, 'button', 'dock-btn highlight', 'Drive [F]', function() { if (game.toggleVehicle) game.toggleVehicle(); });
        driveBtnEl.title = 'Enter or exit street vehicle [F]';
        vehBtnEls.car = el(ctrlDock, 'button', 'dock-btn', 'Car', function() { if (game.switchVehicle) game.switchVehicle('car'); });
        vehBtnEls.auto = el(ctrlDock, 'button', 'dock-btn', 'Auto', function() { if (game.switchVehicle) game.switchVehicle('auto'); });
        vehBtnEls.scooter = el(ctrlDock, 'button', 'dock-btn', 'Scooter', function() { if (game.switchVehicle) game.switchVehicle('scooter'); });
        skipWaitBtn = el(ctrlDock, 'button', 'dock-btn highlight', 'Board Next Train', game.skipPlatformWait);
        boardBtn = el(ctrlDock, 'button', 'dock-btn primary', 'Step On Board', function() {
          if (game.inTrain()) game.stepOffTrain(); else game.boardStepIn();
        });
        el(ctrlDock, 'button', 'dock-btn', 'Drive Cab', function() { S.faceZoom = false; game.setCamMode('cab'); });
      } else {
        atoBtnEl = el(ctrlDock, 'button', 'dock-btn', S.auto ? 'ATO: ON' : 'MANUAL', function() {
          S.auto = !S.auto;
          setMsgSafe(S.auto ? 'ATO Autopilot Engaged' : 'Manual Motorman Control');
        });
        el(ctrlDock, 'button', 'dock-btn', 'Horn', function() { A.auHorn(); });
        depBtn = el(ctrlDock, 'button', 'dock-btn highlight', 'Depart', game.departEarly);
        el(ctrlDock, 'div', 'dock-sep');
        brkBtnEl = el(ctrlDock, 'button', 'dock-btn brk', 'BRAKE ▼');
        pwrBtnEl = el(ctrlDock, 'button', 'dock-btn pwr', 'POWER ▲');
        bindHold(brkBtnEl, function() { game.setBrakeHold(true); }, function() { game.setBrakeHold(false); });
        bindHold(pwrBtnEl, function() { game.setPowerHold(true); }, function() { game.setPowerHold(false); });
        el(ctrlDock, 'div', 'dock-sep');
        el(ctrlDock, 'button', 'dock-btn', 'Walk Coaches', function() { game.setCamMode('walk'); });
      }
    }

    function setMsgSafe(t) { S.msg = t; S.msgTimer = 2.0; }

    // Top Bar Actions
    var btnAtlas = document.getElementById('btnAtlas');
    var atlasOverlay = document.getElementById('atlasOverlay');
    var btnPhone = document.getElementById('btnPhone');
    var btnRespawn = document.getElementById('btnRespawn');
    var btnMulti = document.getElementById('btnMulti');
    var multiOverlay = document.getElementById('multiOverlay');

    btnCam.onclick = game.cycleCamera;
    btnPA.onclick = function() {
      var on = A.togglePA();
      btnPA.textContent = on ? 'PA: ON' : 'PA: OFF';
      btnPA.classList.toggle('active', on);
    };
    A.onChipUpdate(function(on, speaking, lk) {
      paPillEl.textContent = on ? (speaking ? 'PA · SPEAKING' : 'PA · ' + D.LINES[lk].label.split(' ')[0].toUpperCase()) : 'PA · MUTED';
      paPillEl.classList.toggle('speaking', on && speaking);
    });

    if (btnAtlas) btnAtlas.onclick = openAtlasModal;
    if (btnPhone) btnPhone.onclick = function() { if (game.togglePuneOS) game.togglePuneOS(); };
    if (btnRespawn) btnRespawn.onclick = function() { if (game.respawn) game.respawn(); };
    if (btnMulti) btnMulti.onclick = openMultiModal;
    btnMap.onclick = openNetworkMap;
    btnStats.onclick = openStatsModal;
    btnSettings.onclick = openSettingsModal;
    btnMenu.onclick = function() { openMetroModal(S.lineKey, S.dir); };

    // Close modal buttons + backdrop click & Escape dismissal for closeable modals
    var closeableOverlays = [];
    document.querySelectorAll('[data-close]').forEach(function(btn) {
      var ov = btn.closest('.overlay');
      if (!ov) return;
      if (closeableOverlays.indexOf(ov) < 0) {
        closeableOverlays.push(ov);
        ov.addEventListener('click', function(ev) {
          if (ev.target === ov) ov.hidden = true;
        });
      }
      btn.onclick = function() {
        ov.hidden = true;
      };
    });
    document.addEventListener('keydown', function(ev) {
      if (ev.key !== 'Escape') return;
      for (var i = closeableOverlays.length - 1; i >= 0; i--) {
        if (!closeableOverlays[i].hidden) {
          closeableOverlays[i].hidden = true;
          break;
        }
      }
    });

    // Metro Line & Station Selector Modal
    var liveTimer = 0;
    function openMetroModal(lineKey, dir) {
      vk = lineKey || vk;
      vd = dir || vd;
      metroOverlay.hidden = false;
      var tabs = document.getElementById('metroTabs');
      tabs.innerHTML = '';
      Object.keys(D.LINES).forEach(function(k) {
        var b = el(tabs, 'button', 'btn-pill', D.LINES[k].label, function() { openMetroModal(k, 1); });
        b.style.background = D.LINES[k].edge;
        b.style.opacity = k === vk ? '1' : '0.45';
      });
      var st = D.getStationList(vk, vd);
      var dirBtn = document.getElementById('metroDirBtn');
      dirBtn.textContent = 'Direction: ' + st[0].name + ' → ' + st[st.length - 1].name + ' ⇄';
      dirBtn.onclick = function() { openMetroModal(vk, -vd); };

      var driveBtn = document.getElementById('metroDriveBtn');
      driveBtn.onclick = function() {
        metroOverlay.hidden = true;
        game.startDrive(vk, vd);
      };

      drawStationList();
      clearInterval(liveTimer);
      liveTimer = setInterval(function() {
        if (metroOverlay.hidden) { clearInterval(liveTimer); return; }
        drawStationList();
      }, 1500);
    }

    function drawStationList() {
      var listEl = document.getElementById('metroList');
      var scrollT = listEl.scrollTop;
      listEl.innerHTML = '';
      var now = game.getSimSec();
      var tr = D.liveTrains(vk, vd, now);
      var st = D.getStationList(vk, vd);
      var col = D.LINES[vk].edge;

      st.forEach(function(s, i) {
        var r = el(listEl, 'div', 'mm-row');
        if (i < st.length - 1) {
          var ln = el(r, 'div', 'mm-line');
          ln.style.background = col;
        }
        var dot = el(r, 'div', 'mm-dot' + (s.underground ? ' ug' : ''));
        dot.style.background = col;
        var nm = el(r, 'div', 'mm-name', s.name);
        if (s.underground) el(nm, 'span', 'mm-tag', ' · UG');

        var here = null;
        for (var j = 0; j < tr.length; j++) {
          if (tr[j].i === i) { here = tr[j]; break; }
        }
        if (here) {
          el(r, 'button', 'mm-act drive', here.at ? 'Here · Ride' : 'Coming · Ride', function() {
            metroOverlay.hidden = true;
            game.rideLiveTrain(vk, vd, here);
          });
        }
        var n = D.nextAt(vk, vd, i, now);
        el(r, 'button', 'mm-act', n ? D.mins(n.arr - now) + ' · Wait' : 'Closed', function() {
          metroOverlay.hidden = true;
          game.waitAtStation(vk, vd, i);
        });
      });
      listEl.scrollTop = scrollT;
    }

    // Live 3-Line Network Map Modal
    var mapTimer = 0;
    var PATHS = { purple: [[235, 22], [235, 250], [235, 405]], aqua: [[20, 350], [235, 250], [385, 250]], pink: [[20, 60], [235, 250], [235, 250]] };
    var HUB = { purple: 9, aqua: 8, pink: 18 };
    function onMap(k, st, m) {
      var h = st[HUB[k]].worldX, end = st[st.length - 1].worldX, p = PATHS[k], a = p[0], b = p[1], f = m / h;
      if (m > h && end > h) { a = p[1]; b = p[2]; f = (m - h) / (end - h); }
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }

    function openNetworkMap() {
      mapOverlay.hidden = false;
      var c = document.getElementById('mapCanvas');
      var summary = document.getElementById('mapSummary');
      clearInterval(mapTimer);

      function draw() {
        if (mapOverlay.hidden) { clearInterval(mapTimer); return; }
        var g = c.getContext('2d'), now = game.getSimSec();
        g.setTransform(2, 0, 0, 2, 0, 0);
        g.clearRect(0, 0, 400, 430);
        summary.innerHTML = '';

        Object.keys(D.LINES).forEach(function(k) {
          var l = D.LINES[k], st = D.getStationList(k, 1), end = st[st.length - 1].worldX, count = 0;
          g.strokeStyle = l.edge; g.lineWidth = 5; g.beginPath();
          PATHS[k].forEach(function(q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
          g.stroke();

          g.fillStyle = '#fff';
          st.forEach(function(s) { var q = onMap(k, st, s.worldX); g.beginPath(); g.arc(q[0], q[1], 2.2, 0, 7); g.fill(); });

          [1, -1].forEach(function(d) {
            D.liveTrains(k, d, now).forEach(function(t) {
              count++;
              var q = onMap(k, st, d > 0 ? t.x : end - t.x), off = d * 5;
              g.fillStyle = l.edge; g.strokeStyle = '#fff'; g.lineWidth = 1.8;
              g.beginPath(); g.arc(q[0] + off, q[1] + off, 5.5, 0, 7); g.fill(); g.stroke();
            });
          });

          var btn = el(summary, 'button', 'mm-act', l.label + ' · ' + count + ' active trains · ' + (end / 1000).toFixed(1) + ' km', function() {
            mapOverlay.hidden = true;
            openMetroModal(k, 1);
          });
          btn.style.borderLeft = '4px solid ' + l.edge;
          btn.style.textAlign = 'left';
          btn.style.padding = '8px 10px';
        });

        g.fillStyle = '#eef2fa'; g.font = '700 11px sans-serif'; g.textAlign = 'left';
        [['PCMC', 243, 24], ['Swargate', 243, 408], ['Vanaz', 10, 370], ['Ramwadi', 332, 240], ['Maan', 10, 48], ['District Court', 243, 268]].forEach(function(n) {
          g.fillText(n[0], n[1], n[2]);
        });
        g.textAlign = 'right'; g.fillText(D.hms(now), 390, 20);
      }

      draw();
      mapTimer = setInterval(draw, 500);
    }

    // Ridership Stats Modal
    var statsTimer = 0;
    function openStatsModal() {
      statsOverlay.hidden = false;
      var cv = document.getElementById('statsCanvas');
      var grid = document.getElementById('statsGrid');
      clearInterval(statsTimer);

      function renderStats() {
        if (statsOverlay.hidden) { clearInterval(statsTimer); return; }
        var t = game.getSimSec();
        var h = Math.floor(((t % 86400) + 86400) % 86400 / 3600);
        var vol = D.hourVol(t);
        var ld = D.loadLabel(t);
        var wts = D.typeWeights(h);
        var top = D.TYPE_KEYS.slice().sort(function(a, b) { return (wts[b] || 0) - (wts[a] || 0); }).slice(0, 3);
        var fh = game.FLOW.h[h] || { i: 0, o: 0 };

        grid.innerHTML =
          '<div><div class="stat-label">Coach Load</div><b>' + S.load + ' / 975</b><br><span style="color:' + ld.c + '">' + ld.t + '</span></div>' +
          '<div><div class="stat-label">Period</div><b>' + D.dayPart(h) + '</b><br>Got on ' + fh.i + ' · Off ' + fh.o + '</div>' +
          '<div style="grid-column:1/-1"><div class="stat-label">Primary Riders Right Now</div>' + top.map(function(k) { return D.NPC_TYPES[k].label; }).join(' · ') + '</div>';

        var g = cv.getContext('2d');
        g.clearRect(0, 0, 360, 150);
        g.fillStyle = '#0c0f18';
        g.fillRect(0, 0, 360, 150);
        var base = 118, k2 = Math.max(.12, 58 / Math.max(60, game.FLOW.peak));
        for (var hh = 5; hh < 24; hh++) {
          var f = game.FLOW.h[hh], vi = f ? f.i : 0, vo = f ? f.o : 0;
          var x0 = 10 + (hh - 5) * 18, ex = D.HOURS_VOL[hh] / 12;
          g.fillStyle = f ? '#a855f7' : 'rgba(168, 85, 247, 0.28)';
          g.fillRect(x0, base - Math.max(1, vi * k2), 11, Math.max(1, vi * k2));
          g.fillStyle = f ? '#18b8a8' : 'rgba(24, 184, 168, 0.28)';
          g.fillRect(x0, base, 11, Math.max(1, vo * k2));
          if (!f) {
            g.fillStyle = 'rgba(255, 255, 255, 0.12)';
            g.fillRect(x0, base - ex * 54, 11, ex * 54);
          }
          if (hh % 3 === 2) {
            g.fillStyle = '#7e879c'; g.font = '10px monospace'; g.textAlign = 'center';
            g.fillText(D.pad(hh), x0 + 5, 138);
          }
        }
      }
      renderStats();
      statsTimer = setInterval(renderStats, 1000);
    }

    // Settings Modal (Quality, Time-of-Day, Speed Warp, Sound, FPS)
    function openSettingsModal() {
      settingsOverlay.hidden = false;
      syncSettingButtons();
    }

    function syncSettingButtons() {
      syncAvatarButtons();
      var rs = E.getRenderStats ? E.getRenderStats() : null;
      var faceBtn = document.getElementById('btnFaceZoom');
      if (faceBtn) {
        faceBtn.classList.toggle('active', !!S.faceZoom);
        faceBtn.onclick = function() {
          if (game.toggleFaceZoom) game.toggleFaceZoom();
          settingsOverlay.hidden = true;
          syncSettingButtons();
        };
      }
      var swRow = document.getElementById('melaninSwatches');
      if (swRow && G.PM_NPC && G.PM_NPC.MELANIN_TONES) {
        swRow.innerHTML = '';
        G.PM_NPC.MELANIN_TONES.forEach(function(tone) {
          var sw = el(swRow, 'button', 'swatch-btn', '');
          sw.title = tone.label;
          sw.style.background = tone.hex;
          sw.classList.toggle('active', String(S.skinTone || '').toLowerCase() === tone.hex.toLowerCase());
          sw.onclick = function() {
            if (game.setMelaninTone) game.setMelaninTone(tone.hex);
            syncSettingButtons();
          };
        });
      }
      document.querySelectorAll('[data-qual]').forEach(function(b) {
        b.classList.toggle('active', b.dataset.qual === E.getQuality());
        b.onclick = function() { E.setQuality(b.dataset.qual); syncSettingButtons(); };
      });
      var qd = document.getElementById('qualDetails');
      if (qd && rs) {
        qd.textContent = 'Shadow ' + (rs.shadowSize || 'OFF') +
          ' · GI ' + (rs.gi ? 'ON' : 'Basic') +
          ' · AO ' + (rs.ao ? 'SSAO' : 'OFF') +
          ' · AA ' + rs.aa +
          ' · Pool ' + rs.texPoolLimitMB + ' MB' +
          ' · Res ' + rs.resScalePct + '%' +
          (rs.scaledNote ? (' · ' + rs.scaledNote) : '');
      }
      document.querySelectorAll('[data-vram]').forEach(function(b) {
        var cur = rs ? rs.manualBudgetMB : 0;
        b.classList.toggle('active', Number(b.dataset.vram) === cur);
        b.onclick = function() {
          if (E.setVramBudgetMB) E.setVramBudgetMB(Number(b.dataset.vram));
          syncSettingButtons();
        };
      });
      document.querySelectorAll('[data-time]').forEach(function(b) {
        b.classList.toggle('active', b.dataset.time === S.timePreset);
        b.onclick = function() { game.setTimePreset(b.dataset.time); syncSettingButtons(); };
      });
      document.querySelectorAll('[data-warp]').forEach(function(b) {
        b.classList.toggle('active', Number(b.dataset.warp) === S.warp);
        b.onclick = function() { S.warp = Number(b.dataset.warp); syncSettingButtons(); };
      });
      var sfxBtn = document.getElementById('setSfxBtn');
      sfxBtn.textContent = A.ANN.sfx ? 'ON' : 'OFF';
      sfxBtn.classList.toggle('active', A.ANN.sfx);
      sfxBtn.onclick = function() { A.toggleSFX(); syncSettingButtons(); };

      var npcVoiceBtn = document.getElementById('setNpcVoiceBtn');
      if (npcVoiceBtn) {
        npcVoiceBtn.textContent = A.ANN.npcVoice ? 'ON' : 'OFF';
        npcVoiceBtn.classList.toggle('active', A.ANN.npcVoice);
        npcVoiceBtn.onclick = function() { A.toggleNpcVoice(); syncSettingButtons(); };
      }

      var fpsBtn = document.getElementById('setFpsBtn');
      fpsBtn.textContent = S.showFPS ? 'VISIBLE' : 'HIDDEN';
      fpsBtn.classList.toggle('active', S.showFPS);
      fpsBtn.onclick = function() { S.showFPS = !S.showFPS; fpsBadgeEl.hidden = !S.showFPS; syncSettingButtons(); };

      // Universal Input System Settings (PC / Mobile / Gamepad)
      var inp = game.inputSys;
      if (inp) {
        var ci = document.getElementById('inputCapsInfo');
        if (ci) {
          ci.textContent = 'Active: ' + inp.getMode().toUpperCase() +
            ' · Auto: ' + inp.caps.autoMode.toUpperCase() +
            ' · Touch: ' + (inp.caps.hasTouch ? 'Yes' : 'No') +
            ' · Pad: ' + (inp.caps.padConnected ? 'Connected' : 'None') +
            ' · ' + inp.caps.orientation.toUpperCase() +
            (inp.caps.memGB ? (' · RAM ~' + inp.caps.memGB + 'GB') : '');
        }
        document.querySelectorAll('[data-imode]').forEach(function(b) {
          b.classList.toggle('active', b.dataset.imode === inp.cfg.modePref);
          b.onclick = function() { inp.setModePref(b.dataset.imode); syncSettingButtons(); };
        });
        var tBox = document.getElementById('inputToggles');
        if (tBox) {
          tBox.innerHTML = '';
          [
            ['leftHanded',   'Left-Handed'],
            ['toggleSprint', 'Toggle Sprint'],
            ['autoRun',      'Auto-Run'],
            ['invertY',      'Invert Y'],
            ['haptics',      'Vibration'],
            ['gyro',         'Gyro Cam']
          ].forEach(function(item) {
            var k = item[0];
            var tb = el(tBox, 'button', 'seg-btn' + (inp.cfg[k] ? ' active' : ''), item[1] + ': ' + (inp.cfg[k] ? 'ON' : 'OFF'), function() {
              if (k === 'gyro') inp.enableGyro(!inp.cfg.gyro);
              else { var patch = {}; patch[k] = !inp.cfg[k]; inp.updateCfg(patch); }
              syncSettingButtons();
            });
            tb.style.border = '1px solid rgba(255,255,255,.16)';
          });
        }
        var sBox = document.getElementById('inputSliders');
        if (sBox) {
          sBox.innerHTML = '';
          [
            ['mouseSens',  'Mouse Sens',  0.3, 2.5, 0.1],
            ['touchSens',  'Touch Sens',  0.4, 2.5, 0.1],
            ['btnScale',   'Btn Size',    0.75,1.35,0.05],
            ['btnOpacity', 'Btn Opacity', 0.35,1.0, 0.05],
            ['fov',        'Camera FOV',  45,  85,  1]
          ].forEach(function(sd) {
            var wrap = el(sBox, 'label', '');
            wrap.style.cssText = 'display:flex;flex-direction:column;gap:2px';
            var lbl = el(wrap, 'span', '', sd[1] + ': ' + inp.cfg[sd[0]]);
            var rng = document.createElement('input');
            rng.type = 'range'; rng.min = sd[2]; rng.max = sd[3]; rng.step = sd[4]; rng.value = inp.cfg[sd[0]];
            rng.oninput = function() {
              var patch = {}; patch[sd[0]] = Number(rng.value);
              inp.updateCfg(patch);
              lbl.textContent = sd[1] + ': ' + inp.cfg[sd[0]];
            };
            wrap.appendChild(rng);
          });
        }
        var kb = document.getElementById('keybindGrid');
        if (kb) {
          kb.innerHTML = '';
          ['forward','back','left','right','sprint','crouch','jump','interact','phone','map'].forEach(function(act) {
            var btn = el(kb, 'button', 'seg-btn', act.toUpperCase() + ': ' + (inp.cfg.keys[act] === ' ' ? 'SPACE' : inp.cfg.keys[act].toUpperCase()), function() {
              btn.textContent = act.toUpperCase() + ': [PRESS KEY]';
              inp.beginRebind(act, function() { syncSettingButtons(); });
            });
            btn.style.cssText = 'border:1px solid rgba(255,255,255,.16);font-size:10px';
          });
        }
      }
    }

    // Open-World Pune + PCMC Atlas Modal
    var curAtlasTab = 'zones';
    function openAtlasModal() {
      if (!atlasOverlay) return;
      atlasOverlay.hidden = false;
      var tabs = document.querySelectorAll('#atlasTabs [data-atab]');
      tabs.forEach(function(tb) {
        tb.classList.toggle('teal', tb.dataset.atab === curAtlasTab);
        tb.onclick = function() { curAtlasTab = tb.dataset.atab; openAtlasModal(); };
      });
      var list = document.getElementById('atlasList');
      var searchInp = document.getElementById('atlasSearchInp');
      if (searchInp) {
        var needsSearch = (curAtlasTab === 'localities' || curAtlasTab === 'categories');
        searchInp.hidden = !needsSearch;
        if (!searchInp._wired) {
          searchInp._wired = true;
          searchInp.addEventListener('input', function() { openAtlasModal(); });
        }
      }
      var aq = (searchInp && !searchInp.hidden ? searchInp.value : '').trim().toLowerCase();
      if (!list || !G.PM_OPENWORLD) return;
      list.innerHTML = '';
      var OW = G.PM_OPENWORLD;

      if (curAtlasTab === 'localities' && G.PM_CATALOG) {
        var locs = G.PM_CATALOG.searchLocalities(aq, 'All');
        locs.forEach(function(loc) {
          var card = el(list, 'div', 'atlas-card');
          el(card, 'b', '', loc.name);
          el(card, 'span', '', loc.lat.toFixed(4) + '°N, ' + loc.lon.toFixed(4) + '°E · ' + loc.realKm + ' km from PCMC · ' + loc.kind.toUpperCase());
          var foot = el(card, 'div', 'atlas-foot');
          el(foot, 'span', 'atlas-tag', loc.region);
          el(foot, 'button', 'mm-act drive', 'Travel', function() {
            atlasOverlay.hidden = true;
            if (game.teleportTo) game.teleportTo(loc.x, loc.z, loc.name + ' (' + loc.region + ')');
          });
        });
        if (!locs.length) el(list, 'div', 'muted-text', 'No locality matched "' + aq + '".');
      } else if (curAtlasTab === 'categories' && G.PM_CATALOG) {
        G.PM_CATALOG.BUSINESS_CATEGORIES.forEach(function(cat) {
          var items = aq ? cat.items.filter(function(it) { return it.toLowerCase().indexOf(aq) >= 0 || cat.group.toLowerCase().indexOf(aq) >= 0; }) : cat.items;
          if (!items.length) return;
          var card = el(list, 'div', 'atlas-card');
          var hdr = el(card, 'b', '', cat.group + ' (' + items.length + ')');
          hdr.style.color = cat.color;
          el(card, 'span', '', items.join(' · '));
          el(card, 'span', 'atlas-tag', 'Asset Class Catalog');
        });
      } else if (curAtlasTab === 'zones') {
        OW.ZONES.forEach(function(z) {
          var card = el(list, 'div', 'atlas-card');
          el(card, 'b', '', z.name);
          el(card, 'span', '', z.areas.join(' · '));
          var foot = el(card, 'div', 'atlas-foot');
          el(foot, 'span', 'atlas-tag', z.group);
          el(foot, 'button', 'mm-act drive', 'Travel', function() {
            atlasOverlay.hidden = true;
            if (game.teleportTo) game.teleportTo(z.x, z.z, z.name);
          });
        });
      } else if (curAtlasTab === 'landmarks') {
        OW.LANDMARKS.forEach(function(lm) {
          var card = el(list, 'div', 'atlas-card');
          el(card, 'b', '', lm.name);
          el(card, 'span', '', 'Type: ' + lm.kind.toUpperCase() + ' · (' + Math.round(lm.x) + 'm, ' + Math.round(lm.z) + 'm)');
          var foot = el(card, 'div', 'atlas-foot');
          el(foot, 'span', 'atlas-tag', lm.zone);
          el(foot, 'button', 'mm-act drive', 'Visit', function() {
            atlasOverlay.hidden = true;
            if (game.teleportTo) game.teleportTo(lm.x, lm.z - 50, lm.name, Math.PI, -13.93);
          });
        });
      } else if (curAtlasTab === 'rail') {
        OW.RAIL_STATIONS.forEach(function(rs) {
          var card = el(list, 'div', 'atlas-card');
          el(card, 'b', '', rs.name);
          el(card, 'span', '', 'Broad-Gauge Tracks · Canopy · FOB · LHB Coach');
          var foot = el(card, 'div', 'atlas-foot');
          el(foot, 'span', 'atlas-tag', 'Central Railway');
          el(foot, 'button', 'mm-act drive', 'Visit', function() {
            atlasOverlay.hidden = true;
            if (game.teleportTo) game.teleportTo(rs.x + 6.4, rs.z + 18, rs.name, 0.35, -12.85);
          });
        });
      } else if (curAtlasTab === 'shops') {
        Object.keys(OW.SHOP_CATEGORIES).forEach(function(cat) {
          var card = el(list, 'div', 'atlas-card');
          el(card, 'b', '', cat.toUpperCase() + ' SHOPS');
          el(card, 'span', '', OW.SHOP_CATEGORIES[cat].map(function(it) { return it[0]; }).join(' · '));
          el(card, 'span', 'atlas-tag', 'Active Streetfront Signs');
        });
        var nCard = el(list, 'div', 'atlas-card');
        el(nCard, 'b', '', 'NIGHTLIFE & ENTERTAINMENT');
        el(nCard, 'span', '', OW.NIGHTLIFE_NAMES.map(function(it) { return it[0]; }).join(' · '));
        var nf = el(nCard, 'div', 'atlas-foot');
        el(nf, 'span', 'atlas-tag', 'Koregaon Park / Balewadi');
        el(nf, 'button', 'mm-act drive', 'Visit KP', function() {
          atlasOverlay.hidden = true;
          if (game.teleportTo) game.teleportTo(330, 420, 'Koregaon Park Nightlife');
        });
      } else if (curAtlasTab === 'roads') {
        OW.MAJOR_ROADS.forEach(function(rd) {
          var card = el(list, 'div', 'atlas-card');
          el(card, 'b', '', rd.name);
          el(card, 'span', '', 'Width ' + rd.w + 'm · Asphalt · Divider · Footpaths');
          el(card, 'span', 'atlas-tag', 'Arterial Network');
        });
      } else if (curAtlasTab === 'sources' && game.osmMobility && game.osmMobility.sources) {
        game.osmMobility.sources.forEach(function(src) {
          var card = el(list, 'div', 'atlas-card');
          el(card, 'b', '', src.name);
          el(card, 'span', '', src.role);
          var foot = el(card, 'div', 'atlas-foot');
          el(foot, 'span', 'atlas-tag', 'Reference');
          var lk = document.createElement('a');
          lk.href = src.url;
          lk.target = '_blank';
          lk.rel = 'noopener noreferrer';
          lk.className = 'mm-act';
          lk.style.textDecoration = 'none';
          lk.textContent = 'Open';
          foot.appendChild(lk);
        });
      }
      var osmInp = document.getElementById('osmFileInp');
      if (osmInp && !osmInp._wired) {
        osmInp._wired = true;
        osmInp.addEventListener('change', function(ev) {
          var file = ev.target.files && ev.target.files[0];
          var st = document.getElementById('osmImportStatus');
          if (!file || !game.osmMobility) return;
          var reader = new FileReader();
          reader.onload = function() {
            try {
              var parsed = JSON.parse(String(reader.result || '{}'));
              var res = game.osmMobility.importOsmJson(parsed);
              if (st) st.textContent = 'Loaded OSM: ' + res.buildings + ' buildings, ' + res.roads + ' roads · ' + res.attribution;
              setMsgSafe('Imported real OSM geometry (' + res.buildings + ' buildings, ' + res.roads + ' roads)');
            } catch (e) {
              if (st) st.textContent = 'Invalid JSON file — export raw data (JSON) from Overpass Turbo.';
            }
          };
          reader.readAsText(file);
        });
      }
    }

    // End-of-Line Motorman Scorecard
    function showEndOverlay() {
      endOverlay.hidden = false;
      var maxPossible = Math.max(1, S.perStation.length) * 120;
      var pct = S.score / maxPossible;
      var grade = pct >= 0.85 ? 'S' : pct >= 0.68 ? 'A' : pct >= 0.5 ? 'B' : 'C';
      var title = pct >= 0.85 ? 'Master Motorman' : pct >= 0.68 ? 'Smooth Operator' : pct >= 0.5 ? 'Solid Shift' : 'Mind the Gap';
      document.getElementById('endTitle').textContent = 'Terminated at ' + S.stations[S.stations.length - 1].name;
      document.getElementById('gradeVal').textContent = grade;
      document.getElementById('gradeTitle').textContent = title;
      document.getElementById('finalScore').textContent = S.score;
      var mm = Math.floor(S.elapsed / 60), ss = Math.floor(S.elapsed % 60);
      document.getElementById('finalTime').textContent = mm + ':' + D.pad(ss);
      var rl = document.getElementById('resultsList');
      rl.innerHTML = '';
      S.perStation.forEach(function(r) {
        var row = el(rl, 'div', 'row');
        el(row, 'span', '', r.name);
        el(row, 'span', 'num', '+' + r.pts + ' (' + r.dist + 'm off)');
      });
    }
    document.getElementById('btnRestartShift').onclick = function() {
      endOverlay.hidden = true;
      game.startDrive(S.lineKey, S.dir);
    };
    document.getElementById('btnEndMenu').onclick = function() {
      endOverlay.hidden = true;
      openMetroModal(S.lineKey, S.dir);
    };

    // Build Rail Dots only when line changes (cached to eliminate querySelectorAll in HUD loop!)
    var lastRailLine = '';
    var railDots = [];
    function rebuildRailDots() {
      var key = S.lineKey + '|' + S.dir;
      if (lastRailLine === key) return;
      lastRailLine = key;
      railEl.innerHTML = '';
      railDots = [];
      S.stations.forEach(function(_, i) {
        var d = document.createElement('div');
        d.className = 'rail-dot';
        d.style.left = (i / Math.max(1, S.stations.length - 1) * 100) + '%';
        railEl.appendChild(d);
        railDots.push(d);
      });
      railEl.appendChild(railFill);
      cache.railPct = null;
      cache.railState = null;
    }

    // Dirty-Checked HUD Sync (Zero DOM Thrashing!)
    var lastHeavyHud = 0;

    function syncHUD(st) {
      var now = performance.now();
      var idx = Math.min(S.stationIdx, S.stations.length - 1);
      var line = D.LINES[S.lineKey];
      var target = S.stations[idx];
      var distM = Math.round(target.worldX - S.x);
      var veh = (game.phys && game.phys.veh) ? game.phys.veh : null;
      var driving = !!(veh && veh.driving);
      var vSpd = driving ? (veh.speed || 0) : 0;
      var vKindRaw = veh && veh.kind ? String(veh.kind) : '';
      var spdKmh = driving
        ? Math.round(Math.abs(vSpd) * 3.6)
        : (S.phase === 'wait' ? 0 : Math.round(Math.abs(S.v) * 3.6));

      // Line badge
      var lineKeyDir = S.lineKey + '|' + S.dir;
      if (cache.line !== lineKeyDir) {
        cache.line = lineKeyDir;
        lineDot.style.color = line.edge;
        lineDot.style.background = line.edge;
        lineLabelEl.textContent = line.label;
        rebuildRailDots();
      }

      // Driver XP / Rank badge (cached to avoid per-frame DOM writes)
      var xpVal = Number.isFinite(S.driverXp) ? S.driverXp : 0;
      if (!xpVal && !cache.xpLoaded) {
        cache.xpLoaded = true;
        try { xpVal = parseInt(localStorage.getItem('pm_driver_xp') || '0', 10) || 0; S.driverXp = xpVal; } catch (_) {}
      }
      var rName = xpVal >= 2000 ? 'Legend' : (xpVal >= 800 ? 'Captain' : (xpVal >= 250 ? 'Loco Pilot' : 'Trainee'));
      var rKey = xpVal + '|' + rName;
      if (cache.rankKey !== rKey) {
        cache.rankKey = rKey;
        var rEl = document.getElementById('driverRankBadge');
        if (rEl) rEl.textContent = xpVal + ' XP · ' + rName;
      }

      // Next stop / active street vehicle status
      var nextLbl = driving ? 'Vehicle' : 'Next Stop';
      if (nextStopLabelEl && cache.nextLbl !== nextLbl) {
        cache.nextLbl = nextLbl;
        nextStopLabelEl.textContent = nextLbl;
      }

      var nextTxt = driving
        ? ('DRIVING ' + (vKindRaw || 'car').toUpperCase() + ' · ' + (S.curZoneName || 'PCMC'))
        : S.phase === 'finished'
          ? 'Terminated'
          : S.phase === 'wait'
            ? ('Wait at ' + target.name)
            : S.phase === 'dwell'
              ? ('At ' + target.name + ' · ' + Math.ceil(S.dwellLeft) + 's')
              : (target.name + ' · ' + distM + ' m');
      if (cache.nextTxt !== nextTxt) {
        cache.nextTxt = nextTxt;
        nextStopEl.textContent = nextTxt;
      }

      // Clock & Speed & Notch / Vehicle mode badge
      var clkTxt = D.hms(S.t).slice(0, 5) + (S.warp > 1 ? ' (' + S.warp + '×)' : '');
      if (cache.clkTxt !== clkTxt) {
        cache.clkTxt = clkTxt;
        clockValEl.textContent = clkTxt;
      }

      if (cache.spdKmh !== spdKmh) {
        cache.spdKmh = spdKmh;
        speedValEl.textContent = spdKmh;
      }

      var notchTxt, notchCls;
      if (driving) {
        var vBadge = vKindRaw === 'scooter' ? 'SCOOT' : vKindRaw === 'auto' ? 'AUTO' : 'CAR';
        var vBrk = !!(game.keys && (game.keys.brkKey || (game.keys.down && !game.keys.up)));
        var vMode, vState = '';
        if (vSpd < -0.14) {
          vMode = 'REV';
          vState = ' brk';
        } else if (vBrk && vSpd > 0.14) {
          vMode = 'BRK';
          vState = ' brk';
        } else if (vSpd > 0.14) {
          vMode = 'FWD';
          vState = ' pwr';
        } else {
          vMode = 'PARK';
        }
        notchTxt = vBadge + ' ' + vMode;
        notchCls = 'notch-pill num' + vState;
      } else {
        notchTxt = st.notchLabel;
        notchCls = 'notch-pill num' + (st.activeNotch > 0 ? ' pwr' : st.activeNotch < 0 ? ' brk' : '');
      }
      if (cache.notch !== notchTxt) {
        cache.notch = notchTxt;
        notchValEl.textContent = notchTxt;
      }
      if (cache.notchCls !== notchCls) {
        cache.notchCls = notchCls;
        notchValEl.className = notchCls;
      }

      // Signal & ATC Limit (or vehicle top speed while driving)
      var sigLampCls = driving
        ? 'sig-lamp'
        : ('sig-lamp' + (st.sig === 'RED' ? ' red' : st.sig === 'YELLOW' ? ' yellow' : ''));
      var sigTxt = driving
        ? ('MAX ' + (vKindRaw === 'car' ? 86 : vKindRaw === 'scooter' ? 65 : 47))
        : (S.phase === 'dwell' ? 'HOLD' : ('LIM ' + st.limit));
      if (cache.sigLampCls !== sigLampCls) {
        cache.sigLampCls = sigLampCls;
        sigLampEl.className = sigLampCls;
      }
      if (cache.sigTxt !== sigTxt) {
        cache.sigTxt = sigTxt;
        sigTextEl.textContent = sigTxt;
      }

      // Camera label
      var camTxt = driving
        ? 'CAM: CHASE'
        : (S.camMode === 'cab' ? 'CAM: CAB' : S.camMode === 'outside' ? 'CAM: OUTSIDE' : 'CAM: WALK');
      if (cache.camTxt !== camTxt) {
        cache.camTxt = camTxt;
        btnCam.textContent = camTxt;
      }

      // Score pill (visible in manual mode)
      var showScore = !S.auto && S.phase !== 'intro';
      if (cache.showScore !== showScore) {
        cache.showScore = showScore;
        scorePillEl.hidden = !showScore;
      }
      if (showScore && cache.score !== S.score) {
        cache.score = S.score;
        scoreValEl.textContent = S.score;
      }

      // Toast message
      var msgShow = !!S.msg;
      if (cache.msg !== S.msg || cache.msgShow !== msgShow) {
        cache.msg = S.msg;
        cache.msgShow = msgShow;
        msgEl.textContent = S.msg;
        msgEl.classList.toggle('show', msgShow);
      }

      // Stopping Precision Guide (Driver mode approaching station within 240m!)
      var showGuide = !driving && S.phase === 'running' && !S.auto && distM <= 240 && distM >= -24;
      if (cache.showGuide !== showGuide) {
        cache.showGuide = showGuide;
        stopGuideEl.hidden = !showGuide;
      }
      if (showGuide) {
        var norm = Math.max(0, Math.min(100, 50 - (distM / 36) * 50));
        var normStr = (Math.round(norm * 10) / 10) + '%';
        if (cache.stopNorm !== normStr) {
          cache.stopNorm = normStr;
          stopNeedleEl.style.left = normStr;
        }
        var distStr = (distM >= 0 ? distM + ' m to STOP' : 'OVERSHOT ' + (-distM) + ' m');
        if (cache.stopDist !== distStr) {
          cache.stopDist = distStr;
          stopDistEl.textContent = distStr;
          stopDistEl.style.color = Math.abs(distM) <= 18 ? '#22c55e' : distM < -18 ? '#ef4444' : '#ffb020';
        }
      }

      // Context Dock Mode + Dynamic Button States (keep walk dock active while driving so Exit [F] stays accessible)
      buildDock((S.camMode === 'walk' || driving) ? 'walk' : 'driver');
      if (atoBtnEl && cache.auto !== S.auto) {
        cache.auto = S.auto;
        atoBtnEl.textContent = S.auto ? 'ATO: ON' : 'MANUAL';
        atoBtnEl.classList.toggle('active', S.auto);
      }
      if (driveBtnEl && cache.driving !== driving) {
        cache.driving = driving;
        driveBtnEl.textContent = driving ? 'Exit [F]' : 'Drive [F]';
        driveBtnEl.classList.toggle('active', driving);
        driveBtnEl.classList.toggle('brk', driving);
        driveBtnEl.classList.toggle('highlight', !driving);
        driveBtnEl.setAttribute('aria-pressed', driving ? 'true' : 'false');
      }
      if (dockMode === 'walk' && cache.vehActive !== vKindRaw) {
        cache.vehActive = vKindRaw;
        ['car', 'auto', 'scooter'].forEach(function(k) {
          var vb = vehBtnEls[k];
          if (!vb) return;
          var sel = k === vKindRaw;
          vb.classList.toggle('active', sel);
          vb.classList.toggle('pwr', sel);
          vb.setAttribute('aria-pressed', sel ? 'true' : 'false');
        });
      }
      if (skipWaitBtn) {
        var skipHidden = driving || S.phase !== 'wait';
        if (cache.skipHidden !== skipHidden) {
          cache.skipHidden = skipHidden;
          skipWaitBtn.hidden = skipHidden;
        }
      }
      if (boardBtn) {
        var boardHidden = driving || !st.doorsOpen;
        if (cache.boardHidden !== boardHidden) {
          cache.boardHidden = boardHidden;
          boardBtn.hidden = boardHidden;
        }
        var bTxt = st.inTrain ? 'Step Off Train' : 'Step On Board';
        if (cache.bTxt !== bTxt) { cache.bTxt = bTxt; boardBtn.textContent = bTxt; }
      }
      if (depBtn) {
        var depHidden = !(S.phase === 'dwell' && S.dwellLeft > 2);
        if (cache.depHidden !== depHidden) {
          cache.depHidden = depHidden;
          depBtn.hidden = depHidden;
        }
      }

      // Throttled 4Hz UI updates (Load, Rail Progress, FPS, Phone App)
      if (now - lastHeavyHud >= 250) {
        lastHeavyHud = now;

        var ldTxt = S.load + '/975';
        if (cache.ldTxt !== ldTxt) { cache.ldTxt = ldTxt; loadValEl.textContent = ldTxt; }

        if (S.showFPS) {
          var r = st.renderStats;
          var ts = st.texStats;
          var fpsTxt = st.fps + ' FPS · ' + (st.cpuMs != null ? st.cpuMs : 0) + 'ms';
          if (r) {
            fpsTxt += ' · ' + r.label.toUpperCase() + ' (' + r.resScalePct + '%)\n' +
              'VRAM ' + r.vramUsedMB.toFixed(0) + '/' + r.vramBudgetMB + ' MB · Tex ' + (ts ? (ts.count + ' (' + ts.mb.toFixed(1) + 'MB)') : '-') + '\n' +
              'Shad ' + (r.shadowSize || 'OFF') + ' · ' + r.aa + (r.gi ? ' · GI' : '') + (r.ao ? ' · AO' : '') + ' · ' + r.drawCalls + ' dc' +
              (r.scaledNote ? (' [' + r.scaledNote + ']') : '') + '\n' +
              'Zone: ' + (S.curZoneName || 'PCMC');
          }
          if (cache.fps !== fpsTxt) {
            cache.fps = fpsTxt;
            fpsBadgeEl.textContent = fpsTxt;
            fpsBadgeEl.style.color = st.fps >= 45 ? '#4ade80' : st.fps >= 24 ? '#fbbf24' : '#f87171';
          }
        }

        var rLbl = S.phase === 'finished' ? 'Journey Complete' : ('Station ' + (idx + 1) + ' of ' + S.stations.length);
        if (cache.rLbl !== rLbl) { cache.rLbl = rLbl; railLabelEl.textContent = rLbl; }
        var rMeta = S.stations[0].name + ' → ' + S.stations[S.stations.length - 1].name;
        if (cache.rMeta !== rMeta) { cache.rMeta = rMeta; railMetaEl.textContent = rMeta; }

        var pctStr = ((idx / Math.max(1, S.stations.length - 1)) * 100) + '%';
        if (cache.railPct !== pctStr) {
          cache.railPct = pctStr;
          railFill.style.width = pctStr;
        }
        var railState = idx + '|' + (S.phase === 'finished' ? 1 : 0) + '|' + railDots.length;
        if (cache.railState !== railState) {
          cache.railState = railState;
          for (var d = 0; d < railDots.length; d++) {
            railDots[d].classList.toggle('done', d < idx);
            railDots[d].classList.toggle('cur', d === idx && S.phase !== 'finished');
          }
        }

        if (phoneCard && cache.phoneHidden !== true) {
          cache.phoneHidden = true;
          phoneCard.hidden = true;
        }
      }
    }

    // Parse shareable invite link (?room=PCMC-XXXX&ws=wss://...)
    function parseInviteParams() {
      try {
        var qs = new URLSearchParams(location.search || '');
        var rCode = (qs.get('room') || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
        var wsParam = (qs.get('ws') || '').trim();
        return { room: rCode, ws: wsParam };
      } catch (_) {
        return { room: '', ws: '' };
      }
    }
    var inviteParams = parseInviteParams();

    function genRoomCode() {
      var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      var out = 'PCMC-';
      for (var i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
      return out;
    }

    // Multiplayer & PCMC Zone Modal (XSS-safe DOM rendering)
    function renderMultiState() {
      if (!multiOverlay) return;
      var net = game.net;
      var stEl = document.getElementById('mpStatus');
      var connBtn = document.getElementById('mpConnectBtn');
      var pBox = document.getElementById('mpPlayers');
      var logEl = document.getElementById('mpChatLog');
      var wBtn = document.getElementById('mpWeatherBtn');
      if (wBtn) wBtn.textContent = 'Weather: ' + (S.weather === 'rain' ? 'Rain' : 'Clear');
      if (!net) return;
      if (connBtn) connBtn.textContent = net.connected ? 'Disconnect' : (net.connecting ? 'Connecting…' : 'Connect Server');
      if (stEl) {
        stEl.innerHTML = '';
        if (net.connected) {
          var cnt = net.remoteList().length + 1;
          stEl.appendChild(document.createTextNode('Online · Room '));
          var rb = document.createElement('b'); rb.textContent = net.room;
          stEl.appendChild(rb);
          stEl.appendChild(document.createTextNode(' · ' + cnt + '/5 players · 30 Hz sync' + (net.pingMs ? (' · ' + net.pingMs + 'ms') : '')));
        } else if (net.reconnecting) {
          stEl.textContent = 'Reconnecting with exponential backoff…';
        } else {
          stEl.appendChild(document.createTextNode('Offline single-player mode · Run '));
          var cd = document.createElement('code'); cd.textContent = 'node server/server.js';
          stEl.appendChild(cd);
          stEl.appendChild(document.createTextNode(' or connect to a hosted wss:// URL.'));
        }
      }
      if (pBox) {
        pBox.innerHTML = '';
        if (net.connected) {
          var selfChip = el(pBox, 'div', 'glass-pill', '');
          selfChip.style.cssText = 'padding:4px 8px;display:inline-flex;align-items:center;gap:6px';
          var d0 = el(selfChip, 'span', '');
          d0.style.cssText = 'width:10px;height:10px;border-radius:50%;background:' + net.color;
          el(selfChip, 'span', '', (S.playerName || 'You') + ' (You)');
          net.remoteList().forEach(function(r) {
            var ch = el(pBox, 'div', 'glass-pill', '');
            ch.style.cssText = 'padding:4px 8px;display:inline-flex;align-items:center;gap:6px';
            var d = el(ch, 'span', '');
            d.style.cssText = 'width:10px;height:10px;border-radius:50%;background:' + (r.color || '#18b8a8');
            el(ch, 'span', '', r.name || 'Player');
          });
        } else {
          el(pBox, 'span', 'muted-text', 'Not connected to WebSocket server.');
        }
      }
      if (logEl) {
        logEl.innerHTML = '';
        var list = net.chat || [];
        if (!list.length) el(logEl, 'div', 'muted-text', 'No chat messages yet.');
        list.slice(-20).forEach(function(m) {
          var row = el(logEl, 'div', '');
          row.style.marginBottom = '3px';
          if (m.system) {
            row.style.color = '#9aa3b8';
            row.textContent = '• ' + m.text;
          } else {
            var nm = el(row, 'b', '', (m.from || 'Player') + ': ');
            nm.style.color = m.color || '#18b8a8';
            row.appendChild(document.createTextNode(m.text || ''));
          }
        });
        logEl.scrollTop = logEl.scrollHeight;
      }
    }

    var multiWired = false;
    function openMultiModal() {
      if (!multiOverlay) return;
      multiOverlay.hidden = false;
      if (!multiWired) {
        multiWired = true;
        var connBtn = document.getElementById('mpConnectBtn');
        var newRoomBtn = document.getElementById('mpNewRoomBtn');
        var copyLinkBtn = document.getElementById('mpCopyLinkBtn');
        var respBtn = document.getElementById('mpRespawnBtn');
        var wBtn = document.getElementById('mpWeatherBtn');
        var sendBtn = document.getElementById('mpChatSend');
        var chatInp = document.getElementById('mpChatInp');
        var roomInp = document.getElementById('mpRoom');
        var urlInp = document.getElementById('mpUrl');
        if (inviteParams.room && roomInp) roomInp.value = inviteParams.room;
        if (inviteParams.ws && urlInp) urlInp.value = inviteParams.ws;

        var MODE_INFO = {
          duo: { label: 'Duo', max: 2 },
          trio: { label: 'Trio', max: 3 },
          squad4: { label: 'Squad', max: 4 },
          squad: { label: 'Squad+', max: 5 }
        };
        var urlMode = '';
        try { urlMode = (new URLSearchParams(location.search).get('mode') || '').toLowerCase(); } catch (_) {}
        var selectedMode = (urlMode && MODE_INFO[urlMode]) ? urlMode : (S.partyMode && MODE_INFO[S.partyMode] ? S.partyMode : 'squad');
        S.partyMode = selectedMode;
        function syncModeUi() {
          var mi = MODE_INFO[selectedMode] || MODE_INFO.squad;
          var hdr = document.getElementById('mpPlayersHdr');
          if (hdr) hdr.textContent = 'Connected Players (' + mi.label + ' · max ' + mi.max + ')';
          document.querySelectorAll('#mpModeBtns [data-mode]').forEach(function(mb) {
            mb.classList.toggle('active', mb.dataset.mode === selectedMode);
          });
        }
        document.querySelectorAll('#mpModeBtns [data-mode]').forEach(function(mb) {
          mb.onclick = function() {
            if (!MODE_INFO[mb.dataset.mode]) return;
            selectedMode = mb.dataset.mode;
            S.partyMode = selectedMode;
            syncModeUi();
            setMsgSafe('Party mode set to ' + MODE_INFO[selectedMode].label + ' (max ' + MODE_INFO[selectedMode].max + ' players)');
          };
        });
        syncModeUi();

        function doConnect() {
          var net = game.net;
          if (!net) return;
          var nm = (document.getElementById('mpName').value || 'Rider').trim();
          var rm = ((roomInp && roomInp.value) || 'PCMC-1').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'PCMC-1';
          if (roomInp) roomInp.value = rm;
          var ur = ((urlInp && urlInp.value) || '').trim();
          S.playerName = nm;
          net.connect(ur, nm, rm, S.avatar);
        }

        if (connBtn) connBtn.onclick = function() {
          var net = game.net;
          if (!net) return;
          if (net.connected || net.reconnecting) net.disconnect();
          else doConnect();
          renderMultiState();
        };
        var colBtn = document.getElementById('mpColyseusBtn');
        if (colBtn) colBtn.onclick = function() {
          var bridge = game.colyseusBridge;
          var stEl = document.getElementById('mpStatus');
          if (!bridge) return;
          var nm = (document.getElementById('mpName').value || 'Rider').trim();
          var base = ((urlInp && urlInp.value) || '').trim().replace(/^ws/, 'http') || 'http://localhost:2567';
          var worldUrl = base.replace(/:\d+$/, ':2570');
          var mi = MODE_INFO[selectedMode] || MODE_INFO.squad;
          if (stEl) stEl.textContent = 'Connecting Colyseus 0.18 (' + base + ') · ' + mi.label + '…';
          var statusSummary = '';
          (bridge.fetchServerStatus ? bridge.fetchServerStatus(base).catch(function() { return null; }) : Promise.resolve(null))
            .then(function(srv) {
              if (srv && srv.full) {
                throw new Error('Server full (' + srv.players + '/' + srv.maxPlayers + ' players)');
              }
              if (srv && typeof srv.players === 'number') {
                statusSummary = ' · ' + srv.players + '/' + srv.maxPlayers + ' online';
              }
              return bridge.authLogin(base, nm, S.avatar);
            })
            .then(function() { return bridge.reserveColyseusSeat({ zoneId: S.zone || 'pcmc', mode: selectedMode }); })
            .then(function(seat) {
              var rid = seat.roomId || (seat.room && seat.room.roomId) || 'metro_city';
              if (roomInp) roomInp.value = rid;
              if (stEl) stEl.textContent = 'Colyseus seat reserved · Room ' + rid + ' · ' + mi.label + ' (max ' + mi.max + ')' + statusSummary;
              return bridge.fetchCityWorld(worldUrl).catch(function() { return null; });
            })
            .then(function(wd) {
              if (wd && stEl) stEl.textContent += ' · World synced (' + (wd.events ? wd.events.length : 0) + ' events)';
            })
            .catch(function(err) {
              if (stEl) stEl.textContent = 'Colyseus: ' + err.message;
            });
        };
        if (newRoomBtn) newRoomBtn.onclick = function() {
          var code = genRoomCode();
          if (roomInp) roomInp.value = code;
          if (game.net && (game.net.connected || game.net.reconnecting)) game.net.disconnect();
          doConnect();
          setMsgSafe('Created ' + (MODE_INFO[selectedMode] || MODE_INFO.squad).label + ' room ' + code + ' — click Copy Invite Link!');
          renderMultiState();
        };
        if (copyLinkBtn) copyLinkBtn.onclick = function() {
          var rm = ((roomInp && roomInp.value) || 'PCMC-1').trim().toUpperCase();
          var ur = ((urlInp && urlInp.value) || '').trim();
          var mi = MODE_INFO[selectedMode] || MODE_INFO.squad;
          var link = location.origin + location.pathname + '?room=' + encodeURIComponent(rm) + '&mode=' + encodeURIComponent(selectedMode) + (ur ? ('&ws=' + encodeURIComponent(ur)) : '');
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(link).then(function() {
              setMsgSafe('Invite link copied: ' + rm + ' (' + mi.label + ' · max ' + mi.max + ')');
            }).catch(function() {
              window.prompt('Share this multiplayer invite link:', link);
            });
          } else {
            window.prompt('Share this multiplayer invite link:', link);
          }
        };
        if (respBtn) respBtn.onclick = function() {
          if (game.respawn) game.respawn();
          multiOverlay.hidden = true;
        };
        if (wBtn) wBtn.onclick = function() {
          if (game.toggleWeather) game.toggleWeather();
          renderMultiState();
        };
        var micBtn = document.getElementById('mpMicBtn');
        var spkBtn = document.getElementById('mpSpeakerBtn');
        if (spkBtn) {
          var audioEl = document.getElementById('mpRemoteAudio');
          spkBtn.onclick = function() {
            if (!audioEl) return;
            audioEl.muted = !audioEl.muted;
            spkBtn.textContent = audioEl.muted ? 'Speaker: Off' : 'Speaker: On';
            setMsgSafe(audioEl.muted ? 'Voice speaker muted' : 'Voice speaker enabled');
          };
        }
        if (micBtn) {
          micBtn.onclick = function() {
            var cm = game.callManager;
            var net = game.net;
            if (!cm) { setMsgSafe('WebRTC voice module unavailable.'); return; }
            var st = cm.getState ? cm.getState() : { state: 'idle', muted: false };
            if (st.state === 'connected' || st.state === 'calling') {
              var nowMuted = cm.toggleMute();
              micBtn.textContent = nowMuted ? 'Mic: Muted' : 'Mic: Live';
              setMsgSafe(nowMuted ? 'Microphone muted' : 'Microphone live');
            } else if (st.state === 'ringing' && cm.acceptCall) {
              setMsgSafe('Answering voice call…');
              micBtn.textContent = 'Mic: Live';
            } else if (net && net.connected) {
              var peers = net.remoteList ? net.remoteList() : [];
              if (!peers.length) {
                setMsgSafe('Waiting for another player in the room to start voice chat.');
                return;
              }
              cm.startCall(peers[0].id, false).then(function(ok) {
                if (ok) { micBtn.textContent = 'Mic: Live'; setMsgSafe('Live voice call started with ' + (peers[0].name || 'player')); }
              });
            } else {
              setMsgSafe('Connect to a multiplayer room first to use live mic voice chat.');
            }
          };
        }
        function sendChat() {
          var net = game.net;
          var txt = (chatInp.value || '').trim();
          if (!txt) return;
          if (net && net.connected) {
            net.send({ type: 'chat', text: txt });
            chatInp.value = '';
          } else {
            S.msg = 'Connect to server to chat with other players.';
            S.msgTimer = 2.2;
          }
        }
        if (sendBtn) sendBtn.onclick = sendChat;
        if (chatInp) chatInp.addEventListener('keydown', function(e) {
          if (e.key === 'Enter') sendChat();
        });
        document.querySelectorAll('#mpZones [data-zone]').forEach(function(zb) {
          zb.onclick = function() {
            if (game.teleportZone) game.teleportZone(zb.dataset.zone);
            multiOverlay.hidden = true;
          };
        });
        if (game.net) game.net.onUpdate = function() {
          renderMultiState();
          if (game.puneos && game.puneos.isOpen()) game.puneos.render();
        };
      }
      renderMultiState();
    }

    if (inviteParams.room) {
      setMsgSafe('Invite link loaded: room ' + inviteParams.room + ' · Click Multi → Connect!');
      var rField = document.getElementById('mpRoom');
      if (rField) rField.value = inviteParams.room;
      var uField = document.getElementById('mpUrl');
      if (inviteParams.ws && uField) uField.value = inviteParams.ws;
    }

    (function initQuickStart() {
      var pill = document.getElementById('quickStartPill');
      var btn = document.getElementById('quickStartDismiss');
      if (!pill || !btn) return;
      var seen = false;
      try { seen = localStorage.getItem('pm_qs_seen') === '1'; } catch (_) {}
      if (!seen) pill.style.display = 'inline-flex';
      btn.onclick = function() {
        pill.style.display = 'none';
        try { localStorage.setItem('pm_qs_seen', '1'); } catch (_) {}
      };
    })();

    return {
      syncHUD: syncHUD,
      showEndOverlay: showEndOverlay,
      openMetroModal: openMetroModal,
      openMultiModal: openMultiModal,
      openAtlas: openAtlasModal
    };
  }

  G.PM_UI_INIT = initUI;
})(window);
