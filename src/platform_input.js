// ---------- Universal PC + Mobile + Gamepad Input Abstraction, Device Detection & Adaptive HUD ----------
(function(G) {
  "use strict";

  var STORE_KEY = 'pm_input_cfg_v1';

  var DEFAULT_KEYS = {
    forward:  'w',
    back:     's',
    left:     'a',
    right:    'd',
    sprint:   'Shift',
    crouch:   'c',
    jump:     ' ',
    interact: 'e',
    phone:    'p',
    map:      'm',
    horn:     'h',
    wipers:   'v',
    vehicle:  'f'
  };

  function loadCfg() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (_) { return {}; }
  }
  function saveCfg(c) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(c)); } catch (_) {}
  }

  function detectCapabilities() {
    var hasCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    var hasHover = !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);
    var touchPoints = Number(navigator.maxTouchPoints || 0);
    var hasTouch = touchPoints > 0 || ('ontouchstart' in window);
    var hasGamepad = typeof navigator.getGamepads === 'function';
    var hasGyro = typeof window.DeviceOrientationEvent !== 'undefined';
    var w = window.innerWidth || 1280;
    var h = window.innerHeight || 720;
    var memGB = Number(navigator.deviceMemory || 0); // 0 if browser omits
    var cores = Number(navigator.hardwareConcurrency || 4);
    var orientation = w >= h ? 'landscape' : 'portrait';
    var padConnected = false;
    try {
      var gps = hasGamepad ? navigator.getGamepads() : [];
      for (var i = 0; i < (gps ? gps.length : 0); i++) {
        if (gps[i] && gps[i].connected) { padConnected = true; break; }
      }
    } catch (_) {}

    // Capability-first primary input selection (NOT UA-only!)
    var autoMode = padConnected ? 'gamepad' : ((hasCoarse && !hasHover) || (hasTouch && w <= 900)) ? 'mobile' : 'pc';
    var recommendedQuality = (autoMode === 'mobile' && (memGB > 0 && memGB <= 4 || cores <= 4)) ? 'low'
      : autoMode === 'mobile' ? 'balanced'
      : (cores >= 8 && (!memGB || memGB >= 8)) ? 'high'
      : 'balanced';

    return {
      hasTouch: hasTouch,
      hasCoarse: hasCoarse,
      hasHover: hasHover,
      hasGamepad: hasGamepad,
      hasGyro: hasGyro,
      padConnected: padConnected,
      memGB: memGB,
      cores: cores,
      width: w,
      height: h,
      orientation: orientation,
      isHybrid: hasTouch && hasHover,
      autoMode: autoMode,
      recommendedQuality: recommendedQuality
    };
  }

  function initInputSystem(opts) {
    opts = opts || {};
    var caps = detectCapabilities();
    var saved = loadCfg();

    var cfg = {
      modePref: saved.modePref || 'auto', // auto | pc | mobile | gamepad
      leftHanded: !!saved.leftHanded,
      btnScale: Number(saved.btnScale) || 1.0,
      btnOpacity: Number(saved.btnOpacity) || 0.78,
      mouseSens: Number(saved.mouseSens) || 1.0,
      touchSens: Number(saved.touchSens) || 1.0,
      mouseSmooth: saved.mouseSmooth !== false,
      invertY: !!saved.invertY,
      toggleSprint: !!saved.toggleSprint,
      autoRun: !!saved.autoRun,
      haptics: saved.haptics !== false,
      gyro: !!saved.gyro,
      tapInteract: saved.tapInteract !== false,
      fov: Number(saved.fov) || 58,
      keys: Object.assign({}, DEFAULT_KEYS, saved.keys || {})
    };

    var activeMode = cfg.modePref === 'auto' ? caps.autoMode : cfg.modePref;
    var downKeys = {};
    var sprintToggled = false;
    var crouched = false;
    var joyVec = { x: 0, y: 0 };
    var lookAcc = { x: 0, y: 0 };
    var edge = { jump: false, interact: false, phone: false, map: false, cam: false, horn: false, vehicle: false };
    var touchPower = false, touchBrake = false, touchSteerL = false, touchSteerR = false;
    var rebindTarget = null;
    var onRebindDone = null;
    var lastPadBtns = {};
    var gyroBase = null;

    function persist() { saveCfg(cfg); }
    function vibrate(ms) {
      if (!cfg.haptics) return;
      try { if (navigator.vibrate) navigator.vibrate(ms || 14); } catch (_) {}
    }

    function applyCameraFov() {
      if (G.PM_3D && G.PM_3D.cam) {
        G.PM_3D.cam.fov = Math.max(45, Math.min(85, cfg.fov));
        G.PM_3D.cam.updateProjectionMatrix();
      }
    }
    applyCameraFov();

    // Update caps on resize/orientation/gamepad (does NOT unexpectedly flip mode mid-game!)
    window.addEventListener('resize', function() {
      caps = detectCapabilities();
      syncMobileHudClasses();
    });
    window.addEventListener('gamepadconnected', function() {
      caps.padConnected = true;
      if (opts.onToast) opts.onToast('Gamepad connected! Switch Input Mode in Settings if desired.');
    });
    window.addEventListener('gamepaddisconnected', function() {
      caps.padConnected = false;
    });

    // Optional Gyroscope camera orientation listener
    function onGyro(ev) {
      if (!cfg.gyro || activeMode !== 'mobile') return;
      var g = ev.gamma || 0, b = ev.beta || 0;
      if (!gyroBase) { gyroBase = { g: g, b: b }; return; }
      var dg = (g - gyroBase.g) * 0.0022 * cfg.touchSens;
      var db = (b - gyroBase.b) * 0.0018 * cfg.touchSens;
      lookAcc.x += Math.max(-0.08, Math.min(0.08, dg));
      lookAcc.y += Math.max(-0.06, Math.min(0.06, cfg.invertY ? db : -db));
      gyroBase.g = gyroBase.g * 0.92 + g * 0.08;
      gyroBase.b = gyroBase.b * 0.92 + b * 0.08;
    }
    if (caps.hasGyro) window.addEventListener('deviceorientation', onGyro);

    function enableGyro(on) {
      cfg.gyro = !!on;
      gyroBase = null;
      if (on && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(function(res) {
          if (res !== 'granted') { cfg.gyro = false; if (opts.onToast) opts.onToast('Gyroscope permission denied.'); }
          persist();
        }).catch(function() { cfg.gyro = false; persist(); });
      }
      persist();
    }

    // Unified Keyboard Listener (configurable bindings + live rebinding!)
    function normKey(k) {
      if (!k) return '';
      return k.length === 1 ? k.toLowerCase() : k;
    }
    window.addEventListener('keydown', function(e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (rebindTarget) {
        e.preventDefault();
        cfg.keys[rebindTarget] = normKey(e.key);
        persist();
        var done = rebindTarget;
        rebindTarget = null;
        if (onRebindDone) onRebindDone(done, cfg.keys[done]);
        return;
      }
      var k = normKey(e.key);
      if (!e.repeat) {
        if (k === normKey(cfg.keys.sprint) && cfg.toggleSprint) sprintToggled = !sprintToggled;
        if (k === normKey(cfg.keys.crouch)) crouched = !crouched;
        if (k === normKey(cfg.keys.jump)) edge.jump = true;
        if (k === normKey(cfg.keys.interact)) edge.interact = true;
        if (k === normKey(cfg.keys.phone)) edge.phone = true;
        if (k === normKey(cfg.keys.map)) edge.map = true;
        if (k === normKey(cfg.keys.horn)) edge.horn = true;
        if (k === normKey(cfg.keys.vehicle)) edge.vehicle = true;
      }
      downKeys[k] = 1;
    });
    window.addEventListener('keyup', function(e) {
      downKeys[normKey(e.key)] = 0;
    });
    window.addEventListener('blur', function() {
      downKeys = {};
      touchPower = touchBrake = touchRev = touchSteerL = touchSteerR = false;
      joyVec.x = joyVec.y = 0;
    });
    var touchRev = false;
    var lastHudKey = '';

    // Build Responsive Mobile Touch HUD
    var mobRoot = document.createElement('div');
    mobRoot.className = 'mob-hud';
    mobRoot.id = 'mobileHud';
    mobRoot.hidden = (activeMode !== 'mobile');
    document.body.appendChild(mobRoot);

    var rotTip = document.createElement('div');
    rotTip.className = 'mob-rotate-tip';
    rotTip.textContent = 'Rotate to Landscape for full open-world play · Portrait supported';
    mobRoot.appendChild(rotTip);

    var lookZone = document.createElement('div');
    lookZone.className = 'mob-look-zone';
    mobRoot.appendChild(lookZone);

    var padLeft = document.createElement('div');
    padLeft.className = 'mob-pad-left';
    var joy = document.createElement('div');
    joy.className = 'mob-joy';
    var knob = document.createElement('div');
    knob.className = 'mob-joy-knob';
    joy.appendChild(knob);
    padLeft.appendChild(joy);
    mobRoot.appendChild(padLeft);

    var padRight = document.createElement('div');
    padRight.className = 'mob-pad-right';
    var actGrid = document.createElement('div');
    actGrid.className = 'mob-act-grid';
    padRight.appendChild(actGrid);
    var drvRow = document.createElement('div');
    drvRow.className = 'mob-top-utils';
    padRight.appendChild(drvRow);
    mobRoot.appendChild(padRight);

    function makeTouchBtn(parent, lbl, cls, onTap, onHold) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mob-btn ' + (cls || '');
      b.textContent = lbl;
      var activePid = null;
      b.addEventListener('pointerdown', function(ev) {
        ev.preventDefault(); ev.stopPropagation();
        activePid = ev.pointerId;
        try { if (b.setPointerCapture) b.setPointerCapture(ev.pointerId); } catch (_) {}
        b.classList.add('active'); vibrate(14);
        if (onTap) onTap();
        if (onHold) onHold(true);
      });
      function rel(ev) {
        if (activePid !== null && ev && ev.pointerId != null && ev.pointerId !== activePid) return;
        activePid = null;
        b.classList.remove('active');
        if (onHold) onHold(false);
      }
      b.addEventListener('pointerup', rel);
      b.addEventListener('pointercancel', rel);
      parent.appendChild(b);
      return b;
    }

    // Walk/Open-World Mobile Controls
    var walkButtons = [
      makeTouchBtn(actGrid, 'USE', 'primary', function() { edge.interact = true; }),
      makeTouchBtn(actGrid, 'JUMP', '', function() { edge.jump = true; }),
      makeTouchBtn(actGrid, 'RUN', '', function() { sprintToggled = !sprintToggled; }),
      makeTouchBtn(actGrid, 'DUCK', '', function() { crouched = !crouched; }),
      makeTouchBtn(actGrid, 'PHONE', 'pill', function() { edge.phone = true; }),
      makeTouchBtn(actGrid, 'MAP', 'pill', function() { edge.map = true; }),
      makeTouchBtn(actGrid, 'DRIVE', 'go pill', function() { edge.vehicle = true; })
    ];
    // Vehicle Driving Controls (shown when driving Car / Auto / Scooter)
    var vehRow = document.createElement('div');
    vehRow.className = 'mob-top-utils';
    padRight.appendChild(vehRow);
    makeTouchBtn(vehRow, '◄', 'pill', null, function(on) { touchSteerL = on; });
    makeTouchBtn(vehRow, '►', 'pill', null, function(on) { touchSteerR = on; });
    makeTouchBtn(vehRow, 'REV', 'pill', null, function(on) { touchRev = on; });
    makeTouchBtn(vehRow, 'BRK', 'warn pill', null, function(on) { touchBrake = on; });
    makeTouchBtn(vehRow, 'GAS', 'go pill', null, function(on) { touchPower = on; });
    makeTouchBtn(vehRow, 'EXIT', 'primary pill', function() { edge.vehicle = true; });
    // Train Driving Mobile Controls (shown when in cab/outside mode)
    var bBrk = makeTouchBtn(drvRow, 'BRAKE', 'warn pill', null, function(on) { touchBrake = on; });
    var bPwr = makeTouchBtn(drvRow, 'POWER', 'go pill', null, function(on) { touchPower = on; });
    var bHorn = makeTouchBtn(drvRow, 'HORN', 'pill', function() { edge.horn = true; });
    var bCam = makeTouchBtn(drvRow, 'CAM', 'pill', function() { edge.cam = true; });

    // Multi-touch joystick tracking
    var joyPid = null, joyCx = 0, joyCy = 0;
    joy.addEventListener('pointerdown', function(e) {
      e.preventDefault(); e.stopPropagation();
      joyPid = e.pointerId;
      var r = joy.getBoundingClientRect();
      joyCx = r.left + r.width / 2; joyCy = r.top + r.height / 2;
      try { joy.setPointerCapture(e.pointerId); } catch (_) {}
      moveJoy(e.clientX, e.clientY);
    });
    joy.addEventListener('pointermove', function(e) {
      if (e.pointerId !== joyPid) return;
      moveJoy(e.clientX, e.clientY);
    });
    function endJoy(e) {
      if (e.pointerId !== joyPid) return;
      joyPid = null; joyVec.x = 0; joyVec.y = 0;
      knob.style.transform = 'translate(0px, 0px)';
    }
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);
    function moveJoy(cx, cy) {
      var maxR = 38 * cfg.btnScale;
      var dx = cx - joyCx, dy = cy - joyCy;
      var d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      joyVec.x = dx / maxR;
      joyVec.y = -dy / maxR; // up on stick = +1 forward
      knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    }

    // Multi-touch swipe look pad
    var lookPid = null, lookLx = 0, lookLy = 0;
    lookZone.addEventListener('pointerdown', function(e) {
      lookPid = e.pointerId; lookLx = e.clientX; lookLy = e.clientY;
      try { lookZone.setPointerCapture(e.pointerId); } catch (_) {}
    });
    lookZone.addEventListener('pointermove', function(e) {
      if (e.pointerId !== lookPid) return;
      var dx = e.clientX - lookLx, dy = e.clientY - lookLy;
      lookLx = e.clientX; lookLy = e.clientY;
      lookAcc.x += dx * 0.006 * cfg.touchSens;
      lookAcc.y += (cfg.invertY ? dy : -dy) * 0.0045 * cfg.touchSens;
    });
    function endLook(e) { if (e.pointerId === lookPid) lookPid = null; }
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);

    function syncMobileHudClasses() {
      mobRoot.hidden = (activeMode !== 'mobile');
      mobRoot.classList.toggle('left-handed', !!cfg.leftHanded);
      mobRoot.style.setProperty('--mob-scale', String(cfg.btnScale));
      mobRoot.style.setProperty('--mob-alpha', String(cfg.btnOpacity));
    }
    syncMobileHudClasses();

    function pollGamepad() {
      if (!caps.hasGamepad) return { mx: 0, my: 0, sprint: false, pwr: false, brk: false };
      var pads = null;
      try { pads = navigator.getGamepads(); } catch (_) { return { mx: 0, my: 0, sprint: false, pwr: false, brk: false }; }
      var gp = null;
      for (var i = 0; i < (pads ? pads.length : 0); i++) {
        if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
      }
      if (!gp) return { mx: 0, my: 0, sprint: false, pwr: false, brk: false };
      var dz = function(v) { return Math.abs(v) < 0.15 ? 0 : v; };
      var mx = dz(gp.axes[0] || 0);
      var my = -dz(gp.axes[1] || 0);
      var rx = dz(gp.axes[2] || 0);
      var ry = dz(gp.axes[3] || 0);
      if (rx || ry) {
        lookAcc.x += rx * 0.042 * cfg.mouseSens;
        lookAcc.y += (cfg.invertY ? ry : -ry) * 0.032 * cfg.mouseSens;
      }
      function pressedOnce(idx) {
        var cur = !!(gp.buttons[idx] && gp.buttons[idx].pressed);
        var was = !!lastPadBtns[idx];
        lastPadBtns[idx] = cur;
        return cur && !was;
      }
      if (pressedOnce(0)) edge.jump = true;      // A / Cross
      if (pressedOnce(1)) crouched = !crouched;  // B / Circle
      if (pressedOnce(2)) edge.interact = true;  // X / Square
      if (pressedOnce(3)) edge.phone = true;     // Y / Triangle
      if (pressedOnce(9)) edge.map = true;       // Start
      if (pressedOnce(4)) edge.cam = true;       // LB
      if (pressedOnce(5)) edge.vehicle = true;   // RB
      if (pressedOnce(11)) edge.horn = true;     // R3
      return {
        mx: mx,
        my: my,
        sprint: !!(gp.buttons[10] && gp.buttons[10].pressed), // L3
        brk: !!(gp.buttons[6] && gp.buttons[6].value > 0.25), // LT
        pwr: !!(gp.buttons[7] && gp.buttons[7].value > 0.25)  // RT
      };
    }

    function sample(isWalkMode, inVehicle) {
      var gp = pollGamepad();
      if (activeMode === 'mobile') {
        var hKey = inVehicle ? 'veh' : (isWalkMode ? 'walk' : 'drv');
        if (hKey !== lastHudKey) {
          lastHudKey = hKey;
          touchPower = touchBrake = touchRev = touchSteerL = touchSteerR = false;
          actGrid.style.display = (hKey === 'walk') ? 'grid' : 'none';
          joy.style.display = (hKey === 'walk') ? 'block' : 'none';
          lookZone.style.display = (hKey === 'walk') ? 'block' : 'none';
          vehRow.style.display = (hKey === 'veh') ? 'flex' : 'none';
          drvRow.style.display = (hKey === 'drv') ? 'flex' : 'none';
        }
      }
      var kFwd = (downKeys[normKey(cfg.keys.forward)] || downKeys['ArrowUp'] ? 1 : 0) -
                 (downKeys[normKey(cfg.keys.back)] || downKeys['ArrowDown'] ? 1 : 0);
      var kStr = (downKeys[normKey(cfg.keys.right)] || downKeys['ArrowRight'] ? 1 : 0) -
                 (downKeys[normKey(cfg.keys.left)] || downKeys['ArrowLeft'] ? 1 : 0);

      var steerTouch = (touchSteerR ? 1 : 0) - (touchSteerL ? 1 : 0);
      var mx = kStr + joyVec.x + gp.mx + steerTouch;
      var my = kFwd + joyVec.y + gp.my - (inVehicle && touchRev ? 1 : 0);
      if (cfg.autoRun && isWalkMode && !inVehicle && Math.abs(my) < 0.05) my = 1;

      var sprint = cfg.toggleSprint ? sprintToggled : !!(downKeys[normKey(cfg.keys.sprint)] || sprintToggled || gp.sprint);
      var out = {
        mode: activeMode,
        moveX: Math.max(-1, Math.min(1, mx)),
        moveY: Math.max(-1, Math.min(1, my)),
        lookX: lookAcc.x,
        lookY: lookAcc.y,
        sprint: sprint,
        crouch: crouched,
        jump: edge.jump,
        interact: edge.interact,
        phone: edge.phone,
        map: edge.map,
        cam: edge.cam,
        horn: edge.horn,
        vehicle: edge.vehicle,
        touchPower: touchPower || gp.pwr,
        touchBrake: touchBrake || gp.brk
      };
      lookAcc.x = 0; lookAcc.y = 0;
      edge.jump = edge.interact = edge.phone = edge.map = edge.cam = edge.horn = edge.vehicle = false;
      return out;
    }

    function setModePref(pref) {
      cfg.modePref = pref;
      activeMode = pref === 'auto' ? caps.autoMode : pref;
      persist();
      syncMobileHudClasses();
    }

    function updateCfg(patch) {
      Object.assign(cfg, patch || {});
      persist();
      applyCameraFov();
      syncMobileHudClasses();
    }

    function beginRebind(action, cb) {
      rebindTarget = action;
      onRebindDone = cb;
    }

    return {
      caps: caps,
      cfg: cfg,
      getMode: function() { return activeMode; },
      setModePref: setModePref,
      updateCfg: updateCfg,
      enableGyro: enableGyro,
      beginRebind: beginRebind,
      sample: sample,
      vibrate: vibrate
    };
  }

  G.PM_INPUT = {
    detectCapabilities: detectCapabilities,
    initInputSystem: initInputSystem,
    DEFAULT_KEYS: DEFAULT_KEYS
  };
})(window);
