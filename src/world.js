// ---------- High-Graphic Pune Cityscape, Segmented Track/OHE, Stations & Single-Plane Glass PSDs ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;
  var D = G.PM_DATA;
  var NPC = G.PM_NPC;

  function buildWorld() {
    var dummy = new T.Object3D();
    var colTmp = new T.Color();

    // ---------- 1. Instanced 24m Track + OHE Segments ----------
    var trackRoot = new T.Group();
    E.scene.add(trackRoot);

    var ballastMat = E.M(0x747068);
    var railHeadMat = E.M(0xdce2e8, { pbr: true, metal: 0.90, rough: 0.20, env: 1.3 });
    var railWebMat = E.M(0x4a4641);
    var wireMat = E.M(0x282c32, { basic: true });

    var segSteps = 26;
    var ballastInst = new T.InstancedMesh(E.BG, ballastMat, segSteps * 2);
    var railHeadInst = new T.InstancedMesh(E.BG, railHeadMat, segSteps * 4);
    var railWebInst = new T.InstancedMesh(E.BG, railWebMat, segSteps * 4);
    var walkInst = new T.InstancedMesh(E.BG, E.M(0x88847c), segSteps);
    var walkYellowInst = new T.InstancedMesh(E.BG, E.M(0xe6b800), segSteps * 2);
    var wireInst = new T.InstancedMesh(E.BG, wireMat, segSteps * 4);

    for (var s = 0; s < segSteps; s++) {
      var sz = 180 - s * 24;
      [0, -4.4].forEach(function(cx, ci) {
        dummy.position.set(cx, -0.445, sz);
        dummy.scale.set(3.2, 0.28, 24.02);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        ballastInst.setMatrixAt(s * 2 + ci, dummy.matrix);

        [-0.72, 0.72].forEach(function(o, oi) {
          var idx = s * 4 + ci * 2 + oi;
          dummy.position.set(cx + o, -0.14, sz);
          dummy.scale.set(0.13, 0.18, 24.02);
          dummy.updateMatrix();
          railWebInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(cx + o, -0.02, sz);
          dummy.scale.set(0.075, 0.04, 24.02);
          dummy.updateMatrix();
          railHeadInst.setMatrixAt(idx, dummy.matrix);
        });

        dummy.position.set(cx, 5.12, sz);
        dummy.scale.set(0.026, 0.026, 24.02);
        dummy.updateMatrix();
        wireInst.setMatrixAt(s * 4 + ci * 2, dummy.matrix);

        dummy.position.set(cx, 5.68, sz);
        dummy.scale.set(0.020, 0.020, 24.02);
        dummy.updateMatrix();
        wireInst.setMatrixAt(s * 4 + ci * 2 + 1, dummy.matrix);
      });

      dummy.position.set(-2.2, -0.22, sz);
      dummy.scale.set(1.2, 0.22, 24.02);
      dummy.updateMatrix();
      walkInst.setMatrixAt(s, dummy.matrix);

      [-1.72, -2.68].forEach(function(wx, wi) {
        dummy.position.set(wx, -0.09, sz);
        dummy.scale.set(0.18, 0.04, 24.02);
        dummy.updateMatrix();
        walkYellowInst.setMatrixAt(s * 2 + wi, dummy.matrix);
      });
    }
    [ballastInst, railHeadInst, railWebInst, walkInst, walkYellowInst, wireInst].forEach(function(m) {
      m.frustumCulled = false;
      trackRoot.add(m);
    });

    var sleeperCount = 624;
    var sleepers = new T.InstancedMesh(E.BG, E.M(0x47433e), sleeperCount);
    for (var sl = 0; sl < sleeperCount; sl++) {
      var sideX = (sl % 2) ? -4.4 : 0;
      var slz = 180 - Math.floor(sl / 2) * 1.2;
      dummy.position.set(sideX, -0.25, slz);
      dummy.scale.set(2.08, 0.11, 0.26);
      dummy.updateMatrix();
      sleepers.setMatrixAt(sl, dummy.matrix);
    }
    sleepers.frustumCulled = false;
    trackRoot.add(sleepers);

    var oheMat = E.M(0x9098a2, { pbr: true, metal: 0.65, rough: 0.35 });
    var oheMasts = new T.InstancedMesh(E.BG, oheMat, segSteps * 2);
    var oheBeams = new T.InstancedMesh(E.BG, oheMat, segSteps);
    for (var g = 0; g < segSteps; g++) {
      var gz = 180 - g * 24;
      dummy.position.set(-7.1, 2.7, gz);
      dummy.scale.set(0.20, 6.8, 0.20);
      dummy.updateMatrix();
      oheMasts.setMatrixAt(g * 2, dummy.matrix);

      dummy.position.set(2.7, 2.7, gz);
      dummy.scale.set(0.20, 6.8, 0.20);
      dummy.updateMatrix();
      oheMasts.setMatrixAt(g * 2 + 1, dummy.matrix);

      dummy.position.set(-2.2, 5.85, gz);
      dummy.scale.set(10.0, 0.18, 0.18);
      dummy.updateMatrix();
      oheBeams.setMatrixAt(g, dummy.matrix);
    }
    oheMasts.frustumCulled = false;
    oheBeams.frustumCulled = false;
    trackRoot.add(oheMasts);
    trackRoot.add(oheBeams);

    // ---------- 2. Realistic Pune Ground World: Arterial Road, Moving Traffic, Garden Park, Campus, Circus/Zoo & Coastal Cove ----------
    var cityRoot = new T.Group();
    E.scene.add(cityRoot);

    // Rich green ground base (y = -14.0 top)
    E.box(cityRoot, E.M(0x365429), 1100, 1.0, 1100, 0, -14.5, 0);

    var pbrSet = (G.PM_PBR && typeof G.PM_PBR.getMaterialSet === 'function') ? G.PM_PBR.getMaterialSet(T) : null;
    // Multi-lane Arterial Road beneath & flanking viaduct (west: -17.0..-5.2, median: -5.2..+0.8, east: +0.8..+12.6)
    var asphaltMat = (pbrSet && pbrSet.asphalt) ? pbrSet.asphalt : E.M(0x23272e);
    E.box(cityRoot, asphaltMat, 11.8, 0.08, 920, -11.1, -13.96, 0);
    E.box(cityRoot, asphaltMat, 11.8, 0.08, 920, 6.7, -13.96, 0);
    // Concrete sidewalk aprons flanking road
    var swMat = (pbrSet && pbrSet.concrete) ? pbrSet.concrete : E.M(0x888b86);
    E.box(cityRoot, swMat, 2.4, 0.14, 920, -18.2, -13.93, 0);
    E.box(cityRoot, swMat, 2.4, 0.14, 920, 13.8, -13.93, 0);
    // Central raised landscaped median under piers
    E.box(cityRoot, E.M(0x2f5425), 5.6, 0.22, 920, -2.2, -13.89, 0);

    // Striped black-and-white curbs & dashed lane markings (Instanced!)
    var dashSteps = 60;
    var curbWhiteInst = new T.InstancedMesh(E.BG, E.M(0xdcdedf), dashSteps * 2);
    var curbBlackInst = new T.InstancedMesh(E.BG, E.M(0x181a20), dashSteps * 2);
    var laneDashInst = new T.InstancedMesh(E.BG, E.M(0xe6e6e4, { basic: true }), dashSteps * 4);
    var shrubInst = new T.InstancedMesh(new T.SphereGeometry(0.9, 6, 5), E.M(0x255a20), dashSteps * 2);

    for (var di = 0; di < dashSteps; di++) {
      var dz = 354 - di * 12;
      [-5.1, 0.7].forEach(function(cx, ci) {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(cx, -13.84, dz);
        dummy.scale.set(0.32, 0.24, 5.9);
        dummy.updateMatrix();
        curbWhiteInst.setMatrixAt(di * 2 + ci, dummy.matrix);

        dummy.position.set(cx, -13.84, dz - 6.0);
        dummy.scale.set(0.32, 0.24, 5.9);
        dummy.updateMatrix();
        curbBlackInst.setMatrixAt(di * 2 + ci, dummy.matrix);
      });
      [-13.0, -9.0, 4.6, 8.6].forEach(function(lx, li) {
        dummy.position.set(lx, -13.91, dz);
        dummy.scale.set(0.18, 0.02, 4.2);
        dummy.updateMatrix();
        laneDashInst.setMatrixAt(di * 4 + li, dummy.matrix);
      });
      // Median greenery between piers (leave pedestrian zebra crossing at z=26 clear!)
      if (Math.abs((dz - 2.0) - 26.0) >= 5.0) {
        [-0.2, -4.2].forEach(function(sx, si) {
          dummy.position.set(sx, -13.35, dz - 2.0);
          dummy.scale.set(1.0, 0.65, 2.2);
          dummy.updateMatrix();
          shrubInst.setMatrixAt(di * 2 + si, dummy.matrix);
        });
      } else {
        [-0.2, -4.2].forEach(function(sx, si) {
          dummy.position.set(sx, -20.0, dz - 2.0);
          dummy.scale.set(0.01, 0.01, 0.01);
          dummy.updateMatrix();
          shrubInst.setMatrixAt(di * 2 + si, dummy.matrix);
        });
      }
    }
    [curbWhiteInst, curbBlackInst, laneDashInst, shrubInst].forEach(function(m) {
      m.frustumCulled = false;
      cityRoot.add(m);
    });

    // Distant Pune green Sahyadri hills rim (only if PM_OPENWORLD outer 1260m mountain ring isn't loaded)
    if (!G.PM_OPENWORLD) {
      var hillsGeo = new T.CylinderGeometry(510, 540, 72, 36, 1, true);
      var hPos = hillsGeo.attributes.position;
      for (var hi = 0; hi < hPos.count; hi++) {
        var hy = hPos.getY(hi);
        if (hy > 0) {
          var ang = Math.atan2(hPos.getZ(hi), hPos.getX(hi));
          hPos.setY(hi, 18 + Math.sin(ang * 5) * 18 + Math.cos(ang * 11) * 11);
        }
      }
      hillsGeo.computeVertexNormals();
      var hills = new T.Mesh(hillsGeo, E.M(0x4c685a, { side: T.BackSide }));
      hills.position.set(0, -8, 0);
      cityRoot.add(hills);
    }

    // Viaduct deck, piers, parapets & warm street lamps
    var vSteps = 44;
    var deckMesh = new T.InstancedMesh(E.BG, E.M(0xb8b1a2), vSteps);
    var pierMesh = new T.InstancedMesh(E.BG, E.M(0xa29b8e), vSteps);
    var pierCapMesh = new T.InstancedMesh(E.BG, E.M(0x9a9488), vSteps);
    var paraMesh = new T.InstancedMesh(E.BG, E.M(0xd2cdc1), vSteps * 2);
    var lampMesh = new T.InstancedMesh(E.BG, E.M(0x4a5058), vSteps * 2);
    var lampGlowMat = new T.MeshLambertMaterial({ color: 0xffe4a0, emissive: 0xffc660, emissiveIntensity: 0.12 });
    var lampGlows = new T.InstancedMesh(E.BG, lampGlowMat, vSteps * 2);

    for (var vi = 0; vi < vSteps; vi++) {
      var vz = 270 - vi * 18;
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(-2.2, -1.0, vz);
      dummy.scale.set(11.0, 0.85, 18.02);
      dummy.updateMatrix();
      deckMesh.setMatrixAt(vi, dummy.matrix);

      dummy.position.set(-2.2, -7.8, vz);
      dummy.scale.set(1.9, 12.2, 1.9);
      dummy.updateMatrix();
      pierMesh.setMatrixAt(vi, dummy.matrix);

      dummy.position.set(-2.2, -1.72, vz);
      dummy.scale.set(5.4, 0.72, 2.2);
      dummy.updateMatrix();
      pierCapMesh.setMatrixAt(vi, dummy.matrix);

      dummy.position.set(-7.65, -0.15, vz);
      dummy.scale.set(0.32, 1.05, 18.02);
      dummy.updateMatrix();
      paraMesh.setMatrixAt(vi * 2, dummy.matrix);

      dummy.position.set(3.25, -0.15, vz);
      dummy.scale.set(0.32, 1.05, 18.02);
      dummy.updateMatrix();
      paraMesh.setMatrixAt(vi * 2 + 1, dummy.matrix);

      [-17.2, 12.8].forEach(function(lx, li) {
        dummy.position.set(lx, -10.5, vz);
        dummy.scale.set(0.16, 6.9, 0.16);
        dummy.updateMatrix();
        lampMesh.setMatrixAt(vi * 2 + li, dummy.matrix);

        dummy.position.set(lx + (li ? -0.9 : 0.9), -7.1, vz);
        dummy.scale.set(1.4, 0.16, 0.36);
        dummy.updateMatrix();
        lampGlows.setMatrixAt(vi * 2 + li, dummy.matrix);
      });
    }
    [deckMesh, pierMesh, pierCapMesh, paraMesh, lampMesh, lampGlows].forEach(function(m) {
      m.frustumCulled = false;
      cityRoot.add(m);
    });

    // ---------- 2A. Under-Viaduct Garden Park, Ivy Piers, Water Fountain & Bollards (image_8.png) ----------
    var parkGroup = new T.Group();
    cityRoot.add(parkGroup);
    // Landscaped park lawn + curved stone plaza east of arterial road
    E.box(parkGroup, E.M(0x2f5e24), 24, 0.10, 118, 25.5, -13.95, 0);
    E.box(parkGroup, E.M(0xa69a86), 4.2, 0.12, 110, 21.5, -13.93, 0);
    E.box(parkGroup, E.M(0xa69a86), 18.0, 0.12, 3.6, 23.0, -13.93, 0);

    // Ivy-wrapped piers & warm uplight collars on 7 piers in park stretch (z = -54..+54)
    var ivyMat = E.M(0x26541e);
    var uplightMat = new T.MeshLambertMaterial({ color: 0xffe896, emissive: 0xffc84a, emissiveIntensity: 0.35 });
    var ivyArr = [], upArr = [];
    [-54, -36, -18, 0, 18, 36, 54].forEach(function(pz) {
      ivyArr.push({ w: 2.32, h: 6.4, d: 2.32, x: -2.2, y: -10.8, z: pz });
      upArr.push({ w: 2.52, h: 0.25, d: 2.52, x: -2.2, y: -13.68, z: pz });
    });
    E.addBatched(parkGroup, ivyArr, ivyMat);
    E.addBatched(parkGroup, upArr, uplightMat);

    // Tiered Circular Water Fountain with glowing water jets!
    var fBasin = new T.Mesh(new T.CylinderGeometry(4.4, 4.7, 0.72, 20), E.M(0x888276));
    fBasin.position.set(22.5, -13.56, 0);
    parkGroup.add(fBasin);
    var fWaterMat = new T.MeshBasicMaterial({ color: 0x3ec0e8 });
    var fWater = new T.Mesh(new T.CylinderGeometry(3.85, 3.85, 0.76, 20), fWaterMat);
    fWater.position.set(22.5, -13.55, 0);
    parkGroup.add(fWater);
    var fCol = new T.Mesh(new T.CylinderGeometry(0.6, 0.9, 2.2, 12), E.M(0xa29c90));
    fCol.position.set(22.5, -12.6, 0);
    parkGroup.add(fCol);
    var fJetMat = new T.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.85 });
    var fJets = [];
    for (var fj = 0; fj < 4; fj++) {
      var jAng = fj * Math.PI / 2;
      var jt = new T.Mesh(new T.ConeGeometry(0.32, 2.6, 8), fJetMat);
      jt.position.set(22.5 + Math.cos(jAng) * 1.4, -12.0, Math.sin(jAng) * 1.4);
      parkGroup.add(jt);
      fJets.push(jt);
    }

    // Garden Bollard Lamps & Low Rich Flowerbeds
    var bolArr = [], bolGlowArr = [], flwArr = [], mulchArr = [];
    for (var fz = -46; fz <= 46; fz += 9) {
      bolArr.push({ w: 0.16, h: 0.95, d: 0.16, x: 18.8, y: -13.45, z: fz });
      bolGlowArr.push({ w: 0.18, h: 0.24, d: 0.18, x: 18.8, y: -12.88, z: fz });
      mulchArr.push({ w: 2.1, h: 0.14, d: 3.8, x: 26.8, y: -13.86, z: fz });
      flwArr.push({ w: 1.5, h: 0.26, d: 3.1, x: 26.8, y: -13.68, z: fz });
    }
    E.addBatched(parkGroup, bolArr, E.M(0x22262c));
    E.addBatched(parkGroup, bolGlowArr, uplightMat);
    E.addBatched(parkGroup, mulchArr, E.M(0x473425));
    E.addBatched(parkGroup, flwArr, E.M(0xb82e5c));

    // ---------- 2B. Modern Timber-Glass Courtyard Tech Campus & Pond (image_2.png & image_3.png) ----------
    var campusGroup = new T.Group();
    campusGroup.position.set(-46, -14.0, -90);
    cityRoot.add(campusGroup);
    E.box(campusGroup, E.M(0x4b743c), 44, 0.16, 68, 0, 0.08, 0);
    E.box(campusGroup, E.M(0x9a968c), 16, 0.20, 26, 0, 0.10, 0); // courtyard stone plaza
    E.box(campusGroup, E.M(0x3b7c88), 10, 0.22, 14, -4, 0.12, 22); // campus reflective pond
    // L-shaped timber & stone courtyard buildings with green roofs!
    var woodMat = E.M(0xa47449);
    var glassCurtMat = new T.MeshStandardMaterial({ color: 0x3f6478, metalness: 0.55, roughness: 0.18, envMap: E.getEnvMap(), envMapIntensity: 1.1 });
    E.addBatched(campusGroup, [
      { w: 26, h: 4.5, d: 9.5, x: -2, y: 2.25, z: -18 },
      { w: 9.5, h: 4.5, d: 24, x: -10.5, y: 2.25, z: -4 },
      { w: 9.5, h: 4.5, d: 20, x: 6.5, y: 2.25, z: -2 }
    ], E.M(0xb5ad9c));
    E.addBatched(campusGroup, [
      { w: 26.4, h: 8.0, d: 9.8, x: -2, y: 8.4, z: -18 },
      { w: 9.8, h: 8.0, d: 24.4, x: -10.5, y: 8.4, z: -4 },
      { w: 9.8, h: 8.0, d: 20.4, x: 6.5, y: 8.4, z: -2 }
    ], woodMat);
    E.addBatched(campusGroup, [
      { w: 26.8, h: 6.2, d: 10.0, x: -2, y: 8.4, z: -18 },
      { w: 10.0, h: 6.2, d: 24.8, x: -10.5, y: 8.4, z: -4 }
    ], glassCurtMat);
    E.addBatched(campusGroup, [
      { w: 25.0, h: 0.5, d: 8.6, x: -2, y: 12.6, z: -18 },
      { w: 8.6, h: 0.5, d: 23.0, x: -10.5, y: 12.6, z: -4 },
      { w: 8.6, h: 0.5, d: 19.0, x: 6.5, y: 12.6, z: -2 }
    ], E.M(0x46783a)); // lush eco green roofs (image_3.png!)

    // ---------- 2C. Grand Circus Big Top & City Zoo Landmark (image_5.png) ----------
    var circusGroup = new T.Group();
    circusGroup.position.set(42, -14.0, -118);
    cityRoot.add(circusGroup);
    E.box(circusGroup, E.M(0xc4ac90), 42, 0.16, 68, 0, 0.08, 0); // plaza

    var tentTexObj = E.makeCanvasTex(512, 256, function(tg) {
      for (var s = 0; s < 16; s++) {
        tg.fillStyle = (s % 2 === 0) ? '#c82828' : '#f4f0e8';
        tg.fillRect(s * 32, 0, 32, 256);
      }
    });
    var tentMat = new T.MeshLambertMaterial({ map: tentTexObj.tex });
    var tentWall = new T.Mesh(new T.CylinderGeometry(11.0, 11.4, 5.2, 24), tentMat);
    tentWall.position.set(0, 2.6, -12);
    circusGroup.add(tentWall);
    var tentRoof = new T.Mesh(new T.ConeGeometry(11.8, 10.5, 24), tentMat);
    tentRoof.position.set(0, 10.4, -12);
    circusGroup.add(tentRoof);
    E.box(circusGroup, E.M(0xe6b830), 0.35, 3.2, 0.35, 0, 16.5, -12); // flagpole spire
    // Carousel canopy beside circus
    var carRoof = new T.Mesh(new T.ConeGeometry(4.2, 3.2, 16), tentMat);
    carRoof.position.set(-12, 5.2, -4);
    circusGroup.add(carRoof);
    E.box(circusGroup, E.M(0xf2e4c8), 6.2, 3.6, 6.2, -12, 1.8, -4);

    // City Zoo Arched Timber Gate + Pond + Elephant & Giraffe silhouettes
    var zooSignObj = E.makeCanvasTex(256, 84, function(zg) {
      zg.fillStyle = '#4e3522'; zg.fillRect(0, 0, 256, 84);
      zg.strokeStyle = '#d4a656'; zg.lineWidth = 5; zg.strokeRect(4, 4, 248, 76);
      zg.fillStyle = '#ffe6aa'; zg.font = '800 38px system-ui, sans-serif';
      zg.textAlign = 'center'; zg.textBaseline = 'middle';
      zg.fillText('CITY ZOO', 128, 42);
    });
    E.addBatched(circusGroup, [
      { w: 1.4, h: 6.2, d: 1.4, x: -4.2, y: 3.1, z: 10 },
      { w: 1.4, h: 6.2, d: 1.4, x: 4.2, y: 3.1, z: 10 },
      { w: 10.2, h: 2.2, d: 1.6, x: 0, y: 6.2, z: 10 }
    ], E.M(0x6e4b30));
    var zooSign = new T.Mesh(new T.PlaneGeometry(5.6, 1.8), new T.MeshBasicMaterial({ map: zooSignObj.tex, side: T.DoubleSide }));
    zooSign.position.set(0, 6.2, 10.9);
    circusGroup.add(zooSign);
    E.box(circusGroup, E.M(0x467438), 28, 0.22, 22, 2, 0.12, 24); // zoo grass
    E.box(circusGroup, E.M(0x3a7a88), 10, 0.25, 8, -7, 0.14, 22); // zoo pond
    // Elephant & Giraffe silhouettes
    E.addBatched(circusGroup, [
      { w: 3.2, h: 2.3, d: 1.8, x: 6, y: 2.0, z: 24 },
      { w: 0.7, h: 1.2, d: 0.7, x: 4.9, y: 0.7, z: 23.4 },
      { w: 0.7, h: 1.2, d: 0.7, x: 7.1, y: 0.7, z: 24.6 }
    ], E.M(0x6d6e70));
    E.addBatched(circusGroup, [
      { w: 1.9, h: 1.3, d: 0.9, x: 11.5, y: 2.8, z: 20 },
      { w: 0.5, h: 3.8, d: 0.5, x: 10.8, y: 5.0, z: 20 },
      { w: 0.35, h: 2.2, d: 0.35, x: 11.0, y: 1.1, z: 19.8 },
      { w: 0.35, h: 2.2, d: 0.35, x: 12.1, y: 1.1, z: 20.2 }
    ], E.M(0xc99c4c));

    // ---------- 2D. Pune Urban Buildings, Palm & Shade Trees (Instanced!) ----------
    var bldPerRow = 4;
    var bldCount = vSteps * bldPerRow;
    var bldMat = new T.MeshLambertMaterial({ color: 0xffffff });
    var bldMesh = new T.InstancedMesh(E.BG, bldMat, bldCount);
    var winGlowMat = new T.MeshLambertMaterial({ color: 0x3b4d5e, emissive: 0xffd27d, emissiveIntensity: 0.08 });
    var winMesh = new T.InstancedMesh(E.BG, winGlowMat, bldCount * 3);
    var treeTrunks = new T.InstancedMesh(new T.CylinderGeometry(0.24, 0.34, 3.2, 6), E.M(0x4d3a2a), vSteps * 2);
    var treeCrowns = new T.InstancedMesh(new T.SphereGeometry(2.8, 8, 6), E.M(0xffffff), vSteps * 2);

    var bldPalette = [0xe4d9c8, 0xc98f74, 0xd8d8d6, 0xa8bac9, 0xefe6b8, 0xc4b7a6, 0xb8c5b4];
    var bi = 0, wi = 0, ti = 0;

    for (var zi = 0; zi < vSteps; zi++) {
      var bz = 270 - zi * 18;
      var modZ = ((bz % 360) + 360) % 360;
      [-1, 1].forEach(function(sd) {
        for (var k = 0; k < 2; k++) {
          var q = D.hashSeed(modZ * 0.13 + sd * 7 + k * 31);
          var bh = 8 + q * q * 46;
          var bw = 9 + D.hashSeed(q * 19) * 6;
          var bd = 10 + D.hashSeed(q * 23) * 5;
          var bx = -2.2 + sd * (28 + k * 32 + q * 16);
          // Clear space for PCMC Concourse/Neighbourhood, Garden Park, Tech Campus & Circus/Zoo landmarks!
          var hideBld = (bz > -48 && bz < 58 && k === 0) ||
                        (bz > -62 && bz < 62 && sd > 0 && k === 0) ||
                        (bz > -128 && bz < -52 && sd < 0) ||
                        (bz > -162 && bz < -78 && sd > 0);
          dummy.rotation.set(0, 0, 0);
          dummy.position.set(bx, hideBld ? -120 : -14 + bh / 2, bz);
          dummy.scale.set(hideBld ? 0.01 : bw, hideBld ? 0.01 : bh, hideBld ? 0.01 : bd);
          dummy.updateMatrix();
          bldMesh.setMatrixAt(bi, dummy.matrix);
          colTmp.setHex(bldPalette[Math.floor(q * 50) % bldPalette.length]);
          bldMesh.setColorAt(bi, colTmp);
          bi++;

          for (var tier = 0; tier < 3; tier++) {
            var wy = -14 + bh * (0.28 + tier * 0.26);
            dummy.position.set(bx, hideBld ? -120 : wy, bz);
            dummy.scale.set(hideBld ? 0.01 : bw + 0.14, hideBld ? 0.01 : Math.min(2.2, bh * 0.12), hideBld ? 0.01 : bd + 0.14);
            dummy.updateMatrix();
            winMesh.setMatrixAt(wi++, dummy.matrix);
          }
        }
        var qt = D.hashSeed(modZ * 0.19 + sd * 13);
        var tx = -2.2 + sd * (16.5 + qt * 4.5);
        var tz = bz + qt * 9;
        dummy.position.set(tx, -12.4, tz);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        treeTrunks.setMatrixAt(ti, dummy.matrix);

        dummy.position.set(tx, -9.8, tz);
        dummy.scale.set(0.9 + qt * 0.45, 0.9 + qt * 0.35, 0.9 + qt * 0.45);
        dummy.updateMatrix();
        treeCrowns.setMatrixAt(ti, dummy.matrix);
        colTmp.setHex(qt > 0.5 ? 0x3f6e34 : 0x528244);
        treeCrowns.setColorAt(ti, colTmp);
        ti++;
      });
    }
    bldMesh.instanceColor.needsUpdate = true;
    treeCrowns.instanceColor.needsUpdate = true;
    [bldMesh, winMesh, treeTrunks, treeCrowns].forEach(function(m) {
      m.frustumCulled = false;
      cityRoot.add(m);
    });

    // ---------- 2E. Moving Ground Traffic: Pune Auto-Rickshaws, Cars, Buses, Bikes + Night Lights (image_6 & image_7!) ----------
    var trafficItems = [];
    var nCars = 20, nAutos = 14, nBuses = 6, nBikes = 14;
    var nTotalVeh = nCars + nAutos + nBuses + nBikes;
    var carBodyInst = new T.InstancedMesh(E.BG, new T.MeshLambertMaterial({ color: 0xffffff }), nCars);
    var carRoofInst = new T.InstancedMesh(E.BG, E.M(0xd4dde6), nCars);
    var autoLowInst = new T.InstancedMesh(E.BG, E.M(0x16181c), nAutos);
    var autoTopInst = new T.InstancedMesh(E.BG, E.M(0xf2c21a), nAutos);
    var busBodyInst = new T.InstancedMesh(E.BG, E.M(0xd93832), nBuses);
    var bikeInst = new T.InstancedMesh(E.BG, E.M(0x283242), nBikes);
    var headLtMat = new T.MeshBasicMaterial({ color: 0xfff8d8 });
    var tailLtMat = new T.MeshBasicMaterial({ color: 0xff2c2c });
    var vehHeadInst = new T.InstancedMesh(E.BG, headLtMat, nTotalVeh);
    var vehTailInst = new T.InstancedMesh(E.BG, tailLtMat, nTotalVeh);

    var carPalette = [0xe8eaed, 0x3b4d66, 0xa83834, 0x454a52, 0x7a92a8, 0xcabca4];
    var lanesW = [-14.2, -10.9, -7.6]; // heading +Z
    var lanesE = [3.1, 6.4, 9.7];      // heading -Z
    var vIdx = 0;

    for (var vc = 0; vc < nCars; vc++) {
      var east = vc % 2 === 0;
      var laneX = east ? lanesE[vc % 3] : lanesW[vc % 3];
      colTmp.setHex(carPalette[vc % carPalette.length]);
      carBodyInst.setColorAt(vc, colTmp);
      trafficItems.push({ kind: 'car', ki: vc, vi: vIdx++, laneX: laneX, dirZ: east ? -1 : 1, z0: (vc * 36) % 720 - 360, spd: 2.0 + (vc % 4) * 0.22 });
    }
    carBodyInst.instanceColor.needsUpdate = true;

    for (var va = 0; va < nAutos; va++) {
      var eastA = va % 2 === 1;
      var laneXA = eastA ? lanesE[va % 3] : lanesW[va % 3];
      trafficItems.push({ kind: 'auto', ki: va, vi: vIdx++, laneX: laneXA, dirZ: eastA ? -1 : 1, z0: (va * 51 + 14) % 720 - 360, spd: 1.85 + (va % 4) * 0.16 });
    }
    for (var vb = 0; vb < nBuses; vb++) {
      var eastB = vb % 2 === 0;
      var laneXB = eastB ? lanesE[2] : lanesW[0];
      trafficItems.push({ kind: 'bus', ki: vb, vi: vIdx++, laneX: laneXB, dirZ: eastB ? -1 : 1, z0: (vb * 118 + 30) % 720 - 360, spd: 1.75 + (vb % 3) * 0.15 });
    }
    for (var vk = 0; vk < nBikes; vk++) {
      var eastK = vk % 2 === 0;
      var laneXK = eastK ? lanesE[vk % 3] + 0.8 : lanesW[vk % 3] - 0.8;
      trafficItems.push({ kind: 'bike', ki: vk, vi: vIdx++, laneX: laneXK, dirZ: eastK ? -1 : 1, z0: (vk * 48 + 7) % 720 - 360, spd: 2.25 + (vk % 4) * 0.20 });
    }
    [carBodyInst, carRoofInst, autoLowInst, autoTopInst, busBodyInst, bikeInst, vehHeadInst, vehTailInst].forEach(function(m) {
      m.frustumCulled = false;
      cityRoot.add(m);
    });

    // Animated Turquoise Coastal Cove / Mula-Mutha River with sparkling wave crests & cliff banks (image_4.png!)
    var riverUniforms = { uTime: { value: 0 }, uColor: { value: new T.Color(0x1e7c94) } };
    var riverMat = new T.ShaderMaterial({
      uniforms: riverUniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform float uTime; uniform vec3 uColor; varying vec2 vUv;',
        'void main() {',
        '  float w = sin(vUv.x * 54.0 + uTime * 2.4) * 0.055 + cos(vUv.y * 26.0 - uTime * 1.8) * 0.04;',
        '  float foam = smoothstep(0.065, 0.09, w);',
        '  vec3 base = mix(uColor, vec3(0.14, 0.56, 0.68), smoothstep(0.0, 0.5, vUv.y));',
        '  gl_FragColor = vec4(mix(base + vec3(w * 0.4, w * 0.8, w), vec3(0.92, 0.98, 1.0), foam * 0.65), 1.0);',
        '}'
      ].join('\n')
    });
    var river = new T.Group();
    var rWater = new T.Mesh(new T.PlaneGeometry(1100, 120), riverMat);
    rWater.rotation.x = -Math.PI / 2;
    river.add(rWater);
    // Rocky sandy cliff headlands framing water crossing
    E.addBatched(river, [
      { w: 46, h: 12, d: 28, x: -58, y: 5.5, z: -58 },
      { w: 38, h: 10, d: 22, x: -34, y: 4.5, z: 58 },
      { w: 54, h: 14, d: 30, x: 56, y: 6.5, z: -56 },
      { w: 44, h: 9, d: 24, x: 46, y: 4.2, z: 60 }
    ], E.M(0x9b896a));
    river.position.set(0, -13.6, -10800);
    E.scene.add(river);

    // ---------- 3. Underground Tunnel System + Concrete Portal ----------
    var tunRoot = new T.Group();
    E.scene.add(tunRoot);

    var portalGroup = new T.Group();
    E.addBatched(portalGroup, [
      { w: 1.2, h: 8.5, d: 42, x: -8.2, y: 2.2, z: 0 },
      { w: 1.2, h: 8.5, d: 42, x: 3.8, y: 2.2, z: 0 },
      { w: 13.2, h: 2.6, d: 22, x: -2.2, y: 7.2, z: -10 }
    ], E.M(0x7c7870));
    E.box(portalGroup, E.M(0xffb020, { basic: true }), 9.5, 0.35, 0.3, -2.2, 6.0, 1.2);
    E.scene.add(portalGroup);

    var tunCount = 54;
    E.box(tunRoot, E.M(0x14151b, { side: T.BackSide }), 21.0, 10.5, 340, -2.2, 4.0, -162);
    var ringGeo = new T.TorusGeometry(6.3, 0.42, 6, 20, Math.PI * 1.26);
    var tunRings = new T.InstancedMesh(ringGeo, E.M(0x65625c), tunCount);
    var tunLights = new T.InstancedMesh(E.BG, E.M(0xfff1c4, { basic: true }), tunCount);

    for (var ti2 = 0; ti2 < tunCount; ti2++) {
      var tz2 = -ti2 * 6;
      dummy.position.set(-2.2, 1.5, tz2);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, -Math.PI / 8);
      dummy.updateMatrix();
      tunRings.setMatrixAt(ti2, dummy.matrix);

      dummy.position.set(3.5, 2.8, tz2);
      dummy.scale.set(0.14, 0.24, 1.4);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      tunLights.setMatrixAt(ti2, dummy.matrix);
    }
    tunRings.frustumCulled = false;
    tunLights.frustumCulled = false;
    tunRoot.add(tunRings);
    tunRoot.add(tunLights);

    // ---------- 4. Trackside ATC Block Signals ----------
    var signals = [];
    var sigPoleMat = E.M(0x3a3f48);
    var sigGeo = new T.SphereGeometry(0.10, 7, 6);
    for (var si = 0; si < 4; si++) {
      var sg = new T.Group();
      E.addBatched(sg, [
        { w: 0.14, h: 4.2, d: 0.14, x: 1.9, y: 1.9, z: 0 },
        { w: 0.36, h: 0.96, d: 0.22, x: 1.9, y: 3.6, z: 0 }
      ], sigPoleMat);
      var lRed = new T.Mesh(sigGeo, new T.MeshBasicMaterial({ color: 0x331111 }));
      var lYel = new T.Mesh(sigGeo, new T.MeshBasicMaterial({ color: 0x332808 }));
      var lGrn = new T.Mesh(sigGeo, new T.MeshBasicMaterial({ color: 0x22ff66 }));
      lRed.position.set(1.9, 3.88, 0.12);
      lYel.position.set(1.9, 3.60, 0.12);
      lGrn.position.set(1.9, 3.32, 0.12);
      sg.add(lRed); sg.add(lYel); sg.add(lGrn);
      E.scene.add(sg);
      signals.push({ g: sg, r: lRed.material, y: lYel.material, gr: lGrn.material });
    }

    // ---------- 5. High-Graphic Station Textures (Granite Tiles, Tactile Dots, Roof Deck) ----------
    var graniteTex = E.makeCanvasTex(512, 512, function(g) {
      g.fillStyle = '#9aa0a8';
      g.fillRect(0, 0, 512, 512);
      // Grid tile seams
      g.strokeStyle = 'rgba(45, 50, 60, 0.28)';
      g.lineWidth = 3;
      for (var t = 0; t <= 512; t += 128) {
        g.beginPath(); g.moveTo(t, 0); g.lineTo(t, 512); g.stroke();
        g.beginPath(); g.moveTo(0, t); g.lineTo(512, t); g.stroke();
      }
      for (var i = 0; i < 1800; i++) {
        var gx = (i * 193) % 512, gy = (i * 277) % 512;
        g.fillStyle = (i % 3 === 0) ? 'rgba(255,255,255,0.20)' : 'rgba(30,34,42,0.16)';
        g.fillRect(gx, gy, 2, 2);
      }
    }, 2, 26);
    var graniteMat = new T.MeshLambertMaterial({ map: graniteTex.tex });

    var tactileTex = E.makeCanvasTex(64, 256, function(g) {
      g.fillStyle = '#ebb814';
      g.fillRect(0, 0, 64, 256);
      for (var y = 12; y < 256; y += 24) {
        for (var x = 12; x < 64; x += 20) {
          g.fillStyle = '#cfa008';
          g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#ffd84d';
          g.beginPath(); g.arc(x - 1, y - 1, 3, 0, Math.PI * 2); g.fill();
        }
      }
    }, 1, 90);
    var tactileMat = new T.MeshLambertMaterial({ map: tactileTex.tex });

    // Single-sided laminated glass balustrade / PSD material (zero box flicker!)
    var platGlassMat = new T.MeshStandardMaterial({
      color: 0x9ac6d4, metalness: 0.30, roughness: 0.08, envMap: E.getEnvMap(), envMapIntensity: 1.4,
      transparent: true, opacity: 0.28, depthWrite: false, side: T.DoubleSide
    });

    // ---------- 6. Batched & Pooled 2-Slot Stations ----------
    var stationPool = [];
    var L_LEN = 104, MID_Z = 32;

    function createStationSlot(slotIdx) {
      var g = new T.Group();
      E.scene.add(g);

      var lineAccentMat = new T.MeshStandardMaterial({ color: 0x8a3fae, roughness: 0.35 });
      var concDeckMat = E.M(0x9ca2a8);
      var copingMat = E.M(0x5d6268);
      var steelColMat = E.M(0xd7dbe0, { pbr: true, metal: 0.65, rough: 0.28, env: 1.1 });
      var whitePillarMat = E.M(0xebedf0);
      var fireBoxMat = E.M(0xc62828);
      var benchMat = E.M(0x474e58);
      var roofLedMat = E.M(0xfffaf0, { basic: true });

      var elevGroup = new T.Group();
      var ugGroup = new T.Group();
      g.add(elevGroup);
      g.add(ugGroup);

      var sDeck = [], sAccent = [], sCoping = [], sBench = [], sFire = [];
      var eSteel = [], ePillar = [], eRib = [], eRoof = [], eSkylight = [];
      var uWall = [], uCeil = [], uLed = [], uFrame = [];

      [[1.58, 1], [-5.98, -1]].forEach(function(e) {
        var x = e[0], sd = e[1];
        // Concrete deck body (y=-0.20..0.91) + granite tile top (0.915) + tactile blister strip + 10cm train gap coping!
        sDeck.push({ w: 4.84, h: 1.11, d: L_LEN, x: x + sd * 2.42, y: 0.355, z: MID_Z });
        var tilePlane = new T.Mesh(new T.PlaneGeometry(3.96, L_LEN), graniteMat);
        tilePlane.rotation.x = -Math.PI / 2;
        tilePlane.position.set(x + sd * 2.86, 0.915, MID_Z);
        tilePlane.receiveShadow = true;
        g.add(tilePlane);

        var tacPlane = new T.Mesh(new T.PlaneGeometry(0.44, L_LEN), tactileMat);
        tacPlane.rotation.x = -Math.PI / 2;
        tacPlane.position.set(x + sd * 0.72, 0.918, MID_Z);
        g.add(tacPlane);

        sAccent.push({ w: 0.08, h: 0.48, d: L_LEN, x: x - sd * 0.03, y: 0.64, z: MID_Z });
        sCoping.push({ w: 0.50, h: 0.04, d: L_LEN, x: x + sd * 0.25, y: 0.916, z: MID_Z });

        // Single-sided laminated glass balustrade (open doorway for east skywalk at sd > 0, z = 29.4..34.6!)
        if (sd > 0) {
          var bgA = new T.Mesh(new T.PlaneGeometry(49.4, 1.12), platGlassMat);
          bgA.rotation.y = Math.PI / 2; bgA.position.set(x + sd * 4.64, 1.48, 4.7); elevGroup.add(bgA);
          var bgB = new T.Mesh(new T.PlaneGeometry(49.4, 1.12), platGlassMat);
          bgB.rotation.y = Math.PI / 2; bgB.position.set(x + sd * 4.64, 1.48, 59.3); elevGroup.add(bgB);
          eSteel.push({ w: 0.09, h: 0.07, d: 49.4, x: x + sd * 4.64, y: 2.08, z: 4.7 });
          eSteel.push({ w: 0.09, h: 0.07, d: 49.4, x: x + sd * 4.64, y: 2.08, z: 59.3 });
          eSteel.push({ w: 0.09, h: 0.06, d: 49.4, x: x + sd * 4.64, y: 0.94, z: 4.7 });
          eSteel.push({ w: 0.09, h: 0.06, d: 49.4, x: x + sd * 4.64, y: 0.94, z: 59.3 });
        } else {
          var balGlass = new T.Mesh(new T.PlaneGeometry(L_LEN, 1.12), platGlassMat);
          balGlass.rotation.y = Math.PI / 2;
          balGlass.position.set(x + sd * 4.64, 1.48, MID_Z);
          elevGroup.add(balGlass);
          eSteel.push({ w: 0.09, h: 0.07, d: L_LEN, x: x + sd * 4.64, y: 2.08, z: MID_Z });
          eSteel.push({ w: 0.09, h: 0.06, d: L_LEN, x: x + sd * 4.64, y: 0.94, z: MID_Z });
        }

        [8, 28, 48, 66].forEach(function(bz) {
          sBench.push({ w: 0.60, h: 0.44, d: 2.4, x: x + sd * 3.84, y: 1.135, z: bz });
        });
        for (var pz = -16; pz <= 80; pz += 8) {
          // Pillars anchored cleanly from granite deck top (0.915) straight up to canopy girder (6.65); skip P1 skywalk mouth!
          if (!(sd > 0 && pz === 32)) {
            ePillar.push({ w: 0.42, h: 5.74, d: 0.46, x: x + sd * 4.64, y: 3.785, z: pz });
          }
          if (pz === 16 || pz === 48) {
            sFire.push({ w: 0.08, h: 0.42, d: 0.30, x: x + sd * 4.40, y: 2.2, z: pz });
          }
          // Balustrade stanchion posts
          if (!(sd > 0 && pz + 4 > 29 && pz + 4 < 35)) {
            eSteel.push({ w: 0.07, h: 1.16, d: 0.07, x: x + sd * 4.64, y: 1.50, z: pz + 4 });
          }
        }
      });

      // Curved Barrel-Vault Arched Steel Canopy + Concentric Instanced Arch Ribs (rotate geometry BEFORE scaling!)
      var archGeo = new T.CylinderGeometry(11.4, 11.4, L_LEN, 18, 1, true, -0.85, 1.70);
      archGeo.rotateX(-Math.PI / 2);
      var archShell = new T.Mesh(archGeo, E.M(0x6e7680, { side: T.DoubleSide }));
      archShell.scale.set(1.0, 0.44, 1.0);
      archShell.position.set(-2.2, 3.24, MID_Z);
      elevGroup.add(archShell);

      var ribGeo = new T.TorusGeometry(11.28, 0.14, 6, 18, 1.70);
      ribGeo.rotateZ(Math.PI / 2 - 0.85);
      var ribInst = new T.InstancedMesh(ribGeo, E.M(0xc8ced6), 13);
      var ribIdx = 0;
      for (var rz = -16; rz <= 80; rz += 8) {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(-2.2, 3.24, rz);
        dummy.scale.set(1.0, 0.44, 1.0);
        dummy.updateMatrix();
        ribInst.setMatrixAt(ribIdx++, dummy.matrix);
        eRib.push({ w: 17.2, h: 0.24, d: 0.24, x: -2.2, y: 6.56, z: rz });
      }
      ribInst.instanceMatrix.needsUpdate = true;
      elevGroup.add(ribInst);
      [-10.62, -6.2, 1.8, 6.22].forEach(function(lx) {
        eSteel.push({ w: 0.22, h: 0.22, d: L_LEN, x: lx, y: 6.56, z: MID_Z });
      });
      [-6.8, -3.8, -0.6, 2.4].forEach(function(lx) {
        var dxv = lx + 2.2;
        var sy = 3.24 + 0.44 * Math.sqrt(Math.max(0, 11.4 * 11.4 - dxv * dxv)) - 0.04;
        eSkylight.push({ w: 0.14, h: 0.05, d: L_LEN - 4, x: lx, y: sy, z: MID_Z });
      });

      // Elevated Skywalk Pedestrian Footbridge + Enclosed Side Staircase reaching East Sidewalk (y=-13.93)
      eSteel.push({ w: 8.6, h: 0.28, d: 5.2, x: 10.6, y: 0.88, z: 32 });
      eRoof.push({ w: 8.8, h: 0.18, d: 5.4, x: 10.6, y: 3.65, z: 32 });
      eSteel.push({ w: 2.8, h: 0.28, d: 22.3, x: 14.2, y: -6.5, z: 42.4, rx: 0.73 }); // top meets deck at z=34.1, bottom hits sidewalk -13.93
      eSteel.push({ w: 0.55, h: 14.8, d: 0.55, x: 14.2, y: -6.5, z: 32 }); // skywalk street pier
      var swGlass = new T.Mesh(new T.PlaneGeometry(8.4, 2.6), platGlassMat);
      swGlass.position.set(10.6, 2.3, 34.6);
      elevGroup.add(swGlass);
      var swGlassB = new T.Mesh(new T.PlaneGeometry(8.4, 2.6), platGlassMat);
      swGlassB.position.set(10.6, 2.3, 29.4);
      elevGroup.add(swGlassB);

      // Bold Glowing Exterior Station Fascia Sign ("पुणे मेट्रो") flush on station fascia (image_7!)
      var extSignObj = E.makeCanvasTex(512, 112, function(eg) {
        eg.fillStyle = '#242a46'; eg.fillRect(0, 0, 512, 112);
        eg.strokeStyle = '#9aa8f8'; eg.lineWidth = 4; eg.strokeRect(4, 4, 504, 104);
        E.drawPuneMetroLogo(eg, 60, 56, 30, false, '#ffffff');
        eg.fillStyle = '#eef2ff'; eg.textAlign = 'left'; eg.textBaseline = 'middle';
        eg.font = '800 42px system-ui, sans-serif'; eg.fillText('पुणे मेट्रो', 112, 46);
        eg.font = '700 22px system-ui, sans-serif'; eg.fillStyle = '#cad4ff';
        eg.fillText('PUNE METRO', 112, 82);
      });
      var extFascia = new T.Mesh(new T.PlaneGeometry(6.8, 1.48), new T.MeshBasicMaterial({ map: extSignObj.tex }));
      extFascia.position.set(6.48, 0.35, -14);
      extFascia.rotation.y = Math.PI / 2;
      elevGroup.add(extFascia);
      var extFasciaFront = new T.Mesh(new T.PlaneGeometry(4.8, 1.08), new T.MeshBasicMaterial({ map: extSignObj.tex }));
      extFasciaFront.position.set(4.0, 0.35, -20.06);
      extFasciaFront.rotation.y = Math.PI;
      elevGroup.add(extFasciaFront);

      // Underground Cavern
      uWall.push({ w: 0.5, h: 6.8, d: L_LEN, x: -11.0, y: 3.6, z: MID_Z });
      uWall.push({ w: 0.5, h: 6.8, d: L_LEN, x: 6.6, y: 3.6, z: MID_Z });
      uCeil.push({ w: 18.0, h: 0.6, d: L_LEN, x: -2.2, y: 6.9, z: MID_Z });
      for (var uz = -14; uz <= 78; uz += 8) {
        uLed.push({ w: 11.5, h: 0.12, d: 1.4, x: -2.2, y: 6.52, z: uz });
      }
      [-20, 84].forEach(function(ez) {
        uFrame.push({ w: 4.5, h: 6.8, d: 0.6, x: -8.8, y: 3.6, z: ez });
        uFrame.push({ w: 4.5, h: 6.8, d: 0.6, x: 4.4, y: 3.6, z: ez });
      });

      // Unbroken Single-Sided Glass Platform Screen Doors (PSDs) along x = 1.56 (sliding leaves offset to 1.52!)
      var psdDoors = [];
      var psdEdges = [-12];
      [13.0, 35.6, 58.2].forEach(function(cz) {
        [-7.1, 0, 7.1].forEach(function(o) {
          var dz = cz + o;
          psdEdges.push(dz - 0.82, dz + 0.82);
          uFrame.push({ w: 0.14, h: 0.28, d: 1.72, x: 1.56, y: 3.06, z: dz });
          [-1, 1].forEach(function(sign) {
            var leaf = new T.Mesh(new T.PlaneGeometry(0.76, 2.04), platGlassMat);
            leaf.rotation.y = Math.PI / 2;
            leaf.position.set(1.52, 1.96, dz + sign * 0.39);
            ugGroup.add(leaf);
            psdDoors.push({ m: leaf, z: dz, sign: sign });
          });
        });
      });
      psdEdges.push(78);
      for (var pei = 0; pei < psdEdges.length; pei += 2) {
        var pa = psdEdges[pei], pb = psdEdges[pei + 1], pLen = pb - pa, pMid = (pa + pb) / 2;
        if (pLen > 0.2) {
          var fg = new T.Mesh(new T.PlaneGeometry(pLen, 2.08), platGlassMat);
          fg.rotation.y = Math.PI / 2;
          fg.position.set(1.56, 1.96, pMid);
          ugGroup.add(fg);
          uFrame.push({ w: 0.09, h: 0.14, d: pLen, x: 1.56, y: 3.06, z: pMid });
          uFrame.push({ w: 0.08, h: 2.15, d: 0.08, x: 1.56, y: 2.00, z: pa });
          uFrame.push({ w: 0.08, h: 2.15, d: 0.08, x: 1.56, y: 2.00, z: pb });
        }
      }
      uFrame.push({ w: 0.12, h: 0.08, d: 90, x: 1.56, y: 3.22, z: 33 });

      E.addBatched(g, sDeck, concDeckMat, { receive: true });
      E.addBatched(g, sAccent, lineAccentMat);
      E.addBatched(g, sCoping, copingMat);
      E.addBatched(g, sBench, benchMat);
      E.addBatched(g, sFire, fireBoxMat);

      E.addBatched(elevGroup, eSteel, steelColMat);
      E.addBatched(elevGroup, ePillar, whitePillarMat);
      E.addBatched(elevGroup, eRib, E.M(0xc6ccd2));
      E.addBatched(elevGroup, eRoof, E.M(0x7c848a));
      E.addBatched(elevGroup, eSkylight, roofLedMat);

      E.addBatched(ugGroup, uWall, E.M(0x3a3d45));
      E.addBatched(ugGroup, uCeil, E.M(0x474a54));
      E.addBatched(ugGroup, uLed, roofLedMat);
      E.addBatched(ugGroup, uFrame, E.M(0x282a30));

      // Authentic Hanging Charcoal-Navy Station Signboard with Pune Metro Emblem (matching image.png!)
      var nameState = { mr: 'पीसीएमसी', en: 'PCMC', termMr: 'स्वारगेट', termEn: 'Swargate', edge: '#8a3fae' };
      var signObj = E.makeCanvasTex(640, 148, function(sg) {
        sg.fillStyle = '#242736';
        sg.fillRect(0, 0, 640, 148);
        sg.strokeStyle = 'rgba(255,255,255,0.22)';
        sg.lineWidth = 4;
        sg.strokeRect(2, 2, 636, 144);
        sg.fillStyle = nameState.edge;
        sg.fillRect(0, 136, 640, 12);

        // Left: Pune Metro Emblem + पुणे मेट्रो
        E.drawPuneMetroLogo(sg, 58, 66, 30, false, '#ffffff');
        sg.fillStyle = '#ffffff';
        sg.textAlign = 'left'; sg.textBaseline = 'middle';
        sg.font = '700 28px system-ui, sans-serif';
        sg.fillText('पुणे मेट्रो', 104, 52);
        sg.font = '600 18px system-ui, sans-serif';
        sg.fillStyle = '#cfd5e6';
        sg.fillText('PUNE METRO', 104, 86);

        // Divider line
        sg.fillStyle = 'rgba(255,255,255,0.35)';
        sg.fillRect(264, 24, 3, 96);

        // Right: Station Name Marathi & English
        sg.fillStyle = '#ffffff';
        sg.font = '700 32px system-ui, sans-serif';
        sg.fillText(nameState.mr, 290, 50, 330);
        sg.font = '700 26px system-ui, sans-serif';
        sg.fillStyle = '#dce2ee';
        sg.fillText(nameState.en, 290, 92, 330);
      });
      var signMat = new T.MeshBasicMaterial({ map: signObj.tex });
      [14, 48].forEach(function(sz) {
        [[4.5, 1], [-8.9, -1]].forEach(function(pe) {
          var sm = new T.Mesh(new T.PlaneGeometry(4.6, 1.06), signMat);
          sm.position.set(pe[0], 4.05, sz);
          g.add(sm);
          var smBack = new T.Mesh(new T.PlaneGeometry(4.6, 1.06), signMat);
          smBack.position.set(pe[0], 4.05, sz - 0.05);
          smBack.rotation.y = Math.PI;
          g.add(smBack);
        });
      });

      // Shared PIDS Arrival Display Board
      var pidsState = { stationIdx: 0, lineKey: 'purple', dir: 1, nowSec: 43200 };
      var pidsObj = E.makeCanvasTex(512, 140, function(pg) {
        var W = 512, H = 140;
        var st = D.getStationList(pidsState.lineKey, pidsState.dir);
        var col = D.LINES[pidsState.lineKey].edge;
        var term = st[st.length - 1].name;
        var two = D.nextTwo(pidsState.lineKey, pidsState.dir, pidsState.stationIdx, pidsState.nowSec);
        var blink = Math.floor(pidsState.nowSec * 2) % 2 === 0;

        pg.fillStyle = '#07090f'; pg.fillRect(0, 0, W, H);
        pg.fillStyle = col; pg.fillRect(0, 0, W, 10);
        pg.textBaseline = 'middle'; pg.textAlign = 'left';
        pg.fillStyle = '#e8ecf4'; pg.font = '700 22px monospace';
        pg.fillText('TO ' + term.toUpperCase(), 16, 32, 350);
        pg.fillStyle = col; pg.textAlign = 'right'; pg.fillText('P1', 496, 32);

        pg.textAlign = 'left';
        if (!two.length) {
          pg.fillStyle = '#ffb020'; pg.font = '700 30px monospace'; pg.fillText('SERVICE CLOSED', 16, 78, 480);
          pg.fillStyle = '#8b95aa'; pg.font = '600 20px monospace'; pg.fillText('FIRST TRAIN 06:00', 16, 116, 480);
          return;
        }
        pg.fillStyle = '#ffb020'; pg.font = '800 38px monospace';
        pg.fillText(D.hms(two[0].arr).slice(0, 5), 16, 78, 170);
        pg.fillText(two[0].arr - pidsState.nowSec < 45 ? (blink ? 'ARRIVING' : '') : ('IN ' + Math.ceil((two[0].arr - pidsState.nowSec) / 60) + ' MIN'), 196, 78, 300);

        pg.fillStyle = '#8b95aa'; pg.font = '600 20px monospace';
        pg.fillText(two[1] ? 'NEXT ' + D.hms(two[1].arr).slice(0, 5) + ' · ' + Math.ceil((two[1].arr - pidsState.nowSec) / 60) + ' MIN' : 'LAST TRAIN TODAY', 16, 118, 330);
        var ld = D.loadLabel(two[0].arr);
        pg.fillStyle = ld.c; pg.font = '800 18px monospace'; pg.fillText('■ ' + ld.t, 360, 118, 140);
      });
      var pidsMat = new T.MeshBasicMaterial({ map: pidsObj.tex });
      var pHousings = [];
      [8, 48].forEach(function(pz) {
        pHousings.push({ w: 2.52, h: 0.72, d: 0.08, x: 4.4, y: 5.15, z: pz });
        pHousings.push({ w: 0.06, h: 1.24, d: 0.06, x: 3.55, y: 5.95, z: pz });
        pHousings.push({ w: 0.06, h: 1.24, d: 0.06, x: 5.25, y: 5.95, z: pz });
        var pf = new T.Mesh(new T.PlaneGeometry(2.4, 0.64), pidsMat);
        pf.position.set(4.4, 5.15, pz + 0.05);
        g.add(pf);
        var pb = new T.Mesh(new T.PlaneGeometry(2.4, 0.64), pidsMat);
        pb.position.set(4.4, 5.15, pz - 0.05);
        pb.rotation.y = Math.PI;
        g.add(pb);
      });
      E.addBatched(g, pHousings, E.M(0x161922));

      // STOP Alignment Board at z = 0
      var stopObj = E.makeCanvasTex(128, 128, function(sg) {
        sg.fillStyle = '#0f121a'; sg.fillRect(0, 0, 128, 128);
        sg.strokeStyle = '#ffb020'; sg.lineWidth = 8; sg.strokeRect(4, 4, 120, 120);
        sg.fillStyle = '#ffb020'; sg.font = '900 36px system-ui, sans-serif';
        sg.textAlign = 'center'; sg.textBaseline = 'middle';
        sg.fillText('STOP', 64, 52);
        sg.fillStyle = '#ffffff'; sg.font = '700 22px monospace';
        sg.fillText('3 CAR', 64, 92);
      });
      E.box(g, E.M(0x22262e), 0.08, 1.48, 0.08, 1.70, 1.655, 0);
      var sbMesh = new T.Mesh(new T.PlaneGeometry(0.68, 0.68), new T.MeshBasicMaterial({ map: stopObj.tex }));
      sbMesh.position.set(1.70, 2.40, 0.05);
      g.add(sbMesh);
      E.box(g, E.M(0x22c55e, { basic: true }), 0.16, 0.02, 2.8, 1.83, 0.946, 0);

      // Pooled 24 platform commuters per slot (exact standing sole contact y = 0.915 on granite deck!)
      var people = [];
      for (var p = 0; p < 24; p++) {
        var tk = D.TYPE_KEYS[p % D.TYPE_KEYS.length];
        var onP1 = p < 16;
        var pp = NPC.person(g, onP1 ? 3.5 : -7.9, 0.915, 2 + p * 3.0, p + slotIdx * 23, D.NPC_TYPES[tk]);
        pp.rotation.y = onP1 ? -Math.PI / 2 : Math.PI / 2;
        people.push({ g: pp, tk: tk, ord: p, next: 0, onP1: onP1 });
      }

      return {
        g: g,
        elevGroup: elevGroup,
        ugGroup: ugGroup,
        people: people,
        lineAccentMat: lineAccentMat,
        boundIdx: -1,
        boundKey: '',
        lastPidsSec: -999,
        bindStation: function(idx, stObj, lineKey, dir) {
          g.position.z = -stObj.worldX;
          elevGroup.visible = !stObj.underground;
          ugGroup.visible = !!stObj.underground;
          lineAccentMat.color.set(D.LINES[lineKey].edge);

          if (this.boundIdx !== idx || this.boundKey !== lineKey + '|' + dir) {
            this.boundIdx = idx;
            this.boundKey = lineKey + '|' + dir;
            nameState.mr = D.dname(stObj.name);
            nameState.en = stObj.name;
            nameState.edge = D.LINES[lineKey].edge;
            signObj.repaint();

            for (var j = 0; j < people.length; j++) {
              var pp = people[j];
              var q = D.hashSeed(idx * 91 + j * 3.7 + (pp.onP1 ? 1 : -1));
              var px = pp.onP1 ? (2.75 + q * 2.45) : (-7.15 - q * 2.45);
              var pz = 1.5 + (pp.onP1 ? j * 3.9 : (j - 16) * 7.8) + q * 2.4;
              pp.g.position.set(px, 0.915, pz);
              pp.g.rotation.y = (pp.onP1 ? -1 : 1) * Math.PI / 2 + (q - 0.5) * 0.7;
            }
          }
        },
        updateCrowdAndPIDS: function(nowSec, lineKey, dir, maxCrowd, openAmt) {
          var vol = D.hourVol(nowSec);
          var count = Math.min(maxCrowd, Math.round(6 + 18 * Math.min(1, vol * 1.1)));
          for (var j = 0; j < people.length; j++) {
            people[j].g.visible = j < count;
          }
          if (ugGroup.visible) {
            var tOpen = Math.max(0, Math.min(1, openAmt));
            var slide = (tOpen * tOpen * (3 - 2 * tOpen)) * 0.70;
            for (var d = 0; d < psdDoors.length; d++) {
              var pd = psdDoors[d];
              pd.m.position.z = pd.z + pd.sign * (0.39 + slide);
            }
          }
          if (Math.abs(nowSec - this.lastPidsSec) >= 1) {
            this.lastPidsSec = nowSec;
            pidsState.stationIdx = this.boundIdx;
            pidsState.lineKey = lineKey;
            pidsState.dir = dir;
            pidsState.nowSec = nowSec;
            pidsObj.repaint();
          }
        }
      };
    }

    stationPool.push(createStationSlot(0));
    stationPool.push(createStationSlot(1));

    var lastTunOff = -999999;
    var lastTrackOff = -999999;
    function updateWorld(p) {
      var vx = p.vx;
      var trackOff = Math.floor(vx / 24) * 24;
      trackRoot.position.z = -trackOff;
      var trackKey = trackOff + '|' + p.lineKey + '|' + p.dir;
      if (trackKey !== lastTrackOff) {
        lastTrackOff = trackKey;
        var stAll = p.stations;
        for (var gIdx = 0; gIdx < segSteps; gIdx++) {
          var gzLocal = 180 - gIdx * 24;
          var wX = trackOff - gzLocal;
          var inStation = false;
          for (var sIdx = 0; sIdx < stAll.length; sIdx++) {
            if (wX > stAll[sIdx].worldX - 88 && wX < stAll[sIdx].worldX + 26) {
              inStation = true; break;
            }
          }
          dummy.rotation.set(0, 0, 0);
          dummy.position.set(-7.1, 2.7, gzLocal);
          dummy.scale.set(inStation ? 0 : 0.20, inStation ? 0 : 6.8, inStation ? 0 : 0.20);
          dummy.updateMatrix();
          oheMasts.setMatrixAt(gIdx * 2, dummy.matrix);

          dummy.position.set(2.7, 2.7, gzLocal);
          dummy.scale.set(inStation ? 0 : 0.20, inStation ? 0 : 6.8, inStation ? 0 : 0.20);
          dummy.updateMatrix();
          oheMasts.setMatrixAt(gIdx * 2 + 1, dummy.matrix);

          dummy.position.set(-2.2, 5.85, gzLocal);
          dummy.scale.set(inStation ? 0 : 10.0, inStation ? 0 : 0.18, inStation ? 0 : 0.18);
          dummy.updateMatrix();
          oheBeams.setMatrixAt(gIdx, dummy.matrix);
        }
        oheMasts.instanceMatrix.needsUpdate = true;
        oheBeams.instanceMatrix.needsUpdate = true;
      }

      river.visible = !p.under;
      if (!p.under) {
        riverUniforms.uTime.value = performance.now() * 0.001;
        river.position.z = p.lineKey === 'purple' ? (p.dir > 0 ? -10700 : -6000) : (p.lineKey === 'aqua' ? (p.dir > 0 ? -11300 : -3400) : -15200);
      }

      var isPurple = p.lineKey === 'purple';
      var endUp = isPurple ? (p.dir > 0 ? p.stations[7].worldX + 1500 : (p.stations[4] ? p.stations[4].worldX + 900 : 5300)) : 999999;
      portalGroup.visible = isPurple && !p.under;
      if (isPurple) {
        portalGroup.position.z = -endUp;
        portalGroup.rotation.y = p.dir < 0 ? Math.PI : 0;
      }

      cityRoot.visible = !p.under;
      if (!p.under) {
        var nowSecT = performance.now() * 0.001;
        cityRoot.position.z = -Math.floor(vx / 360) * 360;
        var eLamp = 0.08 + p.nightAmt * 1.8;
        if (Math.abs(lampGlowMat.emissiveIntensity - eLamp) > 0.02) {
          lampGlowMat.emissiveIntensity = eLamp;
          winGlowMat.emissiveIntensity = 0.05 + p.nightAmt * 1.1;
          uplightMat.emissiveIntensity = 0.15 + p.nightAmt * 1.5;
        }

        // Animate garden fountain water jets subtly (only when near PCMC / park!)
        for (var fi = 0; fi < fJets.length; fi++) {
          fJets[fi].scale.y = 0.86 + 0.16 * Math.sin(nowSecT * 5.2 + fi * 1.4);
        }

        // Zero-trig direct Float32Array instance matrix updates, throttled to 30 Hz (massive CPU + GPU savings!)
        if (nowSecT - (updateWorld._lastTraf || 0) >= 0.032) {
          updateWorld._lastTraf = nowSecT;
          var ltScale = 0.65 + p.nightAmt * 0.9;
          var isNt = p.nightAmt > 0.25;
          if (updateWorld._isNt !== isNt) {
            updateWorld._isNt = isNt;
            headLtMat.color.setHex(isNt ? 0xfffce0 : 0xeef2f6);
            tailLtMat.color.setHex(isNt ? 0xff2828 : 0xb83030);
          }
          var writeTRS = function(inst, idx, x, y, z, sx, sy, sz) {
            var a = inst.instanceMatrix.array, o = idx * 16;
            a[o] = sx; a[o+1] = 0;  a[o+2] = 0;  a[o+3] = 0;
            a[o+4] = 0;  a[o+5] = sy; a[o+6] = 0;  a[o+7] = 0;
            a[o+8] = 0;  a[o+9] = 0;  a[o+10] = sz; a[o+11] = 0;
            a[o+12] = x; a[o+13] = y; a[o+14] = z; a[o+15] = 1;
          };
          for (var tiV = 0; tiV < trafficItems.length; tiV++) {
            var v = trafficItems[tiV];
            var rawZ = v.z0 + v.dirZ * nowSecT * v.spd;
            var vz = (((rawZ + 360) % 720) + 720) % 720 - 360;

            if (v.kind === 'car') {
              writeTRS(carBodyInst, v.ki, v.laneX, -13.56, vz, 1.75, 0.72, 4.1);
              writeTRS(carRoofInst, v.ki, v.laneX, -13.00, vz - v.dirZ * 0.22, 1.52, 0.56, 2.25);
              writeTRS(vehHeadInst, v.vi, v.laneX, -13.50, vz + v.dirZ * 2.08, 1.38 * ltScale, 0.18, 0.12);
              writeTRS(vehTailInst, v.vi, v.laneX, -13.48, vz - v.dirZ * 2.08, 1.34 * ltScale, 0.18, 0.12);
            } else if (v.kind === 'auto') {
              writeTRS(autoLowInst, v.ki, v.laneX, -13.52, vz, 1.26, 0.80, 2.55);
              writeTRS(autoTopInst, v.ki, v.laneX, -12.90, vz - v.dirZ * 0.12, 1.22, 0.62, 2.15);
              writeTRS(vehHeadInst, v.vi, v.laneX, -13.39, vz + v.dirZ * 1.30, 0.45 * ltScale, 0.18, 0.12);
              writeTRS(vehTailInst, v.vi, v.laneX, -13.42, vz - v.dirZ * 1.30, 0.95 * ltScale, 0.16, 0.12);
            } else if (v.kind === 'bus') {
              writeTRS(busBodyInst, v.ki, v.laneX, -12.495, vz, 2.45, 2.85, 9.8);
              writeTRS(vehHeadInst, v.vi, v.laneX, -13.22, vz + v.dirZ * 4.94, 2.05 * ltScale, 0.24, 0.14);
              writeTRS(vehTailInst, v.vi, v.laneX, -13.18, vz - v.dirZ * 4.94, 2.05 * ltScale, 0.24, 0.14);
            } else {
              writeTRS(bikeInst, v.ki, v.laneX, -13.46, vz, 0.55, 0.92, 1.85);
              writeTRS(vehHeadInst, v.vi, v.laneX, -13.33, vz + v.dirZ * 0.96, 0.26 * ltScale, 0.16, 0.10);
              writeTRS(vehTailInst, v.vi, v.laneX, -13.36, vz - v.dirZ * 0.96, 0.22 * ltScale, 0.14, 0.10);
            }
          }
          carBodyInst.instanceMatrix.needsUpdate = true;
          carRoofInst.instanceMatrix.needsUpdate = true;
          autoLowInst.instanceMatrix.needsUpdate = true;
          autoTopInst.instanceMatrix.needsUpdate = true;
          busBodyInst.instanceMatrix.needsUpdate = true;
          bikeInst.instanceMatrix.needsUpdate = true;
          vehHeadInst.instanceMatrix.needsUpdate = true;
          vehTailInst.instanceMatrix.needsUpdate = true;
        }
      }

      tunRoot.visible = p.under;
      if (p.under) {
        var off = Math.floor((vx - 150) / 6) * 6;
        tunRoot.position.z = -off;
        if (off !== lastTunOff) {
          lastTunOff = off;
          var stListT = p.stations;
          for (var ti3 = 0; ti3 < tunCount; ti3++) {
            var tzLocal = -ti3 * 6;
            var worldX = off - tzLocal;
            var inCavern = false;
            for (var si3 = 0; si3 < stListT.length; si3++) {
              if (stListT[si3].underground && worldX > stListT[si3].worldX - 86 && worldX < stListT[si3].worldX + 24) {
                inCavern = true; break;
              }
            }
            dummy.position.set(-2.2, 1.5, tzLocal);
            dummy.scale.set(inCavern ? 0 : 1, inCavern ? 0 : 1, inCavern ? 0 : 1);
            dummy.rotation.set(0, 0, -Math.PI / 8);
            dummy.updateMatrix();
            tunRings.setMatrixAt(ti3, dummy.matrix);

            dummy.position.set(3.5, 2.8, tzLocal);
            dummy.scale.set(inCavern ? 0 : 0.14, inCavern ? 0 : 0.24, inCavern ? 0 : 1.4);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            tunLights.setMatrixAt(ti3, dummy.matrix);
          }
          tunRings.instanceMatrix.needsUpdate = true;
          tunLights.instanceMatrix.needsUpdate = true;
        }
      }

      var stList = p.stations;
      var bestA = 0, bestAD = 1e9, bestB = -1, bestBD = 1e9;
      for (var i = 0; i < stList.length; i++) {
        var d = Math.abs(stList[i].worldX - vx);
        if (d < bestAD) {
          bestBD = bestAD; bestB = bestA;
          bestAD = d; bestA = i;
        } else if (d < bestBD) {
          bestBD = d; bestB = i;
        }
      }
      var indices = [bestA, bestB];
      for (var sIdx = 0; sIdx < 2; sIdx++) {
        var slot = stationPool[sIdx];
        var targetI = indices[sIdx];
        if (targetI < 0 || Math.abs(stList[targetI].worldX - vx) > 540) {
          slot.g.visible = false;
        } else {
          slot.g.visible = true;
          slot.bindStation(targetI, stList[targetI], p.lineKey, p.dir);
          slot.updateCrowdAndPIDS(p.nowSec, p.lineKey, p.dir, p.maxCrowd, targetI === p.stationIdx ? p.openAmt : 0);
        }
      }

      var curSt = stList[Math.min(p.stationIdx, stList.length - 1)];
      var sigOffsets = [-420, -160, 12, 520];
      for (var k = 0; k < 4; k++) {
        var sg = signals[k];
        var sx = curSt.worldX + sigOffsets[k];
        sg.g.position.z = -sx;
        sg.g.visible = Math.abs(sx - vx) < 500;
        var aspect = 'GREEN';
        if (k === 2 && p.phase === 'dwell') aspect = 'RED';
        else if (k === 1 && p.phase !== 'dwell') aspect = 'YELLOW';
        else if (k === 2 && p.phase === 'running' && Math.abs(curSt.worldX - p.x) > 10) aspect = 'RED';
        sg.r.color.setHex(aspect === 'RED' ? 0xff3030 : 0x2a0c0c);
        sg.y.color.setHex(aspect === 'YELLOW' ? 0xffb820 : 0x2a2008);
        sg.gr.color.setHex(aspect === 'GREEN' ? 0x22ff77 : 0x0c2a14);
      }

      // Dynamic Rain Particles (only visible when weather === 'rain' and above ground!)
      var raining = p.weather === 'rain' && !p.under;
      rainInst.visible = raining;
      if (raining) {
        var rT = performance.now() * 0.001;
        rainInst.position.set(p.camX || 0, 0, -(p.vx || 0));
        var rArr = rainInst.instanceMatrix.array;
        for (var rI = 0; rI < rainCount; rI++) {
          var rd = rainSeeds[rI];
          var ry = 18 - ((rT * 19 + rd.o) % 34);
          var ro = rI * 16;
          rArr[ro] = 0.025;    rArr[ro+1] = 0.0015; rArr[ro+2] = 0;     rArr[ro+3] = 0;
          rArr[ro+4] = -0.051; rArr[ro+5] = 0.848;  rArr[ro+6] = 0;     rArr[ro+7] = 0;
          rArr[ro+8] = 0;      rArr[ro+9] = 0;      rArr[ro+10] = 0.025; rArr[ro+11] = 0;
          rArr[ro+12] = rd.x;  rArr[ro+13] = ry;    rArr[ro+14] = rd.z;  rArr[ro+15] = 1;
        }
        rainInst.instanceMatrix.needsUpdate = true;
      }

      if (pcmc && pcmc.updateConcourse) {
        pcmc.root.visible = !p.under && Math.abs(vx) < 280;
        if (pcmc.root.visible) pcmc.updateConcourse(p.px || 0, p.py || 0, p.pz || 0, performance.now() * 0.001);
      }
    }

    // Mount Explorable PCMC Concourse & Pimpri-Chinchwad Neighbourhood at station 0 (worldX = 0)
    var pcmc = G.PM_PCMC ? G.PM_PCMC.buildPcmcNeighbourhood(E.scene) : null;

    // Lightweight Instanced Rain Streaks (240 drops = 1 draw call!)
    var rainCount = 240;
    var rainSeeds = [];
    for (var rs = 0; rs < rainCount; rs++) {
      rainSeeds.push({
        x: (D.hashSeed(rs * 3.1) - 0.5) * 44,
        z: (D.hashSeed(rs * 7.3) - 0.5) * 48,
        o: D.hashSeed(rs * 11.7) * 34
      });
    }
    var rainInst = new T.InstancedMesh(E.BG, E.M(0xcfe8ff, { basic: true, opacity: 0.42 }), rainCount);
    rainInst.visible = false;
    rainInst.frustumCulled = false;
    E.scene.add(rainInst);

    return {
      updateWorld: updateWorld,
      stationPool: stationPool,
      pcmc: pcmc
    };
  }

  G.PM_WORLD = { buildWorld: buildWorld };
})(window);
