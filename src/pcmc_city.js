// ---------- Authentic Pimpri-Chinchwad (PCMC) Station Concourse, Urban Neighbourhood & 4 Enterable Interiors ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;

  // Procedural micro-surface weathered PBR textures (plaster, concrete, tile, brick, brushed metal)
  function makeWeatherTex(baseHex, speckDark, speckLight, repeatX, repeatY, stripes) {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    var g = cv.getContext('2d');
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 256, 256);

    // Subtle rain streaks / vertical weathering
    for (var x = 0; x < 256; x += 6) {
      g.fillStyle = (x % 18 === 0) ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.015)';
      g.fillRect(x, 0, 2 + (x % 3), 256);
    }
    // Micro-aggregate plaster / concrete noise
    for (var i = 0; i < 650; i++) {
      var rx = (i * 73) % 256;
      var ry = (i * 139) % 256;
      g.fillStyle = (i % 2 === 0) ? speckDark : speckLight;
      g.fillRect(rx, ry, 2, 2);
    }
    if (stripes) {
      g.strokeStyle = 'rgba(0,0,0,0.12)';
      g.lineWidth = 2;
      for (var gy = 0; gy < 256; gy += 64) {
        g.beginPath(); g.moveTo(0, gy); g.lineTo(256, gy); g.stroke();
        g.beginPath(); g.moveTo(gy, 0); g.lineTo(gy, 256); g.stroke();
      }
    }
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    return tex;
  }

  function makeSignTex(title, sub, bg, fg, accent) {
    var cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    var g = cv.getContext('2d');
    g.fillStyle = bg || '#1d2432';
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = accent || '#ffb020';
    g.fillRect(0, 0, 512, 12);
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 4;
    g.strokeRect(4, 14, 504, 110);
    g.fillStyle = fg || '#ffffff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 38px system-ui, sans-serif';
    g.fillText(title, 256, 56, 480);
    if (sub) {
      g.fillStyle = accent || '#dce4f0';
      g.font = '600 20px system-ui, sans-serif';
      g.fillText(sub, 256, 96, 480);
    }
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    return tex;
  }

  function buildPcmcNeighbourhood(parentGroup) {
    var root = new T.Group();
    root.name = 'pcmcNeighbourhood';
    parentGroup.add(root);

    // Shared micro-surface materials
    var concMat = new T.MeshLambertMaterial({ map: makeWeatherTex('#b8b3a8', 'rgba(40,36,30,0.08)', 'rgba(255,255,255,0.06)', 3, 2, false) });
    var floorTileMat = new T.MeshLambertMaterial({ map: makeWeatherTex('#d4d2cc', 'rgba(0,0,0,0.05)', 'rgba(255,255,255,0.08)', 4, 4, true) });
    var plasterCols = ['#e6dcc8', '#d6c1a3', '#c8d2cc', '#c99c80', '#dfd9b8', '#b8c4cf', '#cfbfb0', '#e0cfd1'];
    var plasterMats = plasterCols.map(function(hex) {
      return new T.MeshLambertMaterial({ map: makeWeatherTex(hex, 'rgba(30,25,20,0.08)', 'rgba(255,255,255,0.05)', 2, 2, false) });
    });
    var glassMat = new T.MeshStandardMaterial({
      color: 0x6c94a8, metalness: 0.45, roughness: 0.14,
      envMap: E.getEnvMap(), envMapIntensity: 1.0,
      transparent: true, opacity: 0.48, depthWrite: false, side: T.DoubleSide
    });
    var steelMat = E.M(0xc4ccd4, { pbr: true, metal: 0.72, rough: 0.28, env: 1.0 });
    var darkSteel = E.M(0x282d36);
    var tankBlueMat = E.M(0x1f5ea8);
    var tankBlackMat = E.M(0x22252c);
    var woodMat = E.M(0x7c5332);

    var dummy = new T.Object3D();

    // ---------- 1. EXPLORABLE PCMC STATION CONCOURSE (y = -5.6 beneath Platform 1 east deck) ----------
    // Accessible via Platform 1 Skywalk doorway / Elevator & Street Staircase!
    var conc = new T.Group();
    conc.position.set(14.0, -5.6, 26.0);
    root.add(conc);

    // Concourse floor, ceiling slab & glass curtain walls
    E.box(conc, floorTileMat, 14.0, 0.36, 36.0, 0, -0.18, 0);
    E.box(conc, concMat, 14.0, 0.36, 36.0, 0, 4.4, 0);
    E.box(conc, concMat, 0.35, 4.4, 36.0, -6.9, 2.2, 0); // trackside wall
    // Structural concourse support piers anchored to street ground (y=-14.0 -> -5.6)
    [[1.2, -14], [6.5, -14], [1.2, 14], [6.5, 14]].forEach(function(cp) {
      E.box(conc, concMat, 0.85, 8.4, 0.85, cp[0], -4.2, cp[1]);
    });
    // Glass entrance facade facing street (+X)
    var concGlassF = new T.Mesh(new T.PlaneGeometry(34.0, 3.8), glassMat);
    concGlassF.rotation.y = Math.PI / 2;
    concGlassF.position.set(6.9, 2.2, 0);
    conc.add(concGlassF);

    // Concourse Pillars & LED light strips
    var ledArr = [], pilArr = [];
    for (var cz = -14; cz <= 14; cz += 7) {
      pilArr.push({ w: 0.45, h: 4.4, d: 0.45, x: -3.5, y: 2.2, z: cz });
      pilArr.push({ w: 0.45, h: 4.4, d: 0.45, x: 3.5, y: 2.2, z: cz });
      ledArr.push({ w: 10.5, h: 0.08, d: 0.25, x: 0, y: 4.18, z: cz });
    }
    E.addBatched(conc, pilArr, concMat);
    E.addBatched(conc, ledArr, E.M(0xf8fbff, { basic: true }));

    // Automatic Fare Collection (AFC) Gates with animated swing paddles!
    var afcPaddles = [];
    var afcBase = [];
    for (var gi = 0; gi < 5; gi++) {
      var gz = -4.0 + gi * 1.45;
      afcBase.push({ w: 1.5, h: 0.96, d: 0.24, x: 0.0, y: 0.48, z: gz });
      var pad = E.box(conc, E.M(0xf4249a, { basic: true, opacity: 0.8 }), 0.05, 0.72, 0.56, 0.0, 0.54, gz + 0.42);
      afcPaddles.push(pad);
    }
    E.addBatched(conc, afcBase, steelMat);
    E.box(conc, new T.MeshBasicMaterial({ map: makeSignTex('TICKETS / AFC GATES', 'TAP PUNE METRO CARD OR QR · PLATFORM 1 ▲', '#232842', '#fff', '#f4249a') }), 5.2, 0.95, 0.14, 0, 3.3, -1.2);

    // Ticket Vending Machines (TVMs) & Staffed Ticket Counter
    var tvmMat = new T.MeshBasicMaterial({ map: makeSignTex('TICKET VENDING', 'UPI · CARD · CASH', '#113a4e', '#e6fbff', '#18b8a8') });
    [-11, -9.2, -7.4].forEach(function(tz) {
      E.box(conc, darkSteel, 0.65, 1.85, 0.95, -5.8, 0.92, tz);
      var scr = new T.Mesh(new T.PlaneGeometry(0.68, 0.48), tvmMat);
      scr.rotation.y = Math.PI / 2;
      scr.position.set(-5.46, 1.25, tz);
      conc.add(scr);
    });
    E.box(conc, concMat, 2.2, 1.05, 5.2, -5.4, 0.525, 10.5); // ticket counter desk
    E.box(conc, glassMat, 0.08, 1.4, 5.0, -4.4, 1.75, 10.5);
    E.box(conc, new T.MeshBasicMaterial({ map: makeSignTex('TICKET COUNTER', 'CUSTOMER CARE & SMART CARDS', '#2b1e44', '#fff', '#8a3fae') }), 0.1, 0.72, 4.4, -4.4, 2.9, 10.5);

    // Security Baggage X-Ray Scanner & CCTV domes
    E.box(conc, E.M(0x3a4350), 1.4, 1.25, 2.6, 3.2, 0.625, 6.2);
    E.box(conc, E.M(0x161920), 0.16, 0.12, 0.16, 2.8, 4.15, 2.0);
    E.box(conc, E.M(0x161920), 0.16, 0.12, 0.16, -2.8, 4.15, -6.0);

    // Glass Elevator Shaft (links Street y=-13.93 ↔ Concourse y=-5.6 ↔ Platform y=0.92)
    var elevBox = new T.Mesh(new T.BoxGeometry(2.4, 15.6, 2.4), glassMat);
    elevBox.position.set(17.2, -6.1, 14.0);
    root.add(elevBox);
    E.box(root, darkSteel, 2.5, 0.25, 2.5, 17.2, 1.8, 14.0);
    var elevSign = new T.Mesh(new T.PlaneGeometry(2.2, 0.55), new T.MeshBasicMaterial({ map: makeSignTex('LIFT / ELEVATOR', 'P1 · CONCOURSE · STREET', '#0d2f45', '#fff', '#18b8a8'), side: T.DoubleSide }));
    elevSign.position.set(18.48, 2.2, 14.0);
    elevSign.rotation.y = Math.PI / 2;
    root.add(elevSign);

    // Concourse benches & waste bins
    E.box(conc, E.M(0x474e58), 0.65, 0.45, 2.4, -2.4, 0.225, 0);
    E.box(conc, E.M(0x286e4a), 0.36, 0.68, 0.36, 4.6, 0.34, -8.0);
    E.box(conc, E.M(0x286e4a), 0.36, 0.68, 0.36, 4.6, 0.34, 11.0);

    // ---------- 2. AUTHENTIC PIMPRI-CHINCHWAD URBAN BUILDINGS (Varied 3–10 floors + rooftop tanks/AC/drainpipes!) ----------
    var tankArr = [], tankBlackArr = [], acArr = [], pipeArr = [], balcArr = [], awningArr = [];
    var shopDefs = [
      { title: 'SHREE GANESH KIRANA', sub: 'GROCERY · DAILY NEEDS · ENTERABLE', bg: '#204a2c', fg: '#fff', ac: '#ffb020', x: 26.5, z: 38, enterable: 'grocery' },
      { title: 'VAISHALI DOSA & CAFE', sub: 'SOUTH INDIAN · CHAI · ENTERABLE', bg: '#5a221c', fg: '#fff', ac: '#ffd468', x: 26.5, z: 12, enterable: 'restaurant' },
      { title: 'PCMC TECH HUB OFFICE', sub: 'IT WORKSPACE · FLOOR 1 · ENTERABLE', bg: '#1a2e46', fg: '#fff', ac: '#18b8a8', x: -29.0, z: 22, enterable: 'office' },
      { title: 'SAI RESIDENCY FLATS', sub: 'APARTMENT 101 · ENTERABLE', bg: '#3e2c4a', fg: '#fff', ac: '#f4249a', x: -29.0, z: -2, enterable: 'apartment' },
      { title: 'APOLLO MEDICAL STORE', sub: '24×7 PHARMACY & CLINIC', bg: '#0c5448', fg: '#fff', ac: '#78f0d8', x: 26.5, z: -20 },
      { title: 'PUNE BAKERY & SWEETS', sub: 'SHREWSBURY BISCUITS · PUFFS', bg: '#5c3b18', fg: '#fff', ac: '#ffd080', x: 26.5, z: -38 },
      { title: 'NEW STYLE GARMENTS', sub: 'CLOTHING & SAREES', bg: '#521f3f', fg: '#fff', ac: '#ff8cc6', x: -29.0, z: -28 },
      { title: 'METRO MOBILE REPAIR', sub: 'ACCESSORIES · RECHARGE · SIM', bg: '#1c2436', fg: '#fff', ac: '#3b82f6', x: -29.0, z: 46 },
      { title: 'CHAI TAPRI', sub: 'CUTTING CHAI · VADA PAV', bg: '#6e3410', fg: '#fff', ac: '#ffd24d', x: 14.8, z: 56, isTapri: true }
    ];

    var bldgSpecs = [
      // East Pimpri Market Row (x = +32)
      { x: 33, z: 38, w: 12, h: 16, d: 14, m: 0, sd: -1, openFront: true },
      { x: 33, z: 12, w: 12, h: 12, d: 15, m: 3, sd: -1, openFront: true },
      { x: 33, z: -20, w: 12, h: 22, d: 13, m: 2, sd: -1 },
      { x: 33, z: -38, w: 12, h: 15, d: 12, m: 4, sd: -1 },
      // West Chinchwad Mixed Row (x = -35)
      { x: -35, z: 46, w: 12, h: 19, d: 13, m: 5, sd: 1 },
      { x: -35, z: 22, w: 12, h: 28, d: 14, m: 1, sd: 1, openFront: true },
      { x: -35, z: -2, w: 12, h: 24, d: 14, m: 6, sd: 1, openFront: true },
      { x: -35, z: -28, w: 12, h: 14, d: 13, m: 7, sd: 1 }
    ];

    bldgSpecs.forEach(function(b) {
      var bm = plasterMats[b.m % plasterMats.length];
      if (b.openFront) {
        // Split ground floor so the enterable interior is open & visible from the street!
        var uh = b.h - 3.6;
        E.box(root, bm, b.w, uh, b.d, b.x, -10.4 + uh / 2, b.z); // upper stories
        E.box(root, bm, 0.5, 3.6, b.d, b.x - b.sd * (b.w / 2 - 0.25), -12.2, b.z); // rear wall
        E.box(root, bm, b.w, 3.6, 0.5, b.x, -12.2, b.z - (b.d / 2 - 0.25)); // north side wall
        E.box(root, bm, b.w, 3.6, 0.5, b.x, -12.2, b.z + (b.d / 2 - 0.25)); // south side wall
        var pierD = Math.max(1.2, (b.d - 3.2) / 2);
        var frontX = b.x + b.sd * (b.w / 2 - 0.25);
        E.box(root, bm, 0.5, 3.6, pierD, frontX, -12.2, b.z - (1.6 + pierD / 2));
        E.box(root, bm, 0.5, 3.6, pierD, frontX, -12.2, b.z + (1.6 + pierD / 2));
        E.box(root, E.M(0x1f242e), b.w - 0.4, 0.16, b.d - 0.4, b.x, -10.48, b.z); // interior ceiling soffit
      } else {
        E.box(root, bm, b.w, b.h, b.d, b.x, -14.0 + b.h / 2, b.z);
        E.box(root, E.M(0x4b535e), 0.16, 3.2, b.d - 2.6, b.x + b.sd * (b.w / 2 + 0.04), -12.4, b.z);
      }
      // Awning canopy above shops
      awningArr.push({ w: 1.8, h: 0.14, d: b.d - 1.4, x: b.x + b.sd * (b.w / 2 + 0.9), y: -10.55, z: b.z, rz: b.sd * 0.2 });

      // Balcony slabs & AC outdoor units per upper floor
      var floors = Math.floor(b.h / 3.4);
      for (var fl = 1; fl < floors; fl++) {
        var fy = -14.0 + fl * 3.4;
        balcArr.push({ w: 1.0, h: 0.18, d: b.d - 2.2, x: b.x + b.sd * (b.w / 2 + 0.48), y: fy, z: b.z });
        balcArr.push({ w: 0.08, h: 0.85, d: b.d - 2.2, x: b.x + b.sd * (b.w / 2 + 0.92), y: fy + 0.48, z: b.z });
        if (fl % 2 === 1) {
          acArr.push({ w: 0.45, h: 0.55, d: 0.78, x: b.x + b.sd * (b.w / 2 + 0.24), y: fy + 1.5, z: b.z + (fl % 3 - 1) * 3.0 });
        }
      }
      // Drainage pipe along corner
      pipeArr.push({ w: 0.12, h: b.h, d: 0.12, x: b.x + b.sd * (b.w / 2 + 0.08), y: -14.0 + b.h / 2, z: b.z + b.d / 2 - 0.35 });
      // Rooftop terrace parapet + Sintex blue/black water tanks
      E.box(root, concMat, b.w + 0.4, 0.85, b.d + 0.4, b.x, -14.0 + b.h + 0.42, b.z);
      tankArr.push({ w: 1.35, h: 1.45, d: 1.35, x: b.x - 2.0, y: -14.0 + b.h + 1.0, z: b.z - 2.0 });
      tankBlackArr.push({ w: 1.15, h: 1.25, d: 1.15, x: b.x + 1.8, y: -14.0 + b.h + 0.9, z: b.z + 1.8 });
    });

    E.addBatched(root, balcArr, concMat);
    E.addBatched(root, acArr, E.M(0xd2d4d8));
    E.addBatched(root, pipeArr, E.M(0x525860));
    E.addBatched(root, awningArr, E.M(0x2d6884));
    E.addBatched(root, tankArr, tankBlueMat);
    E.addBatched(root, tankBlackArr, tankBlackMat);

    // Shop Signboards (flush with awning fronts & Chai Tapri roof!)
    shopDefs.forEach(function(s) {
      var faceX = s.isTapri ? s.x : (s.x > 0 ? s.x - 0.1 : -27.95);
      var sy = s.isTapri ? -11.02 : -9.95;
      var sm = new T.Mesh(new T.PlaneGeometry(s.enterable ? 5.8 : (s.isTapri ? 3.2 : 4.8), s.isTapri ? 0.82 : 1.18), new T.MeshBasicMaterial({ map: makeSignTex(s.title, s.sub, s.bg, s.fg, s.ac), side: T.DoubleSide }));
      sm.position.set(faceX, sy, s.z);
      sm.rotation.y = s.x > 0 ? -Math.PI / 2 : Math.PI / 2;
      root.add(sm);
    });

    // Roadside Chai Tapri Stall (shifted to z=56 clear of skywalk stairs!)
    var stall = new T.Group();
    stall.position.set(16.2, -13.93, 56);
    root.add(stall);
    E.box(stall, woodMat, 2.2, 1.0, 3.0, 0, 0.5, 0);
    E.box(stall, E.M(0x1f6282), 2.8, 0.12, 3.4, 0, 2.5, 0);
    [-1.2, 1.2].forEach(function(sz) {
      E.box(stall, darkSteel, 0.08, 2.5, 0.08, -1.0, 1.25, sz);
      E.box(stall, darkSteel, 0.08, 2.5, 0.08, 1.0, 1.25, sz);
    });

    // Traffic Signals & Zebra Crossings at PCMC Station junction (z = 26)
    [-17.6, 13.4].forEach(function(sx) {
      E.box(root, darkSteel, 0.22, 5.2, 0.22, sx, -11.4, 26);
      E.box(root, E.M(0x16181e), 0.36, 1.15, 0.36, sx, -9.2, 26);
      E.box(root, E.M(0xff3030, { basic: true }), 0.22, 0.22, 0.38, sx, -8.85, 26);
      E.box(root, E.M(0xffb820, { basic: true }), 0.22, 0.22, 0.38, sx, -9.2, 26);
      E.box(root, E.M(0x22ff77, { basic: true }), 0.22, 0.22, 0.38, sx, -9.55, 26);
    });
    var zebraArr = [];
    for (var zx = -15.6; zx <= -6.4; zx += 1.4) {
      zebraArr.push({ w: 0.72, h: 0.03, d: 3.2, x: zx, y: -13.905, z: 26 });
    }
    for (var zx2 = 2.0; zx2 <= 11.2; zx2 += 1.4) {
      zebraArr.push({ w: 0.72, h: 0.03, d: 3.2, x: zx2, y: -13.905, z: 26 });
    }
    E.addBatched(root, zebraArr, E.M(0xebedf0, { basic: true }));

    // ---------- 3. FOUR ENTERABLE GROUND-FLOOR INTERIORS (Accessible via doorways or quick travel menu!) ----------
    var interiors = {
      restaurant: { x: 30.8, y: -13.93, z: 12.0, label: 'Vaishali Dosa & Cafe', minX: 27.6, maxX: 38.0, minZ: 5.5, maxZ: 18.5 },
      grocery:    { x: 30.8, y: -13.93, z: 38.0, label: 'Shree Ganesh Kirana Store', minX: 27.6, maxX: 38.0, minZ: 31.5, maxZ: 44.5 },
      office:     { x: -32.8, y: -13.93, z: 22.0, label: 'PCMC Tech Hub Office', minX: -40.0, maxX: -29.6, minZ: 15.5, maxZ: 28.5 },
      apartment:  { x: -32.8, y: -13.93, z: -2.0, label: 'Sai Residency Apt 101', minX: -40.0, maxX: -29.6, minZ: -8.5, maxZ: 4.5 }
    };

    // Restaurant interior furniture (tables, warm counter, pendant lamp)
    var rGrp = new T.Group();
    rGrp.position.set(32.5, -13.93, 12.0);
    root.add(rGrp);
    E.box(rGrp, floorTileMat, 10.8, 0.12, 12.6, 0, 0.06, 0);
    E.box(rGrp, woodMat, 1.4, 1.05, 6.4, 3.8, 0.525, 0); // service counter
    [-2.4, 0.4, 3.2].forEach(function(tz) {
      E.box(rGrp, woodMat, 1.2, 0.08, 1.2, -1.6, 0.78, tz);
      E.box(rGrp, darkSteel, 0.14, 0.78, 0.14, -1.6, 0.39, tz);
      E.box(rGrp, E.M(0xa63c2c), 0.48, 0.46, 0.48, -2.5, 0.23, tz);
      E.box(rGrp, E.M(0xa63c2c), 0.48, 0.46, 0.48, -0.7, 0.23, tz);
    });
    E.box(rGrp, E.M(0xfff0c8, { basic: true }), 4.5, 0.12, 0.25, 0, 3.1, 0);

    // Grocery Store interior (stocked shelves + billing counter)
    var gGrp = new T.Group();
    gGrp.position.set(32.5, -13.93, 38.0);
    root.add(gGrp);
    E.box(gGrp, floorTileMat, 10.8, 0.12, 12.6, 0, 0.06, 0);
    E.box(gGrp, E.M(0x2d6844), 1.0, 0.96, 4.4, -3.2, 0.48, -3.0); // billing counter
    [-2.6, 0.4, 3.4].forEach(function(sz) {
      E.box(gGrp, E.M(0xd2c4a8), 0.75, 2.0, 4.6, 1.8, 1.0, sz); // aisle shelf
      E.box(gGrp, E.M(0xd9682c), 0.80, 0.32, 4.4, 1.8, 1.55, sz);
      E.box(gGrp, E.M(0x2c8c58), 0.80, 0.32, 4.4, 1.8, 1.05, sz);
    });

    // Tech Office interior (desks + monitors + reception)
    var oGrp = new T.Group();
    oGrp.position.set(-34.5, -13.93, 22.0);
    root.add(oGrp);
    E.box(oGrp, floorTileMat, 10.8, 0.12, 12.6, 0, 0.06, 0);
    [-2.5, 2.5].forEach(function(dz) {
      E.box(oGrp, E.M(0xd8d5cc), 3.6, 0.08, 1.2, 0, 0.76, dz);
      E.box(oGrp, E.M(0x161a24), 0.72, 0.46, 0.06, -0.9, 1.04, dz);
      E.box(oGrp, E.M(0x161a24), 0.72, 0.46, 0.06, 0.9, 1.04, dz);
      E.box(oGrp, darkSteel, 0.52, 0.48, 0.52, -0.9, 0.24, dz + 0.85);
      E.box(oGrp, darkSteel, 0.52, 0.48, 0.52, 0.9, 0.24, dz + 0.85);
    });

    // Residential Apartment 101 interior (sofa, table, bed, kitchen counter)
    var aGrp = new T.Group();
    aGrp.position.set(-34.5, -13.93, -2.0);
    root.add(aGrp);
    E.box(aGrp, floorTileMat, 10.8, 0.12, 12.6, 0, 0.06, 0);
    E.box(aGrp, E.M(0x4b5c78), 2.8, 0.78, 0.95, 0, 0.39, -3.5); // sofa
    E.box(aGrp, woodMat, 1.5, 0.46, 0.9, 0, 0.23, -1.8); // coffee table
    E.box(aGrp, E.M(0xe6dfd0), 2.2, 0.62, 2.4, -2.8, 0.31, 3.0); // bed
    E.box(aGrp, E.M(0x284e78), 2.25, 0.18, 1.6, -2.8, 0.68, 3.3); // blanket
    E.box(aGrp, concMat, 3.8, 0.92, 0.85, 2.6, 0.46, 4.8); // kitchen counter

    function updateConcourse(playerX, playerY, playerZ, tNow) {
      // Animate AFC fare gate paddles open smoothly when player walks nearby!
      var nearGate = (playerY > -7.5 && playerY < -2.5 && Math.abs(playerX - 14.0) < 3.6 && Math.abs(playerZ - 24.5) < 6.0);
      var targetRot = nearGate ? 1.35 : 0;
      for (var i = 0; i < afcPaddles.length; i++) {
        afcPaddles[i].rotation.y += (targetRot - afcPaddles[i].rotation.y) * 0.16;
      }
      // Subtle elevator glow pulse when active
      elevBox.visible = true;
    }

    return {
      root: root,
      interiors: interiors,
      concourseSpawn: { x: 14.0, y: -5.42, z: 32.0, zone: 'concourse' },
      streetSpawn: { x: 20.5, y: -13.93, z: 42.0, zone: 'street' },
      updateConcourse: updateConcourse
    };
  }

  G.PM_PCMC = { buildPcmcNeighbourhood: buildPcmcNeighbourhood };
})(window);
