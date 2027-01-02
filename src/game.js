// ---------- Unified Metro Simulation, Physics, Cameras & Seamless Driver/Passenger Switching ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var D = G.PM_DATA;
  var A = G.PM_AUDIO;
  var E = G.PM_3D;
  var NPC = G.PM_NPC;
  var TR = G.PM_TRAIN;
  var W = G.PM_WORLD;

  function initGame() {
    var train = TR.buildTrain();
    var world = W.buildWorld();
    var openWorld = G.PM_OPENWORLD ? G.PM_OPENWORLD.buildOpenWorld(E.scene) : null;
    var catalogStorefronts = G.PM_CATALOG && G.PM_CATALOG.buildDistrictStorefronts ? G.PM_CATALOG.buildDistrictStorefronts(E.scene) : null;
    var osmMobility = G.PM_OSM ? G.PM_OSM.buildMobilityExtras(E.scene) : null;
    var phys = G.PM_PHYS ? G.PM_PHYS.buildPhysicsAndVehicles(E.scene, openWorld) : null;
    var blenderAssets = G.PM_BLENDER ? G.PM_BLENDER.createBlenderAssets(E.scene, phys) : null;
    var worldAnim = G.PM_WORLD_ANIM ? G.PM_WORLD_ANIM.createWorldAnimator(E.scene) : null;
    var colyseusBridge = G.PM_COLYSEUS ? G.PM_COLYSEUS.createColyseusBridge({
      onSeatReserved: function(seat) { setMsg('Colyseus seat reserved: ' + (seat.roomId || (seat.room ? seat.room.roomId : '')), 2.8); }
    }) : null;
    var inputSys = G.PM_INPUT ? G.PM_INPUT.initInputSystem({
      onToast: function(t) { setMsg(t, 2.4); }
    }) : null;
    var riders = NPC.createCoachCrowd(train.root, train.seats, train.doorZs);

    // Player Avatar (Selectable Male/Female + Melanin Tone using hyper-real SSS rig!)
    var mobileMesh = new T.Group();
    mobileMesh.position.set(0, -0.34, 0.04);
    var phBody = new T.Mesh(E.BG, E.M('#1a1f2a', { pbr: true, metal: 0.78, rough: 0.24, env: 1.3 }));
    phBody.scale.set(0.078, 0.148, 0.012);
    var phScreen = new T.Mesh(E.BG, E.M('#0e1726', { emissive: 0.65, emissiveColor: '#48a8ff' }));
    phScreen.scale.set(0.070, 0.138, 0.004);
    phScreen.position.set(0, 0, 0.006);
    var phCamBump = new T.Mesh(E.BG, E.M('#0c0f14', { pbr: true, metal: 0.6, rough: 0.15 }));
    phCamBump.scale.set(0.032, 0.046, 0.005);
    phCamBump.position.set(-0.016, 0.042, -0.007);
    mobileMesh.add(phBody, phScreen, phCamBump);

    function spawnAvatar(kind, skinHex) {
      var base = NPC.PLAYER_PRESETS[kind === 'female' ? 'female' : 'male'];
      var preset = Object.assign({}, base, skinHex ? { skin: skinHex } : {});
      var m = NPC.person(E.scene, 4, 0.915, 16, kind === 'female' ? 2 : 3, null, preset);
      m.userData.j.elbow[1].add(mobileMesh);
      return m;
    }
    var me = spawnAvatar('male');

    // Platform boarding/alighting walkers (9 pairs)
    var walkers = [];
    var walkerGroup = new T.Group();
    E.scene.add(walkerGroup);
    train.doorZs.forEach(function(dz, idx) {
      for (var j = 0; j < 2; j++) {
        var wg = NPC.person(walkerGroup, 0, 0, 0, idx * 3 + j + 7, D.NPC_TYPES[D.TYPE_KEYS[(idx + j) % 6]]);
        walkers.push({ g: wg, z: dz + (j ? 0.25 : -0.25), out: j === 0, idx: idx });
      }
    });

    // Game State
    var S = {
      avatar: 'male', // male | female
      skinTone: '#d1a37b',
      curZoneName: 'Pimpri-Chinchwad (PCMC)',
      faceZoom: false,
      jumpVel: 0,
      jumpY: 0,
      phase: 'intro', // intro | wait | running | dwell | finished
      lineKey: 'purple',
      dir: 1,
      stations: D.getStationList('purple', 1),
      stationIdx: 0,
      x: 0,
      v: 0,
      a: 0,
      notch: 0, // -4 (EB), -3..-1 (B3..B1), 0 (N), 1..4 (P1..P4)
      auto: false, // ATO autopilot
      warp: 1,
      timePreset: 'live', // live | dawn | day | dusk | night
      timeOffset: 0, // offset vs real wall clock
      t: 0,
      sch: null,
      load: 140,
      before: 140,
      on: 0,
      off: 0,
      shownOn: 0,
      shownOff: 0,
      dwellAge: 0,
      dwellLeft: 0,
      score: 0,
      perStation: [],
      firstTry: true,
      overshotOnce: false,
      elapsed: 0,
      camMode: 'cab', // cab | outside | walk
      fp: false, // first-person inside walk
      wipersOn: false,
      px: 0,
      py: 0.915,
      pz: 14,
      zone: 'platform', // platform | train | concourse | street | restaurant | grocery | office | apartment
      weather: 'clear', // clear | rain
      playerName: 'Rider',
      yaw: 0,
      pitch: -0.05,
      sit: null,
      phone: false,
      orbitYaw: 0.65,
      orbitPitch: 0.28,
      orbitDist: 22,
      msg: '',
      msgTimer: 0,
      arrAnn: 0,
      _dcb: 0,
      _scA: 0,
      _scM: 0,
      _wsh: 0,
      _jointDist: 0,
      _playerSpeed: 0,
      lastRiderLoad: -1,
      lastRiderHour: -1,
      oncomingX: 5000,
      showFPS: true
    };

    var FLOW = { h: [], peak: 80 };
    function flowHour(t) {
      var h = Math.floor(((t % 86400) + 86400) % 86400 / 3600) % 24;
      FLOW.h[h] = FLOW.h[h] || { i: 0, o: 0 };
      return FLOW.h[h];
    }

    function realSec() {
      var d = new Date();
      return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
    }

    function getSimSec() {
      if (S.timePreset === 'live') {
        return ((realSec() + S.timeOffset) % 86400 + 86400) % 86400;
      }
      return ((S.t % 86400) + 86400) % 86400;
    }

    var PRESET_HOURS = { dawn: 6.35, day: 11.2, dusk: 17.95, night: 21.5 };
    function setTimePreset(p) {
      S.timePreset = p;
      if (p === 'live') {
        S.timeOffset = 0;
        S.t = realSec();
      } else {
        var target = (PRESET_HOURS[p] || 11.2) * 3600;
        S.t = target;
      }
      if (S.phase !== 'intro') {
        // Re-align schedule cleanly around current simulation clock
        var dep = nextDep(S.t);
        plan(dep);
      }
    }

    function nextDep(t) {
      var stEnd = D.lastT(S.lineKey, S.dir);
      var d = 6 * 3600;
      while (d < t && d < stEnd) d += D.hw(S.lineKey, d);
      return d < t ? t + 10 : d;
    }

    function plan(dep) {
      S.sch = D.times(S.stations, D.LINES[S.lineKey].v, dep, S.lineKey, S.dir);
    }

    function setMsg(text, hold) {
      S.msg = text || '';
      S.msgTimer = text ? (hold || 2.4) : 0;
    }

    function setAvatar(kind) {
      var next = kind === 'female' ? 'female' : 'male';
      if (S.avatar === next && me) return;
      S.avatar = next;
      rebuildPlayerAvatar();
    }

    function setMelaninTone(hex) {
      if (!hex) return;
      S.skinTone = hex;
      rebuildPlayerAvatar();
      setMsg('Updated character skin tone', 1.6);
    }

    function rebuildPlayerAvatar() {
      var oldPos = me.position.clone();
      var oldRotY = me.rotation.y;
      var oldVis = me.visible;
      E.scene.remove(me);
      me = spawnAvatar(S.avatar, S.skinTone);
      me.position.copy(oldPos);
      me.rotation.y = oldRotY;
      me.visible = oldVis;
      NPC.pose(me, !!S.sit, S.phone);
    }

    function inTrain() { return S.zone === 'train' || (S.zone === 'platform' && S.px <= 1.48); }
    function doorsOpen() { return S.phase === 'dwell' && S.dwellAge > 0.6 && S.dwellLeft > 0.8; }

    function captureSnapshot() {
      try {
        E.R.render(E.scene, E.cam);
        return E.R.domElement.toDataURL('image/jpeg', 0.62);
      } catch (_) {
        return '';
      }
    }

    // Autonomous Virtual Human NPCs (PCMC platform + ground street/shops)
    var worldNPCs = G.PM_NPC_AI ? G.PM_NPC_AI.createWorldNPCs(E.scene) : [];

    // WebSocket Multiplayer Client (optional — connects to server/server.js at 30 Hz, graceful offline fallback)
    var net = G.PM_NET ? G.PM_NET.createNetClient({
      onWelcome: function(msg) {
        if (msg.weather) S.weather = msg.weather;
        if (msg.spawn) {
          exitVehicleIfDriving();
          S.sit = null; S.jumpY = 0; S.jumpVel = 0;
          S.px = msg.spawn.x;
          S.py = msg.spawn.y;
          S.pz = msg.spawn.z;
          S.yaw = msg.spawn.yaw || 0.42;
          _targetYaw = S.yaw;
          S.zone = msg.spawn.zone || 'platform';
          _camInited = false;
        }
        setMsg('Connected to room ' + msg.room + ' (' + msg.color + ')', 3.0);
      },
      onReconcile: function(p, forced) {
        if (forced) {
          exitVehicleIfDriving();
          S.px = p.x; S.py = p.y; S.pz = p.z;
          S.yaw = p.yaw || 0.42; _targetYaw = S.yaw;
          S.zone = p.zone || 'platform';
          S.sit = null; S.jumpY = 0; S.jumpVel = 0;
          _camInited = false;
          setMsg('Respawned at PCMC Platform 1', 2.4);
          return;
        }
        // Gentle anti-cheat drift reconciliation only if server diverges > 2.8m
        var drift = Math.hypot(p.x - S.px, p.z - S.pz);
        if (drift > 2.8 && p.zone === S.zone) {
          var rx = S.px + (p.x - S.px) * 0.35;
          var rz = S.pz + (p.z - S.pz) * 0.35;
          if (S.zone === 'street' && phys) {
            var cr = phys.resolveCollision(rx, rz, 0.45, true);
            rx = cr.x; rz = cr.z;
          }
          S.px = rx;
          S.pz = rz;
        }
      },
      onNpcs: function(arr) {
        if (G.PM_NPC_AI && worldNPCs.length) G.PM_NPC_AI.applyNetState(worldNPCs, arr);
      },
      onWeather: function(w) {
        if (w === 'rain' || w === 'clear') S.weather = w;
      },
      onLocalRespawn: function() {
        localRespawn();
      },
      onWebRtcSignal: function(m) {
        if (callManager) callManager.handleSignal(m);
      }
    }) : null;

    var callManager = G.PM_WEBRTC ? G.PM_WEBRTC.createCallManager(
      function(sig) { if (net && net.connected) net.send(sig); },
      function(ev, info) {
        if (ev === 'incoming') setMsg('Incoming voice call from ' + (info.fromName || 'player') + ' · Click Mic to answer', 4.0);
        else if (ev === 'remote_stream' && info && info.stream) {
          var elAudio = document.getElementById('mpRemoteAudio');
          if (elAudio) {
            elAudio.srcObject = info.stream;
            var pp = elAudio.play();
            if (pp && typeof pp.catch === 'function') pp.catch(function() {});
          }
          setMsg('Voice speaker connected!', 2.2);
        } else if (ev === 'ended') {
          var elEnd = document.getElementById('mpRemoteAudio');
          if (elEnd) elEnd.srcObject = null;
        } else if (ev === 'error') setMsg('Voice: ' + info.message, 2.8);
      }
    ) : null;

    function exitVehicleIfDriving() {
      if (phys && phys.veh.driving) {
        phys.veh.driving = false;
        phys.veh.speed = 0;
        me.visible = true;
      }
    }

    function toggleVehicle() {
      if (!phys) return;
      if (phys.veh.driving) {
        phys.veh.driving = false;
        phys.veh.speed = 0;
        S.zone = 'street';
        var ex = phys.resolveCollision(phys.veh.x + Math.cos(phys.veh.yaw) * 2.2, phys.veh.z - Math.sin(phys.veh.yaw) * 2.2, 0.45, true);
        S.px = ex.x;
        S.pz = ex.z;
        S.py = -13.93;
        S.jumpY = 0; S.jumpVel = 0;
        me.visible = true;
        setMsg('Exited ' + phys.veh.kind.toUpperCase(), 1.8);
      } else {
        S.sit = null; S.faceZoom = false; S.camMode = 'walk';
        if (S.zone !== 'street') {
          phys.summonNear(20.5, 42.0, Math.PI);
          S.zone = 'street';
          S.px = phys.veh.x; S.pz = phys.veh.z; S.py = -13.93;
        } else {
          var d = Math.hypot(phys.veh.x - S.px, phys.veh.z - S.pz);
          if (d > 8) phys.summonNear(S.px, S.pz, S.yaw + Math.PI);
        }
        phys.veh.driving = true;
        setMsg('Driving ' + phys.veh.kind.toUpperCase() + ' · WASD / Touch pedals · [F] Exit', 2.8);
      }
      _camInited = false;
    }

    function switchVehicle(kind) {
      if (!phys) return;
      phys.switchVehicleKind(kind);
      setMsg('Switched vehicle to ' + kind.toUpperCase(), 1.8);
    }

    function localRespawn() {
      exitVehicleIfDriving();
      S.phase = 'wait';
      S.auto = true;
      S.stationIdx = 0;
      S.x = 0;
      S.v = 0;
      S.zone = 'platform';
      S.px = 4.0;
      S.py = 0.915;
      S.pz = 24.0;
      S.yaw = 0.42;
      _targetYaw = S.yaw;
      _targetPitch = -0.04;
      S.sit = null;
      S.jumpY = 0; S.jumpVel = 0;
      S.camMode = 'walk';
      _camInited = false;
      setMsg('Respawned at PCMC Platform 1', 2.4);
    }

    function respawn() {
      if (net && net.connected) net.respawn();
      else localRespawn();
    }

    function refreshWaitSchedule() {
      if (!S.t) S.t = realSec();
      plan(nextDep(S.t));
      if (S.sch && S.sch[0]) S.sch[0].a = S.t + 180;
    }

    function teleportZone(zone) {
      exitVehicleIfDriving();
      var z = zone || 'platform';
      S.sit = null;
      S.camMode = 'walk';
      S.phase = 'wait';
      S.auto = true;
      S.stationIdx = 0;
      S.x = 0;
      S.v = 0;
      S.jumpY = 0; S.jumpVel = 0;
      refreshWaitSchedule();
      _camInited = false;
      if (z === 'platform') {
        S.zone = 'platform';
        S.px = 4.0; S.py = 0.915; S.pz = 24.0; S.yaw = 0.42;
        setMsg('At PCMC Platform 1', 2.2);
      } else if (z === 'concourse' && world.pcmc && world.pcmc.concourseSpawn) {
        var cs = world.pcmc.concourseSpawn;
        S.zone = 'concourse';
        S.px = cs.x; S.py = cs.y; S.pz = cs.z; S.yaw = Math.PI;
        setMsg('PCMC Concourse · Walk through AFC fare gates!', 3.0);
      } else if (z === 'street' && world.pcmc && world.pcmc.streetSpawn) {
        var ss = world.pcmc.streetSpawn;
        S.zone = 'street';
        S.px = ss.x; S.py = ss.y; S.pz = ss.z; S.yaw = -Math.PI / 2;
        setMsg('Pimpri-Chinchwad Street · Slow ~5 mph traffic & shops', 3.0);
      } else if (world.pcmc && world.pcmc.interiors && world.pcmc.interiors[z]) {
        var inter = world.pcmc.interiors[z];
        S.zone = z;
        S.px = inter.x; S.py = inter.y + 0.12; S.pz = inter.z; S.yaw = 0;
        setMsg('Entered ' + inter.label, 2.8);
      } else {
        S.zone = 'platform';
        S.px = 4.0; S.py = 0.915; S.pz = 24.0; S.yaw = 0.42;
      }
      _targetYaw = S.yaw;
      _targetPitch = -0.04;
      if (net && net.connected) {
        net.sendInput({ x: S.px, y: S.py, z: S.pz, yaw: S.yaw, pitch: S.pitch, zone: S.zone, anim: 'idle', sit: false, phone: S.phone, dt: 0.05 });
      }
    }

    function teleportTo(x, z, label, yaw, groundY) {
      exitVehicleIfDriving();
      S.sit = null;
      S.faceZoom = false;
      S.camMode = 'walk';
      S.phase = 'wait';
      S.auto = true;
      S.stationIdx = 0;
      S.x = 0;
      S.v = 0;
      refreshWaitSchedule();
      S.zone = 'street';
      S.px = x;
      S.py = groundY != null ? groundY : -13.93;
      S.pz = z;
      S.jumpY = 0;
      S.jumpVel = 0;
      S.yaw = yaw != null ? yaw : Math.PI;
      _targetYaw = S.yaw;
      _targetPitch = -0.04;
      _camInited = false;
      if (label) {
        S.curZoneName = label;
        setMsg('Arrived at ' + label + ' · Walk/Sprint freely (Shift+WASD)!', 3.0);
      }
      if (openWorld && openWorld.update) openWorld.update(x, z, false);
    }

    function toggleWeather() {
      var next = S.weather === 'rain' ? 'clear' : 'rain';
      S.weather = next;
      if (net && net.connected) net.send({ type: 'weather_toggle', weather: next });
      setMsg(next === 'rain' ? 'Pune Monsoon Rain started!' : 'Weather cleared to sunny sky.', 2.5);
    }

    function greetNPC() {
      if (!G.PM_NPC_AI || !worldNPCs.length) return;
      var found = G.PM_NPC_AI.greetNearest(worldNPCs, S.px, S.py, S.pz, E.cam.position, function(ev) {
        if (net && net.connected) net.send({ type: 'npc_event', npcId: ev.npcId, event: ev.event, mood: ev.mood });
      });
      if (!found) setMsg('Walk closer to a commuter or shopkeeper to greet [G].', 2.2);
    }

    var puneos = null;
    function togglePuneOS(forceState) {
      if (!puneos) return;
      var next = typeof forceState === 'boolean' ? forceState : !puneos.isOpen();
      S.phone = next;
      puneos.setOpen(next);
    }

    function currentTarget() {
      return S.stations[Math.min(S.stationIdx, S.stations.length - 1)];
    }

    function getSpeedLimit() {
      if (S.phase !== 'running') return 0;
      var target = currentTarget();
      var dist = target.worldX - S.x;
      if (dist < 110) return 35;
      if (dist < 280) return 55;
      return 80;
    }

    function getSignalAspect() {
      if (S.phase === 'dwell') return 'RED';
      var dist = currentTarget().worldX - S.x;
      if (dist < 180) return 'YELLOW';
      return 'GREEN';
    }

    function applyLine(k, d) {
      S.lineKey = k;
      S.dir = d;
      S.stations = D.getStationList(k, d);
      var l = D.LINES[k];
      var orig = S.stations[0].name;
      var term = S.stations[S.stations.length - 1].name;
      train.applyLivery(l, term, orig);
      A.setLineContext(k, d, S.stations);
    }

    var _camTargetPos = new T.Vector3();
    var _camTargetLook = new T.Vector3();
    var _camCurLook = new T.Vector3(0, 2, -20);
    var _camInited = false;
    var _targetYaw = 0, _targetPitch = -0.04, _targetOrbitYaw = 0.65, _targetOrbitPitch = 0.28, _targetOrbitDist = 22;

    // Start Driving from Terminus (or from current line)
    function startDrive(lineKey, dir) {
      exitVehicleIfDriving();
      applyLine(lineKey || S.lineKey, dir || S.dir);
      S.phase = 'running';
      S.auto = false;
      S.camMode = 'cab';
      S.fp = false;
      S.sit = null;
      S.phone = false;
      if (puneos && puneos.isOpen()) puneos.setOpen(false);
      S.warp = 1;
      S.x = 0;
      S.v = 0;
      S.a = 0;
      S.notch = 0;
      S.stationIdx = 1; // Driving toward Station 1!
      S.score = 0;
      S.perStation = [];
      S.firstTry = true;
      S.overshotOnce = false;
      S.elapsed = 0;
      S.px = 0;
      S.py = 1.00;
      S.pz = 14;
      S.zone = 'train';
      S.yaw = 0; _targetYaw = 0; _targetPitch = -0.04; _camInited = false;
      S.t = S.timePreset === 'live' ? getSimSec() : (PRESET_HOURS[S.timePreset] || 11.2) * 3600;
      plan(S.t - 15);
      S.load = Math.round(120 + 480 * D.hourVol(S.t));
      S.lastRiderLoad = -1;
      S.oncomingX = S.stations[S.stations.length - 1].worldX * 0.45;

      A.auInit();
      A.paCancel();
      A.paNext(1, true);
      setMsg('Motorman Ready · Hold W / POWER to accelerate toward ' + S.stations[1].name, 4.0);
    }

    // Ride an active live train (Passenger or ATO)
    function rideLiveTrain(lineKey, dir, tr) {
      exitVehicleIfDriving();
      applyLine(lineKey, dir);
      S.phase = tr.at ? 'dwell' : 'running';
      S.auto = true;
      S.camMode = 'walk';
      S.fp = false;
      S.sit = null;
      S.phone = false;
      if (puneos && puneos.isOpen()) puneos.setOpen(false);
      S.warp = 1;
      S.t = S.timePreset === 'live' ? getSimSec() : (PRESET_HOURS[S.timePreset] || 11.2) * 3600;
      plan(tr.dep);
      S.stationIdx = Math.max(1, tr.i);
      S.x = tr.x;
      S.v = tr.at ? 0 : D.LINES[lineKey].v;
      S.a = 0;
      S.notch = tr.at ? 0 : 2;
      S.px = 0;
      S.py = 1.00;
      S.pz = 35.6;
      S.zone = 'train';
      S.yaw = 0; _targetYaw = 0; _targetPitch = -0.04; _camInited = false;
      S.score = 0;
      S.perStation = [];
      S.dwellAge = tr.at ? 3 : 0;
      S.dwellLeft = tr.at ? 10 : 0;
      S.load = Math.round((140 + 620 * Math.min(1, D.hourVol(S.t))) * Math.sin(Math.PI * Math.max(1, tr.i) / S.stations.length));
      S.lastRiderLoad = -1;
      S.oncomingX = S.x + 1200;

      A.auInit();
      A.paCancel();
      A.paNext(Math.min(S.stationIdx, S.stations.length - 1), true);
      setMsg('On board ' + D.LINES[lineKey].label + ' · Walk coaches or press [C] for Cab', 3.5);
    }

    // Wait on platform at station i
    function waitAtStation(lineKey, dir, i) {
      exitVehicleIfDriving();
      applyLine(lineKey, dir);
      var now = S.timePreset === 'live' ? getSimSec() : (PRESET_HOURS[S.timePreset] || 11.2) * 3600;
      var n = D.nextAt(lineKey, dir, i, now);
      S.t = now;
      var arr = n ? n.arr : now + 180;
      var dep = n ? n.dep : now + 180;
      plan(dep);
      if (i === 0) S.sch[0].a = dep;

      S.phase = 'wait';
      S.auto = true;
      S.camMode = 'walk';
      S.fp = false;
      S.sit = null;
      S.phone = false;
      if (puneos && puneos.isOpen()) puneos.setOpen(false);
      S.warp = 1;
      S.stationIdx = i;
      S.x = Math.max(0, S.stations[i].worldX - Math.min(600, Math.max(40, (arr - now) * 12)));
      S.v = 0;
      S.px = 4.0;
      S.py = 0.915;
      S.pz = 24;
      S.zone = 'platform';
      S.yaw = 0.42;
      S.pitch = -0.04;
      _targetYaw = S.yaw; _targetPitch = S.pitch; _camInited = false;
      S.score = 0;
      S.perStation = [];
      S.arrAnn = 0;
      S.load = i ? Math.round((150 + 580 * Math.min(1, D.hourVol(S.t))) * Math.sin(Math.PI * i / S.stations.length)) : 60;
      S.lastRiderLoad = -1;

      A.auInit();
      A.paCancel();
      A.paWait(i, arr);
      setMsg('Waiting at ' + S.stations[i].name + ' · Train arrives in ' + D.mins(arr - S.t), 5.0);
    }

    function skipPlatformWait() {
      if (S.phase !== 'wait') return;
      var q = S.sch && S.sch[S.stationIdx];
      if (!q) return;
      var targetT = q.a - 7;
      if (S.t < targetT) {
        if (S.timePreset === 'live') {
          S.timeOffset += (targetT - S.t);
        }
        S.t = targetT;
        S.x = Math.max(0, S.stations[S.stationIdx].worldX - 85);
        setMsg('Train arriving at Platform 1!', 3);
      }
    }

    function boardStepIn() {
      if (!doorsOpen()) {
        setMsg('Wait for train doors to open!', 2);
        return;
      }
      if (inTrain()) return;
      var bestDz = train.doorZs[0], bd = 999;
      for (var i = 0; i < train.doorZs.length; i++) {
        var d = Math.abs(train.doorZs[i] - S.pz);
        if (d < bd) { bd = d; bestDz = train.doorZs[i]; }
      }
      S.px = 0.2;
      S.pz = bestDz;
      S.zone = 'train';
      S.sit = null;
      S.yaw = 0; _targetYaw = 0;
      setMsg('Boarded coach! Walk down the aisle or press [E] to sit.', 2.5);
    }

    function stepOffTrain() {
      if (!doorsOpen()) {
        setMsg('Wait for station stop & open doors to alight.', 2);
        return;
      }
      if (!inTrain()) return;
      S.px = 3.8;
      S.zone = 'platform';
      S.sit = null;
      setMsg('Stepped onto ' + currentTarget().name + ' platform.', 2.5);
    }

    function tryZoneTransition() {
      if (S.zone === 'platform' && S.px >= 4.9 && S.pz >= 27.5 && S.pz <= 36.5) {
        S.zone = 'concourse';
        S.px = 14.0; S.pz = 32.0; S.py = -5.42;
        setMsg('Took stairs/lift down to PCMC Concourse · [E] again near exit for Street', 3.0);
        return true;
      }
      if (S.zone === 'concourse') {
        if (S.pz >= 30.0 && S.pz <= 38.5 && S.px >= 10.0 && S.px <= 18.0) {
          S.zone = 'platform';
          S.px = 4.6; S.pz = 32.0; S.py = 0.915;
          setMsg('Took lift/escalator up to Platform 1', 2.4);
          return true;
        }
        if (S.pz <= 14.5 || S.px >= 18.5) {
          S.zone = 'street';
          S.px = 17.2; S.pz = 18.0; S.py = -13.93;
          setMsg('Exited PCMC Station onto Pimpri-Chinchwad Street', 2.8);
          return true;
        }
      }
      if (S.zone === 'street' && Math.hypot(S.px - 17.2, S.pz - 14.0) < 4.5) {
        S.zone = 'concourse';
        S.px = 16.5; S.pz = 12.5; S.py = -5.42;
        setMsg('Entered PCMC Station Concourse via Glass Lift · [E] for Platform 1', 3.0);
        return true;
      }
      return false;
    }

    function toggleSit() {
      if (S.sit) {
        S.px = S.sit.x > 0 ? 0.5 : -0.5;
        S.sit = null;
        return;
      }
      if (tryZoneTransition()) return;
      if (!inTrain()) {
        setMsg('Board the train first to sit on a seat.', 2);
        return;
      }
      var best = null, bd = 2.2;
      for (var i = 0; i < train.seats.length; i++) {
        var q = train.seats[i];
        var d = Math.hypot(q.x - S.px, q.z - S.pz);
        var occ = false;
        for (var r = 0; r < riders.length; r++) {
          if (riders[r].g.visible && riders[r].s === q) { occ = true; break; }
        }
        if (d < bd && !occ) { bd = d; best = q; }
      }
      if (best) {
        S.sit = best;
        S.px = best.x;
        S.pz = best.z;
        S.yaw = best.x > 0 ? -Math.PI / 2 : Math.PI / 2;
        _targetYaw = S.yaw;
      } else {
        setMsg('Walk closer to an empty seat to sit.', 2);
      }
    }

    function enterDwell(distToTarget) {
      S.phase = 'dwell';
      S.v = 0; S.a = 0; S.notch = 0;
      var i = S.stationIdx, N = S.stations.length, last = i === N - 1;
      var W_arr = S.stations.map(function(_, n) { return D.LINES[S.lineKey].w[S.dir > 0 ? n : N - 1 - n]; });
      var rest = 0;
      for (var r = i; r < N; r++) rest += W_arr[r];
      rest = Math.max(1, rest);

      S.dwellAge = 0;
      S.dwellLeft = 12;
      S.before = S.load;
      S.shownOn = S.shownOff = 0;
      S._dcb = 0;

      var vol = D.hourVol(S.t);
      var h = (S.t / 3600) % 24;
      var bias = (h >= 7 && h < 11) ? (S.dir > 0 ? .45 : -.45) : (h >= 17 && h < 20) ? (S.dir > 0 ? -.35 : .35) : 0;

      S.off = Math.round(S.load * (last ? 1 : Math.min(.95, Math.max(.08, i ? W_arr[i] / rest * (1 + bias * .5) : .1))));
      var target = Math.round(975 * Math.min(1, vol) * (.55 + .45 * Math.min(1, (i ? W_arr[i] / rest : 1) * 2))) + Math.round(40 * vol * (bias > 0 ? 1 : -bias));
      S.on = last ? 0 : Math.max(0, Math.min(975 - S.load + S.off, target + Math.round((Math.random() - .5) * target * .3)));

      var fh = flowHour(S.t);
      fh.i += S.on; fh.o += S.off;
      FLOW.peak = Math.max(FLOW.peak, fh.i, fh.o);

      if (!S.auto) {
        var distAbs = Math.abs(distToTarget);
        var base = Math.max(0, 100 - distAbs * 4.5);
        var bonus = (S.firstTry && !S.overshotOnce && distAbs <= 2.5) ? 20 : (distAbs <= 6 ? 10 : 0);
        var pts = Math.round(base + bonus);
        S.score += pts;
        var xp = 0, streak = 0;
        try {
          xp = (parseInt(localStorage.getItem('pm_driver_xp') || '0', 10) || 0) + pts;
          streak = (distAbs <= 3.0) ? ((parseInt(localStorage.getItem('pm_driver_streak') || '0', 10) || 0) + 1) : 0;
          localStorage.setItem('pm_driver_xp', String(xp));
          localStorage.setItem('pm_driver_streak', String(streak));
          S.driverXp = xp;
          S.driverStreak = streak;
        } catch (_) {}
        var rank = xp >= 2000 ? 'Maha Metro Legend' : (xp >= 800 ? 'Express Captain' : (xp >= 250 ? 'Loco Pilot' : 'Trainee'));
        S.driverRank = rank;
        S.perStation.push({ name: currentTarget().name, pts: pts, dist: distAbs.toFixed(1) });
        var stInfo = streak >= 2 ? (' · 🔥 ' + streak + '× streak') : '';
        setMsg('Stopped at ' + currentTarget().name + ' (' + distAbs.toFixed(1) + 'm off · +' + pts + ' XP' + stInfo + ' · ' + rank + ')', 4.8);
      } else if (S.zone === 'platform' || S.zone === 'train') {
        setMsg('Doors open at ' + currentTarget().name, 4.0);
      }

      A.auDoors();
      A.paArrive(S.stationIdx);
    }

    function finishStationDwell() {
      S.load = Math.max(0, S.before - S.off + S.on);
      if (S.stationIdx >= S.stations.length - 1) {
        S.phase = 'finished';
        A.paTerminate();
        if (!S.auto && S.perStation.length > 0 && G.PM_UI && G.PM_UI.showEndOverlay) {
          G.PM_UI.showEndOverlay();
        } else {
          setMsg('Terminus reached at ' + currentTarget().name + '. Open Metro to start another ride.', 6);
        }
        return;
      }
      S.stationIdx++;
      S.firstTry = true;
      S.overshotOnce = false;
      S.phase = 'running';
      // Sync schedule smoothly from current clock
      if (!S.auto && S.sch && S.sch[S.stationIdx - 1]) {
        S.sch[S.stationIdx - 1].d = S.t;
      }
      setMsg('Departing for ' + currentTarget().name, 2.4);
      A.paNext(S.stationIdx, false);
    }

    function departEarly() {
      if (S.phase === 'dwell') {
        S.dwellLeft = Math.min(S.dwellLeft, 1.5);
      }
    }

    // Master Controller & Driving Inputs
    var keys = {};
    var holdPower = false, holdBrake = false;

    function setPowerHold(on) {
      holdPower = on;
      if (on && S.auto) {
        S.auto = false;
        setMsg('Manual Motorman Control active', 1.8);
      }
      if (on && S.phase === 'dwell' && S.dwellAge > 1.2) {
        departEarly();
      }
    }

    function setBrakeHold(on) {
      holdBrake = on;
      if (on && S.auto) {
        S.auto = false;
        setMsg('Manual Motorman Control active', 1.8);
      }
    }

    function stepNotch(delta) {
      if (S.auto) {
        S.auto = false;
        setMsg('Manual Motorman Control active', 1.8);
      }
      S.notch = Math.max(-4, Math.min(4, S.notch + delta));
    }

    function cycleCamera() {
      var order = ['cab', 'outside', 'walk'];
      var next = order[(order.indexOf(S.camMode) + 1) % order.length];
      setCamMode(next);
    }

    function setCamMode(m) {
      S.camMode = m;
      _camInited = false;
      if (m === 'cab' || m === 'outside') {
        exitVehicleIfDriving();
        S.sit = null;
        S.phone = false;
        if (puneos && puneos.isOpen()) puneos.setOpen(false);
        if (S.zone !== 'platform' && S.zone !== 'train') S.zone = 'train';
        if (m === 'cab') {
          S.px = 0; S.py = 1.00; S.pz = 1.4; S.zone = 'train';
        }
      } else if (m === 'walk') {
        if (!inTrain() && S.phase === 'running') {
          S.px = 0; S.py = 1.00; S.pz = 35.6; S.zone = 'train'; S.yaw = 0; _targetYaw = 0;
        } else if (S.phase === 'wait' && S.zone === 'train') {
          S.px = 4.0; S.py = 0.915; S.pz = 24.0; S.zone = 'platform'; S.yaw = 0.42; _targetYaw = 0.42;
        } else if (S.pz < 3.0 && S.zone === 'train') {
          S.pz = 5.5;
        }
        if (!S.auto && S.phase === 'running' && S.v > 1) {
          S.auto = true;
          setMsg('ATO Autopilot engaged while walking coaches', 2.5);
        }
      }
    }

    // Physics Step
    var ACCEL_NOTCH = [0, 0.45, 0.80, 1.15, 1.40];
    var BRAKE_NOTCH = [0, 0.70, 1.35, 2.00, 3.20];

    function stepSimulation(dt) {
      if (S.msgTimer > 0) {
        S.msgTimer -= dt;
        if (S.msgTimer <= 0) S.msg = '';
      }
      if (S.phase === 'intro' || S.phase === 'finished') return;

      var simDt = dt * S.warp;
      if (S.timePreset === 'live') {
        S.t = ((realSec() + S.timeOffset) % 86400 + 86400) % 86400;
        if (S.warp > 1) {
          S.timeOffset += dt * (S.warp - 1);
          S.t = ((realSec() + S.timeOffset) % 86400 + 86400) % 86400;
        }
      } else {
        S.t = (S.t + simDt) % 86400;
      }

      // Oncoming AI sister train moves in opposite direction along track x = -4.4
      var maxWorldX = S.stations[S.stations.length - 1].worldX;
      S.oncomingX -= 13.5 * simDt;
      if (S.oncomingX < -120) S.oncomingX = maxWorldX + 120;
      train.oncoming.position.z = -S.oncomingX;

      // Passby audio when oncoming train rushes past player
      if (Math.abs(S.oncomingX - S.x) < 28 && Math.abs(S.v) + 13.5 > 8 && !S._passSound) {
        S._passSound = true;
        A.auPassby();
      } else if (Math.abs(S.oncomingX - S.x) > 90) {
        S._passSound = false;
      }

      if (S.phase === 'wait') {
        var qi = S.stationIdx, q = S.sch && S.sch[qi];
        if (!q) return;
        var stX = S.stations[qi].worldX;
        var rem = q.a - S.t;
        if (!S.arrAnn && rem < 12 && rem > 0) {
          S.arrAnn = 1;
          A.paArriving();
        }
        if (rem <= 0) {
          S.x = stX;
          S.v = 0;
          enterDwell(0);
          return;
        }
        // Smooth deceleration from 22 m/s into station platform!
        var approachDist = Math.min(600, Math.pow(rem, 1.35) * 4.5);
        S.x = Math.max(0, stX - approachDist);
        S.v = Math.min(22, Math.max(0, rem * 1.4));
        if (approachDist < 38 && !S._wsh) {
          S._wsh = 1; A.auPassby(); A.auScreech();
        }
        return;
      }

      if (S.phase === 'running' && S.auto) {
        // Smooth ATO cruise + precision braking into next station
        var tgt = currentTarget();
        var dist = tgt.worldX - S.x;
        var maxV = Math.min(D.LINES[S.lineKey].v * 1.55, 22.2);
        var desiredV = dist > 260 ? maxV : dist > 100 ? 13.5 : Math.max(0.8, Math.sqrt(Math.max(0, dist) * 1.6));
        if (dist <= 0.6) {
          S.x = tgt.worldX;
          S.v = 0;
          enterDwell(0);
          return;
        }
        var diff = desiredV - S.v;
        var acc = Math.max(-1.8, Math.min(1.25, diff * 1.1));
        S.notch = acc > 0.8 ? 3 : acc > 0.2 ? 2 : acc < -1.0 ? -3 : acc < -0.2 ? -1 : 0;
        S.v = Math.max(0, Math.min(22.5, S.v + acc * simDt));
        S.x += S.v * simDt;
        if (dist < 110 && S.v < 6.5 && !S._scA) { S._scA = 1; A.auScreech(); }
        if (dist > 180) S._scA = 0;
      } else if (S.phase === 'running') {
        // Manual Motorman Physics (substepped cleanly when warp > 1)
        var sub = Math.min(6, Math.max(1, Math.ceil(simDt / 0.04)));
        var subDt = simDt / sub;
        for (var k = 0; k < sub; k++) {
          S.elapsed += subDt;
          var target = currentTarget();
          var distToTarget = target.worldX - S.x;
          var overNow = S.x > target.worldX + 18;

          // Hold buttons override notch smoothly; releasing resets hold notch cleanly if using holds
          var activeNotch = S.notch;
          if (holdBrake) activeNotch = -3;
          else if (holdPower) activeNotch = 4;

          // ATC Overspeed protection
          var limMps = getSpeedLimit() / 3.6;
          var atcBrake = S.v > limMps + 1.5;
          if (atcBrake && activeNotch >= 0) activeNotch = -2;

          var cmd = 0;
          if (activeNotch > 0) {
            cmd = ACCEL_NOTCH[activeNotch] * Math.min(1, 12 / Math.max(12, S.v));
          } else if (activeNotch < 0) {
            cmd = -BRAKE_NOTCH[-activeNotch];
          }

          S.a = (S.a || 0) + Math.max(-3.0 * subDt, Math.min(3.0 * subDt, cmd - (S.a || 0)));
          var drag = S.v ? Math.sign(S.v) * (0.025 + 0.00045 * S.v * S.v) : 0;
          var nv = S.v + (S.a - drag) * subDt;
          if (!overNow && nv < 0) nv = 0;
          S.v = Math.max(-3.0, Math.min(22.5, nv));
          S.x += S.v * subDt;

          if ((activeNotch < 0 || holdBrake) && S.v > 7 && !S._scM) { S._scM = 1; A.auScreech(); }
          if (activeNotch >= 0 || S.v < 2) S._scM = 0;

          if (overNow && !S.overshotOnce) {
            S.overshotOnce = true;
            S.firstTry = false;
            setMsg('Overshot platform! Hold BRAKE / S to reverse back into STOP zone.', 3.2);
          }

          if (overNow && S.v === 0 && (holdBrake || S.notch < 0)) {
            S.v = -2.6;
          }

          var inZone = Math.abs(target.worldX - S.x) <= 18;
          if (Math.abs(S.v) < 0.22 && !holdPower && activeNotch <= 0) {
            if (inZone) {
              S.v = 0; S.a = 0;
              enterDwell(target.worldX - S.x);
              break;
            }
          }
        }
      } else if (S.phase === 'dwell') {
        S.dwellAge += simDt;
        S.dwellLeft = Math.max(0, 12 - S.dwellAge);
        if (S.dwellLeft < 4.5 && !S._dcb) {
          S._dcb = 1; A.auBeeps(4); A.auDoors();
        }
        S.shownOff = Math.round(S.off * Math.max(0, Math.min(1, (S.dwellAge - 0.8) / 4.2)));
        S.shownOn = Math.round(S.on * Math.max(0, Math.min(1, (S.dwellAge - 3.0) / 5.5)));
        S.load = Math.max(0, S.before - S.shownOff + S.shownOn);
        if (S.dwellLeft <= 0) {
          finishStationDwell();
        }
      }

      // Rail joint clack synced to distance travelled (~every 18m)
      S._jointDist += Math.abs(S.v) * simDt;
      if (S._jointDist >= 18) {
        S._jointDist %= 18;
        if (Math.abs(S.v) > 2.5) A.auJointClack(inTrain() || S.camMode === 'cab');
      }
    }

    // Player movement & Butter-Smooth Camera Update
    function updateCameraAndPlayer(dt) {
      var vx = S.phase === 'wait' ? S.stations[S.stationIdx].worldX : S.x;
      var sm = 1 - Math.exp(-15 * dt);
      var camSm = 1 - Math.exp(-18 * dt);

      S.yaw += (_targetYaw - S.yaw) * sm;
      S.pitch += (_targetPitch - S.pitch) * sm;
      S.orbitYaw += (_targetOrbitYaw - S.orbitYaw) * sm;
      S.orbitPitch += (_targetOrbitPitch - S.orbitPitch) * sm;
      S.orbitDist += (_targetOrbitDist - S.orbitDist) * sm;

      var inVehicle = !!(phys && phys.veh.driving);
      var inp = inputSys ? inputSys.sample(S.camMode === 'walk', inVehicle) : null;
      if (inp && S.phase !== 'intro') {
        if (inp.lookX || inp.lookY) {
          if (S.camMode === 'walk' && !inVehicle) {
            _targetYaw += inp.lookX;
            _targetPitch = Math.max(-0.65, Math.min(0.65, _targetPitch + inp.lookY));
          } else if (S.camMode === 'outside') {
            _targetOrbitYaw -= inp.lookX;
            _targetOrbitPitch = Math.max(0.04, Math.min(1.15, _targetOrbitPitch - inp.lookY));
          }
        }
        if (inp.cam) cycleCamera();
        if (inp.horn) { A.auHorn(); setMsg('Horn sounded', 1.2); }
        if (inp.phone) togglePuneOS();
        if (inp.map && G.PM_UI && G.PM_UI.openAtlas) G.PM_UI.openAtlas();
        if (inp.vehicle) { toggleVehicle(); inVehicle = !!(phys && phys.veh.driving); }
        if (S.camMode !== 'walk' && !inVehicle) {
          if (inp.touchPower) { keys._tp = 1; setPowerHold(true); }
          else if (keys._tp) { keys._tp = 0; if (!keys.pwrKey) setPowerHold(false); }
          if (inp.touchBrake) { keys._tb = 1; setBrakeHold(true); }
          else if (keys._tb) { keys._tb = 0; if (!keys.brkKey) setBrakeHold(false); }
        }
      }

      if (inVehicle && phys) {
        var vFwd = Math.max(-1, Math.min(1, (keys.up ? 1 : 0) - (keys.down ? 1 : 0) + (inp ? inp.moveY : 0) + (inp && inp.touchPower ? 1 : 0)));
        var vSteer = Math.max(-1, Math.min(1, (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + (inp ? inp.moveX : 0)));
        var vBrk = !!(keys.brkKey || (inp && inp.touchBrake));
        var v = phys.stepVehicle(dt, vFwd, vSteer, vBrk);
        S.zone = 'street';
        S.px = v.x; S.pz = v.z; S.py = -13.93; S.yaw = v.yaw + Math.PI;
        _targetYaw = S.yaw;
        S._playerSpeed = Math.abs(v.speed);
        me.visible = (v.kind === 'scooter');
        if (me.visible) {
          me.rotation.order = 'YXZ';
          me.position.set(v.x - Math.sin(v.yaw) * 0.22, v.y + 0.16, v.z - Math.cos(v.yaw) * 0.22);
          me.rotation.set(v.pitch || 0, v.yaw, v.roll || 0);
          NPC.pose(me, true, false);
        }
        var chDist = v.kind === 'car' ? 7.4 : 5.6;
        var chH = v.kind === 'car' ? 3.2 : 2.5;
        var camCol = phys.resolveCollision(v.x - Math.sin(v.yaw) * chDist, v.z - Math.cos(v.yaw) * chDist, 0.45, true);
        _camTargetPos.set(camCol.x, v.y + chH, camCol.z);
        _camTargetLook.set(v.x + Math.sin(v.yaw) * 7.5, v.y + 1.25, v.z + Math.cos(v.yaw) * 7.5);
        if (net && net.connected) {
          net.sendInput({ x: S.px, y: S.py, z: S.pz, yaw: S.yaw, pitch: 0, zone: 'street', anim: Math.abs(v.speed) > 0.4 ? 'walk' : 'idle', sit: true, phone: S.phone, dt: dt });
        }
      } else if (S.camMode === 'walk') {
        var fwd = (keys.up ? 1 : 0) - (keys.down ? 1 : 0) + (inp ? inp.moveY : 0);
        var strafe = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + (inp ? inp.moveX : 0);
        fwd = Math.max(-1, Math.min(1, fwd));
        strafe = Math.max(-1, Math.min(1, strafe));
        var crouchOn = !!(inp && inp.crouch);
        if (inp && inp.jump && S.jumpY <= 0.01 && !S.sit) S.jumpVel = inTrain() ? 3.1 : 6.2;
        if (inp && inp.interact) {
          if (inTrain()) toggleSit();
          else if (!tryZoneTransition()) greetNPC();
        }
        // Push player clear of train doorway threshold even if standing still when doors close!
        if (!doorsOpen() && (S.zone === 'train' || S.zone === 'platform')) {
          if (inTrain() && S.px > 1.10) S.px = 1.10;
          else if (!inTrain() && S.px < 1.88) S.px = 1.88;
        }
        var moving = 0;

        var isCityZone = S.zone !== 'platform' && S.zone !== 'train';
        var zInter = (world.pcmc && world.pcmc.interiors && world.pcmc.interiors[S.zone]) || null;

        if ((Math.abs(fwd) > 0.04 || Math.abs(strafe) > 0.04) && !S.sit) {
          moving = 1;
          var sprinting = !!((keys.sprint || (inp && inp.sprint)) && isCityZone && !crouchOn);
          var speed = isCityZone ? (crouchOn ? 2.2 : (sprinting ? 12.0 : 4.2)) : 2.6;
          S._playerSpeed = speed;
          var moveX = (-Math.sin(S.yaw) * fwd + Math.cos(S.yaw) * strafe);
          var moveZ = (-Math.cos(S.yaw) * fwd - Math.sin(S.yaw) * strafe);
          var mLen = Math.hypot(moveX, moveZ) || 1;
          var nx = S.px + (moveX / mLen) * speed * dt;
          var nz = S.pz + (moveZ / mLen) * speed * dt;

          if (S.zone === 'concourse') {
            nx = Math.max(7.6, Math.min(20.4, nx));
            nz = Math.max(8.8, Math.min(43.2, nz));
            S.py = -5.42;
          } else if (S.zone === 'street') {
            nx = Math.max(-1280.0, Math.min(1280.0, nx));
            nz = Math.max(-1280.0, Math.min(1280.0, nz));
            if (phys) {
              var colRes = phys.resolveCollision(nx, nz, 0.45, true);
              nx = colRes.x; nz = colRes.z;
            }
            // Walk directly into enterable PCMC interiors through open doorways
            if (world.pcmc && world.pcmc.interiors) {
              var iks = Object.keys(world.pcmc.interiors);
              for (var ii = 0; ii < iks.length; ii++) {
                var ik = iks[ii], iv = world.pcmc.interiors[ik];
                if (Math.abs(nz - iv.z) < 1.55) {
                  if ((iv.x > 0 && nx > 26.8 && nx < 28.4) || (iv.x < 0 && nx < -28.8 && nx > -30.4)) {
                    S.zone = ik; nx = iv.x > 0 ? 28.8 : -30.6; setMsg('Entered ' + iv.label, 2.2); break;
                  }
                }
              }
            }
            var onRailPlat = false;
            if (openWorld && openWorld.RAIL_STATIONS) {
              for (var rsi = 0; rsi < openWorld.RAIL_STATIONS.length; rsi++) {
                var rsd = openWorld.RAIL_STATIONS[rsi];
                if (Math.abs(nx - (rsd.x + 8.8)) < 4.5 && Math.abs(nz - rsd.z) < 38.5) { onRailPlat = true; break; }
              }
            }
            S.py = onRailPlat ? -12.85 : -13.93;
          } else if (zInter) {
            var exitDoor = Math.abs(nz - zInter.z) < 1.55 && ((zInter.x > 0 && nx < zInter.minX) || (zInter.x < 0 && nx > zInter.maxX));
            if (exitDoor) {
              S.zone = 'street';
              nx = zInter.x > 0 ? 25.4 : -27.4;
              S.py = -13.93;
              setMsg('Returned to Pimpri-Chinchwad Street', 1.8);
            } else {
              nx = Math.max(zInter.minX, Math.min(zInter.maxX, nx));
              nz = Math.max(zInter.minZ, Math.min(zInter.maxZ, nz));
              S.py = zInter.y + 0.12;
            }
          } else {
            var atDoor = false;
            if (doorsOpen()) {
              for (var i = 0; i < train.doorZs.length; i++) {
                if (Math.abs(train.doorZs[i] - nz) < 0.78) { atDoor = true; break; }
              }
            }
            if (inTrain()) {
              nz = Math.max(2.6, Math.min(68.4, nz));
              if (nx > 1.10 && !atDoor) nx = 1.10;
              nx = Math.max(-1.10, nx);
              if ((nz > 23.7 && nz < 24.9) || (nz > 46.3 && nz < 47.5)) {
                nx = Math.max(-0.75, Math.min(0.75, nx));
              }
            } else {
              nz = Math.max(-12, Math.min(76, nz));
              nx = Math.min(5.95, nx);
              if (nx < 1.88 && !atDoor) nx = 1.88;
            }
            if (!inTrain() && nx <= 1.48) { S.zone = 'train'; setMsg('Stepped on board!', 2); }
            else if (inTrain() && nx > 1.48) { S.zone = 'platform'; setMsg('Stepped onto platform.', 2); }
            S.py = inTrain() ? 1.00 : 0.915;
          }
          S.px = nx; S.pz = nz;
        } else {
          S._playerSpeed = 0;
        }

        // Smooth Jump arc in walk mode
        if (S.jumpY > 0 || S.jumpVel > 0) {
          S.jumpY += S.jumpVel * dt;
          S.jumpVel -= 18.5 * dt;
          if (S.jumpY <= 0) { S.jumpY = 0; S.jumpVel = 0; }
        }

        var inside = inTrain();
        var standY = isCityZone ? S.py : (inside ? 1.00 : 0.915);
        S.py = standY;
        var zoneVx = isCityZone ? 0 : vx;
        me.position.set(S.px, (S.sit ? NPC.seatYFor(me) : standY) + S.jumpY - (crouchOn ? 0.34 : 0), -zoneVx + S.pz);
        if (S.sit) {
          me.rotation.y = S.sit.x > 0 ? -Math.PI / 2 : Math.PI / 2;
          NPC.pose(me, true, S.phone);
        } else {
          me.rotation.y = S.yaw + Math.PI;
          if (moving) NPC.walkPose(me, performance.now() / 1000, !!((keys.sprint || (inp && inp.sprint)) && isCityZone));
          else NPC.pose(me, false, S.phone);
        }
        mobileMesh.visible = S.phone;
        me.visible = !S.fp;

        var dx = -Math.sin(S.yaw) * Math.cos(S.pitch);
        var dy = Math.sin(S.pitch);
        var dz = -Math.cos(S.yaw) * Math.cos(S.pitch);
        var eyeY = me.position.y + (crouchOn ? 1.28 : 1.63);

        if (S.faceZoom) {
          // Close-up portrait camera right in front of character's face to inspect SSS, pores, vellus hair, tear line & corneal eyes!
          var fx = Math.sin(me.rotation.y);
          var fz = Math.cos(me.rotation.y);
          _camTargetPos.set(S.px + fx * 0.56 + fz * 0.08, eyeY - 0.04, -zoneVx + S.pz + fz * 0.56 - fx * 0.08);
          _camTargetLook.set(S.px, eyeY - 0.06, -zoneVx + S.pz);
        } else if (S.fp) {
          _camTargetPos.set(S.px, eyeY, -zoneVx + S.pz);
          _camTargetLook.set(S.px + dx * 6, eyeY + dy * 6, -zoneVx + S.pz + dz * 6);
        } else {
          var dist = inside ? 1.85 : (zInter ? 2.6 : 2.95);
          var cx = S.px - dx * dist;
          var cz = S.pz - dz * dist;
          if (inside) {
            cx = Math.max(-1.05, Math.min(1.05, cx));
            cz = Math.max(2.6, Math.min(68.2, cz));
          } else if (zInter) {
            cx = Math.max(zInter.minX + 0.3, Math.min(zInter.maxX - 0.3, cx));
            cz = Math.max(zInter.minZ + 0.3, Math.min(zInter.maxZ - 0.3, cz));
          } else if (S.zone === 'concourse') {
            cx = Math.max(7.4, Math.min(20.6, cx));
            cz = Math.max(8.5, Math.min(43.5, cz));
          } else if (S.zone === 'platform') {
            cx = Math.max(-10.2, Math.min(6.1, cx));
            cz = Math.max(-15.0, Math.min(78.0, cz));
          }
          _camTargetPos.set(cx, eyeY + (inside ? 0.32 : (zInter ? 0.45 : 0.72)), -zoneVx + cz);
          _camTargetLook.set(S.px + dx * 2, eyeY + dy * 2 - 0.08, -zoneVx + S.pz + dz * 2);
        }

        if (net && net.connected) {
          net.sendInput({
            x: S.px, y: S.py, z: S.pz,
            yaw: S.yaw, pitch: S.pitch,
            zone: S.zone,
            anim: moving ? 'walk' : 'idle',
            sit: !!S.sit,
            phone: S.phone,
            dt: dt
          });
        }
      } else if (S.camMode === 'cab') {
        me.visible = false;
        var sway = Math.sin(S.x * 0.85) * Math.min(1, Math.abs(S.v) / 16) * 0.007;
        _camTargetPos.set(sway, 2.42, -vx + 1.32);
        _camTargetLook.set(sway * 1.4, 1.05, -vx - 38);
      } else {
        me.visible = false;
        var targetZ = -vx + 22;
        var r = S.orbitDist;
        var ox = Math.sin(S.orbitYaw) * Math.cos(S.orbitPitch) * r;
        var oy = Math.sin(S.orbitPitch) * r + 2.5;
        var oz = Math.cos(S.orbitYaw) * Math.cos(S.orbitPitch) * r;
        _camTargetPos.set(ox, Math.max(0.5, oy), targetZ + oz);
        _camTargetLook.set(0, 2.1, targetZ - 6);
      }

      if (!_camInited || S.camMode === 'cab') {
        E.cam.position.copy(_camTargetPos);
        _camCurLook.copy(_camTargetLook);
        _camInited = true;
      } else {
        E.cam.position.lerp(_camTargetPos, camSm);
        _camCurLook.lerp(_camTargetLook, camSm);
      }
      E.cam.lookAt(_camCurLook);

      var curHr = Math.floor(S.t / 3600);
      if (Math.abs(S.load - S.lastRiderLoad) >= 12 || curHr !== S.lastRiderHour || S.sit !== S._lastSit) {
        S.lastRiderLoad = S.load;
        S.lastRiderHour = curHr;
        S._lastSit = S.sit;
        NPC.refreshRiderVisibility(riders, S.load, S.t, S.sit);
      }
    }

    // Pointer Drag & Wheel Camera Controls (feeds smooth damping targets!)
    var dragState = null;
    var canvas = E.R.domElement;
    canvas.addEventListener('pointerdown', function(e) {
      dragState = { x: e.clientX, y: e.clientY };
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });
    window.addEventListener('pointerup', function() { dragState = null; });
    canvas.addEventListener('pointermove', function(e) {
      if (!dragState) return;
      var dx = e.clientX - dragState.x;
      var dy = e.clientY - dragState.y;
      dragState.x = e.clientX;
      dragState.y = e.clientY;
      if (S.camMode === 'walk') {
        var ms = inputSys ? inputSys.cfg.mouseSens : 1.0;
        var inv = (inputSys && inputSys.cfg.invertY) ? -1 : 1;
        _targetYaw += dx * 0.0055 * ms;
        _targetPitch = Math.max(-0.65, Math.min(0.65, _targetPitch - dy * 0.0045 * ms * inv));
      } else if (S.camMode === 'outside') {
        var ms2 = inputSys ? inputSys.cfg.mouseSens : 1.0;
        _targetOrbitYaw -= dx * 0.0065 * ms2;
        _targetOrbitPitch = Math.max(0.04, Math.min(1.15, _targetOrbitPitch + dy * 0.005 * ms2));
      }
    });
    canvas.addEventListener('wheel', function(e) {
      if (S.camMode === 'outside') {
        e.preventDefault();
        _targetOrbitDist = Math.max(8, Math.min(54, _targetOrbitDist + e.deltaY * 0.025));
      }
    }, { passive: false });

    // Keyboard Controls (legacy driving/cam fallback; walk movement & actions flow through unified PM_INPUT when active!)
    var KM = {
      ArrowUp: 'up', w: 'up', W: 'up',
      ArrowDown: 'down', s: 'down', S: 'down',
      ArrowLeft: 'left', a: 'left', A: 'left',
      ArrowRight: 'right', d: 'right', D: 'right'
    };
    window.addEventListener('keydown', function(e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (S.phase === 'intro') return;
      if (!inputSys && (e.key === 'p' || e.key === 'P') && !e.repeat) {
        togglePuneOS();
        return;
      }
      if (S.camMode === 'walk') {
        if (phys && phys.veh.driving && e.key === ' ') { keys.brkKey = 1; e.preventDefault(); }
        if (!e.repeat && (e.key === 'g' || e.key === 'G')) greetNPC();
        if (!inputSys) {
          if (KM[e.key]) { keys[KM[e.key]] = 1; e.preventDefault(); }
          if (e.key === 'Shift') keys.sprint = 1;
          if (e.key === ' ' && !e.repeat && S.jumpY <= 0.01 && !S.sit && !(phys && phys.veh.driving)) { S.jumpVel = inTrain() ? 3.1 : 6.2; e.preventDefault(); }
          if (e.key === 'e' || e.key === 'E') toggleSit();
          if ((e.key === 'f' || e.key === 'F') && !e.repeat) toggleVehicle();
        }
      } else {
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { keys.pwrKey = 1; setPowerHold(true); e.preventDefault(); }
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S' || e.key === ' ') { keys.brkKey = 1; setBrakeHold(true); e.preventDefault(); }
        if (!e.repeat) {
          if (e.key === 'q' || e.key === 'Q') stepNotch(-1);
          if (e.key === 'e' || e.key === 'E') stepNotch(1);
          if (e.key === 'r' || e.key === 'R') departEarly();
        }
      }
      if (!e.repeat) {
        if (e.key === 'c' || e.key === 'C') { if (S.camMode !== 'walk') cycleCamera(); }
        if (!inputSys && (e.key === 'h' || e.key === 'H')) { A.auHorn(); setMsg('Horn sounded', 1.2); }
        if (e.key === 'v' || e.key === 'V') S.wipersOn = !S.wipersOn;
      }
    });
    window.addEventListener('keyup', function(e) {
      if (KM[e.key]) keys[KM[e.key]] = 0;
      if (e.key === 'Shift') keys.sprint = 0;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { keys.pwrKey = 0; setPowerHold(false); }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S' || e.key === ' ') { keys.brkKey = 0; setBrakeHold(false); }
    });
    window.addEventListener('blur', function() {
      keys.up = keys.down = keys.left = keys.right = keys.sprint = keys.pwrKey = keys.brkKey = 0;
      if (holdPower) setPowerHold(false);
      if (holdBrake) setBrakeHold(false);
    });

    // Main Render Loop (Single RAF, smoothed delta time, precompiled shaders!)
    var lastT = performance.now();
    var fpsFrames = 0, fpsLast = lastT, fpsValue = 60, cpuMsAvg = 1.0, cpuAccum = 0;
    var lastAudioSec = 0;

    function loop(now) {
      var frameStart = performance.now();
      var rawDt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      var dt = rawDt;
      lastT = now;

      fpsFrames++;
      if (now - fpsLast > 2500) {
        fpsLast = now;
        fpsFrames = 0;
        cpuAccum = 0;
      } else if (now - fpsLast >= 500) {
        fpsValue = Math.round((fpsFrames * 1000) / (now - fpsLast));
        cpuMsAvg = +(cpuAccum / Math.max(1, fpsFrames - 1)).toFixed(1);
        cpuAccum = 0;
        fpsFrames = 0;
        fpsLast = now;
      }

      if (S.phase === 'intro') {
        S.t = realSec();
        S.x = (S.x + 11 * dt) % 1400;
        S.v = 11;
        _targetOrbitYaw = 0.72 + Math.sin(now * 0.00025) * 0.25;
        S.camMode = 'outside';
      } else {
        stepSimulation(dt);
      }

      updateCameraAndPlayer(dt);

      var isCityZone = S.zone !== 'platform' && S.zone !== 'train';
      var vx = isCityZone ? 0 : (S.phase === 'wait' ? S.stations[S.stationIdx].worldX : S.x);
      var isPurple = S.lineKey === 'purple';
      var endUp = isPurple ? (S.dir > 0 ? S.stations[7].worldX + 1500 : (S.stations[4] ? S.stations[4].worldX + 900 : 5300)) : 999999;
      var under = isPurple && (S.dir > 0 ? vx > endUp : vx < endUp);

      var skyRes = E.updateSky(S.t, under, E.cam.position);
      E.updateSunAnchor(isCityZone ? S.pz : (-vx + 20), isCityZone ? S.px : 0);
      if (E.tickShadow) E.tickShadow();
      if (openWorld && openWorld.update) {
        var activeZone = openWorld.update(isCityZone ? S.px : 0, isCityZone ? S.pz : vx, under);
        if (activeZone && activeZone.name && !S.faceZoom) {
          S.curZoneName = activeZone.name;
        }
      }
      if (catalogStorefronts && catalogStorefronts.update) catalogStorefronts.update(under);
      if (isCityZone && !under && G.PM_CATALOG && G.PM_CATALOG.findNearestLocality && Math.floor(now / 700) !== S._locTick) {
        S._locTick = Math.floor(now / 700);
        var nl = G.PM_CATALOG.findNearestLocality(S.px, S.pz);
        if (nl && nl.locality && nl.distanceM < 220) S.curZoneName = nl.locality.name + ' (' + nl.locality.region + ')';
      }
      if (osmMobility && osmMobility.root) osmMobility.root.visible = !under;
      if (phys) phys.update(dt, under);
      if (blenderAssets) blenderAssets.update(under);
      if (worldAnim && worldAnim.update) {
        worldAnim.update(dt, {
          weather: S.weather,
          nightAmt: skyRes.nightAmt,
          trainX: S.x,
          trainV: S.v,
          under: under,
          camPos: E.cam.position
        });
      }
      if (G.PM_PBR && G.PM_PBR.applyRainWetness && S._lastWetWeather !== S.weather) {
        S._lastWetWeather = S.weather;
        try { G.PM_PBR.applyRainWetness(S.weather === 'rain' ? 1.0 : 0.0); } catch (_) {}
      }

      var dw = S.phase === 'dwell';
      var openAmt = dw ? Math.max(0, Math.min(1, S.dwellAge, S.dwellLeft - 0.8)) : 0;
      var activeNotch = holdBrake ? -3 : holdPower ? 4 : S.notch;
      var notchLabel = activeNotch === 0 ? 'N' : activeNotch > 0 ? ('P' + activeNotch) : (activeNotch === -4 ? 'EB' : ('B' + (-activeNotch)));
      var target = currentTarget();
      var q = S.sch && S.sch[Math.min(S.stationIdx, S.stations.length - 1)];
      var subText = dw
        ? ('DEPARTS ' + (q ? D.hms(q.d).slice(0, 5) : '--:--') + ' · DOORS OPEN RIGHT')
        : (q ? ('ARRIVES ' + D.hms(q.a).slice(0, 5) + ' · ' + (q.a - S.t < 45 ? 'ARRIVING' : 'IN ' + Math.ceil((q.a - S.t) / 60) + ' MIN')) : 'PLEASE STAND CLEAR');

      train.updateVisuals({
        x: S.x,
        v: S.v,
        openAmt: openAmt,
        notchVal: activeNotch,
        notchLabel: notchLabel,
        wipersOn: S.wipersOn,
        busyPA: A.ANN.busy > 0,
        inside: S.camMode === 'walk' && inTrain(),
        inCab: S.camMode === 'cab',
        nightAmt: skyRes.nightAmt,
        under: under,
        lineLabel: D.LINES[S.lineKey].label.toUpperCase(),
        edge: D.LINES[S.lineKey].edge,
        stations: S.stations,
        stationIdx: S.stationIdx,
        station: target.name.toUpperCase(),
        status: dw ? 'NOW ARRIVING AT' : 'NEXT STATION',
        sub: subText,
        clock: D.hms(S.t).slice(0, 5),
        limit: getSpeedLimit(),
        dist: target.worldX - S.x,
        sig: getSignalAspect(),
        doorsLabel: openAmt > 0.1 ? 'OPEN' : 'CLOSED'
      });

      world.updateWorld({
        vx: vx,
        x: S.x,
        lineKey: S.lineKey,
        dir: S.dir,
        stations: S.stations,
        stationIdx: S.stationIdx,
        phase: S.phase,
        nowSec: S.t,
        nightAmt: skyRes.nightAmt,
        under: under,
        openAmt: openAmt,
        maxCrowd: E.getPreset().maxCrowd,
        oncomingX: S.oncomingX,
        weather: S.weather,
        px: S.px,
        py: S.py,
        pz: S.pz,
        camX: E.cam.position.x
      });

      walkerGroup.position.z = -S.x;
      walkerGroup.visible = dw && openAmt > 0.4;
      if (walkerGroup.visible) {
        var el = S.dwellAge;
        for (var wi = 0; wi < walkers.length; wi++) {
          var w = walkers[wi];
          var wt = (el - 1.0 - (w.out ? 0 : 2.8) - (w.idx % 3) * 0.4) / 3.2;
          var cnt = w.out ? S.off : S.on;
          w.g.visible = (wi % 18 < Math.ceil(cnt / 8)) && wt > 0 && wt < 1;
          if (w.g.visible) {
            var wx = w.out ? (1.42 + wt * 2.8) : (4.22 - wt * 2.8);
            var wy = wx < 1.56 ? 1.00 : 0.915;
            w.g.position.set(wx, wy, w.z);
            w.g.rotation.y = (w.out ? 1 : -1) * Math.PI / 2;
            NPC.walkPose(w.g, el + wi * 0.3);
          }
        }
      }

      var activePlatPpl = world.stationPool[0].g.visible ? world.stationPool[0].people : null;
      NPC.tickCrowd(riders, activePlatPpl, S.t, S.lineKey, S.phase !== 'intro', E.cam.position);

      // Autonomous Virtual Human NPCs at PCMC (hidden when far down the line or underground)
      if (G.PM_NPC_AI && worldNPCs.length) {
        var nearPCMC = !under && Math.abs(vx) < 220;
        for (var ni = 0; ni < worldNPCs.length; ni++) {
          worldNPCs[ni].mesh.visible = nearPCMC;
        }
        if (nearPCMC) {
          G.PM_NPC_AI.updateWorldNPCs(
            worldNPCs, dt, S.t, S.weather,
            { x: S.px, y: S.py, z: S.pz },
            S._playerSpeed || 0,
            S.yaw,
            !!(net && net.connected),
            function(ev) { if (net && net.connected) net.send({ type: 'npc_event', npcId: ev.npcId, event: ev.event, mood: ev.mood }); },
            E.cam.position
          );
        }
      }

      if (net && net.tickRemotes) {
        net.tickRemotes(dt, vx);
      }

      if (osmMobility && osmMobility.updateChunkVisibility && (!loop._lastOsmCull || now - loop._lastOsmCull >= 1000)) {
        loop._lastOsmCull = now;
        var cullDist = (E.getQuality && E.getQuality() === 'low') ? 1100 : 1800;
        osmMobility.updateChunkVisibility(S.px || 0, S.pz || 0, cullDist);
      }

      if (S.phase !== 'intro' && now - lastAudioSec > 66) {
        lastAudioSec = now;
        var insidP = S.camMode === 'cab' || (S.camMode === 'walk' && inTrain());
        var rv2 = Math.abs(S.v) / 22;
        var appr = 0, mur = 0;
        if (S.phase === 'wait') {
          var dAP = target.worldX - S.x;
          appr = Math.max(0, 1 - dAP / 350);
          mur = 1;
        } else if (S.phase === 'dwell') {
          mur = 1;
        }
        if (insidP) { mur = 0.25; appr = 0; }
        A.auEnv({
          rumble: insidP ? rv2 * 1.0 : (S.phase === 'wait' ? appr * 1.1 : rv2 * 0.6),
          murmur: mur,
          f: under ? 80 : (105 + rv2 * 170),
          speed: Math.abs(S.v),
          effort: Math.min(1, Math.abs(activeNotch) / 3 + (S.auto && S.v > 0.5 ? 0.35 : 0)),
          inside: insidP
        });
      }

      if (!document.hidden) {
        if (E.renderFrame) E.renderFrame(); else E.R.render(E.scene, E.cam);
        if (E.updateVramAndScale) E.updateVramAndScale(fpsValue, now);
      }
      cpuAccum += (performance.now() - frameStart);

      if (G.PM_UI && G.PM_UI.syncHUD && (!loop._lastHud || now - loop._lastHud >= 50)) {
        loop._lastHud = now;
        G.PM_UI.syncHUD({
          S: S,
          fps: fpsValue,
          cpuMs: cpuMsAvg,
          notchLabel: notchLabel,
          activeNotch: activeNotch,
          limit: getSpeedLimit(),
          sig: getSignalAspect(),
          inTrain: inTrain(),
          doorsOpen: doorsOpen(),
          holdPower: holdPower,
          holdBrake: holdBrake,
          renderStats: E.getRenderStats ? E.getRenderStats() : null,
          texStats: G.PM_TEX_STREAM ? G.PM_TEX_STREAM.getStats() : null
        });
      }

      requestAnimationFrame(loop);
    }

    var api = {
      S: S,
      FLOW: FLOW,
      keys: keys,
      net: net,
      openWorld: openWorld,
      osmMobility: osmMobility,
      phys: phys,
      blenderAssets: blenderAssets,
      worldAnim: worldAnim,
      colyseusBridge: colyseusBridge,
      callManager: callManager,
      toggleVehicle: toggleVehicle,
      switchVehicle: switchVehicle,
      inputSys: inputSys,
      get puneos() { return puneos; },
      applyLine: applyLine,
      startDrive: startDrive,
      rideLiveTrain: rideLiveTrain,
      waitAtStation: waitAtStation,
      skipPlatformWait: skipPlatformWait,
      boardStepIn: boardStepIn,
      stepOffTrain: stepOffTrain,
      toggleSit: toggleSit,
      departEarly: departEarly,
      setPowerHold: setPowerHold,
      setBrakeHold: setBrakeHold,
      stepNotch: stepNotch,
      cycleCamera: cycleCamera,
      setCamMode: setCamMode,
      setAvatar: setAvatar,
      setMelaninTone: setMelaninTone,
      toggleFaceZoom: function() { S.faceZoom = !S.faceZoom; if (S.faceZoom) { S.camMode = 'walk'; _camInited = false; } },
      setTimePreset: setTimePreset,
      getSimSec: getSimSec,
      inTrain: inTrain,
      doorsOpen: doorsOpen,
      respawn: respawn,
      teleportZone: teleportZone,
      teleportTo: teleportTo,
      toggleWeather: toggleWeather,
      greetNPC: greetNPC,
      togglePuneOS: togglePuneOS,
      captureSnapshot: captureSnapshot
    };

    if (G.PM_PUNEOS && G.PM_PUNEOS.initPuneOS) {
      puneos = G.PM_PUNEOS.initPuneOS(api, net);
    }
    if (G.PM_MINIMAP && G.PM_MINIMAP.initMinimap) {
      try { api.minimap = G.PM_MINIMAP.initMinimap(api); } catch (_) {}
    }

    applyLine('purple', 1);
    E.precompileShaders();
    requestAnimationFrame(loop);

    return api;
  }

  G.PM_GAME = { initGame: initGame };
})(window);
