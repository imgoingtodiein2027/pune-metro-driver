// ---------- High-Graphic Unified 3-Coach Pune Metro Titagarh Rake (Exterior + Interior + Cab) ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;

  function buildTrain() {
    var root = new T.Group();
    E.scene.add(root);

    var env = E.getEnvMap();
    var bodyMat = new T.MeshStandardMaterial({ color: 0xe9ebef, metalness: 0.42, roughness: 0.24, envMap: env, envMapIntensity: 1.15 });
    var accentMat = new T.MeshStandardMaterial({ color: 0x8a3fae, metalness: 0.34, roughness: 0.22, envMap: env, envMapIntensity: 1.1 });
    var bandMat = new T.MeshStandardMaterial({ color: 0xf4249a, metalness: 0.28, roughness: 0.24, envMap: env, envMapIntensity: 1.05 });
    var seatMat = new T.MeshStandardMaterial({ color: 0x7b4ab8, metalness: 0.14, roughness: 0.22, envMap: env, envMapIntensity: 1.0 });
    var stainlessMat = E.M(0xd2d7dd, { pbr: true, metal: 0.88, rough: 0.18, env: 1.3 });
    var darkSteel = E.M(0x1f2228);
    var cabMaskMat = new T.MeshStandardMaterial({ color: 0x0d0f14, metalness: 0.35, roughness: 0.14, envMap: env, envMapIntensity: 1.5, side: T.DoubleSide });
    var innerWallMat = E.M(0xe6e7ec);
    var rubberMat = E.M(0x16181d);
    var yellowMat = E.M(0xf2c200);
    var ledStripMat = E.M(0xfffaf0, { basic: true });
    var headLampMat = E.M(0xffffff, { basic: true });
    var tailLampMat = E.M(0xff2828, { basic: true });
    var doorBeaconMat = new T.MeshBasicMaterial({ color: 0xffb020 });
    var podMat = new T.MeshBasicMaterial({ color: 0xffcf70, transparent: true, opacity: 0.0 });

    // Single-sided transparent laminated window glass with sky reflections
    var glassMat = new T.MeshStandardMaterial({
      color: 0x162b36, metalness: 0.38, roughness: 0.06, envMap: env, envMapIntensity: 1.5,
      transparent: true, opacity: 0.26, depthWrite: false, side: T.DoubleSide
    });

    // Procedural Terrazzo Vinyl Floor Texture with Twin Line-Color Aisle Stripes
    var floorState = { edge: '#8a3fae' };
    var floorTexObj = E.makeCanvasTex(512, 512, function(g) {
      g.fillStyle = '#adb2b8';
      g.fillRect(0, 0, 512, 512);
      for (var i = 0; i < 1400; i++) {
        var sx = (i * 197) % 512, sy = (i * 313) % 512;
        g.fillStyle = (i % 3 === 0) ? 'rgba(255,255,255,0.22)' : 'rgba(60,65,75,0.16)';
        g.fillRect(sx, sy, 2, 2);
      }
      g.fillStyle = floorState.edge;
      g.fillRect(156, 0, 16, 512);
      g.fillRect(340, 0, 16, 512);
    }, 1, 6);
    var floorMat = new T.MeshLambertMaterial({ map: floorTexObj.tex });

    // Procedural Slotted Ceiling AC Vent Grille Texture
    var acGrilleTex = E.makeCanvasTex(256, 256, function(g) {
      g.fillStyle = '#cfd4da';
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#2b3038';
      for (var y = 6; y < 256; y += 12) {
        g.fillRect(18, y, 96, 5);
        g.fillRect(142, y, 96, 5);
      }
    }, 1, 14);
    var acGrilleMat = new T.MeshLambertMaterial({ map: acGrilleTex.tex });

    // Soft grounded contact shadow underneath train
    var shadowTex = E.makeCanvasTex(64, 256, function(g) {
      var gr = g.createLinearGradient(0, 0, 64, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(0.20, 'rgba(0,0,0,0.48)');
      gr.addColorStop(0.80, 'rgba(0,0,0,0.48)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 256);
    });
    var contactShadow = new T.Mesh(
      new T.PlaneGeometry(3.2, 72.0),
      new T.MeshBasicMaterial({ map: shadowTex.tex, transparent: true, depthWrite: false })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.015, 35.0);
    root.add(contactShadow);

    // Dynamic Textures:
    // 1. Dynamic Route Map Strip (mounted angled above coach windows!)
    var routeState = {
      lineLabel: 'Pune Metro', edge: '#8a3fae', stations: [], stationIdx: 0, phase: 'running', clock: '12:00'
    };
    var routeObj = E.makeCanvasTex(1024, 192, function(g) {
      var W = 1024, H = 192;
      g.fillStyle = '#f4f6fa';
      g.fillRect(0, 0, W, H);
      g.fillStyle = routeState.edge;
      g.fillRect(0, 0, W, 14);

      E.drawPuneMetroLogo(g, 74, 88, 36, true, '#1c202c');

      var sts = routeState.stations;
      if (sts && sts.length > 1) {
        var x0 = 170, x1 = W - 46, yLine = 82;
        g.strokeStyle = routeState.edge;
        g.lineWidth = 7;
        g.beginPath(); g.moveTo(x0, yLine); g.lineTo(x1, yLine); g.stroke();

        for (var i = 0; i < sts.length; i++) {
          var sx = x0 + (i / (sts.length - 1)) * (x1 - x0);
          var done = i < routeState.stationIdx;
          var cur = i === routeState.stationIdx;
          g.fillStyle = cur ? '#ffffff' : done ? routeState.edge : '#d5dae4';
          g.strokeStyle = routeState.edge;
          g.lineWidth = 4;
          g.beginPath();
          g.arc(sx, yLine, cur ? 12 : 7, 0, Math.PI * 2);
          g.fill(); g.stroke();
          if (cur) {
            g.fillStyle = '#18b8a8';
            g.beginPath(); g.arc(sx, yLine, 5, 0, Math.PI * 2); g.fill();
          }

          // Station labels alternating top/bottom cleanly
          if (i % 2 === 0 || cur || i === sts.length - 1) {
            g.fillStyle = cur ? '#0f121a' : '#4a5264';
            g.font = (cur ? '800 15px' : '600 13px') + ' system-ui, sans-serif';
            g.textAlign = 'center';
            g.fillText(sts[i].name.slice(0, 14), sx, (i % 2 === 0) ? yLine - 26 : yLine + 34, 92);
          }
        }
      }
      g.fillStyle = '#181c26';
      g.font = '700 18px system-ui, sans-serif';
      g.textAlign = 'right';
      g.fillText(routeState.clock, W - 20, 38);
    });
    var routeMat = new T.MeshBasicMaterial({ map: routeObj.tex });

    // 2. Dark Branding + Next Station Cove Screen (mounted angled above doors!)
    var idispState = { lineLabel: 'PURPLE LINE 1', edge: '#8a3fae', station: 'PCMC', status: 'NEXT STATION', sub: 'DOORS OPEN RIGHT', clock: '12:00' };
    var idispObj = E.makeCanvasTex(512, 160, function(g) {
      var W = 512, H = 160;
      g.fillStyle = '#131122';
      g.fillRect(0, 0, W, H);
      g.fillStyle = idispState.edge;
      g.fillRect(0, 0, W, 10);
      E.drawPuneMetroLogo(g, 64, 70, 30, true, '#ffffff');

      g.textAlign = 'left';
      g.fillStyle = idispState.status === 'NOW ARRIVING AT' ? '#3ddc84' : '#ffb020';
      g.font = '700 16px system-ui, sans-serif';
      g.fillText(idispState.status + ' · ' + idispState.clock, 126, 44);

      g.fillStyle = '#ffffff';
      g.font = '800 30px system-ui, sans-serif';
      g.fillText(idispState.station, 126, 86, W - 144);

      g.fillStyle = '#a5aec2';
      g.font = '600 15px monospace';
      g.fillText(idispState.sub, 126, 126, W - 144);
    });
    var idispMat = new T.MeshBasicMaterial({ map: idispObj.tex });

    // 3. Seat Backrest Logo Emblem Texture (printed on contoured purple/line seats!)
    var seatLogoState = { color: '#7b4ab8' };
    var seatLogoObj = E.makeCanvasTex(256, 256, function(g) {
      g.fillStyle = seatLogoState.color;
      g.fillRect(0, 0, 256, 256);
      E.drawPuneMetroLogo(g, 128, 104, 42, true, '#ffffff');
    });
    var seatLogoMat = new T.MeshStandardMaterial({ map: seatLogoObj.tex, roughness: 0.24, metalness: 0.1, envMap: E.getEnvMap(), envMapIntensity: 0.8 });

    // 4. Exterior Sweeping Curved Ribbon + Pune Metro Roundel Panel (on lead/tail body skirt)
    var liveryState = { body: '#e9ebef', band: '#f4249a', edge: '#8a3fae' };
    var flashObj = E.makeCanvasTex(1024, 256, function(g) {
      g.fillStyle = liveryState.body;
      g.fillRect(0, 0, 1024, 256);
      // Sweeping diagonal upward curve at front end + sleek side stripe
      g.fillStyle = liveryState.band;
      g.beginPath();
      g.moveTo(0, 256);
      g.lineTo(130, 256);
      g.quadraticCurveTo(220, 125, 360, 120);
      g.lineTo(1024, 120);
      g.lineTo(1024, 158);
      g.lineTo(350, 158);
      g.quadraticCurveTo(235, 165, 160, 256);
      g.closePath();
      g.fill();

      // Side Pune Metro logo near cab door
      E.drawPuneMetroLogo(g, 430, 62, 34, true, '#1a1e28');
    });
    var flashMat = new T.MeshStandardMaterial({ map: flashObj.tex, roughness: 0.28, metalness: 0.15, envMap: E.getEnvMap(), envMapIntensity: 0.8 });

    // 5. Front Mask Pune Metro Emblem & Destination LED
    var maskLogoObj = E.makeCanvasTex(256, 256, function(g) {
      g.fillStyle = '#0d0f14';
      g.fillRect(0, 0, 256, 256);
      E.drawPuneMetroLogo(g, 128, 92, 52, true, '#ffffff');
    });
    var maskLogoMat = new T.MeshStandardMaterial({ map: maskLogoObj.tex, roughness: 0.16, metalness: 0.3, envMap: E.getEnvMap(), envMapIntensity: 1.2 });

    var destState = { text: 'PCMC → Swargate', edge: '#8a3fae' };
    var destObj = E.makeCanvasTex(512, 96, function(g) {
      g.fillStyle = '#090a0f';
      g.fillRect(0, 0, 512, 96);
      g.strokeStyle = 'rgba(255, 185, 36, 0.35)';
      g.lineWidth = 3;
      g.strokeRect(4, 4, 504, 88);
      g.fillStyle = '#ffc130';
      g.font = '800 44px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(destState.text, 256, 48, 482);
    });
    var destMat = new T.MeshBasicMaterial({ map: destObj.tex });

    // Batch collectors
    var bBody = [], bAccent = [], bBand = [], bMetal = [], bDark = [],
        bInner = [], bRubber = [], bLed = [], bYellow = [], bHead = [], bTail = [];
    var glassPlanes = []; // Single-sided non-Z-fighting glass!
    var poleTransforms = [], railTransforms = [], strapTransforms = [], wheelBasePos = [];
    var seatPlacements = [];
    var windscreenDoors = [];

    function push(arr, w, h, d, x, y, z, rx, ry, rz) {
      arr.push({ w: w, h: h, d: d, x: x, y: y, z: z, rx: rx || 0, ry: ry || 0, rz: rz || 0 });
    }

    // Unit-length Sculpted Ergonomic Contoured Seat Bench Geometry (scaled per bay so benches fit seamlessly to windscreens!)
    var seatShape = new T.Shape();
    seatShape.moveTo(0.0, 0.0);
    seatShape.lineTo(0.46, 0.0);
    seatShape.quadraticCurveTo(0.50, 0.05, 0.48, 0.12);
    seatShape.lineTo(0.14, 0.14);
    seatShape.quadraticCurveTo(0.08, 0.16, 0.08, 0.24);
    seatShape.lineTo(0.04, 0.68);
    seatShape.quadraticCurveTo(0.0, 0.72, -0.05, 0.68);
    seatShape.lineTo(-0.04, 0.08);
    seatShape.quadraticCurveTo(-0.04, 0.0, 0.0, 0.0);
    var seatGeo = new T.ExtrudeGeometry(seatShape, { depth: 1.0, bevelEnabled: false });
    seatGeo.center();

    // Sculpted Triangular Grab Strap Geometry
    var triShape = new T.Shape();
    triShape.moveTo(0, 0.08); triShape.lineTo(0.07, -0.05); triShape.lineTo(-0.07, -0.05); triShape.closePath();
    var triHole = new T.Path();
    triHole.moveTo(0, 0.045); triHole.lineTo(0.042, -0.03); triHole.lineTo(-0.042, -0.03); triHole.closePath();
    triShape.holes.push(triHole);
    var strapGeo = new T.ExtrudeGeometry(triShape, { depth: 0.018, bevelEnabled: false });
    strapGeo.center();

    // Compact Curved Stainless Windscreen Divider Rail beside Doorways (clean clearance below cove screens)
    function makeWindscreenRail(side) {
      var curve = new T.CatmullRomCurve3([
        new T.Vector3(side * 1.35, 1.00, 0),
        new T.Vector3(side * 0.94, 1.00, 0),
        new T.Vector3(side * 0.92, 1.56, 0),
        new T.Vector3(side * 0.94, 2.38, 0),
        new T.Vector3(side * 1.34, 2.52, 0)
      ]);
      return new T.TubeGeometry(curve, 16, 0.019, 8, false);
    }
    var windGeoPos = makeWindscreenRail(1);
    var windGeoNeg = makeWindscreenRail(-1);

    var doors = [];
    var seats = [];
    var doorZs = [];
    var podGlows = [];

    var coachCenters = [13.0, 35.6, 58.2];
    var doorOffsets = [-7.1, 0, 7.1];

    coachCenters.forEach(function(cz, ci) {
      var zStart = cz - 10.8;
      var zEnd = cz + 10.8;

      // Terrazzo Floor Mesh (UV-mapped 1:1 along coach)
      var flr = new T.Mesh(new T.PlaneGeometry(2.86, 21.6), floorMat);
      flr.rotation.x = -Math.PI / 2;
      flr.position.set(0, 1.00, cz);
      flr.receiveShadow = true;
      root.add(flr);

      // Subfloor, AC Grille Center Ceiling, Cove Ceiling Slopes, Outer Roof, HVACs
      push(bDark, 2.52, 0.56, 21.4, 0, 0.70, cz);
      var acPanel = new T.Mesh(new T.PlaneGeometry(1.16, 21.0), acGrilleMat);
      acPanel.rotation.x = Math.PI / 2;
      acPanel.position.set(0, 3.58, cz);
      root.add(acPanel);

      // Centerline Brushed Stainless Vertical Grab Stanchion Poles between doorway bays
      [-3.55, 3.55].forEach(function(pz) {
        poleTransforms.push({ x: 0, y: 2.29, z: cz + pz });
      });

      // Side white ceiling haunches + flush continuous linear LED light strips
      [-1, 1].forEach(function(sd) {
        push(bInner, 0.85, 0.08, 21.6, sd * 0.98, 3.56, cz);
        push(bLed, 0.14, 0.03, 21.2, sd * 0.62, 3.505, cz);
      });
      push(bBody, 2.88, 0.14, 21.6, 0, 3.72, cz);
      push(bMetal, 2.24, 0.07, 21.4, 0, 3.81, cz);

      [-4.2, 5.4].forEach(function(rz) {
        push(bMetal, 1.85, 0.25, 4.4, 0, 3.95, cz + rz);
        push(bDark, 1.45, 0.03, 3.6, 0, 4.08, cz + rz);
      });

      // Bogies + wheels
      [-7.4, 7.4].forEach(function(bo) {
        push(bDark, 2.05, 0.28, 3.1, 0, 0.58, cz + bo);
        [-0.95, 0.95].forEach(function(wz) {
          [-0.76, 0.76].forEach(function(wx) {
            wheelBasePos.push({ x: wx, y: 0.42, z: cz + bo + wz });
          });
          push(bDark, 1.54, 0.09, 0.09, 0, 0.42, cz + bo + wz);
        });
      });

      var dZs = doorOffsets.map(function(o) { return cz + o; });
      dZs.forEach(function(dz) { doorZs.push(dz); });

      var segs = [
        [zStart, dZs[0] - 0.82],
        [dZs[0] + 0.82, dZs[1] - 0.82],
        [dZs[1] + 0.82, dZs[2] - 0.82],
        [dZs[2] + 0.82, zEnd]
      ];

      [-1, 1].forEach(function(sd) {
        var wx = sd * 1.42;
        // Upper cantrail body + angled cove backing
        push(bBody, 0.11, 0.54, 21.6, wx, 3.38, cz);
        push(bAccent, 0.04, 0.10, 21.6, sd * 1.475, 3.58, cz);
        push(bInner, 0.06, 0.42, 21.5, sd * 1.36, 3.34, cz);

        // Brushed stainless overhead grab rail tucked cleanly under AC grille edge (clear of heads & cove LCDs!)
        railTransforms.push({ x: sd * 0.56, y: 3.04, z: cz });
        for (var sz = zStart + 1.2; sz <= zEnd - 1.2; sz += 1.45) {
          strapTransforms.push({ x: sd * 0.56, y: 2.91, z: sz });
        }
        for (var bz = zStart + 2.2; bz <= zEnd - 2.2; bz += 3.4) {
          push(bMetal, 0.024, 0.52, 0.024, sd * 0.56, 3.30, bz);
        }

        segs.forEach(function(seg, si) {
          var a = seg[0], b = seg[1], len = b - a, mid = (a + b) / 2;

          // Lower exterior + interior wall panels (y = 1.00 .. 1.90)
          push(bBody, 0.10, 0.90, len, wx, 1.45, mid);
          push(bInner, 0.04, 0.88, len, sd * 1.36, 1.45, mid);
          push(bBand, 0.04, 0.18, len, sd * 1.472, 1.58, mid);

          // Window pillars + flush slim dark rubber gasket (no bulky inward jutting shelf!)
          push(bBody, 0.10, 1.20, 0.22, wx, 2.50, a + 0.11);
          push(bBody, 0.10, 1.20, 0.22, wx, 2.50, b - 0.11);
          push(bRubber, 0.095, 0.045, Math.max(0.2, len - 0.44), wx, 1.922, mid);
          push(bRubber, 0.095, 0.045, Math.max(0.2, len - 0.44), wx, 3.078, mid);

          if (len > 4.2) {
            push(bBody, 0.10, 1.20, 0.26, wx, 2.50, mid);
            var halfL = (len - 0.70) / 2;
            glassPlanes.push({ w: halfL, h: 1.11, x: wx, y: 2.50, z: mid - halfL / 2 - 0.13, sd: sd });
            glassPlanes.push({ w: halfL, h: 1.11, x: wx, y: 2.50, z: mid + halfL / 2 + 0.13, sd: sd });
          } else {
            glassPlanes.push({ w: Math.max(0.3, len - 0.44), h: 1.11, x: wx, y: 2.50, z: mid, sd: sd });
          }

          // Sweeping exterior ribbon + Pune Metro logo on lead/tail coach skirt (proud of bBand 1.492!)
          if ((ci === 0 || ci === 2) && si === 1) {
            var fp = new T.Mesh(new T.PlaneGeometry(len - 0.2, 0.88), flashMat);
            fp.position.set(sd * 1.498, 1.45, mid);
            fp.rotation.y = sd * Math.PI / 2;
            root.add(fp);
          }

          // Angled Overhead Dynamic Route Map Screen above wide window segments!
          if (len > 4.0) {
            var rScr = new T.Mesh(new T.PlaneGeometry(2.55, 0.46), routeMat);
            rScr.position.set(sd * 1.25, 3.25, mid);
            rScr.rotation.y = -sd * Math.PI / 2;
            rScr.rotation.x = 0;
            rScr.rotation.order = 'YXZ';
            rScr.rotation.x = 0.45;
            root.add(rScr);
          }

          // Cantilevered Glossy Contoured Bench Seats spanning cleanly bay-to-bay flush against inner wall
          if (len > 2.2) {
            var benchLen = Math.max(1.6, len - 0.46);
            seatPlacements.push({ sd: sd, x: sd * 1.08, y: 1.66, z: mid, len: benchLen });
            push(bMetal, 0.36, 0.05, 0.05, sd * 1.18, 1.32, mid - benchLen * 0.34);
            push(bMetal, 0.36, 0.05, 0.05, sd * 1.18, 1.32, mid + benchLen * 0.34);
            var seatCount = Math.max(2, Math.floor((benchLen - 0.15) / 0.56));
            var startZ = mid - ((seatCount - 1) * 0.56) / 2;
            for (var k = 0; k < seatCount; k++) {
              seats.push({ x: sd * 1.03, z: startZ + k * 0.56 });
            }
          }
        });

        // Double Sliding Doors + Angled Overhead Branding Screen + Curved Windscreen Dividers
        dZs.forEach(function(dz) {
          push(bRubber, 0.13, 0.06, 1.64, wx, 3.09, dz);
          push(bYellow, 0.16, 0.014, 1.56, sd * 1.30, 1.007, dz);

          // Angled Dark Branding & Next Station LCD Screen right above door!
          var dScr = new T.Mesh(new T.PlaneGeometry(1.42, 0.44), idispMat);
          dScr.position.set(sd * 1.25, 3.25, dz);
          dScr.rotation.order = 'YXZ';
          dScr.rotation.y = -sd * Math.PI / 2;
          dScr.rotation.x = 0.45;
          root.add(dScr);

          // Curved stainless windscreen divider rails flanking doorway
          [-0.86, 0.86].forEach(function(offZ) {
            windscreenDoors.push({ z: dz + offZ, sd: sd });
          });

          if (sd > 0) {
            E.box(root, doorBeaconMat, 0.05, 0.05, 0.24, sd * 1.48, 3.18, dz);
          }

          // Sliding Door Leaves: 2 tall clean glass panes per leaf, zero Z-fighting!
          [-1, 1].forEach(function(leafSign) {
            var leaf = new T.Group();
            leaf.position.set(sd * 1.495, 2.02, dz + leafSign * 0.395);
            // Non-overlapping door frame segments
            E.addBatched(leaf, [
              { w: 0.055, h: 0.94, d: 0.77, x: 0, y: -0.53, z: 0 },      // lower solid panel
              { w: 0.055, h: 1.02, d: 0.10, x: 0, y: 0.45, z: -0.335 },  // left stile
              { w: 0.055, h: 1.02, d: 0.10, x: 0, y: 0.45, z: 0.335 },   // right stile
              { w: 0.055, h: 1.02, d: 0.08, x: 0, y: 0.45, z: 0.0 },     // center mullion (2 tall windows!)
              { w: 0.055, h: 0.12, d: 0.77, x: 0, y: 1.02, z: 0 }        // top header
            ], bodyMat);
            // Door stripe
            E.box(leaf, bandMat, 0.06, 0.16, 0.77, sd * 0.004, -0.42, 0);
            // Dual single-sided tall window panes
            [-0.165, 0.165].forEach(function(pz) {
              var dg = new T.Mesh(new T.PlaneGeometry(0.24, 1.02), glassMat);
              dg.rotation.y = Math.PI / 2;
              dg.position.set(0, 0.45, pz);
              leaf.add(dg);
            });
            root.add(leaf);
            doors.push({ g: leaf, z: dz, sign: leafSign, side: sd });
          });
        });
      });

      // Subtle small ceiling PA speaker pods (no hanging box blocking center aisle!)
      [-0.45, 0.45].forEach(function(px) {
        var sp = new T.Mesh(new T.SphereGeometry(0.05, 6, 5), podMat);
        sp.position.set(px, 3.56, cz);
        root.add(sp);
        podGlows.push(sp);
      });

      // Inter-coach flexible accordion gangways
      if (ci < 2) {
        var gz = zEnd + 0.5;
        var gFlr = new T.Mesh(new T.PlaneGeometry(1.85, 1.1), floorMat);
        gFlr.rotation.x = -Math.PI / 2;
        gFlr.position.set(0, 1.00, gz);
        root.add(gFlr);
        push(bRubber, 0.10, 2.40, 1.05, -0.95, 2.24, gz);
        push(bRubber, 0.10, 2.40, 1.05, 0.95, 2.24, gz);
        push(bRubber, 2.00, 0.18, 1.05, 0, 3.50, gz);
      }
    });

    // Build Contoured Extruded Seats (Instanced & Scaled per Bay!) with Backrest Pune Metro Logo Decals
    var dummyS = new T.Object3D();
    var logoEntries = [];
    for (var spI = 0; spI < seatPlacements.length; spI++) {
      var sp0 = seatPlacements[spI];
      if (sp0.len > 3.2) {
        logoEntries.push({ sd: sp0.sd, x: sp0.x, y: sp0.y, z: sp0.z - sp0.len * 0.24 });
        logoEntries.push({ sd: sp0.sd, x: sp0.x, y: sp0.y, z: sp0.z + sp0.len * 0.24 });
      } else {
        logoEntries.push({ sd: sp0.sd, x: sp0.x, y: sp0.y, z: sp0.z });
      }
    }
    var seatInst = new T.InstancedMesh(seatGeo, seatMat, seatPlacements.length);
    var seatLogoInst = new T.InstancedMesh(new T.PlaneGeometry(0.30, 0.30), seatLogoMat, logoEntries.length);
    for (var spI2 = 0; spI2 < seatPlacements.length; spI2++) {
      var sp = seatPlacements[spI2];
      dummyS.position.set(sp.x, sp.y, sp.z);
      dummyS.rotation.set(0, sp.sd > 0 ? Math.PI : 0, 0);
      dummyS.scale.set(1, 1, sp.len);
      dummyS.updateMatrix();
      seatInst.setMatrixAt(spI2, dummyS.matrix);
    }
    for (var lgI = 0; lgI < logoEntries.length; lgI++) {
      var lg = logoEntries[lgI];
      dummyS.position.set(lg.x + (lg.sd > 0 ? 0.145 : -0.145), lg.y + 0.14, lg.z);
      dummyS.rotation.order = 'YXZ';
      dummyS.rotation.set(-0.09, lg.sd > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      dummyS.scale.set(1, 1, 1);
      dummyS.updateMatrix();
      seatLogoInst.setMatrixAt(lgI, dummyS.matrix);
    }
    root.add(seatInst);
    root.add(seatLogoInst);

    // Instanced Curved Windscreen Rails beside doorways (2 draw calls total!)
    var wdPos = windscreenDoors.filter(function(w) { return w.sd > 0; });
    var wdNeg = windscreenDoors.filter(function(w) { return w.sd < 0; });
    if (wdPos.length) {
      var wPosInst = new T.InstancedMesh(windGeoPos, stainlessMat, wdPos.length);
      for (var wi1 = 0; wi1 < wdPos.length; wi1++) {
        dummyS.position.set(0, 0, wdPos[wi1].z); dummyS.rotation.set(0, 0, 0); dummyS.scale.set(1, 1, 1); dummyS.updateMatrix();
        wPosInst.setMatrixAt(wi1, dummyS.matrix);
      }
      root.add(wPosInst);
    }
    if (wdNeg.length) {
      var wNegInst = new T.InstancedMesh(windGeoNeg, stainlessMat, wdNeg.length);
      for (var wi2 = 0; wi2 < wdNeg.length; wi2++) {
        dummyS.position.set(0, 0, wdNeg[wi2].z); dummyS.rotation.set(0, 0, 0); dummyS.scale.set(1, 1, 1); dummyS.updateMatrix();
        wNegInst.setMatrixAt(wi2, dummyS.matrix);
      }
      root.add(wNegInst);
    }

    // Pantograph on Coach 1 reaching 5.12m OHE wire
    push(bDark, 1.1, 0.08, 1.1, 0, 3.89, 35.6);
    push(bAccent, 0.07, 0.85, 0.07, 0, 4.27, 35.38, 0.55);
    push(bMetal, 0.06, 0.85, 0.06, 0, 4.73, 35.38, -0.55);
    push(bMetal, 1.65, 0.04, 0.14, 0, 5.11, 35.6);

    // ---------- Sculpted Curved Aerodynamic Titagarh Cab Nose (z = 0.0 .. 2.2) ----------
    var cabShape = new T.Shape();
    cabShape.moveTo(-1.32, 0.88);
    cabShape.lineTo(1.32, 0.88);
    cabShape.quadraticCurveTo(1.44, 0.92, 1.44, 1.18);
    cabShape.lineTo(1.44, 3.16);
    cabShape.quadraticCurveTo(1.42, 3.72, 0.78, 3.78);
    cabShape.lineTo(-0.78, 3.78);
    cabShape.quadraticCurveTo(-1.42, 3.72, -1.44, 3.16);
    cabShape.lineTo(-1.44, 1.18);
    cabShape.quadraticCurveTo(-1.44, 0.92, -1.32, 0.88);

    var secPts = cabShape.getPoints(12);
    function cabRing(t) {
      return secPts.map(function(p) {
        var w = 1 - 0.12 * t * t;
        var y = p.y > 2.2 ? p.y - (p.y - 2.2) * 0.10 * t * t : p.y;
        return new T.Vector3(p.x * w, y, 2.2 - 2.2 * t + t * t * Math.max(0, y - 1.65) * 0.34);
      });
    }
    var loftVerts = [];
    for (var rn = 0; rn < 8; rn++) {
      var A = cabRing(rn / 8), B = cabRing((rn + 1) / 8);
      for (var ri2 = 0; ri2 < A.length - 1; ri2++) {
        var p0 = A[ri2], p1 = B[ri2], p2 = A[ri2 + 1], p3 = B[ri2 + 1];
        loftVerts.push(p0.x,p0.y,p0.z, p1.x,p1.y,p1.z, p2.x,p2.y,p2.z, p2.x,p2.y,p2.z, p1.x,p1.y,p1.z, p3.x,p3.y,p3.z);
      }
    }
    var loftGeo = new T.BufferGeometry();
    loftGeo.setAttribute('position', new T.Float32BufferAttribute(loftVerts, 3));
    loftGeo.computeVertexNormals();
    root.add(new T.Mesh(loftGeo, bodyMat));

    var endRing = cabRing(1);
    var archCurve = new T.CatmullRomCurve3(endRing.map(function(p) {
      return new T.Vector3(p.x, p.y, p.z - 0.04);
    }), true, 'catmullrom', 0.08);
    root.add(new T.Mesh(new T.TubeGeometry(archCurve, 96, 0.095, 10, true), accentMat));

    var maskLowerSlope = 0.10;
    var lowerMask = E.box(root, cabMaskMat, 2.48, 0.96, 0.06, 0, 1.38, 0.03);
    lowerMask.rotation.x = maskLowerSlope;

    var mLogoPlane = new T.Mesh(new T.PlaneGeometry(0.68, 0.68), maskLogoMat);
    mLogoPlane.position.set(0, 1.34, -0.015);
    mLogoPlane.rotation.order = 'YXZ';
    mLogoPlane.rotation.y = Math.PI;
    mLogoPlane.rotation.x = -maskLowerSlope;
    root.add(mLogoPlane);

    var slope = 0.325;
    var upperMask = E.box(root, cabMaskMat, 2.28, 0.44, 0.12, 0, 3.38, 0.59);
    upperMask.rotation.x = slope;
    var destPlane = new T.Mesh(new T.PlaneGeometry(1.48, 0.30), destMat);
    destPlane.position.set(0, 3.36, 0.505);
    destPlane.rotation.order = 'YXZ';
    destPlane.rotation.y = Math.PI;
    destPlane.rotation.x = -slope;
    root.add(destPlane);

    // Clear Unobstructed Panoramic Curved Windshield (no center bar blocking driver vision!)
    var frontGlass = new T.Mesh(new T.PlaneGeometry(2.38, 1.44), glassMat);
    frontGlass.position.set(0, 2.52, 0.31);
    frontGlass.rotation.x = slope;
    root.add(frontGlass);

    // Twin Realistic Wipers (parked neatly inward along lower sill when off so forward cab view is crystal clear!)
    var wipers = [];
    [-0.54, 0.54].forEach(function(wx, idx) {
      var wp = new T.Group();
      wp.position.set(wx, 1.86, 0.08 + idx * 0.015);
      wp.rotation.x = slope;
      E.box(wp, rubberMat, 0.022, 0.62, 0.02, 0, 0.31, 0);
      root.add(wp);
      wipers.push(wp);
    });

    [-1.06, 1.06].forEach(function(lx) {
      var pod = E.box(root, cabMaskMat, 0.34, 0.44, 0.08, lx, 1.30, 0.03);
      pod.rotation.z = lx > 0 ? -0.35 : 0.35;
      var drl = E.box(root, headLampMat, 0.22, 0.28, 0.04, lx, 1.28, -0.01);
      drl.rotation.z = lx > 0 ? -0.35 : 0.35;
    });
    push(bDark, 2.48, 0.32, 0.38, 0, 0.68, 0.06);
    push(bMetal, 0.44, 0.26, 0.58, 0, 0.48, -0.22);
    push(bDark, 0.24, 0.18, 0.16, 0, 0.48, -0.52);

    var cabFlr = new T.Mesh(new T.PlaneGeometry(2.76, 2.2), floorMat);
    cabFlr.rotation.x = -Math.PI / 2;
    cabFlr.position.set(0, 1.00, 1.15);
    root.add(cabFlr);
    push(bInner, 0.90, 2.55, 0.08, -0.96, 2.28, 2.25);
    push(bInner, 0.90, 2.55, 0.08, 0.96, 2.28, 2.25);
    glassPlanes.push({ w: 0.96, h: 2.15, x: 0, y: 2.30, z: 2.25, front: true });

    [-1, 1].forEach(function(sd) {
      push(bBody, 0.10, 0.96, 1.48, sd * 1.38, 1.45, 1.50);
      push(bBody, 0.10, 0.54, 1.48, sd * 1.38, 3.38, 1.50);
      glassPlanes.push({ w: 1.24, h: 1.10, x: sd * 1.38, y: 2.48, z: 1.55, sd: sd });
      push(bDark, 0.12, 0.30, 0.07, sd * 1.48, 2.52, 0.85);
    });

    push(bDark, 2.45, 0.46, 0.56, 0, 1.56, 0.72);
    push(bDark, 2.15, 0.05, 0.42, 0, 1.81, 0.74);
    push(bTail, 0.08, 0.05, 0.08, 0.56, 1.85, 0.74);
    push(bDark, 0.52, 0.42, 0.48, 0, 1.25, 1.48);

    // Sculpted symmetric rear cab mask matching the front profile (z = 69.0..71.2)
    push(bBody, 2.74, 0.34, 1.45, 0, 1.15, 69.72);
    push(bBody, 2.66, 0.34, 1.15, 0, 3.55, 69.58);
    push(bAccent, 2.76, 0.14, 1.18, 0, 3.66, 69.60);
    push(bAccent, 2.78, 0.28, 0.65, 0, 0.92, 69.34);
    // Curved lower skirt & rear Scharfenberg coupler
    push(bDark, 2.52, 0.56, 0.72, 0, 0.58, 69.48);
    push(bMetal, 0.36, 0.22, 0.68, 0, 0.46, 70.05);
    // Sloped black aerodynamic mask panel
    var rearMask = new T.Mesh(new T.BoxGeometry(2.68, 1.98, 0.14), cabMaskMat);
    rearMask.position.set(0, 2.28, 70.18);
    rearMask.rotation.x = -0.18;
    root.add(rearMask);
    // Rear sloped roof cap
    var rearCap = new T.Mesh(new T.BoxGeometry(2.62, 0.22, 1.18), bodyMat);
    rearCap.position.set(0, 3.58, 69.78);
    rearCap.rotation.x = 0.20;
    root.add(rearCap);
    // Sloped tinted rear windshield & LED destination band
    var rearGlass = new T.Mesh(new T.PlaneGeometry(2.14, 1.18), glassMat);
    rearGlass.position.set(0, 2.48, 70.28);
    rearGlass.rotation.x = -0.18;
    root.add(rearGlass);
    push(bDark, 1.76, 0.20, 0.08, 0, 3.16, 70.06);
    // Twin vertical red LED tail lamps & central marker lamp
    push(bTail, 0.12, 0.52, 0.08, -1.16, 1.62, 70.28);
    push(bTail, 0.12, 0.52, 0.08, 1.16, 1.62, 70.28);
    push(bTail, 0.24, 0.08, 0.08, 0, 1.18, 70.24);
    [-1, 1].forEach(function(sd) {
      push(bBody, 0.10, 0.96, 1.10, sd * 1.38, 1.45, 69.62);
      push(bBody, 0.10, 0.54, 1.10, sd * 1.38, 3.38, 69.62);
      push(bDark, 0.12, 0.30, 0.07, sd * 1.48, 2.52, 69.95);
    });

    E.addBatched(root, bBody, bodyMat, { cast: true, receive: true });
    E.addBatched(root, bAccent, accentMat);
    E.addBatched(root, bBand, bandMat);
    E.addBatched(root, bMetal, stainlessMat);
    E.addBatched(root, bDark, darkSteel, { cast: true });
    E.addBatched(root, bInner, innerWallMat);
    E.addBatched(root, bRubber, rubberMat);
    E.addBatched(root, bLed, ledStripMat);
    E.addBatched(root, bYellow, yellowMat);
    E.addBatched(root, bHead, headLampMat);
    E.addBatched(root, bTail, tailLampMat);

    glassPlanes.forEach(function(gp) {
      var gm = new T.Mesh(new T.PlaneGeometry(gp.w, gp.h), glassMat);
      gm.position.set(gp.x, gp.y, gp.z);
      if (!gp.front) gm.rotation.y = gp.sd * Math.PI / 2;
      root.add(gm);
    });

    var dummy = new T.Object3D();

    var railInst = new T.InstancedMesh(new T.CylinderGeometry(0.015, 0.015, 21.0, 8), stainlessMat, railTransforms.length);
    for (var ri = 0; ri < railTransforms.length; ri++) {
      dummy.position.set(railTransforms[ri].x, railTransforms[ri].y, railTransforms[ri].z);
      dummy.rotation.set(Math.PI / 2, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      railInst.setMatrixAt(ri, dummy.matrix);
    }
    root.add(railInst);

    var poleInst = new T.InstancedMesh(new T.CylinderGeometry(0.017, 0.017, 2.58, 8), stainlessMat, poleTransforms.length);
    for (var pi = 0; pi < poleTransforms.length; pi++) {
      dummy.position.set(poleTransforms[pi].x, poleTransforms[pi].y, poleTransforms[pi].z);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      poleInst.setMatrixAt(pi, dummy.matrix);
    }
    root.add(poleInst);

    var strapInst = new T.InstancedMesh(strapGeo, accentMat, strapTransforms.length);
    for (var si2 = 0; si2 < strapTransforms.length; si2++) {
      dummy.position.set(strapTransforms[si2].x, strapTransforms[si2].y, strapTransforms[si2].z);
      dummy.rotation.set(0, Math.PI / 2, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      strapInst.setMatrixAt(si2, dummy.matrix);
    }
    root.add(strapInst);

    var wheelInst = new T.InstancedMesh(new T.CylinderGeometry(0.42, 0.42, 0.14, 14), stainlessMat, wheelBasePos.length);
    for (var wi = 0; wi < wheelBasePos.length; wi++) {
      dummy.position.set(wheelBasePos[wi].x, wheelBasePos[wi].y, wheelBasePos[wi].z);
      dummy.rotation.set(0, 0, Math.PI / 2); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      wheelInst.setMatrixAt(wi, dummy.matrix);
    }
    root.add(wheelInst);

    var headSpot = new T.SpotLight(0xfff4d8, 2.2, 140, Math.PI / 5.5, 0.55, 1.2);
    headSpot.position.set(0, 1.35, -0.2);
    var headTarget = new T.Object3D();
    headTarget.position.set(0, 0.2, -45);
    headSpot.visible = false;
    root.add(headSpot);
    root.add(headTarget);
    headSpot.target = headTarget;

    var interiorLight = new T.PointLight(0xfff5e0, 0.85, 22, 1.5);
    interiorLight.position.set(0, 3.25, 35.6);
    interiorLight.visible = false;
    root.add(interiorLight);

    var cabHudState = { speed: 0, limit: 80, notch: 'N', next: 'PCMC', dist: 0, sig: 'GREEN', doors: 'CLOSED' };
    var cabHudObj = E.makeCanvasTex(512, 256, function(g) {
      g.fillStyle = '#070b12'; g.fillRect(0, 0, 512, 256);
      g.strokeStyle = '#25334a'; g.lineWidth = 4; g.strokeRect(4, 4, 504, 248);

      g.fillStyle = '#7c8ca8'; g.font = '700 18px system-ui, sans-serif'; g.textAlign = 'left';
      g.fillText('SPEED', 26, 36);
      g.fillStyle = '#ffffff'; g.font = '800 68px monospace';
      g.fillText(String(cabHudState.speed), 24, 98);
      g.fillStyle = '#18b8a8'; g.font = '700 18px system-ui, sans-serif';
      g.fillText('KM/H', 142, 96);

      g.fillStyle = '#7c8ca8'; g.fillText('ATC LIMIT', 250, 36);
      g.fillStyle = cabHudState.speed > cabHudState.limit ? '#ef4444' : '#ffb020';
      g.font = '800 42px monospace'; g.fillText(cabHudState.limit + ' KM/H', 250, 82);

      g.fillStyle = cabHudState.sig === 'RED' ? '#ef4444' : cabHudState.sig === 'YELLOW' ? '#ffb020' : '#22c55e';
      g.beginPath(); g.arc(465, 58, 18, 0, Math.PI * 2); g.fill();

      g.fillStyle = '#141c2b'; g.fillRect(22, 130, 468, 102);
      g.fillStyle = '#9aa3b8'; g.font = '700 16px system-ui, sans-serif';
      g.fillText('NOTCH: ' + cabHudState.notch, 38, 160);
      g.fillText('DOORS: ' + cabHudState.doors, 260, 160);

      g.fillStyle = '#ffffff'; g.font = '700 24px system-ui, sans-serif';
      g.fillText('NEXT: ' + cabHudState.next.toUpperCase(), 38, 204, 300);
      g.fillStyle = '#18b8a8'; g.textAlign = 'right';
      g.fillText(cabHudState.dist + ' m', 474, 204);
    });
    var cabScreen = new T.Mesh(new T.PlaneGeometry(0.40, 0.18), new T.MeshBasicMaterial({ map: cabHudObj.tex }));
    cabScreen.position.set(-0.05, 2.18, 0.56);
    cabScreen.rotation.x = -0.44;
    root.add(cabScreen);

    var throttlePivot = new T.Group();
    throttlePivot.position.set(-0.42, 1.84, 0.74);
    E.box(throttlePivot, stainlessMat, 0.04, 0.16, 0.04, 0, 0.08, 0);
    E.box(throttlePivot, darkSteel, 0.14, 0.04, 0.05, 0, 0.17, 0);
    root.add(throttlePivot);

    // Batched Oncoming Sister Metro Train
    var oncoming = new T.Group();
    oncoming.position.set(-4.4, 0, -300);
    var oncBody = new T.MeshStandardMaterial({ color: 0xe9ebef, metalness: 0.2, roughness: 0.32 });
    var oncBand = new T.MeshStandardMaterial({ color: 0xf4249a, metalness: 0.2, roughness: 0.32 });
    var oncEdge = new T.MeshStandardMaterial({ color: 0x8a3fae, metalness: 0.2, roughness: 0.32 });
    var oncWin = new T.MeshStandardMaterial({ color: 0x1a2e38, emissive: 0xffe4a8, emissiveIntensity: 0.28, roughness: 0.15, metalness: 0.35 });

    var oBody = [], oBand = [], oEdge = [], oDark = [], oWin = [], oHead = [], oTail = [];
    [0, 22.6, 45.2].forEach(function(cz) {
      push(oBody, 2.82, 2.65, 21.4, 0, 2.30, cz);
      push(oBand, 2.86, 0.22, 21.3, 0, 1.62, cz);
      push(oEdge, 2.86, 0.14, 21.3, 0, 3.55, cz);
      push(oDark, 2.40, 0.45, 21.2, 0, 0.72, cz);
      push(oWin, 2.85, 0.98, 18.8, 0, 2.48, cz);
    });
    push(oDark, 2.74, 2.70, 0.30, 0, 2.28, 56.0);
    [-1.08, 1.08].forEach(function(lx) {
      push(oHead, 0.22, 0.22, 0.08, lx, 1.25, 56.18);
      push(oTail, 0.12, 0.42, 0.08, lx, 1.62, -10.8);
    });
    E.addBatched(oncoming, oBody, oncBody);
    E.addBatched(oncoming, oBand, oncBand);
    E.addBatched(oncoming, oEdge, oncEdge);
    E.addBatched(oncoming, oDark, darkSteel);
    E.addBatched(oncoming, oWin, oncWin);
    E.addBatched(oncoming, oHead, headLampMat);
    E.addBatched(oncoming, oTail, tailLampMat);
    E.scene.add(oncoming);

    var lastIdispKey = '', lastRouteKey = '', lastCabKey = '', lastWheelX = -999;

    function applyLivery(lineObj, terminusName, originName) {
      bodyMat.color.set(lineObj.body);
      accentMat.color.set(lineObj.edge);
      bandMat.color.set(lineObj.band);
      seatMat.color.set(lineObj.seat || lineObj.edge);

      oncBody.color.set(lineObj.body);
      oncBand.color.set(lineObj.band);
      oncEdge.color.set(lineObj.edge);

      floorState.edge = lineObj.edge;
      floorTexObj.repaint();

      seatLogoState.color = lineObj.seat || lineObj.edge;
      seatLogoObj.repaint();

      liveryState.body = lineObj.body;
      liveryState.edge = lineObj.edge;
      liveryState.band = lineObj.band;
      flashObj.repaint();

      destState.text = (originName ? (originName + ' → ') : '') + (terminusName || 'PUNE METRO');
      destState.edge = lineObj.edge;
      destObj.repaint();
      lastRouteKey = '';
    }

    function updateVisuals(p) {
      root.position.z = -p.x;
      root.rotation.z = Math.sin(p.x * 0.85) * Math.min(1, Math.abs(p.v) / 16) * 0.007;

      if (Math.abs(p.x - lastWheelX) > 0.01) {
        lastWheelX = p.x;
        var wheelRot = -p.x / 0.42;
        for (var i = 0; i < wheelBasePos.length; i++) {
          dummy.position.set(wheelBasePos[i].x, wheelBasePos[i].y, wheelBasePos[i].z);
          dummy.rotation.set(wheelRot, 0, Math.PI / 2);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          wheelInst.setMatrixAt(i, dummy.matrix);
        }
        wheelInst.instanceMatrix.needsUpdate = true;
      }

      // Smooth cubic ease-in-out doors!
      var tOpen = Math.max(0, Math.min(1, p.openAmt));
      var smoothOpen = tOpen * tOpen * (3 - 2 * tOpen);
      var slide = smoothOpen * 0.70;
      for (var d = 0; d < doors.length; d++) {
        var dr = doors[d];
        dr.g.position.z = dr.z + dr.sign * (0.395 + slide);
      }
      if (p.openAmt > 0 && p.openAmt < 0.95) {
        doorBeaconMat.color.setHex(Math.sin(performance.now() * 0.014) > 0 ? 0xffb020 : 0x442200);
      } else {
        doorBeaconMat.color.setHex(0x332200);
      }

      podMat.opacity = (p.busyPA && p.inside) ? 0.42 + 0.35 * Math.abs(Math.sin(performance.now() * 0.008)) : 0;

      var dark = p.under ? 1 : p.nightAmt;
      headSpot.visible = dark > 0.25;
      if (headSpot.visible) headSpot.intensity = 1.0 + dark * 3.0;
      interiorLight.visible = dark > 0.35 && p.inside;
      if (interiorLight.visible) interiorLight.intensity = 0.6 + dark * 0.7;
      oncWin.emissiveIntensity = 0.25 + dark * 0.85;

      if (p.wipersOn) {
        var wa = Math.sin(performance.now() * 0.005) * 0.85;
        wipers[0].rotation.z = wa - 0.35;
        wipers[1].rotation.z = -wa + 0.35;
      } else {
        wipers[0].rotation.z = -1.36;
        wipers[1].rotation.z = 1.36;
      }

      throttlePivot.rotation.x = -p.notchVal * 0.13;

      var idKey = p.lineLabel + '|' + p.station + '|' + p.status + '|' + p.sub + '|' + p.clock;
      if (idKey !== lastIdispKey) {
        lastIdispKey = idKey;
        idispState.lineLabel = p.lineLabel;
        idispState.edge = p.edge;
        idispState.station = p.station;
        idispState.status = p.status;
        idispState.sub = p.sub;
        idispState.clock = p.clock;
        idispObj.repaint();
      }

      var rKey = p.edge + '|' + p.stationIdx + '|' + p.clock;
      if (rKey !== lastRouteKey && p.stations) {
        lastRouteKey = rKey;
        routeState.edge = p.edge;
        routeState.stations = p.stations;
        routeState.stationIdx = p.stationIdx;
        routeState.clock = p.clock;
        routeObj.repaint();
      }

      if (p.inCab) {
        var spdKmh = Math.round(Math.abs(p.v) * 3.6);
        var distM = Math.max(0, Math.round(p.dist));
        var cabKey = spdKmh + '|' + p.limit + '|' + p.notchLabel + '|' + p.station + '|' + distM + '|' + p.sig + '|' + p.doorsLabel;
        if (cabKey !== lastCabKey) {
          lastCabKey = cabKey;
          cabHudState.speed = spdKmh;
          cabHudState.limit = p.limit;
          cabHudState.notch = p.notchLabel;
          cabHudState.next = p.station;
          cabHudState.dist = distM;
          cabHudState.sig = p.sig;
          cabHudState.doors = p.doorsLabel;
          cabHudObj.repaint();
        }
      }
    }

    return {
      root: root,
      oncoming: oncoming,
      seats: seats,
      doorZs: doorZs,
      applyLivery: applyLivery,
      updateVisuals: updateVisuals
    };
  }

  G.PM_TRAIN = { buildTrain: buildTrain };
})(window);
