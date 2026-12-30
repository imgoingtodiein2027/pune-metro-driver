// ---------- Ambient World Animation & Environmental VFX (Zero-GC, Low Draw-Call) ----------
// Monsoon rain + puddle ripples, animated Pune traffic signal gantries (with NPC crosswalk state),
// catenary pantograph electric-arc sparks, streetlamp halos/dust motes, windSway(), & rooftop HVAC vents.
(function(G) {
  "use strict";

  // Pure deterministic breeze/gust helper in roughly [-1, 1] (zero allocations)
  function windSway(t, seed) {
    var time = +t || 0;
    var s = +seed || 0;
    var gust = Math.sin(time * 0.37 + s * 1.17) * 0.85;
    return (
      Math.sin(time * 1.18 + s * 2.13) * 0.60 +
      Math.sin(time * 2.67 + s * 4.71 + gust) * 0.28 +
      Math.sin(time * 5.23 + s * 7.91) * 0.12
    );
  }

  // Signal phase constants (seconds)
  var SIG_GREEN_DUR = 16.0;
  var SIG_YELLOW_DUR = 3.5;
  var SIG_RED_DUR = 14.5;
  var SIG_CYCLE_DUR = SIG_GREEN_DUR + SIG_YELLOW_DUR + SIG_RED_DUR; // 34.0s
  var SIG_PED_FLASH_WINDOW = 3.0;

  var PHASE_GREEN = 'green';
  var PHASE_YELLOW = 'yellow';
  var PHASE_RED = 'red';
  var PED_STOP = 'stop';
  var PED_WALK = 'walk';
  var PED_FLASH = 'flash';

  // Exact verified Pune Metro / PCMC corridor coordinates
  var ROAD_Y = -13.91;       // ripple plane just above road asphalt top (-13.92)
  var SIDEWALK_BASE_Y = -14.0;
  var WEST_LANE_A = -13.0;
  var WEST_LANE_B = -9.0;
  var EAST_LANE_A = 4.6;
  var EAST_LANE_B = 8.6;

  // Default 3 realistic PCMC gantry junctions (clear of viaduct piers at z=72,54,36,18,0,-18,-36 and static poles at z=26)
  var DEFAULT_GANTRIES = [
    { id: 'pcmc_station',   z:  24.0, label: 'PCMC STN · JN 01',  sub: 'CROSSWALK · CCTV', phaseOffset:  0.0 },
    { id: 'pimpri_market',  z: -24.0, label: 'PIMPRI MKT · JN 02', sub: 'PCMC CORRIDOR',   phaseOffset: 11.5 },
    { id: 'south_approach', z:  64.0, label: 'PCMC SOUTH · JN 03', sub: 'PUNE–PIMPRI RD',  phaseOffset: 23.0 }
  ];

  // Default hero streetlamp bulb tips along PCMC viaduct corridor (verified from world.js: x=-16.3/+11.9, y=-7.1, vz=270-vi*18)
  var DEFAULT_LAMPS = [];
  (function initDefaultLamps() {
    for (var z = -90; z <= 108; z += 18) {
      DEFAULT_LAMPS.push([-16.3, -7.1, z]);
      DEFAULT_LAMPS.push([ 11.9, -7.1, z]);
    }
  })();

  // Default rooftop HVAC exhaust turbine positions seated cleanly on pcmc_city.js building roofs
  // Roof top Y = -14.0 + b.h (offset clear of parapet & blue/black Sintex tanks)
  var DEFAULT_HVACS = [
    // East Pimpri Market Row (x = 33)
    [35.4,  2.0,  35.4], [31.2,  2.0,  41.2], // h = 16
    [35.4, -2.0,   9.2], [30.8, -2.0,  15.2], // h = 12
    [35.2,  8.0, -22.6], [31.2,  8.0, -16.8], // h = 22
    [35.0,  1.0, -40.2],                      // h = 15
    // West Chinchwad Mixed Row (x = -35)
    [-32.8,  5.0,  43.2], [-37.2,  5.0,  48.8], // h = 19
    [-32.4, 14.0,  19.4], [-37.4, 14.0,  25.0], // h = 28
    [-32.6, 10.0,  -4.6], [-37.4, 10.0,   1.2], // h = 24
    [-33.0,  0.0, -30.5]                        // h = 14
  ];

  // Fast allocation-free 32-bit LCG PRNG
  function makeRng(seed) {
    var s = (seed >>> 0) || 133791;
    return function() {
      s = (Math.imul ? Math.imul(s, 1664525) : ((s * 1664525) | 0)) + 1013904223;
      return ((s >>> 0) / 4294967296);
    };
  }

  function createWorldAnimator(scene, opts) {
    var T = G.THREE;
    opts = opts || {};

    var targetScene = scene || (G.PM_3D ? G.PM_3D.scene : null);
    var refCam = opts.camera || (G.PM_3D ? G.PM_3D.cam : null);
    var pixelRatio = 1.0;
    if (G.PM_3D && G.PM_3D.R && typeof G.PM_3D.R.getPixelRatio === 'function') {
      pixelRatio = Math.max(1.0, Math.min(2.0, G.PM_3D.R.getPixelRatio()));
    } else if (typeof G.devicePixelRatio === 'number') {
      pixelRatio = Math.max(1.0, Math.min(2.0, G.devicePixelRatio));
    }

    var dummyObj = T ? new T.Object3D() : null;
    var root = T ? new T.Group() : { name: 'worldAnimRoot', visible: true, children: [] };
    root.name = 'worldAnimRoot';
    if (targetScene && typeof targetScene.add === 'function' && T) {
      targetScene.add(root);
    }

    // Track procedural textures/geometries created for clean optional fallback
    var rng = makeRng(opts.seed || 20260714);

    // Pre-allocated signal state snapshot (ZERO GC on getSignalState())
    var gantryDefs = (opts.gantries && opts.gantries.length) ? opts.gantries : DEFAULT_GANTRIES;
    var gantryCount = gantryDefs.length;
    var gantryStates = [];
    for (var gs0 = 0; gs0 < gantryCount; gs0++) {
      gantryStates.push({
        id: gantryDefs[gs0].id,
        z: gantryDefs[gs0].z,
        phase: PHASE_GREEN,
        pedestrian: PED_STOP,
        canCross: false,
        remaining: SIG_GREEN_DUR,
        cycleTime: 0
      });
    }
    var signalSnapshot = {
      phase: PHASE_GREEN,
      pedestrian: PED_STOP,
      canCross: false,
      remaining: SIG_GREEN_DUR,
      cycleTime: 0,
      cycleDuration: SIG_CYCLE_DUR,
      gantries: gantryStates
    };

    var lastGantryPhaseIdx = new Int8Array(gantryCount);
    var lastGantryFlashOn = new Int8Array(gantryCount);
    for (var gi0 = 0; gi0 < gantryCount; gi0++) {
      lastGantryPhaseIdx[gi0] = -1;
      lastGantryFlashOn[gi0] = -1;
    }

    // Internal simulation clock
    var simTime = 0;
    var signalClock = opts.initialSignalTime || 0;

    function getSignalState(indexOrId) {
      if (indexOrId !== undefined && indexOrId !== null) {
        if (typeof indexOrId === 'number' && indexOrId >= 0 && indexOrId < gantryCount) {
          return gantryStates[indexOrId];
        }
        for (var i = 0; i < gantryCount; i++) {
          if (gantryStates[i].id === indexOrId) return gantryStates[i];
        }
      }
      return signalSnapshot;
    }

    // Graceful no-op fallback if THREE is unavailable (e.g. headless node smoke checks)
    if (!T) {
      return {
        root: root,
        update: function(dt) {
          var cdt = (dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0);
          simTime += cdt;
          signalClock += cdt;
          updateSignalLogic();
        },
        getSignalState: getSignalState,
        windSway: windSway
      };
    }

    // ---------- Helper: Tiny Procedural Canvas Textures ----------
    function makeTex(w, h, drawFn, isSRGB) {
      var cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      var ctx = cv.getContext('2d');
      drawFn(ctx, w, h);
      var tex = new T.CanvasTexture(cv);
      if (isSRGB) tex.encoding = T.sRGBEncoding;
      tex.needsUpdate = true;
      return tex;
    }

    // ---------- 1. MONSOON RAIN STREAKS (Pooled LineSegments, 1 draw call, ZERO GC) ----------
    var RAIN_COUNT = opts.rainCount || 640;
    var RAIN_SPAN_X = 56.0;
    var RAIN_SPAN_Y = 34.0;
    var RAIN_SPAN_Z = 56.0;
    var RAIN_HALF_X = RAIN_SPAN_X * 0.5;
    var RAIN_HALF_Y = RAIN_SPAN_Y * 0.5;
    var RAIN_HALF_Z = RAIN_SPAN_Z * 0.5;

    var rainX = new Float32Array(RAIN_COUNT);
    var rainY = new Float32Array(RAIN_COUNT);
    var rainZ = new Float32Array(RAIN_COUNT);
    var rainSpeed = new Float32Array(RAIN_COUNT);
    var rainLen = new Float32Array(RAIN_COUNT);
    var rainPos = new Float32Array(RAIN_COUNT * 6);
    var rainCol = new Float32Array(RAIN_COUNT * 6);

    for (var ri = 0; ri < RAIN_COUNT; ri++) {
      rainX[ri] = (rng() - 0.5) * RAIN_SPAN_X;
      rainY[ri] = (rng() - 0.5) * RAIN_SPAN_Y;
      rainZ[ri] = (rng() - 0.5) * RAIN_SPAN_Z;
      rainSpeed[ri] = 18.0 + rng() * 10.5;
      rainLen[ri] = 0.72 + rng() * 0.68;

      var cOff = ri * 6;
      // Top vertex (faint slate-blue tail)
      rainCol[cOff]     = 0.48;
      rainCol[cOff + 1] = 0.64;
      rainCol[cOff + 2] = 0.80;
      // Bottom vertex (bright luminous leading droplet head)
      rainCol[cOff + 3] = 0.88;
      rainCol[cOff + 4] = 0.95;
      rainCol[cOff + 5] = 1.00;
    }

    var rainGeo = new T.BufferGeometry();
    var rainPosAttr = new T.BufferAttribute(rainPos, 3);
    rainPosAttr.setUsage(T.DynamicDrawUsage);
    rainGeo.setAttribute('position', rainPosAttr);
    rainGeo.setAttribute('color', new T.BufferAttribute(rainCol, 3));

    var rainMat = new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.50,
      depthWrite: false,
      fog: true
    });

    var rainLines = new T.LineSegments(rainGeo, rainMat);
    rainLines.name = 'monsoonRainStreaks';
    rainLines.frustumCulled = false;
    rainLines.visible = false;
    root.add(rainLines);

    // ---------- 2. WET-ASPHALT PUDDLE RIPPLE RINGS (Single Batched Mesh @ y = -13.91, 1 draw call, ZERO GC) ----------
    var RIPPLE_COUNT = opts.rippleCount || 44;
    var ripX = new Float32Array(RIPPLE_COUNT);
    var ripZ = new Float32Array(RIPPLE_COUNT);
    var ripAge = new Float32Array(RIPPLE_COUNT);
    var ripLife = new Float32Array(RIPPLE_COUNT);
    var ripMaxR = new Float32Array(RIPPLE_COUNT);

    var ripVerts = new Float32Array(RIPPLE_COUNT * 4 * 3);
    var ripUVs = new Float32Array(RIPPLE_COUNT * 4 * 2);
    var ripAlpha = new Float32Array(RIPPLE_COUNT * 4);
    var ripIndices = new Uint16Array(RIPPLE_COUNT * 6);

    function resetRipple(i, camX, camZ, randomAge) {
      var rx, rz;
      if (Math.abs(camX) < 36.0) {
        // Confine cleanly onto West [-16.3, -5.8] or East [1.4, 12.0] asphalt carriageways
        if (rng() < 0.5) {
          rx = -16.3 + rng() * 10.5;
        } else {
          rx = 1.4 + rng() * 10.6;
        }
        rz = camZ + (rng() - 0.5) * 52.0;
      } else {
        rx = camX + (rng() - 0.5) * 44.0;
        rz = camZ + (rng() - 0.5) * 44.0;
      }
      ripX[i] = rx;
      ripZ[i] = rz;
      ripLife[i] = 0.65 + rng() * 0.55;
      ripAge[i] = randomAge ? rng() * ripLife[i] : 0.0;
      ripMaxR[i] = 0.28 + rng() * 0.42;
    }

    for (var qi = 0; qi < RIPPLE_COUNT; qi++) {
      var uvOff = qi * 8;
      ripUVs[uvOff]     = 0; ripUVs[uvOff + 1] = 0;
      ripUVs[uvOff + 2] = 1; ripUVs[uvOff + 3] = 0;
      ripUVs[uvOff + 4] = 1; ripUVs[uvOff + 5] = 1;
      ripUVs[uvOff + 6] = 0; ripUVs[uvOff + 7] = 1;

      var vBase = qi * 4;
      var idxOff = qi * 6;
      ripIndices[idxOff]     = vBase;
      ripIndices[idxOff + 1] = vBase + 2;
      ripIndices[idxOff + 2] = vBase + 1;
      ripIndices[idxOff + 3] = vBase;
      ripIndices[idxOff + 4] = vBase + 3;
      ripIndices[idxOff + 5] = vBase + 2;

      var vp = qi * 12;
      ripVerts[vp + 1] = ROAD_Y;
      ripVerts[vp + 4] = ROAD_Y;
      ripVerts[vp + 7] = ROAD_Y;
      ripVerts[vp + 10] = ROAD_Y;

      resetRipple(qi, 0, 22, true);
    }

    var ripGeo = new T.BufferGeometry();
    var ripPosAttr = new T.BufferAttribute(ripVerts, 3);
    ripPosAttr.setUsage(T.DynamicDrawUsage);
    var ripAlphaAttr = new T.BufferAttribute(ripAlpha, 1);
    ripAlphaAttr.setUsage(T.DynamicDrawUsage);
    ripGeo.setAttribute('position', ripPosAttr);
    ripGeo.setAttribute('uv', new T.BufferAttribute(ripUVs, 2));
    ripGeo.setAttribute('aAlpha', ripAlphaAttr);
    ripGeo.setIndex(new T.BufferAttribute(ripIndices, 1));

    var ripTex = makeTex(128, 128, function(ctx, w, h) {
      var cx = w * 0.5;
      var cy = h * 0.5;
      ctx.clearRect(0, 0, w, h);
      // Outer sharp crest ring
      ctx.strokeStyle = 'rgba(225, 240, 255, 0.92)';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.41, 0, Math.PI * 2);
      ctx.stroke();
      // Soft outer water bloom
      ctx.strokeStyle = 'rgba(185, 215, 245, 0.35)';
      ctx.lineWidth = 10.0;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.41, 0, Math.PI * 2);
      ctx.stroke();
      // Secondary concentric echo ring
      ctx.strokeStyle = 'rgba(215, 235, 255, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.27, 0, Math.PI * 2);
      ctx.stroke();
    }, false);

    var ripMat = new T.ShaderMaterial({
      uniforms: {
        uMap: { value: ripTex },
        uTint: { value: new T.Color(0xcce2f6) },
        uOpacity: { value: 0.65 }
      },
      vertexShader: [
        'attribute float aAlpha;',
        'varying vec2 vUv;',
        'varying float vAlpha;',
        'void main() {',
        '  vUv = uv;',
        '  vAlpha = aAlpha;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uMap;',
        'uniform vec3 uTint;',
        'uniform float uOpacity;',
        'varying vec2 vUv;',
        'varying float vAlpha;',
        'void main() {',
        '  float texA = texture2D(uMap, vUv).a;',
        '  float a = texA * vAlpha * uOpacity;',
        '  if (a < 0.01) discard;',
        '  gl_FragColor = vec4(uTint, a);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide
    });

    var rippleMesh = new T.Mesh(ripGeo, ripMat);
    rippleMesh.name = 'monsoonPuddleRipples';
    rippleMesh.frustumCulled = false;
    rippleMesh.visible = false;
    root.add(rippleMesh);

    // ---------- 3. THREE REALISTIC PUNE TRAFFIC SIGNAL GANTRIES (5 Draw Calls Total!) ----------
    var gantryGroup = new T.Group();
    gantryGroup.name = 'puneTrafficGantries';
    root.add(gantryGroup);

    var steelParts = [];
    var hazardParts = [];
    var lensMeta = []; // { gantryIdx, kind: 'veh'|'ped', slot: 'r'|'y'|'g'|'stop'|'walk', x, y, z, fx, fz, dir }

    var BOX_GEO = new T.BoxGeometry(1, 1, 1);

    function pushBox(arr, x, y, z, sx, sy, sz, rz) {
      arr.push({ x: x, y: y, z: z, sx: sx, sy: sy, sz: sz, rz: rz || 0 });
    }

    // Build structural geometry data for all 3 dual-arm truss gantries
    for (var gi = 0; gi < gantryCount; gi++) {
      var gz = gantryDefs[gi].z;

      // Two sides per gantry: West arm (side = -1, pole at -18.2 → -6.6) & East arm (side = +1, pole at +13.8 → +2.2)
      for (var sideIdx = 0; sideIdx < 2; sideIdx++) {
        var isEast = sideIdx === 1;
        var poleX = isEast ? 13.8 : -18.2;
        var dir = isEast ? -1 : 1; // points inward over carriageway
        var armLen = 11.6;
        var armMidX = poleX + dir * (armLen * 0.5);
        var lowerY = -7.10;
        var upperY = -6.40;

        // Ground concrete pedestal + hazard reflective chevron base collar
        pushBox(steelParts, poleX, SIDEWALK_BASE_Y + 0.16, gz, 0.92, 0.34, 0.92);
        pushBox(hazardParts, poleX, SIDEWALK_BASE_Y + 0.92, gz, 0.44, 1.24, 0.44);

        // Main galvanized tubular steel stanchion pole
        pushBox(steelParts, poleX, -10.15, gz, 0.34, 7.65, 0.34);
        // Gusset cap & upper bracket
        pushBox(steelParts, poleX + dir * 0.25, -6.75, gz, 0.55, 0.85, 0.40);

        // Horizontal cantilever truss mast chords (lower + upper)
        pushBox(steelParts, armMidX, lowerY, gz, armLen, 0.20, 0.22);
        pushBox(steelParts, armMidX, upperY, gz, armLen, 0.16, 0.18);

        // Vertical & diagonal truss web members
        var bays = 6;
        var bayW = armLen / bays;
        for (var bi = 0; bi <= bays; bi++) {
          var bx = poleX + dir * (bi * bayW);
          pushBox(steelParts, bx, (lowerY + upperY) * 0.5, gz, 0.08, 0.72, 0.08);
          if (bi < bays) {
            var diagX = bx + dir * (bayW * 0.5);
            var tilt = (bi % 2 === 0 ? 1 : -1) * dir * 0.35;
            pushBox(steelParts, diagX, (lowerY + upperY) * 0.5, gz, 0.07, 2.02, 0.07, tilt);
          }
        }

        // Two dual-sided vehicular signal heads positioned directly above exact lane centers
        var laneA = isEast ? EAST_LANE_A : WEST_LANE_A;
        var laneB = isEast ? EAST_LANE_B : WEST_LANE_B;
        for (var hi = 0; hi < 2; hi++) {
          var hx = hi === 0 ? laneA : laneB;
          var headY = -8.02;

          // Hanger bracket + dark signal cabinet + yellow-border backplate
          pushBox(steelParts, hx, -7.28, gz, 0.10, 0.36, 0.10);
          pushBox(steelParts, hx, headY, gz, 0.48, 1.38, 0.42);
          pushBox(hazardParts, hx, headY, gz, 0.62, 1.50, 0.04);

          // Front (+Z) and Back (-Z) lenses + protective sun visors
          for (var face = 0; face < 2; face++) {
            var fz = face === 0 ? 1 : -1;
            var lz = gz + fz * 0.22;
            var slots = ['r', 'y', 'g'];
            for (var si = 0; si < 3; si++) {
              var ly = headY + (1 - si) * 0.38;
              // Sun visor hood above lens
              pushBox(steelParts, hx, ly + 0.14, lz + fz * 0.10, 0.28, 0.04, 0.20);
              lensMeta.push({
                gantryIdx: gi,
                kind: 'veh',
                slot: slots[si],
                x: hx,
                y: ly,
                z: lz,
                nx: 0,
                ny: 0,
                nz: fz
              });
            }
          }
        }

        // Pedestrian crosswalk signal box mounted on stanchion facing across the zebra crossing
        var pxBox = poleX + dir * 0.30;
        var pyBox = -10.95;
        pushBox(steelParts, pxBox, pyBox, gz, 0.34, 0.86, 0.40);
        // Stop (top) & Walk (bottom) lenses facing inward across road (+X for west pole, -X for east pole)
        lensMeta.push({
          gantryIdx: gi,
          kind: 'ped',
          slot: 'stop',
          x: pxBox + dir * 0.18,
          y: pyBox + 0.19,
          z: gz,
          nx: dir,
          ny: 0,
          nz: 0
        });
        lensMeta.push({
          gantryIdx: gi,
          kind: 'ped',
          slot: 'walk',
          x: pxBox + dir * 0.18,
          y: pyBox - 0.19,
          z: gz,
          nx: dir,
          ny: 0,
          nz: 0
        });
      }
    }

    // InstancedMesh 1: Gantry Dark Steel Structure
    var steelMat = new T.MeshStandardMaterial({
      color: 0x2a313a,
      metalness: 0.62,
      roughness: 0.42
    });
    var steelInst = new T.InstancedMesh(BOX_GEO, steelMat, steelParts.length);
    steelInst.frustumCulled = false;
    for (var sti = 0; sti < steelParts.length; sti++) {
      var sp = steelParts[sti];
      dummyObj.position.set(sp.x, sp.y, sp.z);
      dummyObj.rotation.set(0, 0, sp.rz);
      dummyObj.scale.set(sp.sx, sp.sy, sp.sz);
      dummyObj.updateMatrix();
      steelInst.setMatrixAt(sti, dummyObj.matrix);
    }
    steelInst.instanceMatrix.needsUpdate = true;
    gantryGroup.add(steelInst);

    // InstancedMesh 2: Hazard Chevron Pole Collars & Signal Backplate Frames
    var hazardTex = makeTex(64, 128, function(ctx, w, h) {
      ctx.fillStyle = '#f2b705';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#181a1f';
      for (var y = -h; y < h * 2; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + 24);
        ctx.lineTo(w, y + 38);
        ctx.lineTo(0, y + 14);
        ctx.closePath();
        ctx.fill();
      }
    }, true);
    var hazardMat = new T.MeshLambertMaterial({ map: hazardTex });
    var hazardInst = new T.InstancedMesh(BOX_GEO, hazardMat, hazardParts.length);
    hazardInst.frustumCulled = false;
    for (var hzi = 0; hzi < hazardParts.length; hzi++) {
      var hp = hazardParts[hzi];
      dummyObj.position.set(hp.x, hp.y, hp.z);
      dummyObj.rotation.set(0, 0, hp.rz);
      dummyObj.scale.set(hp.sx, hp.sy, hp.sz);
      dummyObj.updateMatrix();
      hazardInst.setMatrixAt(hzi, dummyObj.matrix);
    }
    hazardInst.instanceMatrix.needsUpdate = true;
    gantryGroup.add(hazardInst);

    // Merged Single-Draw-Call Junction Overhead Signboards (Atlas texture for 3 junctions × 2 arms × 2 faces)
    var signTex = makeTex(512, 256, function(ctx, w, h) {
      var rowH = h / 3;
      for (var i = 0; i < 3; i++) {
        var def = gantryDefs[i] || DEFAULT_GANTRIES[i % 3];
        var y0 = i * rowH;
        ctx.fillStyle = '#0f3f63';
        ctx.fillRect(0, y0, w, rowH);
        ctx.fillStyle = '#ffb020';
        ctx.fillRect(0, y0, w, 6);
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 3;
        ctx.strokeRect(4, y0 + 8, w - 8, rowH - 14);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 28px system-ui, sans-serif';
        ctx.fillText(def.label || ('PCMC JN 0' + (i + 1)), w * 0.5, y0 + rowH * 0.44);
        ctx.fillStyle = '#cfe8ff';
        ctx.font = '600 16px system-ui, sans-serif';
        ctx.fillText(def.sub || 'PCMC CORRIDOR', w * 0.5, y0 + rowH * 0.76);
      }
    }, true);

    var signQuadCount = gantryCount * 2 * 2; // 3 junctions * 2 arms * 2 faces = 12 quads
    var sVerts = new Float32Array(signQuadCount * 4 * 3);
    var sUVs = new Float32Array(signQuadCount * 4 * 2);
    var sIdx = new Uint16Array(signQuadCount * 6);
    var sq = 0;
    for (var sgi = 0; sgi < gantryCount; sgi++) {
      var sgz = gantryDefs[sgi].z;
      var vBot = 1.0 - ((sgi % 3) + 1) / 3.0;
      var vTop = 1.0 - (sgi % 3) / 3.0;
      var armCenters = [-15.5, 11.1];
      for (var sai = 0; sai < 2; sai++) {
        var sx = armCenters[sai];
        var sy = -6.75;
        var hw = 1.65;
        var hh = 0.42;
        for (var sf = 0; sf < 2; sf++) {
          var fDir = sf === 0 ? 1 : -1;
          var sz = sgz + fDir * 0.14;
          var vo = sq * 12;
          sVerts[vo]     = sx - hw * fDir; sVerts[vo + 1]  = sy - hh; sVerts[vo + 2]  = sz;
          sVerts[vo + 3] = sx + hw * fDir; sVerts[vo + 4]  = sy - hh; sVerts[vo + 5]  = sz;
          sVerts[vo + 6] = sx + hw * fDir; sVerts[vo + 7]  = sy + hh; sVerts[vo + 8]  = sz;
          sVerts[vo + 9] = sx - hw * fDir; sVerts[vo + 10] = sy + hh; sVerts[vo + 11] = sz;

          var uo = sq * 8;
          sUVs[uo]     = 0; sUVs[uo + 1] = vBot;
          sUVs[uo + 2] = 1; sUVs[uo + 3] = vBot;
          sUVs[uo + 4] = 1; sUVs[uo + 5] = vTop;
          sUVs[uo + 6] = 0; sUVs[uo + 7] = vTop;

          var sb = sq * 4;
          var io = sq * 6;
          sIdx[io] = sb; sIdx[io + 1] = sb + 1; sIdx[io + 2] = sb + 2;
          sIdx[io + 3] = sb; sIdx[io + 4] = sb + 2; sIdx[io + 5] = sb + 3;
          sq++;
        }
      }
    }
    var signGeo = new T.BufferGeometry();
    signGeo.setAttribute('position', new T.BufferAttribute(sVerts, 3));
    signGeo.setAttribute('uv', new T.BufferAttribute(sUVs, 2));
    signGeo.setIndex(new T.BufferAttribute(sIdx, 1));
    var signMat = new T.MeshBasicMaterial({ map: signTex });
    var signMesh = new T.Mesh(signGeo, signMat);
    signMesh.frustumCulled = false;
    gantryGroup.add(signMesh);

    // InstancedMesh 3: All 84 Traffic & Pedestrian Signal Lenses (1 draw call, instanceColor!)
    var lensGeo = new T.CylinderGeometry(0.125, 0.125, 0.045, 12);
    var lensMat = new T.MeshBasicMaterial({ color: 0xffffff });
    var lensInst = new T.InstancedMesh(lensGeo, lensMat, lensMeta.length);
    lensInst.frustumCulled = false;
    var tmpColor = new T.Color();

    for (var li = 0; li < lensMeta.length; li++) {
      var lm = lensMeta[li];
      dummyObj.position.set(lm.x, lm.y, lm.z);
      if (lm.nz !== 0) {
        dummyObj.rotation.set(Math.PI * 0.5, 0, 0);
      } else {
        dummyObj.rotation.set(0, 0, Math.PI * 0.5);
      }
      var lScale = lm.kind === 'ped' ? 0.88 : 1.0;
      dummyObj.scale.set(lScale, 1.0, lScale);
      dummyObj.updateMatrix();
      lensInst.setMatrixAt(li, dummyObj.matrix);
      tmpColor.setHex(0x181818);
      lensInst.setColorAt(li, tmpColor);
    }
    lensInst.instanceMatrix.needsUpdate = true;
    if (lensInst.instanceColor) lensInst.instanceColor.needsUpdate = true;
    gantryGroup.add(lensInst);

    // Signal Active Emissive Halo Glow Layer (1 Points draw call for all lit lenses!)
    var maxGlowPts = lensMeta.length;
    var glowPosArr = new Float32Array(maxGlowPts * 3);
    var glowColArr = new Float32Array(maxGlowPts * 3);
    var glowSizeArr = new Float32Array(maxGlowPts);
    for (var gpi = 0; gpi < maxGlowPts; gpi++) {
      var gm = lensMeta[gpi];
      glowPosArr[gpi * 3]     = gm.x + gm.nx * 0.07;
      glowPosArr[gpi * 3 + 1] = gm.y;
      glowPosArr[gpi * 3 + 2] = gm.z + gm.nz * 0.07;
      glowSizeArr[gpi] = 0.0;
    }

    var glowGeo = new T.BufferGeometry();
    glowGeo.setAttribute('position', new T.BufferAttribute(glowPosArr, 3));
    var glowColAttr = new T.BufferAttribute(glowColArr, 3);
    var glowSizeAttr = new T.BufferAttribute(glowSizeArr, 1);
    glowGeo.setAttribute('aColor', glowColAttr);
    glowGeo.setAttribute('aSize', glowSizeAttr);

    var glowMat = new T.ShaderMaterial({
      uniforms: {
        uScale: { value: 260.0 * pixelRatio },
        uIntensity: { value: 0.72 }
      },
      vertexShader: [
        'attribute vec3 aColor;',
        'attribute float aSize;',
        'uniform float uScale;',
        'varying vec3 vColor;',
        'varying float vOn;',
        'void main() {',
        '  vColor = aColor;',
        '  vOn = step(0.01, aSize);',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  float dist = max(1.0, -mv.z);',
        '  gl_PointSize = min(96.0, aSize * uScale / dist);',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uIntensity;',
        'varying vec3 vColor;',
        'varying float vOn;',
        'void main() {',
        '  if (vOn < 0.5) discard;',
        '  vec2 d = gl_PointCoord - vec2(0.5);',
        '  float r2 = dot(d, d);',
        '  if (r2 > 0.25) discard;',
        '  float g = exp(-r2 * 18.0) * 0.85 + exp(-r2 * 6.0) * 0.28;',
        '  gl_FragColor = vec4(vColor * g * uIntensity, g * uIntensity);',
        '}'
      ].join('\n'),
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false
    });

    var signalGlowPts = new T.Points(glowGeo, glowMat);
    signalGlowPts.frustumCulled = false;
    gantryGroup.add(signalGlowPts);

    // Lens color constants (unlit vs crisp lit)
    var HEX_RED_ON = 0xff2b2b,    HEX_RED_OFF = 0x2c0a0a;
    var HEX_YEL_ON = 0xffbe1a,    HEX_YEL_OFF = 0x2e2206;
    var HEX_GRN_ON = 0x16ff78,    HEX_GRN_OFF = 0x072914;
    var HEX_PSTOP_ON = 0xff3b2f,  HEX_PSTOP_OFF = 0x280c0a;
    var HEX_PWALK_ON = 0x26ff9c,  HEX_PWALK_OFF = 0x082619;

    function updateSignalLogic() {
      var flashOn = (Math.floor(signalClock * 2.5) & 1) === 0;
      var glowDirty = false;
      var lensDirty = false;

      for (var i = 0; i < gantryCount; i++) {
        var def = gantryDefs[i];
        var ct = (signalClock + (def.phaseOffset || 0)) % SIG_CYCLE_DUR;
        if (ct < 0) ct += SIG_CYCLE_DUR;

        var phaseIdx, phaseName, rem, pedName, canCross;
        if (ct < SIG_GREEN_DUR) {
          phaseIdx = 0; phaseName = PHASE_GREEN; rem = SIG_GREEN_DUR - ct;
          pedName = PED_STOP; canCross = false;
        } else if (ct < SIG_GREEN_DUR + SIG_YELLOW_DUR) {
          phaseIdx = 1; phaseName = PHASE_YELLOW; rem = (SIG_GREEN_DUR + SIG_YELLOW_DUR) - ct;
          pedName = PED_STOP; canCross = false;
        } else {
          phaseIdx = 2; phaseName = PHASE_RED; rem = SIG_CYCLE_DUR - ct;
          if (rem <= SIG_PED_FLASH_WINDOW) {
            pedName = PED_FLASH; canCross = false;
          } else {
            pedName = PED_WALK; canCross = true;
          }
        }

        var st = gantryStates[i];
        st.phase = phaseName;
        st.pedestrian = pedName;
        st.canCross = canCross;
        st.remaining = rem;
        st.cycleTime = ct;

        if (i === 0) {
          signalSnapshot.phase = phaseName;
          signalSnapshot.pedestrian = pedName;
          signalSnapshot.canCross = canCross;
          signalSnapshot.remaining = rem;
          signalSnapshot.cycleTime = ct;
        }

        var flashBit = pedName === PED_FLASH ? (flashOn ? 1 : 0) : (pedName === PED_WALK ? 1 : 0);
        if (phaseIdx !== lastGantryPhaseIdx[i] || flashBit !== lastGantryFlashOn[i]) {
          lastGantryPhaseIdx[i] = phaseIdx;
          lastGantryFlashOn[i] = flashBit;

          if (lensInst.instanceColor) {
            for (var k = 0; k < lensMeta.length; k++) {
              var m = lensMeta[k];
              if (m.gantryIdx !== i) continue;
              var lit = false;
              var hex = 0x181818;
              var gr = 0, gg = 0, gb = 0;

              if (m.kind === 'veh') {
                if (m.slot === 'r') { lit = phaseIdx === 2; hex = lit ? HEX_RED_ON : HEX_RED_OFF; gr = 1.0; gg = 0.16; gb = 0.12; }
                else if (m.slot === 'y') { lit = phaseIdx === 1; hex = lit ? HEX_YEL_ON : HEX_YEL_OFF; gr = 1.0; gg = 0.72; gb = 0.10; }
                else { lit = phaseIdx === 0; hex = lit ? HEX_GRN_ON : HEX_GRN_OFF; gr = 0.12; gg = 1.0; gb = 0.45; }
              } else {
                if (m.slot === 'stop') { lit = pedName === PED_STOP; hex = lit ? HEX_PSTOP_ON : HEX_PSTOP_OFF; gr = 1.0; gg = 0.22; gb = 0.16; }
                else { lit = flashBit === 1; hex = lit ? HEX_PWALK_ON : HEX_PWALK_OFF; gr = 0.18; gg = 1.0; gb = 0.60; }
              }

              tmpColor.setHex(hex);
              lensInst.setColorAt(k, tmpColor);
              lensDirty = true;

              var c3 = k * 3;
              glowColArr[c3]     = gr;
              glowColArr[c3 + 1] = gg;
              glowColArr[c3 + 2] = gb;
              glowSizeArr[k]     = lit ? (m.kind === 'ped' ? 1.1 : 1.75) : 0.0;
              glowDirty = true;
            }
          }
        }
      }

      if (lensDirty && lensInst.instanceColor) lensInst.instanceColor.needsUpdate = true;
      if (glowDirty) {
        glowColAttr.needsUpdate = true;
        glowSizeAttr.needsUpdate = true;
      }
    }

    // ---------- 4. OVERHEAD METRO CATENARY PANTOGRAPH SPARK GLINT (Zero GC) ----------
    var pantoOffX = (opts.pantographOffset && opts.pantographOffset.x !== undefined) ? opts.pantographOffset.x : 0.0;
    var pantoOffY = (opts.pantographOffset && opts.pantographOffset.y !== undefined) ? opts.pantographOffset.y : 5.12;
    var pantoOffZ = (opts.pantographOffset && opts.pantographOffset.z !== undefined) ? opts.pantographOffset.z : 35.6;

    var sparkGroup = new T.Group();
    sparkGroup.name = 'catenaryArcSpark';
    sparkGroup.visible = false;
    root.add(sparkGroup);

    var arcCoreTex = makeTex(128, 128, function(ctx, w, h) {
      var cx = w * 0.5, cy = h * 0.5;
      var gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.5);
      gr.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      gr.addColorStop(0.14, 'rgba(180, 232, 255, 0.92)');
      gr.addColorStop(0.42, 'rgba(72, 165, 255, 0.35)');
      gr.addColorStop(1.0, 'rgba(20, 80, 255, 0.0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);
      // Anamorphic cross-star rays
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(235, 248, 255, 0.9)';
      ctx.fillRect(-w * 0.48, -2.2, w * 0.96, 4.4);
      ctx.fillRect(-2.0, -h * 0.34, 4.0, h * 0.68);
      ctx.restore();
    }, false);

    var arcHaloTex = makeTex(128, 128, function(ctx, w, h) {
      var cx = w * 0.5, cy = h * 0.5;
      var gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.5);
      gr.addColorStop(0.0, 'rgba(180, 226, 255, 0.85)');
      gr.addColorStop(0.35, 'rgba(92, 178, 255, 0.36)');
      gr.addColorStop(1.0, 'rgba(40, 120, 255, 0.0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);
    }, false);

    var arcCoreMat = new T.SpriteMaterial({
      map: arcCoreTex,
      color: 0xe6f6ff,
      transparent: true,
      opacity: 0.0,
      blending: T.AdditiveBlending,
      depthWrite: false
    });
    var arcCore = new T.Sprite(arcCoreMat);
    sparkGroup.add(arcCore);

    var arcHaloMat = new T.SpriteMaterial({
      map: arcHaloTex,
      color: 0x8cc8ff,
      transparent: true,
      opacity: 0.0,
      blending: T.AdditiveBlending,
      depthWrite: false
    });
    var arcHalo = new T.Sprite(arcHaloMat);
    sparkGroup.add(arcHalo);

    // Pooled electric arc flying filaments (14 streaks = 1 LineSegments draw call)
    var SPARK_COUNT = 14;
    var spX = new Float32Array(SPARK_COUNT);
    var spY = new Float32Array(SPARK_COUNT);
    var spZ = new Float32Array(SPARK_COUNT);
    var spVX = new Float32Array(SPARK_COUNT);
    var spVY = new Float32Array(SPARK_COUNT);
    var spVZ = new Float32Array(SPARK_COUNT);
    var spLife = new Float32Array(SPARK_COUNT);
    var spAge = new Float32Array(SPARK_COUNT);
    var spPos = new Float32Array(SPARK_COUNT * 6);
    var spCol = new Float32Array(SPARK_COUNT * 6);

    var spGeo = new T.BufferGeometry();
    var spPosAttr = new T.BufferAttribute(spPos, 3);
    spPosAttr.setUsage(T.DynamicDrawUsage);
    var spColAttr = new T.BufferAttribute(spCol, 3);
    spColAttr.setUsage(T.DynamicDrawUsage);
    spGeo.setAttribute('position', spPosAttr);
    spGeo.setAttribute('color', spColAttr);

    var spMat = new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: T.AdditiveBlending,
      depthWrite: false
    });
    var spLines = new T.LineSegments(spGeo, spMat);
    spLines.frustumCulled = false;
    sparkGroup.add(spLines);

    var arcTimer = 0.0;
    var arcDur = 0.0;
    var nextArcWait = 0.7;

    function triggerArcBurst(vel) {
      arcDur = 0.07 + rng() * 0.08;
      arcTimer = arcDur;
      arcCoreMat.rotation = rng() * Math.PI;
      var trailDir = vel >= 0 ? 1.0 : -1.0; // sparks sweep behind moving pantograph (+Z when moving toward -Z)
      for (var i = 0; i < SPARK_COUNT; i++) {
        spX[i] = (rng() - 0.5) * 0.35;
        spY[i] = (rng() - 0.5) * 0.06;
        spZ[i] = (rng() - 0.5) * 0.14;
        spVX[i] = (rng() - 0.5) * 4.8;
        spVY[i] = -0.6 + rng() * 2.4;
        spVZ[i] = trailDir * (4.0 + rng() * 9.0);
        spLife[i] = 0.16 + rng() * 0.22;
        spAge[i] = 0.0;
      }
    }

    // ---------- 5. STREETLAMP VOLUMETRIC HALOS & GPU-ANIMATED GOLDEN DUST MOTES (2 Draw Calls!) ----------
    var lamps = (opts.lampPositions && opts.lampPositions.length) ? opts.lampPositions : DEFAULT_LAMPS;
    var lampCount = lamps.length;
    var lampPosArr = new Float32Array(lampCount * 3);
    for (var lpi = 0; lpi < lampCount; lpi++) {
      lampPosArr[lpi * 3]     = lamps[lpi][0];
      lampPosArr[lpi * 3 + 1] = lamps[lpi][1] - 0.08;
      lampPosArr[lpi * 3 + 2] = lamps[lpi][2];
    }

    var lampHaloGeo = new T.BufferGeometry();
    lampHaloGeo.setAttribute('position', new T.BufferAttribute(lampPosArr, 3));
    var lampHaloMat = new T.ShaderMaterial({
      uniforms: {
        uScale: { value: 380.0 * pixelRatio },
        uOpacity: { value: 0.0 },
        uColor: { value: new T.Color(0xffcc70) }
      },
      vertexShader: [
        'uniform float uScale;',
        'varying float vFade;',
        'void main() {',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  float dist = max(1.5, -mv.z);',
        '  vFade = smoothstep(260.0, 55.0, dist);',
        '  gl_PointSize = min(140.0, 4.6 * uScale / dist);',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uOpacity;',
        'uniform vec3 uColor;',
        'varying float vFade;',
        'void main() {',
        '  vec2 d = gl_PointCoord - vec2(0.5);',
        '  float r2 = dot(d, d);',
        '  if (r2 > 0.25) discard;',
        '  float a = exp(-r2 * 14.0) * 0.55 + exp(-r2 * 4.5) * 0.16;',
        '  float outA = a * uOpacity * vFade;',
        '  if (outA < 0.005) discard;',
        '  gl_FragColor = vec4(uColor * outA, outA);',
        '}'
      ].join('\n'),
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false
    });
    var lampHalos = new T.Points(lampHaloGeo, lampHaloMat);
    lampHalos.name = 'streetlampHalos';
    lampHalos.frustumCulled = false;
    lampHalos.visible = false;
    root.add(lampHalos);

    // Floating warm dust motes animated 100% on GPU vertex shader (zero CPU loop per frame!)
    var MOTES_PER_LAMP = Math.max(3, Math.floor((opts.moteCount || (lampCount * 7)) / Math.max(1, lampCount)));
    var moteTotal = lampCount * MOTES_PER_LAMP;
    var motePos = new Float32Array(moteTotal * 3);
    var moteSeed = new Float32Array(moteTotal);
    var moteSpread = new Float32Array(moteTotal * 3);
    var mi = 0;
    for (var ml = 0; ml < lampCount; ml++) {
      var lx = lamps[ml][0];
      var ly = lamps[ml][1];
      var lz = lamps[ml][2];
      for (var mp = 0; mp < MOTES_PER_LAMP; mp++) {
        var ang = rng() * Math.PI * 2;
        var rad = 0.25 + rng() * 1.95;
        motePos[mi * 3]     = lx + Math.cos(ang) * rad;
        motePos[mi * 3 + 1] = ly - 0.55 - rng() * 4.2;
        motePos[mi * 3 + 2] = lz + Math.sin(ang) * rad;
        moteSeed[mi] = rng() * 100.0;
        moteSpread[mi * 3]     = 0.35 + rng() * 0.55;
        moteSpread[mi * 3 + 1] = 0.30 + rng() * 0.65;
        moteSpread[mi * 3 + 2] = 0.35 + rng() * 0.55;
        mi++;
      }
    }

    var moteGeo = new T.BufferGeometry();
    moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3));
    moteGeo.setAttribute('aSeed', new T.BufferAttribute(moteSeed, 1));
    moteGeo.setAttribute('aSpread', new T.BufferAttribute(moteSpread, 3));

    var moteMat = new T.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uScale: { value: 185.0 * pixelRatio },
        uOpacity: { value: 0.0 },
        uColor: { value: new T.Color(0xffdfa0) }
      },
      vertexShader: [
        'attribute float aSeed;',
        'attribute vec3 aSpread;',
        'uniform float uTime;',
        'uniform float uScale;',
        'varying float vTwinkle;',
        'varying float vFade;',
        'void main() {',
        '  vec3 p = position;',
        '  p.x += sin(uTime * 0.48 + aSeed * 1.7) * aSpread.x;',
        '  p.y += sin(uTime * 0.62 + aSeed * 2.3) * aSpread.y + cos(uTime * 0.25 + aSeed) * 0.25;',
        '  p.z += cos(uTime * 0.42 + aSeed * 1.3) * aSpread.z;',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  float dist = max(1.0, -mv.z);',
        '  vFade = smoothstep(88.0, 20.0, dist);',
        '  vTwinkle = 0.45 + 0.55 * sin(uTime * 2.1 + aSeed * 5.7);',
        '  gl_PointSize = clamp(0.45 * uScale / dist, 1.4, 9.0);',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uOpacity;',
        'uniform vec3 uColor;',
        'varying float vTwinkle;',
        'varying float vFade;',
        'void main() {',
        '  vec2 d = gl_PointCoord - vec2(0.5);',
        '  float r2 = dot(d, d);',
        '  if (r2 > 0.25) discard;',
        '  float a = smoothstep(0.25, 0.02, r2) * vTwinkle * vFade * uOpacity;',
        '  if (a < 0.01) discard;',
        '  gl_FragColor = vec4(uColor, a);',
        '}'
      ].join('\n'),
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false
    });
    var dustMotes = new T.Points(moteGeo, moteMat);
    dustMotes.name = 'streetlampDustMotes';
    dustMotes.frustumCulled = false;
    dustMotes.visible = false;
    root.add(dustMotes);

    // ---------- 6. GENTLY ROTATING ROOFTOP HVAC EXHAUST TURBINES (2 Draw Calls, Direct Matrix Write!) ----------
    var hvacs = (opts.hvacPositions && opts.hvacPositions.length) ? opts.hvacPositions : DEFAULT_HVACS;
    var hvacCount = hvacs.length;
    var hvacAngles = new Float32Array(hvacCount);
    var hvacSpeeds = new Float32Array(hvacCount);

    var hvacBaseMat = new T.MeshStandardMaterial({ color: 0x5c646e, metalness: 0.55, roughness: 0.48 });
    var hvacBaseInst = new T.InstancedMesh(new T.CylinderGeometry(0.46, 0.58, 0.55, 8), hvacBaseMat, hvacCount);
    hvacBaseInst.frustumCulled = false;

    // Striped brushed-aluminum vane texture so rotation reads clearly from viaduct & street
    var vaneTex = makeTex(128, 64, function(ctx, w, h) {
      ctx.fillStyle = '#c8d0d8';
      ctx.fillRect(0, 0, w, h);
      for (var x = 0; x < w; x += 16) {
        ctx.fillStyle = '#505862';
        ctx.fillRect(x, 6, 6, h - 12);
        ctx.fillStyle = '#eef4fa';
        ctx.fillRect(x + 6, 4, 3, h - 8);
      }
      ctx.fillStyle = '#7e8690';
      ctx.fillRect(0, 0, w, 6);
      ctx.fillRect(0, h - 6, w, 6);
    }, true);
    var hvacDrumMat = new T.MeshStandardMaterial({ map: vaneTex, metalness: 0.78, roughness: 0.28 });
    var hvacDrumGeo = new T.CylinderGeometry(0.44, 0.52, 0.58, 12);
    var hvacDrumInst = new T.InstancedMesh(hvacDrumGeo, hvacDrumMat, hvacCount);
    hvacDrumInst.frustumCulled = false;

    for (var hvi = 0; hvi < hvacCount; hvi++) {
      var hv = hvacs[hvi];
      hvacAngles[hvi] = rng() * Math.PI * 2;
      hvacSpeeds[hvi] = 1.6 + rng() * 1.4;

      dummyObj.position.set(hv[0], hv[1] + 0.275, hv[2]);
      dummyObj.rotation.set(0, 0, 0);
      dummyObj.scale.set(1, 1, 1);
      dummyObj.updateMatrix();
      hvacBaseInst.setMatrixAt(hvi, dummyObj.matrix);

      dummyObj.position.set(hv[0], hv[1] + 0.80, hv[2]);
      dummyObj.rotation.set(0, hvacAngles[hvi], 0);
      dummyObj.updateMatrix();
      hvacDrumInst.setMatrixAt(hvi, dummyObj.matrix);
    }
    hvacBaseInst.instanceMatrix.needsUpdate = true;
    hvacDrumInst.instanceMatrix.needsUpdate = true;
    root.add(hvacBaseInst);
    root.add(hvacDrumInst);

    // Initialize signals once before first frame
    updateSignalLogic();

    // Scratch vars for zero-GC update()
    var _camX = 0, _camY = 2.0, _camZ = 20.0;

    function update(dt, state) {
      var cdt = (dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0.016);
      simTime += cdt;

      var s = state || null;
      var under = s ? !!s.under : false;
      var raining = s ? (s.weather === 'rain' || !!s.raining) : false;
      var zone = s ? (s.zone || '') : '';
      var isInterior = (
        zone === 'restaurant' || zone === 'grocery' ||
        zone === 'office' || zone === 'apartment' || zone === 'concourse'
      );

      // Resolve camera position without allocating
      if (s && s.camPos) {
        _camX = s.camPos.x || 0;
        _camY = s.camPos.y || 0;
        _camZ = s.camPos.z || 0;
      } else if (s && (s.camX !== undefined || s.camZ !== undefined)) {
        _camX = s.camX || 0;
        _camY = s.camY !== undefined ? s.camY : 2.0;
        _camZ = s.camZ || 0;
      } else if (refCam && refCam.position) {
        _camX = refCam.position.x;
        _camY = refCam.position.y;
        _camZ = refCam.position.z;
      } else if (G.PM_3D && G.PM_3D.cam && G.PM_3D.cam.position) {
        _camX = G.PM_3D.cam.position.x;
        _camY = G.PM_3D.cam.position.y;
        _camZ = G.PM_3D.cam.position.z;
      }

      // Resolve night amount [0..1]
      var nightAmt = 0.0;
      if (s && s.nightAmt !== undefined) {
        nightAmt = s.nightAmt;
      } else if (s && (s.nowSec !== undefined || s.t !== undefined)) {
        var sec = s.nowSec !== undefined ? s.nowSec : s.t;
        var hr = ((sec / 3600) % 24 + 24) % 24;
        if (hr < 5.5 || hr > 19.5) nightAmt = 1.0;
        else if (hr < 7.0) nightAmt = (7.0 - hr) / 1.5;
        else if (hr > 18.0) nightAmt = (hr - 18.0) / 1.5;
      }
      if (nightAmt < 0) nightAmt = 0;
      else if (nightAmt > 1) nightAmt = 1;

      // 1. Advance Pune Traffic Signals (always ticks even if culled far away so NPC state stays synced!)
      signalClock += cdt;
      if (signalClock > 34000.0) signalClock %= SIG_CYCLE_DUR;
      updateSignalLogic();

      var nearPCMC = !under && Math.abs(_camZ) < 380.0;
      gantryGroup.visible = nearPCMC;
      hvacBaseInst.visible = nearPCMC;
      hvacDrumInst.visible = nearPCMC;

      if (nearPCMC) {
        glowMat.uniforms.uIntensity.value = 0.34 + nightAmt * 0.72 + (raining ? 0.22 : 0.0);

        // Gently spin rooftop HVAC exhaust turbine drums via direct matrix writes (zero GC!)
        var windBoost = 1.0 + (raining ? 0.75 : 0.0) + windSway(simTime, 1.3) * 0.25;
        var dArr = hvacDrumInst.instanceMatrix.array;
        for (var hi = 0; hi < hvacCount; hi++) {
          var a = hvacAngles[hi] + hvacSpeeds[hi] * windBoost * cdt;
          hvacAngles[hi] = a;
          var ca = Math.cos(a);
          var sa = Math.sin(a);
          var mo = hi * 16;
          dArr[mo]      =  ca;
          dArr[mo + 2]  = -sa;
          dArr[mo + 8]  =  sa;
          dArr[mo + 10] =  ca;
        }
        hvacDrumInst.instanceMatrix.needsUpdate = true;
      }

      // 2. Streetlamp Halos & GPU Dust Motes at Dusk/Night
      var haloOp = nearPCMC ? (nightAmt * 0.62 + (raining ? 0.14 * nightAmt : 0.0)) : 0.0;
      var showHalos = haloOp > 0.025;
      lampHalos.visible = showHalos;
      if (showHalos) {
        lampHaloMat.uniforms.uOpacity.value = haloOp;
      }

      var moteOp = (nearPCMC && !raining) ? (Math.max(0, nightAmt - 0.12) * 0.85) : 0.0;
      var showMotes = moteOp > 0.02;
      dustMotes.visible = showMotes;
      if (showMotes) {
        moteMat.uniforms.uTime.value = simTime;
        moteMat.uniforms.uOpacity.value = moteOp;
      }

      // 3. Monsoon Rain Streaks & Wet-Asphalt Puddle Ripples
      var showRain = raining && !under && !isInterior;
      rainLines.visible = showRain;
      if (showRain) {
        var gust = windSway(simTime, 0.72);
        var windVX = -4.2 - gust * 1.4;
        var windVZ = -1.6 - gust * 0.55;
        rainMat.opacity = 0.56 - nightAmt * 0.14;

        for (var i = 0; i < RAIN_COUNT; i++) {
          var spd = rainSpeed[i];
          var ny = rainY[i] - spd * cdt;
          var nx = rainX[i] + windVX * cdt;
          var nz = rainZ[i] + windVZ * cdt;

          // Wrap seamlessly around camera box
          if (ny < -RAIN_HALF_Y) ny += RAIN_SPAN_Y;
          if (nx < -RAIN_HALF_X) nx += RAIN_SPAN_X;
          else if (nx > RAIN_HALF_X) nx -= RAIN_SPAN_X;
          if (nz < -RAIN_HALF_Z) nz += RAIN_SPAN_Z;
          else if (nz > RAIN_HALF_Z) nz -= RAIN_SPAN_Z;

          rainX[i] = nx;
          rainY[i] = ny;
          rainZ[i] = nz;

          var wx = _camX + nx;
          var wy = _camY + ny;
          var wz = _camZ + nz;
          var dtLen = rainLen[i] / spd;

          var po = i * 6;
          rainPos[po]     = wx - windVX * dtLen;
          rainPos[po + 1] = wy + rainLen[i];
          rainPos[po + 2] = wz - windVZ * dtLen;
          rainPos[po + 3] = wx;
          rainPos[po + 4] = wy;
          rainPos[po + 5] = wz;
        }
        rainPosAttr.needsUpdate = true;
      }

      var showRipples = showRain && _camY < 24.0;
      rippleMesh.visible = showRipples;
      if (showRipples) {
        ripMat.uniforms.uOpacity.value = 0.58 + nightAmt * 0.20;
        for (var qi = 0; qi < RIPPLE_COUNT; qi++) {
          var age = ripAge[qi] + cdt;
          var life = ripLife[qi];
          if (age >= life || Math.abs(ripZ[qi] - _camZ) > 36.0) {
            resetRipple(qi, _camX, _camZ, false);
            age = ripAge[qi];
            life = ripLife[qi];
          } else {
            ripAge[qi] = age;
          }

          var tNorm = age / life;
          var rad = 0.06 + ripMaxR[qi] * (tNorm * (2.0 - tNorm)); // ease-out ring expansion
          var invT = 1.0 - tNorm;
          var aVal = (tNorm < 0.08) ? (tNorm / 0.08) : (invT * invT);

          var rcx = ripX[qi];
          var rcz = ripZ[qi];
          var vo = qi * 12;
          ripVerts[vo]      = rcx - rad; ripVerts[vo + 2]  = rcz - rad;
          ripVerts[vo + 3]  = rcx + rad; ripVerts[vo + 5]  = rcz - rad;
          ripVerts[vo + 6]  = rcx + rad; ripVerts[vo + 8]  = rcz + rad;
          ripVerts[vo + 9]  = rcx - rad; ripVerts[vo + 11] = rcz + rad;

          var ao = qi * 4;
          ripAlpha[ao] = aVal;
          ripAlpha[ao + 1] = aVal;
          ripAlpha[ao + 2] = aVal;
          ripAlpha[ao + 3] = aVal;
        }
        ripPosAttr.needsUpdate = true;
        ripAlphaAttr.needsUpdate = true;
      }

      // 4. Overhead Metro Catenary Pantograph Electric-Arc Spark Glint
      var trainX = 0.0;
      if (s) {
        if (s.trainX !== undefined) trainX = s.trainX;
        else if (s.x !== undefined) trainX = s.x;
        else if (s.vx !== undefined) trainX = s.vx;
      }
      var vel = s ? (s.v !== undefined ? s.v : (s.speed !== undefined ? s.speed : 0)) : 0;
      var absVel = vel < 0 ? -vel : vel;

      // Pin spark origin right onto Coach 1 pantograph contact wire (0, 5.12, -trainX + 35.6)
      sparkGroup.position.set(pantoOffX, pantoOffY, -trainX + pantoOffZ);

      var canSpark = !under && absVel >= 6.5 && (raining || nightAmt > 0.35);
      if (canSpark) {
        nextArcWait -= cdt;
        if (nextArcWait <= 0.0 && arcTimer <= 0.0) {
          triggerArcBurst(vel);
          var speedFactor = Math.min(2.2, absVel / 14.0);
          var baseWait = raining ? (0.45 + rng() * 1.15) : (1.1 + rng() * 2.2);
          nextArcWait = baseWait / speedFactor;
        }
      }

      var anySparkAlive = false;
      if (arcTimer > 0.0) {
        arcTimer -= cdt;
        var pFrac = arcTimer > 0 ? (arcTimer / arcDur) : 0.0;
        var flicker = (Math.sin(simTime * 195.0) > -0.35) ? (0.65 + rng() * 0.55) : 0.2;
        var intensity = pFrac * flicker;
        arcCore.scale.set(1.15 + intensity * 1.1, 1.15 + intensity * 0.9, 1.0);
        arcCoreMat.opacity = Math.min(1.0, intensity * 1.25);
        arcHalo.scale.set(3.4 + intensity * 2.0, 3.4 + intensity * 2.0, 1.0);
        arcHaloMat.opacity = Math.min(0.85, intensity * 0.65);
        anySparkAlive = true;
      } else {
        arcCoreMat.opacity = 0.0;
        arcHaloMat.opacity = 0.0;
      }

      var spDirty = false;
      for (var si2 = 0; si2 < SPARK_COUNT; si2++) {
        var sAge = spAge[si2];
        var sLife = spLife[si2];
        var spo = si2 * 6;
        if (sLife > 0.0 && sAge < sLife) {
          sAge += cdt;
          spAge[si2] = sAge;
          var stFrac = 1.0 - (sAge / sLife);
          if (stFrac < 0) stFrac = 0;

          spVY[si2] -= 9.8 * cdt;
          var px = spX[si2] + spVX[si2] * cdt;
          var py = spY[si2] + spVY[si2] * cdt;
          var pz = spZ[si2] + spVZ[si2] * cdt;
          spX[si2] = px; spY[si2] = py; spZ[si2] = pz;

          var trail = 0.025;
          spPos[spo]     = px - spVX[si2] * trail;
          spPos[spo + 1] = py - spVY[si2] * trail;
          spPos[spo + 2] = pz - spVZ[si2] * trail;
          spPos[spo + 3] = px;
          spPos[spo + 4] = py;
          spPos[spo + 5] = pz;

          // Hot blue-white arc cooling to amber ember
          spCol[spo]     = stFrac * 0.55;
          spCol[spo + 1] = stFrac * 0.80;
          spCol[spo + 2] = stFrac * 1.00;
          spCol[spo + 3] = Math.min(1.0, stFrac * 1.25);
          spCol[spo + 4] = stFrac * (0.78 + 0.22 * stFrac);
          spCol[spo + 5] = stFrac * stFrac * 1.0;

          anySparkAlive = true;
          spDirty = true;
        } else if (spCol[spo + 3] > 0.0) {
          spCol[spo] = 0; spCol[spo + 1] = 0; spCol[spo + 2] = 0;
          spCol[spo + 3] = 0; spCol[spo + 4] = 0; spCol[spo + 5] = 0;
          spDirty = true;
        }
      }
      if (spDirty) {
        spPosAttr.needsUpdate = true;
        spColAttr.needsUpdate = true;
      }
      sparkGroup.visible = anySparkAlive;
    }

    return {
      root: root,
      update: update,
      getSignalState: getSignalState,
      windSway: windSway
    };
  }

  G.PM_WORLD_ANIM = {
    createWorldAnimator: createWorldAnimator,
    windSway: windSway
  };
})(typeof window !== 'undefined' ? window : this);
