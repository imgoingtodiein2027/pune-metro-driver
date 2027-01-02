// ---------- Runtime OpenStreetMap / Overpass Turbo Loader, PMPML Bus Stops, Parking Lots & Urban Vegetation ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;

  var ORIGIN_LAT = 18.6280;
  var ORIGIN_LON = 73.8007;
  var M_PER_DEG_LAT = 110574.0;
  var M_PER_DEG_LON = 111320.0 * Math.cos(ORIGIN_LAT * Math.PI / 180);
  var GY = -14.0;

  function projectLatLon(lat, lon) {
    return [
      (lon - ORIGIN_LON) * M_PER_DEG_LON,
      (ORIGIN_LAT - lat) * M_PER_DEG_LAT
    ];
  }

  function makeBadgeTex(title, sub, bg, fg, accent) {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 96;
    var g = cv.getContext('2d');
    g.fillStyle = bg || '#133a6b';
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = accent || '#ff9020';
    g.fillRect(0, 0, 256, 10);
    g.fillStyle = fg || '#ffffff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 24px system-ui, sans-serif';
    g.fillText(title, 128, 40, 238);
    g.fillStyle = accent || '#cfe8ff';
    g.font = '600 14px system-ui, sans-serif';
    g.fillText(sub, 128, 70, 238);
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    return tex;
  }

  function buildMobilityExtras(parentScene) {
    var root = new T.Group();
    root.name = 'puneMobilityAndOsm';
    parentScene.add(root);

    var darkSteel = E.M(0x232832);
    var busBlue = E.M(0x165a9c);
    var busOrange = E.M(0xf27d1c);
    var bayMat = E.M(0x22262e);
    var stripeMat = E.M(0xe6e8ec, { basic: true });
    var roofMat = E.M(0x2a6a8c, { pbr: true, metal: 0.45, rough: 0.35 });
    var trunkMat = E.M(0x5a3e28);
    var leafRain = E.M(0x2e6426);
    var leafGulmohar = E.M(0xd94822);

    var busSignMat = new T.MeshBasicMaterial({ map: makeBadgeTex('PMPML BUS STOP', 'BRTS · METRO FEEDER', '#0f386b', '#ffffff', '#ff9820'), side: T.DoubleSide });
    var parkSignMat = new T.MeshBasicMaterial({ map: makeBadgeTex('P · PARKING', 'METRO 2W / 4W BAY', '#163c68', '#ffffff', '#22d3ee'), side: T.DoubleSide });

    // Key civic PMPML Bus Stops & Feeder Bays
    var busStops = [
      { x: 20,  z: 4,   name: 'PCMC Metro Feeder Stop' },
      { x: -24, z: 36,  name: 'Pimpri Highway Stop' },
      { x: 40,  z: 390, name: 'Shivajinagar Bus Stand' },
      { x: 112, z: 545, name: 'Shaniwar Wada Stop' },
      { x: 258, z: 432, name: 'Pune Station Bus Depot' },
      { x: 332, z: 405, name: 'Koregaon Park Stop' },
      { x: -676,z: -8,  name: 'Hinjawadi Ph1 Bus Stop' }
    ];
    busStops.forEach(function(bs, idx) {
      var bg = new T.Group();
      bg.position.set(bs.x, GY, bs.z);
      root.add(bg);
      E.box(bg, bayMat, 4.0, 0.12, 8.8, 0, 0.06, 0);
      E.box(bg, roofMat, 2.2, 0.16, 6.2, 1.0, 2.8, 0);
      E.box(bg, darkSteel, 0.14, 2.8, 0.14, 1.8, 1.4, -2.6);
      E.box(bg, darkSteel, 0.14, 2.8, 0.14, 1.8, 1.4, 2.6);
      E.box(bg, E.M(0x4b535e), 0.55, 0.45, 3.6, 1.3, 0.3, 0); // bench
      var s = new T.Mesh(new T.PlaneGeometry(2.8, 1.05), busSignMat);
      s.position.set(0.0, 3.45, 0); s.rotation.y = Math.PI / 2; bg.add(s);
      // Parked PMPML feeder bus at alternate stops
      if (idx % 2 === 0) {
        E.box(bg, busBlue, 2.45, 1.65, 9.2, -2.8, 1.25, 0);
        E.box(bg, busOrange, 2.47, 1.15, 9.2, -2.8, 2.4, 0);
        E.box(bg, E.M(0x162430), 2.50, 0.85, 8.2, -2.8, 2.35, 0);
      }
    });

    // Designated Parking Lots (2W + 4W bays near Metro & major hubs)
    var parkings = [
      { x: -24, z: -26, w: 14, d: 20 },
      { x: 22,  z: -32, w: 12, d: 18 },
      { x: 168, z: 560, w: 16, d: 22 },
      { x: 280, z: 465, w: 18, d: 24 },
      { x: -325,z: 270, w: 16, d: 20 }
    ];
    parkings.forEach(function(pk) {
      var pg = new T.Group();
      pg.position.set(pk.x, GY, pk.z);
      root.add(pg);
      E.box(pg, bayMat, pk.w, 0.08, pk.d, 0, 0.04, 0);
      // Painted parking stalls
      for (var bz = -pk.d * 0.4; bz <= pk.d * 0.4; bz += 3.2) {
        E.box(pg, stripeMat, pk.w * 0.42, 0.02, 0.14, -pk.w * 0.22, 0.095, bz);
        E.box(pg, stripeMat, pk.w * 0.42, 0.02, 0.14, pk.w * 0.22, 0.095, bz);
      }
      // Parked scooters & sedans
      var carCols = [0xd8dce0, 0x26486e, 0x8c2a26, 0x3b424c];
      for (var c = 0; c < 4; c++) {
        E.box(pg, E.M(carCols[c % carCols.length]), 1.75, 1.18, 4.0, (c % 2 === 0 ? -pk.w * 0.24 : pk.w * 0.24), 0.65, -pk.d * 0.3 + Math.floor(c / 2) * 6.4);
      }
      E.box(pg, darkSteel, 0.16, 3.2, 0.16, 0, 1.6, -pk.d * 0.48);
      var ps = new T.Mesh(new T.PlaneGeometry(2.6, 1.0), parkSignMat);
      ps.position.set(0, 3.1, -pk.d * 0.48 - 0.1); ps.rotation.y = Math.PI; pg.add(ps);
    });

    // Multi-species Pune Avenue Vegetation (Rain Trees & flowering Gulmohars — instanced!)
    var vegCount = 48;
    var trunks = new T.InstancedMesh(new T.CylinderGeometry(0.24, 0.36, 4.2, 6), trunkMat, vegCount);
    var crowns = new T.InstancedMesh(new T.SphereGeometry(2.8, 8, 6), leafRain, Math.ceil(vegCount * 0.72));
    var gulms = new T.InstancedMesh(new T.SphereGeometry(2.5, 8, 6), leafGulmohar, Math.floor(vegCount * 0.28));
    var d = new T.Object3D();
    var ci = 0, gi = 0;
    for (var i = 0; i < vegCount; i++) {
      var side = (i % 2 === 0) ? 1 : -1;
      var tx = side * (22 + ((i * 7) % 14));
      var tz = -160 + i * 22;
      if (Math.abs(tx) < 44 && tz > -56 && tz < 68) { tx += side * 26; }
      d.position.set(tx, GY + 2.1, tz); d.scale.set(1, 1, 1); d.updateMatrix();
      trunks.setMatrixAt(i, d.matrix);
      if (i % 4 === 0 && gi < gulms.count) {
        d.position.set(tx, GY + 5.2, tz); d.scale.set(1.25, 0.65, 1.15); d.updateMatrix();
        gulms.setMatrixAt(gi++, d.matrix);
      } else if (ci < crowns.count) {
        d.position.set(tx, GY + 5.4, tz); d.scale.set(1.35, 0.72, 1.25); d.updateMatrix();
        crowns.setMatrixAt(ci++, d.matrix);
      }
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    gulms.instanceMatrix.needsUpdate = true;
    root.add(trunks, crowns, gulms);

    // Dynamic OSM / Overpass Turbo Layer
    var osmGroup = new T.Group();
    osmGroup.name = 'osmImportedLayer';
    root.add(osmGroup);

    function clearGroup(grp) {
      while (grp.children.length) {
        var ch = grp.children.pop();
        if (ch.geometry && ch.geometry.dispose && ch.geometry !== E.BG) ch.geometry.dispose();
      }
    }

    function normalizeOsm(raw) {
      if (raw && raw.buildings && raw.roads) return raw; // already converted by tools/fetch_pune_osm.py
      var nodes = {};
      var els = (raw && raw.elements) || [];
      for (var i = 0; i < els.length; i++) {
        if (els[i].type === 'node' && els[i].lat != null && els[i].lon != null) {
          nodes[els[i].id] = [els[i].lat, els[i].lon];
        }
      }
      var roads = [], buildings = [], busStops = [], parkings = [], trees = [];
      for (var j = 0; j < els.length; j++) {
        var el = els[j], tags = el.tags || {};
        if (el.type === 'node' && el.lat != null) {
          var pt = projectLatLon(el.lat, el.lon);
          if (tags.highway === 'bus_stop') busStops.push({ x: pt[0], z: pt[1], name: tags.name || 'Bus Stop' });
          else if (tags.amenity === 'parking') parkings.push({ x: pt[0], z: pt[1], w: 14, d: 10 });
          else if (tags.natural === 'tree') trees.push(pt);
        } else if (el.type === 'way' && el.nodes) {
          var pts = [];
          for (var k = 0; k < el.nodes.length; k++) {
            var nd = nodes[el.nodes[k]];
            if (nd) pts.push(projectLatLon(nd[0], nd[1]));
          }
          if (pts.length < 2) continue;
          if (tags.highway) {
            roads.push({ pts: pts, w: tags.highway === 'primary' ? 14 : 9 });
          } else if (tags.building && pts.length >= 3) {
            var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
            for (var p = 0; p < pts.length; p++) {
              minX = Math.min(minX, pts[p][0]); maxX = Math.max(maxX, pts[p][0]);
              minZ = Math.min(minZ, pts[p][1]); maxZ = Math.max(maxZ, pts[p][1]);
            }
            var h = Number(tags.height) || ((Number(tags['building:levels']) || 3) * 3.3);
            buildings.push({
              x: (minX + maxX) * 0.5, z: (minZ + maxZ) * 0.5,
              w: Math.max(3.5, Math.min(90, maxX - minX)),
              d: Math.max(3.5, Math.min(90, maxZ - minZ)),
              h: Math.max(3.2, Math.min(120, h))
            });
          }
        }
      }
      return {
        attribution: '© OpenStreetMap contributors (ODbL 1.0)',
        roads: roads.slice(0, 600),
        buildings: buildings.slice(0, 1500),
        busStops: busStops.slice(0, 120),
        parkings: parkings.slice(0, 80),
        trees: trees.slice(0, 400)
      };
    }

    function importOsmJson(rawJson) {
      var data = normalizeOsm(rawJson);
      clearGroup(osmGroup);
      var bItems = [];
      (data.buildings || []).forEach(function(b) {
        bItems.push({ w: b.w, h: b.h, d: b.d, x: b.x, y: GY + b.h * 0.5, z: b.z });
      });
      if (bItems.length) E.addBatched(osmGroup, bItems, E.M(0xd2cab8));

      var rItems = [];
      (data.roads || []).forEach(function(rd) {
        var pts = rd.pts || [];
        for (var i = 0; i < pts.length - 1; i++) {
          var x1 = pts[i][0], z1 = pts[i][1], x2 = pts[i + 1][0], z2 = pts[i + 1][1];
          var len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 0.5) continue;
          rItems.push({ w: rd.w || 8, h: 0.1, d: len, x: (x1 + x2) * 0.5, y: GY + 0.05, z: (z1 + z2) * 0.5, ry: Math.atan2(x2 - x1, z2 - z1) });
        }
      });
      if (rItems.length) E.addBatched(osmGroup, rItems, bayMat);

      return {
        attribution: data.attribution || '© OpenStreetMap contributors (ODbL 1.0)',
        buildings: (data.buildings || []).length,
        roads: (data.roads || []).length,
        busStops: (data.busStops || []).length,
        parkings: (data.parkings || []).length
      };
    }

    // Auto-load real surveyed OpenStreetMap chunks committed under assets/osm/ (ODbL 1.0)
    var osmStats = { chunks: 0, roads: 0, buildings: 0, busStops: 0, pois: 0, attribution: '© OpenStreetMap contributors (ODbL 1.0)' };
    var chunkEntries = [];
    function makeOsmFacadeMat(baseHex, trimHex, tintHex, seed) {
      var texObj = E.makeCanvasTex(256, 256, function(g) {
        g.fillStyle = baseHex;
        g.fillRect(0, 0, 256, 256);
        // Subtle vertical monsoon weathering & plaster mottling
        for (var i = 0; i < 64; i++) {
          var wx = ((i * 73 + seed * 19) % 256);
          var wa = 0.03 + ((i * 17) % 10) * 0.005;
          g.fillStyle = (i % 2 === 0) ? 'rgba(40,35,30,' + wa.toFixed(3) + ')' : 'rgba(255,255,255,' + (wa * 0.7).toFixed(3) + ')';
          g.fillRect(wx, 0, 3 + (i % 7), 256);
        }
        // Horizontal floor slab bands + recessed window bays + occasional AC units
        var floors = 4, cols = 4, fh = 256 / floors, cw = 256 / cols;
        for (var r = 0; r < floors; r++) {
          var fy = r * fh;
          // Slab ledge & contact shadow line
          g.fillStyle = trimHex;
          g.fillRect(0, fy, 256, 5);
          g.fillStyle = 'rgba(0,0,0,0.12)';
          g.fillRect(0, fy + 5, 256, 3);
          for (var c = 0; c < cols; c++) {
            var cx = c * cw + 11, cy = fy + 16;
            // Recessed window frame
            g.fillStyle = 'rgba(0,0,0,0.22)';
            g.fillRect(cx - 2, cy - 2, 42, 34);
            // Glass pane gradient
            var lit = ((r * 7 + c * 11 + seed) % 5 === 0);
            var wg = g.createLinearGradient(cx, cy, cx, cy + 30);
            if (lit) {
              wg.addColorStop(0, '#ffe8b5');
              wg.addColorStop(1, '#9d8768');
            } else {
              wg.addColorStop(0, tintHex);
              wg.addColorStop(1, '#1e2833');
            }
            g.fillStyle = wg;
            g.fillRect(cx, cy, 38, 30);
            // Mullion bars
            g.fillStyle = 'rgba(220,224,230,0.55)';
            g.fillRect(cx + 18, cy, 2, 30);
            g.fillRect(cx, cy + 14, 38, 2);
            // Small balcony railing sill
            g.fillStyle = trimHex;
            g.fillRect(cx - 3, cy + 30, 44, 4);
            // Occasional split-AC condenser unit
            if ((r + c + seed) % 4 === 0) {
              g.fillStyle = '#e2e5e9';
              g.fillRect(cx + 26, cy + 36, 12, 8);
              g.fillStyle = '#2d323a';
              g.fillRect(cx + 28, cy + 38, 6, 4);
            }
          }
        }
      }, 2, 2);
      if (E.renderer && E.renderer.capabilities && E.renderer.capabilities.getMaxAnisotropy) {
        texObj.tex.anisotropy = Math.min(8, E.renderer.capabilities.getMaxAnisotropy());
      }
      return new T.MeshStandardMaterial({
        map: texObj.tex,
        roughness: 0.86,
        metalness: 0.05
      });
    }
    var osmPlasterMats = [
      makeOsmFacadeMat('#dfd7c8', '#b8ae9c', '#3c5368', 1), // Warm cream plaster
      makeOsmFacadeMat('#d5c4ac', '#ad9a7f', '#384c5e', 2), // Ochre / beige Puneri facade
      makeOsmFacadeMat('#e0ccba', '#b7a08d', '#44586c', 3), // Terracotta sandstone tint
      makeOsmFacadeMat('#ccd3da', '#9aa4ae', '#364d63', 4)  // Cool grey commercial concrete
    ];
    var osmRoadMat = E.M(0x2d323b);
    var osmStopMat = E.M(0x165a9c);

    fetch('./assets/osm/manifest.json').then(function(r) {
      if (!r.ok) return null;
      return r.json();
    }).then(function(manifest) {
      var list = (manifest && Array.isArray(manifest.chunks)) ? manifest.chunks : [];
      list.forEach(function(slug) {
      fetch('./assets/osm/' + slug + '.json').then(function(r) {
        if (!r.ok) return null;
        return r.json();
      }).then(function(json) {
        if (!json) return;
        var sub = new T.Group();
        sub.name = 'osm_' + slug;
        osmGroup.add(sub);

        var buckets = [[], [], [], []];
        var parapets = [], tanks = [], tankStands = [], plinths = [], mumties = [], chajjas = [], shutters = [], solars = [];
        var awnings = [[], [], [], []];
        var keptBldgs = 0;
        (json.buildings || []).forEach(function(b, idx) {
          var bw = Number(b.w) || 8, bd = Number(b.d) || 8, bh = Number(b.h) || 10;
          var bx = Number(b.x), bz = Number(b.z);
          if (!Number.isFinite(bx) || !Number.isFinite(bz)) return;
          // Keep the PCMC elevated metro viaduct, station, concourse & main driving road completely clear!
          if (Math.abs(bx) < 42 && bz > -85 && bz < 145) return;
          // Also keep Shaniwar Wada courtyard & front gate approach clear
          if (Math.abs(bx + 10) < 38 && Math.abs(bz - 480) < 62) return;
          buckets[idx % 4].push({ w: bw, h: bh, d: bd, x: bx, y: GY + bh * 0.5, z: bz });
          // Grounded dark concrete plinth / contact skirt
          plinths.push({ w: bw + 0.38, h: 0.48, d: bd + 0.38, x: bx, y: GY + 0.24, z: bz });
          // Rooftop parapet trim cap
          parapets.push({ w: bw + 0.24, h: 0.34, d: bd + 0.24, x: bx, y: GY + bh + 0.17, z: bz });
          // Ground-floor shopfront rolled-steel shutter band & colorful Pune awning
          if (bw >= 4.5 && bd >= 4.5) {
            var frontZ = (idx % 2 === 0) ? (bz + bd * 0.5 + 0.08) : (bz - bd * 0.5 - 0.08);
            var shW = Math.max(2.6, bw * 0.68);
            shutters.push({ w: shW, h: 2.35, d: 0.14, x: bx, y: GY + 1.55, z: frontZ });
            awnings[idx % 4].push({ w: shW + 0.35, h: 0.18, d: 0.85, x: bx, y: GY + 2.86, z: frontZ + (idx % 2 === 0 ? 0.38 : -0.38) });
          }
          // Mid-floor protruding chajja sunshade / balcony slab on multi-storey buildings
          if (bh >= 7.0 && bw >= 5.0 && bd >= 5.0) {
            chajjas.push({ w: bw + 0.55, h: 0.20, d: bd + 0.55, x: bx, y: GY + 3.45, z: bz });
            if (bh >= 10.5) chajjas.push({ w: bw + 0.48, h: 0.18, d: bd + 0.48, x: bx, y: GY + 6.75, z: bz });
          }
          // Staircase headroom / lift-shaft mumty room on taller buildings
          if (bh >= 9.0 && bw >= 6.0 && bd >= 6.0 && idx % 3 !== 1) {
            var mw = Math.min(3.4, bw * 0.28), md = Math.min(3.2, bd * 0.28);
            mumties.push({ w: mw, h: 2.35, d: md, x: bx - bw * 0.14, y: GY + bh + 1.48, z: bz - bd * 0.12 });
          }
          // Rooftop Sintex-style water tank + raised masonry stand (every 2nd building)
          if (idx % 2 === 0 && bw >= 5 && bd >= 5) {
            var tx = bx + ((idx % 3) - 1) * (bw * 0.22);
            var tz = bz + ((idx % 5 < 2 ? 1 : -1) * (bd * 0.2));
            tankStands.push({ w: 1.45, h: 0.42, d: 1.45, x: tx, y: GY + bh + 0.52, z: tz });
            tanks.push({ w: 1.22, h: 1.38, d: 1.22, x: tx, y: GY + bh + 1.42, z: tz });
          }
          // Rooftop solar water heater collector panel (very common in Pune/PCMC!)
          if (idx % 4 === 0 && bw >= 6 && bd >= 6) {
            solars.push({ w: 1.9, h: 0.16, d: 1.2, x: bx + bw * 0.18, y: GY + bh + 0.72, z: bz + bd * 0.16, rx: 0.28 });
          }
          keptBldgs++;
        });
        buckets.forEach(function(arr, bi) {
          if (arr.length) E.addBatched(sub, arr, osmPlasterMats[bi]);
        });
        var awningCols = [0x9f1239, 0x0f766e, 0x1d4ed8, 0xc2410c];
        awnings.forEach(function(arr, ai) {
          if (arr.length) E.addBatched(sub, arr, E.M(awningCols[ai]));
        });
        if (plinths.length) E.addBatched(sub, plinths, E.M(0x3f434a));
        if (parapets.length) E.addBatched(sub, parapets, E.M(0xa69c8b));
        if (chajjas.length) E.addBatched(sub, chajjas, E.M(0xc4b9a6));
        if (shutters.length) E.addBatched(sub, shutters, E.M(0x525866));
        if (mumties.length) E.addBatched(sub, mumties, E.M(0xcfc5b4));
        if (tankStands.length) E.addBatched(sub, tankStands, E.M(0x7d7a72));
        if (tanks.length) E.addBatched(sub, tanks, E.M(0x1f2630));
        if (solars.length) E.addBatched(sub, solars, E.M(0x1e3a5f, { pbr: true, metal: 0.65, rough: 0.22 }));

        var rItems = [];
        (json.roads || []).forEach(function(rd) {
          var pts = rd.pts || [];
          for (var i = 0; i < pts.length - 1; i++) {
            var x1 = pts[i][0], z1 = pts[i][1], x2 = pts[i + 1][0], z2 = pts[i + 1][1];
            var len = Math.hypot(x2 - x1, z2 - z1);
            if (!Number.isFinite(len) || len < 1.0) continue;
            var mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
            if (Math.abs(mx) < 26 && mz > -55 && mz < 70) continue;
            rItems.push({ w: Math.min(16, rd.w || 7), h: 0.08, d: len, x: mx, y: GY + 0.03, z: mz, ry: Math.atan2(x2 - x1, z2 - z1) });
          }
        });
        if (rItems.length) E.addBatched(sub, rItems, osmRoadMat);

        // Mini detailed PMPML Bus Shelters (roof cap + rear panel + steel bench)
        var bsRoofs = [], bsBacks = [], bsSeats = [];
        (json.busStops || []).forEach(function(bs) {
          if (!Number.isFinite(bs.x) || !Number.isFinite(bs.z)) return;
          bsBacks.push({ w: 3.4, h: 2.3, d: 0.14, x: bs.x, y: GY + 1.15, z: bs.z - 0.55 });
          bsRoofs.push({ w: 3.8, h: 0.22, d: 1.65, x: bs.x, y: GY + 2.42, z: bs.z });
          bsSeats.push({ w: 2.5, h: 0.45, d: 0.46, x: bs.x, y: GY + 0.45, z: bs.z - 0.22 });
        });
        if (bsBacks.length) E.addBatched(sub, bsBacks, E.M(0xcbd5e1));
        if (bsRoofs.length) E.addBatched(sub, bsRoofs, osmStopMat);
        if (bsSeats.length) E.addBatched(sub, bsSeats, E.M(0x475569));

        // Real OSM POI sign markers (bakeries, restaurants, shops)
        var poiPosts = [], poiBoards = [];
        (json.pois || []).forEach(function(po) {
          if (!Number.isFinite(po.x) || !Number.isFinite(po.z)) return;
          if (Math.abs(po.x) < 30 && po.z > -60 && po.z < 100) return;
          poiPosts.push({ w: 0.14, h: 2.4, d: 0.14, x: po.x, y: GY + 1.2, z: po.z });
          poiBoards.push({ w: 1.25, h: 0.52, d: 0.10, x: po.x, y: GY + 2.45, z: po.z });
        });
        if (poiPosts.length) E.addBatched(sub, poiPosts, E.M(0x334155));
        if (poiBoards.length) E.addBatched(sub, poiBoards, E.M(0x0284c7));

        // Store chunk centroid for lightweight distance-based visibility culling on low-VRAM devices
        var sumX = 0, sumZ = 0, cntC = 0;
        (json.buildings || []).forEach(function(b) {
          var bx = Number(b.x), bz = Number(b.z);
          if (Number.isFinite(bx) && Number.isFinite(bz)) { sumX += bx; sumZ += bz; cntC++; }
        });
        sub.userData = { cx: cntC ? sumX / cntC : 0, cz: cntC ? sumZ / cntC : 0, slug: slug };
        chunkEntries.push(sub);

        osmStats.chunks++;
        osmStats.buildings += keptBldgs;
        osmStats.roads += (json.roads || []).length;
        osmStats.busStops += (json.busStops || []).length;
        osmStats.pois += (json.pois || []).length;
        var stEl = typeof document !== 'undefined' && document.getElementById('osmImportStatus');
        if (stEl) {
          stEl.textContent = 'Real OSM active (' + osmStats.chunks + ' chunks · ' + osmStats.roads + ' roads · ' + osmStats.buildings + ' detailed buildings · ' + osmStats.busStops + ' shelters · ' + osmStats.pois + ' POIs) · © OpenStreetMap contributors (ODbL 1.0)';
        }
      }).catch(function() {});
      });
    }).catch(function() {});

    function updateChunkVisibility(px, pz, maxDist) {
      var lim = Number(maxDist) > 0 ? Number(maxDist) : 1400;
      for (var i = 0; i < chunkEntries.length; i++) {
        var ch = chunkEntries[i];
        var d = Math.hypot((ch.userData.cx || 0) - px, (ch.userData.cz || 0) - pz);
        ch.visible = d <= lim;
      }
    }

    return {
      root: root,
      osmGroup: osmGroup,
      busStops: busStops,
      parkings: parkings,
      osmStats: osmStats,
      updateChunkVisibility: updateChunkVisibility,
      importOsmJson: importOsmJson,
      sources: [
        { name: 'OpenStreetMap', role: 'Real PCMC, Shivajinagar & Old Pune chunks loaded (ODbL 1.0)', url: 'https://www.openstreetmap.org' },
        { name: 'Overpass Turbo', role: 'Extract additional Pune & PCMC geographic JSON', url: 'https://overpass-turbo.eu' },
        { name: 'PMRDA', role: 'Metropolitan planning & Ring Rd / Line 3', url: 'https://www.pmrda.gov.in' },
        { name: 'Pune Municipal Corp (PMC)', role: 'Civic wards, DP roads, heritage, parks', url: 'https://www.pmc.gov.in' },
        { name: 'PCMC', role: 'Pimpri-Chinchwad civic GIS & BRT corridors', url: 'https://www.pcmcindia.gov.in' },
        { name: 'Mapillary', role: 'Street-level visual references (CC BY-SA 4.0)', url: 'https://www.mapillary.com' }
      ]
    };
  }

  G.PM_OSM = { buildMobilityExtras: buildMobilityExtras };
})(window);
