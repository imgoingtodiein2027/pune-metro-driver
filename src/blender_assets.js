// ---------- Blender 4.0.2 PBR GLB Asset Loader & Scene Upgrader ----------
// Loads real glTF/GLB buildings, vehicles, and street/station props exported via tools/blender/*.py.
// Gracefully falls back to procedural geometry if any GLB fails to load (e.g., offline file:// mode).
(function(G) {
  "use strict";

  var T = G.THREE;
  var GY = -14.0;

  var MANIFEST = {
    vehicles: {
      car:     './assets/blender/vehicles/pune_hatchback.glb',
      auto:    './assets/blender/vehicles/pune_auto.glb',
      scooter: './assets/blender/vehicles/pune_scooter.glb',
      bus:     './assets/blender/vehicles/pmpml_bus.glb'
    },
    buildings: {
      apartment:        './assets/blender/buildings/pcmc_apartment.glb',
      wada:             './assets/blender/buildings/puneri_wada.glb',
      commercial:       './assets/blender/buildings/pune_commercial_tower.glb',
      shaniwarWadaGate: './assets/blender/buildings/shaniwar_wada_gate.glb'
    },
    props: {
      busShelter:    './assets/blender/props/bus_shelter.glb',
      streetLamp:    './assets/blender/props/street_lamp.glb',
      chaiStall:     './assets/blender/props/chai_stall.glb',
      rainTree:      './assets/blender/props/rain_tree.glb',
      metroBench:    './assets/blender/props/metro_bench.glb',
      afcKiosk:      './assets/blender/props/pcmc_afc_kiosk.glb',
      trafficSignal: './assets/blender/props/pune_traffic_signal.glb'
    }
  };

  function prepModel(obj, castShadow) {
    obj.traverse(function(n) {
      if (!n.isMesh) return;
      n.castShadow = !!castShadow;
      n.receiveShadow = true;
      if (n.material && n.material.isMeshStandardMaterial) {
        if (n.material.envMapIntensity == null) n.material.envMapIntensity = 1.05;
        var env = (G.PM_3D && typeof G.PM_3D.getEnvMap === 'function') ? G.PM_3D.getEnvMap() : null;
        if (env && !n.material.envMap) {
          n.material.envMap = env;
        }
        n.material.needsUpdate = true;
      }
    });
    return obj;
  }

  function createBlenderAssets(scene, phys) {
    var cache = {};
    var loadedCount = 0;
    var failedCount = 0;
    var root = new T.Group();
    root.name = 'blenderAssetsRoot';
    scene.add(root);

    var stats = {
      loaded: 0,
      failed: 0,
      models: []
    };

    if (!T || typeof T.GLTFLoader !== 'function') {
      return { root: root, cache: cache, stats: stats, getModel: function() { return null; }, update: function() {} };
    }

    var loader = new T.GLTFLoader();

    function loadOne(key, url, onReady) {
      loader.load(
        url,
        function(gltf) {
          var s = gltf.scene || (gltf.scenes && gltf.scenes[0]);
          if (!s) return;
          prepModel(s, key !== 'rainTree');
          cache[key] = s;
          loadedCount++;
          stats.loaded = loadedCount;
          stats.models.push(key);
          if (onReady) onReady(s);
        },
        undefined,
        function() {
          failedCount++;
          stats.failed = failedCount;
        }
      );
    }

    function placeClone(proto, x, y, z, ry, scale) {
      var c = proto.clone(true);
      c.position.set(x, y, z);
      if (ry) c.rotation.y = ry;
      if (scale && scale !== 1) c.scale.setScalar(scale);
      root.add(c);
      return c;
    }

    // 1. Load Vehicles and seamlessly upgrade phys drivable vehicle & PMPML buses!
    Object.keys(MANIFEST.vehicles).forEach(function(kind) {
      loadOne('veh_' + kind, MANIFEST.vehicles[kind], function(proto) {
        if (phys && phys.registerVehicleModel) {
          phys.registerVehicleModel(kind, proto);
        }
      });
    });

    // 2. Load Buildings and place curated high-detail hero blocks along PCMC, Old Pune & Commercial avenues
    loadOne('bld_apartment', MANIFEST.buildings.apartment, function(proto) {
      // Flanking PCMC east/west corridors behind foreground shops (clear of road & viaduct!)
      placeClone(proto, 54, GY, 24, -Math.PI / 2, 1.0);
      placeClone(proto, 54, GY, -32, -Math.PI / 2, 1.0);
      placeClone(proto, -56, GY, 16, Math.PI / 2, 1.0);
      placeClone(proto, -56, GY, -42, Math.PI / 2, 1.0);
    });
    loadOne('bld_wada', MANIFEST.buildings.wada, function(proto) {
      // Heritage Puneri Wadas in Old Pune & PCMC cultural side-lane
      placeClone(proto, 52, GY, 78, -Math.PI / 2, 1.0);
      placeClone(proto, -54, GY, 72, Math.PI / 2, 1.0);
      placeClone(proto, -48, GY, 468, 0, 1.05); // Old Pune / Shaniwar zone
    });
    loadOne('bld_commercial', MANIFEST.buildings.commercial, function(proto) {
      // Modern IT/Commercial complexes along highway approaches & Hinjawadi corridor
      placeClone(proto, 58, GY, -92, -Math.PI / 2, 1.0);
      placeClone(proto, -60, GY, -98, Math.PI / 2, 1.0);
      placeClone(proto, -88, GY, 338, Math.PI / 4, 1.05);
    });

    // 3. Load Street & Station Props (clear of asphalt driving lanes & viaduct piers!)
    loadOne('prop_busShelter', MANIFEST.props.busShelter, function(proto) {
      placeClone(proto, 24.4, GY + 0.05, 48, -Math.PI / 2, 1.0);
      placeClone(proto, 24.4, GY + 0.05, -8, -Math.PI / 2, 1.0);
      placeClone(proto, -26.4, GY + 0.05, 18, Math.PI / 2, 1.0);
    });
    loadOne('prop_streetLamp', MANIFEST.props.streetLamp, function(proto) {
      [-95, -55, -15, 25, 65, 105].forEach(function(lz) {
        placeClone(proto, 25.0, GY + 0.04, lz, Math.PI / 2, 1.0);
        placeClone(proto, -26.8, GY + 0.04, lz, Math.PI / 2, 1.0);
      });
    });
    loadOne('prop_chaiStall', MANIFEST.props.chaiStall, function(proto) {
      placeClone(proto, 25.2, GY + 0.07, 30, -Math.PI / 2, 1.0);
      placeClone(proto, -27.2, GY + 0.07, 34, Math.PI / 2, 1.0);
    });
    loadOne('prop_rainTree', MANIFEST.props.rainTree, function(proto) {
      [
        [27.5, 62], [27.5, -52], [27.5, -78],
        [-29.5, 58], [-29.5, -48], [-29.5, -76],
        [44, 48], [-44, 42]
      ].forEach(function(p, idx) {
        placeClone(proto, p[0], GY + 0.02, p[1], idx * 1.37, 0.92 + (idx % 3) * 0.1);
      });
    });
    loadOne('bld_shaniwarWadaGate', MANIFEST.buildings.shaniwarWadaGate, function(proto) {
      // Real-world referenced Dilli Darwaza gate facing Old Pune approach at Shaniwar Wada!
      placeClone(proto, -10.0, GY, 452.0, Math.PI, 1.0);
    });
    loadOne('prop_afcKiosk', MANIFEST.props.afcKiosk, function(proto) {
      // Brushed stainless-steel TVM + AFC flap gates inside PCMC Concourse (y = -5.6)
      placeClone(proto, 14.0, -5.6, 20.5, 0, 1.0);
      placeClone(proto, 14.0, -5.6, 29.5, Math.PI, 1.0);
    });
    loadOne('prop_trafficSignal', MANIFEST.props.trafficSignal, function(proto) {
      // Overhead cantilever traffic signal gantries at PCMC junction (z = 26)
      placeClone(proto, -17.6, GY + 0.04, 26.0, 0, 1.0);
      placeClone(proto, 13.4, GY + 0.04, 26.0, Math.PI, 1.0);
    });
    loadOne('prop_metroBench', MANIFEST.props.metroBench, function(proto) {
      // Positioned cleanly along the PCMC Metro platform (y = 0.915, clear of track & player spawn!)
      placeClone(proto, 4.9, 0.915, 8, -Math.PI / 2, 1.0);
      placeClone(proto, 4.9, 0.915, 36, -Math.PI / 2, 1.0);
      placeClone(proto, 4.9, 0.915, 56, -Math.PI / 2, 1.0);
    });

    // 4. Mount generated photorealistic Pune Metro heritage poster inside PCMC Concourse
    try {
      var texLoader = new T.TextureLoader();
      texLoader.load('./assets/generated/pcmc_station_poster.jpg', function(tex) {
        tex.encoding = T.sRGBEncoding;
        var frame = new T.Mesh(
          new T.BoxGeometry(5.6, 3.25, 0.14),
          new T.MeshStandardMaterial({ color: 0x181e2c, metalness: 0.72, roughness: 0.28 })
        );
        frame.position.set(14.0, -2.9, 10.2);
        var art = new T.Mesh(
          new T.PlaneGeometry(5.32, 2.98),
          new T.MeshBasicMaterial({ map: tex })
        );
        art.position.set(0, 0, 0.08);
        frame.add(art);
        root.add(frame);
      }, undefined, function() {});
    } catch (_) {}

    return {
      root: root,
      cache: cache,
      stats: stats,
      getModel: function(key) { return cache[key] || null; },
      update: function(under) { root.visible = !under; }
    };
  }

  G.PM_BLENDER = { createBlenderAssets: createBlenderAssets, MANIFEST: MANIFEST };
})(window);
