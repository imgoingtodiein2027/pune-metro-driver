// ---------- Open-World AABB Collision Physics, Moving PMPML Buses, Moving Indian Railways Trains & Drivable Vehicles ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;

  var GY = -14.0;

  // Vehicle wheel discovery regexes (skip steering wheels, arches, liners, calipers, etc.)
  var WHEEL_NAME_RE = /wheel|tire|tyre/i;
  var WHEEL_EXCLUDE_RE = /steer|handle|arch|well|liner|fender|mudguard|trim|flare|caliper|disc|brake/i;
  var FRONT_WHEEL_RE = /(^|_)f([lr])?($|_)|front/i;

  // Shared scratch math objects (avoid per-frame allocations)
  var _v0 = new T.Vector3();
  var _v1 = new T.Vector3();
  var _v2 = new T.Vector3();
  var _v3 = new T.Vector3();
  var _m0 = new T.Matrix4();
  var _m1 = new T.Matrix4();
  var _q0 = new T.Quaternion();
  var _q1 = new T.Quaternion();
  var _box = new T.Box3();
  var _axisX = new T.Vector3(1, 0, 0);
  var _axisY = new T.Vector3(0, 1, 0);

  // Realistic vehicle physics & suspension profiles
  // Drag curve: F_drag / m = c1 * v + c2 * v * |v| (rolling resistance + aerodynamic drag)
  var VEH_SPECS = {
    car: {
      maxSpd: 24.0,
      maxRev: 7.5,
      accel: 12.6,
      revAccel: 9.0,
      brakeDecel: 17.5,
      handbrakeDecel: 22.0,
      c1: 0.16,
      c2: 0.0085,
      engineBrake: 0.65,
      colRad: 1.25,
      wheelR: 0.34,
      baseYawRate: 2.05,
      steerFalloff: 0.032,
      maxSteerVis: 0.44,
      maxPitch: 0.058,
      pitchGain: 0.0033,
      maxRoll: 0.068,
      rollGain: 0.0032,
      kPitch: 42.0,
      dPitch: 9.2,
      kRoll: 48.0,
      dRoll: 9.8,
      isTwoWheeler: false
    },
    auto: {
      maxSpd: 13.0,
      maxRev: 4.5,
      accel: 8.8,
      revAccel: 6.5,
      brakeDecel: 14.0,
      handbrakeDecel: 18.0,
      c1: 0.22,
      c2: 0.018,
      engineBrake: 0.80,
      colRad: 0.78,
      wheelR: 0.30,
      baseYawRate: 2.65,
      steerFalloff: 0.048,
      maxSteerVis: 0.52,
      maxPitch: 0.072,
      pitchGain: 0.0046,
      maxRoll: 0.088,
      rollGain: 0.0046,
      kPitch: 36.0,
      dPitch: 8.2,
      kRoll: 34.0,
      dRoll: 7.8,
      isTwoWheeler: false
    },
    scooter: {
      maxSpd: 18.0,
      maxRev: 3.5,
      accel: 10.8,
      revAccel: 5.0,
      brakeDecel: 16.0,
      handbrakeDecel: 20.0,
      c1: 0.18,
      c2: 0.014,
      engineBrake: 0.70,
      colRad: 0.72,
      wheelR: 0.24,
      baseYawRate: 2.35,
      steerFalloff: 0.042,
      maxSteerVis: 0.50,
      maxPitch: 0.068,
      pitchGain: 0.0038,
      maxRoll: 0.34,
      leanGain: 0.017,
      kPitch: 46.0,
      dPitch: 9.8,
      kRoll: 38.0,
      dRoll: 9.6,
      isTwoWheeler: true
    }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function smoothstep(t) {
    var x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  // Semi-implicit Euler spring-damper sub-stepped for unconditional stability
  function stepSpring(state, posKey, velKey, target, k, d, dt) {
    var rem = dt;
    while (rem > 0) {
      var h = rem > 0.016 ? 0.016 : rem;
      var acc = (target - state[posKey]) * k - state[velKey] * d;
      state[velKey] += acc * h;
      state[posKey] += state[velKey] * h;
      rem -= h;
    }
  }

  // Compute bounding box of `node` expressed in `node`'s own local coordinate space
  function getNodeLocalBounds(node, outBox) {
    outBox.makeEmpty();
    _m0.copy(node.matrixWorld).invert();
    node.traverse(function(m) {
      if (!m.isMesh || !m.geometry) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      var bb = m.geometry.boundingBox;
      if (!bb || bb.isEmpty()) return;
      _m1.multiplyMatrices(_m0, m.matrixWorld);
      for (var xi = 0; xi < 2; xi++) {
        for (var yi = 0; yi < 2; yi++) {
          for (var zi = 0; zi < 2; zi++) {
            _v0.set(
              xi ? bb.max.x : bb.min.x,
              yi ? bb.max.y : bb.min.y,
              zi ? bb.max.z : bb.min.z
            ).applyMatrix4(_m1);
            outBox.expandByPoint(_v0);
          }
        }
      }
    });
    return outBox;
  }

  // Collect rotatable wheel nodes for both procedural vehicles and imported Blender GLB models.
  // Safe pivot guard ensures off-center or merged wheel geometry is never orbited around origin.
  function collectWheels(rootObj, fallbackRadius) {
    if (!rootObj) return [];
    if (rootObj.userData && Array.isArray(rootObj.userData._wheels) && rootObj.userData._wheels.length) {
      return rootObj.userData._wheels;
    }
    var list = [];
    rootObj.updateMatrixWorld(true);
    var rootInv = new T.Matrix4().copy(rootObj.matrixWorld).invert();
    var rootQuat = new T.Quaternion();
    rootObj.getWorldQuaternion(rootQuat);
    var rootQuatInv = rootQuat.clone().invert();

    function walk(node) {
      var children = node.children || [];
      for (var i = 0; i < children.length; i++) {
        var child = children[i];
        var name = child.name || '';
        if (WHEEL_NAME_RE.test(name) && !WHEEL_EXCLUDE_RE.test(name)) {
          getNodeLocalBounds(child, _box);
          if (!_box.isEmpty()) {
            _box.getSize(_v1);
            _box.getCenter(_v2);
            var dx = _v1.x, dy = _v1.y, dz = _v1.z;
            var maxYZ = Math.max(dy, dz);
            var minYZ = Math.min(dy, dz);
            var rLocal = (dy + dz) * 0.25;
            var offsetYZ = Math.hypot(_v2.y, _v2.z);
            var circular = dy > 0.12 && dz > 0.12 && dy < 2.2 && dz < 2.2 &&
              Math.abs(dy - dz) <= maxYZ * 0.35 && dx < minYZ * 1.25;
            var centered = rLocal > 0.06 && offsetYZ <= rLocal * 0.30;

            if (circular && centered) {
              // Convert local radius & position into vehicle root space
              var worldScale = new T.Vector3();
              child.getWorldScale(worldScale);
              var rootScale = new T.Vector3();
              rootObj.getWorldScale(rootScale);
              var rWorld = rLocal * (Math.abs(worldScale.y) + Math.abs(worldScale.z)) * 0.5;
              var rVehicle = rWorld / Math.max(0.01, (Math.abs(rootScale.y) + Math.abs(rootScale.z)) * 0.5);
              var radius = (rVehicle > 0.08 && rVehicle < 1.5) ? rVehicle : (fallbackRadius || 0.32);

              _v3.setFromMatrixPosition(child.matrixWorld).applyMatrix4(rootInv);
              var isFront = FRONT_WHEEL_RE.test(name) && _v3.z > 0.15;

              var nodeWorldQuat = new T.Quaternion();
              child.getWorldQuaternion(nodeWorldQuat);
              var relQuatInv = nodeWorldQuat.clone().premultiply(rootQuatInv).invert();
              var spinAxis = _axisX.clone().applyQuaternion(relQuatInv).normalize();
              var upAxis = _axisY.clone().applyQuaternion(relQuatInv).normalize();

              list.push({
                node: child,
                radius: radius,
                isFront: isFront,
                isProcedural: false,
                baseQuat: child.quaternion.clone(),
                spinAxis: spinAxis,
                upAxis: upAxis,
                angle: 0
              });
              // Stop descending so multi-material glTF child primitives are never double-rotated
              continue;
            }
          }
        }
        walk(child);
      }
    }

    walk(rootObj);
    return list;
  }

  function stepWheels(wheels, speed, dt, steerAngle, handbrake) {
    if (!wheels || !wheels.length) return;
    for (var i = 0; i < wheels.length; i++) {
      var w = wheels[i];
      var slipFactor = 1.0;
      if (handbrake && Math.abs(speed) > 0.35) {
        slipFactor = w.isFront ? 0.65 : 0.08;
      }
      var omega = (speed * slipFactor) / Math.max(0.08, w.radius);
      w.angle += omega * dt;
      if (w.angle > Math.PI * 200 || w.angle < -Math.PI * 200) {
        w.angle = w.angle % (Math.PI * 2);
      }
      if (w.isProcedural) {
        w.node.rotation.x = w.angle;
        if (w.steerPivot) {
          w.steerPivot.rotation.y = w.isFront ? -steerAngle : 0;
        }
      } else {
        w.node.quaternion.copy(w.baseQuat);
        if (w.isFront && steerAngle) {
          _q0.setFromAxisAngle(w.upAxis, -steerAngle);
          w.node.quaternion.multiply(_q0);
        }
        _q1.setFromAxisAngle(w.spinAxis, w.angle);
        w.node.quaternion.multiply(_q1);
      }
    }
  }

  function makeProceduralWheel(radius, width, wMat, hubMat, isFront) {
    var steerPivot = isFront ? new T.Group() : null;
    var wheelGeo = new T.CylinderGeometry(radius, radius, width, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    var wm = new T.Mesh(wheelGeo, wMat);
    // Subtle alloy hub cross-bars so continuous wheel spin is clearly readable
    var bar1 = new T.Mesh(new T.BoxGeometry(width + 0.022, radius * 1.12, radius * 0.20), hubMat);
    var bar2 = new T.Mesh(new T.BoxGeometry(width + 0.022, radius * 0.20, radius * 1.12), hubMat);
    wm.add(bar1);
    wm.add(bar2);
    if (steerPivot) {
      steerPivot.add(wm);
    }
    return {
      holder: steerPivot || wm,
      entry: {
        node: wm,
        steerPivot: steerPivot,
        radius: radius,
        isFront: !!isFront,
        isProcedural: true,
        angle: 0
      }
    };
  }

  // Solid building collider registry (minX, maxX, minZ, maxZ, label)
  var colliders = [];

  function addCollider(cx, cz, w, d, label) {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      label: label || 'building'
    });
  }

  function clearDynamicColliders() {
    var kept = colliders.filter(function(c) { return c.staticCore; });
    colliders.length = 0;
    for (var i = 0; i < kept.length; i++) colliders.push(kept[i]);
  }

  // Register static PCMC core buildings (matching pcmc_city.js footprints, leaving doorway cutouts for the 4 enterable interiors!)
  function seedPcmcColliders() {
    var core = [
      // East Pimpri Market Row (x=33, w=12 -> 27..39)
      [33, 38, 12, 14, 'Shree Ganesh Kirana', true],
      [33, 12, 12, 15, 'Vaishali Dosa', true],
      [33, -20, 12, 13, 'Apollo Medical', true],
      [33, -38, 12, 12, 'Pune Bakery', true],
      // West Chinchwad Row (x=-35, w=12 -> -41..-29)
      [-35, 46, 12, 13, 'Mobile Repair', true],
      [-35, 22, 12, 14, 'Tech Hub Office', true],
      [-35, -2, 12, 14, 'Sai Residency', true],
      [-35, -28, 12, 13, 'Style Garments', true]
    ];
    core.forEach(function(b) {
      colliders.push({
        minX: b[0] - b[2] * 0.5,
        maxX: b[0] + b[2] * 0.5,
        minZ: b[1] - b[3] * 0.5,
        maxZ: b[1] + b[3] * 0.5,
        label: b[4],
        staticCore: true,
        enterable: (b[0] === 33 && (b[1] === 38 || b[1] === 12)) || (b[0] === -35 && (b[1] === 22 || b[1] === -2))
      });
    });
  }

  // Smooth Circle-vs-AABB sliding collision resolution with outward contact normal
  function resolveCollision(x, z, r, ignoreEnterable) {
    var rx = x, rz = z;
    var rad = r || 0.48;
    var nxSum = 0, nzSum = 0, hitCount = 0;
    var maxDepth = 0;
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (ignoreEnterable && c.enterable) continue;
      if (rx + rad <= c.minX || rx - rad >= c.maxX || rz + rad <= c.minZ || rz - rad >= c.maxZ) continue;
      // Compute minimal push-out axis for smooth wall sliding
      var left = (rx + rad) - c.minX;
      var right = c.maxX - (rx - rad);
      var front = (rz + rad) - c.minZ;
      var back = c.maxZ - (rz - rad);
      var m = Math.min(left, right, front, back);
      var cnx = 0, cnz = 0;
      if (m === left) { rx = c.minX - rad; cnx = -1; }
      else if (m === right) { rx = c.maxX + rad; cnx = 1; }
      else if (m === front) { rz = c.minZ - rad; cnz = -1; }
      else { rz = c.maxZ + rad; cnz = 1; }
      nxSum += cnx;
      nzSum += cnz;
      if (m > maxDepth) maxDepth = m;
      hitCount++;
    }
    var nLen = Math.hypot(nxSum, nzSum);
    var nx = nLen > 1e-5 ? nxSum / nLen : 0;
    var nz = nLen > 1e-5 ? nzSum / nLen : 0;
    return { x: rx, z: rz, hit: hitCount > 0, nx: nx, nz: nz, depth: maxDepth };
  }

  function makeBusMesh(bodyHex, accentHex) {
    var g = new T.Group();
    g.rotation.order = 'YXZ';
    // Chassis + PMPML Blue/Orange or Green E-Bus livery
    E.box(g, E.M(bodyHex, { pbr: true, metal: 0.25, rough: 0.42 }), 2.48, 1.55, 9.6, 0, 1.25, 0);
    E.box(g, E.M(accentHex), 2.50, 1.12, 9.6, 0, 2.38, 0);
    E.box(g, E.M(0x162432, { pbr: true, metal: 0.5, rough: 0.15, env: 1.3 }), 2.52, 0.80, 8.6, 0, 2.28, 0);
    E.box(g, E.M(0x12161c), 1.6, 0.34, 0.10, 0, 2.86, 4.82); // LED destination board
    E.box(g, E.M(0xfff6c0, { basic: true }), 0.42, 0.22, 0.08, -0.82, 0.88, 4.82);
    E.box(g, E.M(0xfff6c0, { basic: true }), 0.42, 0.22, 0.08, 0.82, 0.88, 4.82);
    E.box(g, E.M(0xff2828, { basic: true }), 0.40, 0.22, 0.08, -0.82, 0.90, -4.82);
    E.box(g, E.M(0xff2828, { basic: true }), 0.40, 0.22, 0.08, 0.82, 0.90, -4.82);
    var wMat = E.M(0x16181e);
    var hubMat = E.M(0xb8c0cc, { pbr: true, metal: 0.72, rough: 0.3 });
    var wheels = [];
    [[-1.18, 3.0, true], [1.18, 3.0, true], [-1.18, -3.0, false], [1.18, -3.0, false]].forEach(function(p) {
      var w = makeProceduralWheel(0.46, 0.28, wMat, hubMat, p[2]);
      w.holder.position.set(p[0], 0.46, p[1]);
      g.add(w.holder);
      wheels.push(w.entry);
    });
    g.userData._wheels = wheels;
    return g;
  }

  function makeRailRake(isLHB) {
    var g = new T.Group();
    g.rotation.order = 'YXZ';
    var coaches = [];
    var bogies = [];

    // WAP-7 / WDP-4 Electric Locomotive at front
    var loco = new T.Group();
    loco.rotation.order = 'YXZ';
    E.box(loco, E.M(0x1c1f26), 2.9, 0.65, 16.2, 0, 0.42, 0);
    E.box(loco, E.M(isLHB ? 0xf2f2ec : 0x1e4a8a, { pbr: true, metal: 0.3, rough: 0.38 }), 3.08, 3.25, 16.0, 0, 2.35, 0);
    E.box(loco, E.M(isLHB ? 0xd92626 : 0xf2c428), 3.12, 0.72, 16.04, 0, 1.95, 0);
    E.box(loco, E.M(0x14202c, { pbr: true, metal: 0.55, rough: 0.14, env: 1.3 }), 2.4, 0.85, 0.08, 0, 2.9, 8.02);
    E.box(loco, E.M(0xfffde0, { basic: true }), 0.6, 0.32, 0.08, 0, 3.6, 8.02); // loco headlight
    loco.position.set(0, 0, 42);
    g.add(loco);
    coaches.push({ node: loco, baseX: 0, baseY: 0, baseZ: 42, idx: 0, isLoco: true });

    // 4 trailing passenger coaches (crimson/silver LHB or blue ICF)
    for (var i = 0; i < 4; i++) {
      var cg = new T.Group();
      cg.rotation.order = 'YXZ';
      var baseZ = 21 - i * 22.8;
      cg.position.set(0, 0, baseZ);

      var bRear = new T.Group();
      bRear.position.set(0, 0.38, -7.2);
      E.box(bRear, E.M(0x1d2026), 2.8, 0.6, 3.4, 0, 0, 0);
      cg.add(bRear);
      bogies.push({ node: bRear, baseX: 0, idx: i * 2 });

      var bFront = new T.Group();
      bFront.position.set(0, 0.38, 7.2);
      E.box(bFront, E.M(0x1d2026), 2.8, 0.6, 3.4, 0, 0, 0);
      cg.add(bFront);
      bogies.push({ node: bFront, baseX: 0, idx: i * 2 + 1 });

      E.box(cg, E.M(isLHB ? 0xa62424 : 0x1b4c8c), 3.04, 3.1, 21.6, 0, 2.25, 0);
      E.box(cg, E.M(0x4b525c), 3.08, 0.38, 21.8, 0, 3.84, 0);
      [-1, 1].forEach(function(sd) {
        E.box(cg, E.M(isLHB ? 0xd8dce2 : 0x8cc8ff), 0.04, 0.88, 21.4, sd * 1.54, 2.48, 0);
        for (var wz = -7.2; wz <= 7.2; wz += 2.8) {
          E.box(cg, E.M(0x142232), 0.05, 0.68, 1.45, sd * 1.565, 2.48, wz);
        }
      });
      g.add(cg);
      coaches.push({ node: cg, baseX: 0, baseY: 0, baseZ: baseZ, idx: i + 1, isLoco: false });
    }
    g.userData._coaches = coaches;
    g.userData._bogies = bogies;
    return g;
  }

  function buildDrivableMesh(kind) {
    var g = new T.Group();
    g.rotation.order = 'YXZ';
    var wMat = E.M(0x15181e);
    var hubMat = E.M(0xc4ccd6, { pbr: true, metal: 0.78, rough: 0.25 });
    var wheels = [];

    if (kind === 'auto') {
      // Classic Pune Yellow-Green Bajaj Auto-Rickshaw
      E.box(g, E.M(0x166534, { pbr: true, metal: 0.28, rough: 0.4 }), 1.32, 0.82, 2.65, 0, 0.68, 0);
      E.box(g, E.M(0xfacc15), 1.28, 0.68, 2.25, 0, 1.38, -0.1);
      E.box(g, E.M(0x162432, { opacity: 0.72 }), 1.18, 0.48, 0.08, 0, 1.32, 1.04);
      E.box(g, E.M(0xfff6c0, { basic: true }), 0.34, 0.20, 0.08, 0, 0.72, 1.35);
      [[0, 1.05, true], [-0.66, -0.82, false], [0.66, -0.82, false]].forEach(function(p) {
        var w = makeProceduralWheel(0.30, 0.22, wMat, hubMat, p[2]);
        w.holder.position.set(p[0], 0.30, p[1]);
        g.add(w.holder);
        wheels.push(w.entry);
      });
    } else if (kind === 'scooter') {
      E.box(g, E.M(0x0ea5e9, { pbr: true, metal: 0.45, rough: 0.28 }), 0.48, 0.76, 1.82, 0, 0.62, 0);
      E.box(g, E.M(0x1a1d24), 0.34, 0.14, 0.72, 0, 0.88, -0.22); // seat
      E.box(g, E.M(0xc4ccd4, { pbr: true, metal: 0.8, rough: 0.2 }), 0.72, 0.08, 0.08, 0, 1.08, 0.64); // handlebar
      E.box(g, E.M(0xfff6c0, { basic: true }), 0.22, 0.16, 0.08, 0, 0.88, 0.92);
      [[0, 0.70, true], [0, -0.70, false]].forEach(function(p) {
        var w = makeProceduralWheel(0.24, 0.18, wMat, hubMat, p[2]);
        w.holder.position.set(p[0], 0.24, p[1]);
        g.add(w.holder);
        wheels.push(w.entry);
      });
    } else {
      // Modern Indian Hatchback Car (White / Metallic Blue)
      E.box(g, E.M(0xe6eaee, { pbr: true, metal: 0.52, rough: 0.24, env: 1.3 }), 1.82, 0.74, 4.18, 0, 0.68, 0);
      E.box(g, E.M(0xdce2e8, { pbr: true, metal: 0.52, rough: 0.22, env: 1.3 }), 1.56, 0.62, 2.28, 0, 1.28, -0.22);
      E.box(g, E.M(0x152536, { pbr: true, metal: 0.6, rough: 0.12, env: 1.5 }), 1.58, 0.44, 2.10, 0, 1.26, -0.22);
      E.box(g, E.M(0xfff9d4, { basic: true }), 0.40, 0.18, 0.08, -0.62, 0.72, 2.11);
      E.box(g, E.M(0xfff9d4, { basic: true }), 0.40, 0.18, 0.08, 0.62, 0.72, 2.11);
      E.box(g, E.M(0xff2828, { basic: true }), 0.40, 0.18, 0.08, -0.62, 0.74, -2.11);
      E.box(g, E.M(0xff2828, { basic: true }), 0.40, 0.18, 0.08, 0.62, 0.74, -2.11);
      [[-0.88, 1.28, true], [0.88, 1.28, true], [-0.88, -1.28, false], [0.88, -1.28, false]].forEach(function(p) {
        var w = makeProceduralWheel(0.34, 0.22, wMat, hubMat, p[2]);
        w.holder.position.set(p[0], 0.34, p[1]);
        g.add(w.holder);
        wheels.push(w.entry);
      });
    }
    g.userData._wheels = wheels;
    return g;
  }

  function buildPhysicsAndVehicles(parentScene, openWorld) {
    var root = new T.Group();
    root.name = 'punePhysicsVehicles';
    parentScene.add(root);

    seedPcmcColliders();
    // Solid PCMC street landmarks/props (clear of drivable lanes & sidewalks!)
    addCollider(22.5, 0.0, 9.4, 9.4, 'PCMC Garden Fountain');
    addCollider(17.2, 14.0, 3.0, 3.0, 'Glass Lift Shaft');
    addCollider(14.2, 32.0, 1.4, 1.4, 'Skywalk Pier');
    addCollider(16.2, 56.0, 2.5, 3.3, 'Chai Tapri Stall');
    if (openWorld && openWorld.LANDMARKS) {
      openWorld.LANDMARKS.forEach(function(lm) {
        if (lm.kind === 'wada') addCollider(lm.x, lm.z, 46, 42, lm.name);
        else if (lm.kind === 'palace') addCollider(lm.x, lm.z, 44, 18, lm.name);
        else if (lm.kind === 'temple') addCollider(lm.x, lm.z, 16, 18, lm.name);
      });
    }

    // 1. Moving PMPML City Buses along Real Arterial Corridors (~5 mph = 2.0-2.5 m/s, correct lane directions!)
    // Real schedules researched from PMPML / Moovit / Rome2Rio / Rainbow BRTS public data
    var busRoutes = [
      { routeNo: '42',  name: 'Nigdi → Katraj',               road: 'Old Mumbai-Pune Hwy (SB)', hours: '05:05–22:45', freq: '10–15 min', x1: -7.6, z1: -420, x2: -7.6, z2: 400, spd: 2.2, body: 0x165a9c, acc: 0xf27d1c }, // Southbound (+Z) in lanesW
      { routeNo: '149', name: 'Hadapsar → Bhakti Shakti',     road: 'Old Mumbai-Pune Hwy (NB)', hours: '04:30–00:00', freq: '10–15 min', x1: 9.7,  z1: 380,  x2: 9.7,  z2: -380,spd: 2.1, body: 0x15803d, acc: 0x86efac }, // Northbound (-Z) Green E-Bus
      { routeNo: '100', name: 'Spine Rd BRT ↔ PCMC',          road: 'PCMC Rainbow BRT Spine Rd',hours: '05:30–22:30', freq: '12–15 min', x1: -240, z1: -340, x2: 340,  z2: -340,spd: 2.4, body: 0x165a9c, acc: 0xf27d1c }, // Spine Road BRT
      { routeNo: '208', name: 'Hadapsar ↔ Hinjawadi Ph 3',    road: 'Nagar / Univ / Baner Rd',  hours: '05:45–22:00', freq: '15–22 min', x1: 240,  z1: 375,  x2: 880,  z2: 270, spd: 2.5, body: 0x15803d, acc: 0x86efac }, // Cross-city E-Bus
      { routeNo: '4',   name: 'Swargate ↔ Shivaji Nagar',     road: 'Karve / Tilak Rd',         hours: '05:40–22:45', freq: '10 min',    x1: -720, z1: 580,  x2: 60,   z2: 580, spd: 2.2, body: 0x165a9c, acc: 0xf27d1c }, // Tilak/Karve corridor
      { routeNo: '2',   name: 'Swargate ↔ Shivaji Nagar',     road: 'FC / JM Rd via Mandai',    hours: '05:00–21:40', freq: '10–20 min', x1: -40,  z1: 400,  x2: 120,  z2: 510, spd: 2.0, body: 0x15803d, acc: 0x86efac }  // Mandai / FC-JM Loop
    ];
    var buses = busRoutes.map(function(rt, i) {
      var m = makeBusMesh(rt.body, rt.acc);
      m.rotation.order = 'YXZ';
      root.add(m);
      var len = Math.max(10, Math.hypot(rt.x2 - rt.x1, rt.z2 - rt.z1));
      var t0 = (i * 0.19) % 1;
      var ux = (rt.x2 - rt.x1) / len;
      var uz = (rt.z2 - rt.z1) / len;
      var initYaw = Math.atan2(ux, uz);
      return {
        mesh: m,
        rt: rt,
        len: len,
        ux: ux,
        uz: uz,
        s: t0 * len,
        t: t0,
        dir: 1,
        speed: rt.spd * 0.85,
        yaw: initYaw,
        pitch: 0,
        pitchVel: 0,
        roll: 0,
        rollVel: 0,
        heavePhase: i * 1.37,
        turning: false,
        turnAng: 0,
        turnRadius: 1.65,
        wheels: collectWheels(m, 0.46)
      };
    });

    // 2. Moving Indian Railways Broad-Gauge Trains (WAP-7/LHB & ICF Blue)
    var railWaypoints = [
      { x: -102, z: -185 }, // Chinchwad
      { x: 86,   z: -95 },  // Pimpri
      { x: -52,  z: 145 },  // Dapodi
      { x: 28,   z: 215 },  // Khadki
      { x: 82,   z: 365 },  // Shivajinagar
      { x: 245,  z: 445 },  // Pune Junction
      { x: 720,  z: 590 }   // Hadapsar
    ];
    var railSegN = railWaypoints.length - 1;
    var railCumLen = [0];
    for (var wp = 0; wp < railSegN; wp++) {
      var segLen = Math.hypot(
        railWaypoints[wp + 1].x - railWaypoints[wp].x,
        railWaypoints[wp + 1].z - railWaypoints[wp].z
      );
      railCumLen.push(railCumLen[wp] + segLen);
    }
    var railTotalLen = railCumLen[railSegN];

    function progToArcLen(p) {
      var f = clamp(p, 0, 1) * railSegN;
      var i = Math.min(railSegN - 1, Math.floor(f));
      return railCumLen[i] + (railCumLen[i + 1] - railCumLen[i]) * (f - i);
    }

    function sampleRail(s) {
      var cs = clamp(s, 0, railTotalLen);
      var idx = 0;
      while (idx < railSegN - 1 && cs > railCumLen[idx + 1]) idx++;
      var segStart = railCumLen[idx];
      var segEnd = railCumLen[idx + 1];
      var segL = Math.max(0.01, segEnd - segStart);
      var lf = (cs - segStart) / segL;
      var p0 = railWaypoints[idx], p1 = railWaypoints[idx + 1];
      return {
        x: p0.x + (p1.x - p0.x) * lf,
        z: p0.z + (p1.z - p0.z) * lf,
        dx: (p1.x - p0.x) / segL,
        dz: (p1.z - p0.z) / segL,
        segIdx: idx
      };
    }

    var railTrains = [
      {
        mesh: makeRailRake(true),
        prog: 0.25,
        s: progToArcLen(0.25),
        dir: 1,
        spd: 0.011,
        cruiseSpd: 16.5,
        speed: 14.0,
        accel: 0,
        yaw: null,
        dwell: 0,
        dwellStation: -1,
        lastDwellStation: -1,
        oscPhase: 0.0
      },
      {
        mesh: makeRailRake(false),
        prog: 0.78,
        s: progToArcLen(0.78),
        dir: -1,
        spd: 0.010,
        cruiseSpd: 14.8,
        speed: 12.5,
        accel: 0,
        yaw: null,
        dwell: 0,
        dwellStation: -1,
        lastDwellStation: -1,
        oscPhase: 2.4
      }
    ];
    railTrains.forEach(function(tr) {
      var sp = sampleRail(tr.s);
      tr.yaw = Math.atan2(sp.dx * tr.dir, sp.dz * tr.dir);
      tr.mesh.rotation.order = 'YXZ';
      tr.mesh.position.set(sp.x - 3.6, GY + 0.12, sp.z);
      tr.mesh.rotation.y = tr.yaw;
      root.add(tr.mesh);
    });

    var blenderVehModels = {};

    // 3. Player Drivable Vehicle (Auto / Hatchback / Scooter — enter with [F] or Dock/Mobile button!)
    var vehKinds = ['car', 'auto', 'scooter'];
    var veh = {
      kind: 'car',
      mesh: buildDrivableMesh('car'),
      x: 20.5, y: GY + 0.06, z: 34.0,
      yaw: Math.PI,
      speed: 0,
      driving: false,
      pitch: 0,
      roll: 0,
      heave: 0,
      yawRate: 0,
      accel: 0,
      steerAngle: 0,
      wheelSpin: 0
    };
    var vehDyn = {
      pitchVel: 0,
      rollVel: 0,
      heaveVel: 0,
      bumpVx: 0,
      bumpVz: 0,
      roadPhase: 0,
      wheels: collectWheels(veh.mesh, VEH_SPECS.car.wheelR)
    };
    veh.mesh.rotation.order = 'YXZ';
    veh.mesh.position.set(veh.x, veh.y, veh.z);
    veh.mesh.rotation.set(0, veh.yaw, 0);
    root.add(veh.mesh);

    function createVehicleMesh(kind) {
      if (blenderVehModels[kind]) return blenderVehModels[kind].clone(true);
      return buildDrivableMesh(kind);
    }

    function syncVehTransform() {
      var px = Number.isFinite(veh.x) ? veh.x : 20.5;
      var py = Number.isFinite(veh.y) ? veh.y : GY + 0.06;
      var pz = Number.isFinite(veh.z) ? veh.z : 34.0;
      var hv = Number.isFinite(veh.heave) ? veh.heave : 0;
      var pt = Number.isFinite(veh.pitch) ? veh.pitch : 0;
      var yw = Number.isFinite(veh.yaw) ? veh.yaw : Math.PI;
      var rl = Number.isFinite(veh.roll) ? veh.roll : 0;
      veh.mesh.rotation.order = 'YXZ';
      veh.mesh.position.set(px, py + hv, pz);
      veh.mesh.rotation.set(pt, yw, rl);
    }

    function resetVehDynamics() {
      veh.pitch = 0;
      veh.roll = 0;
      veh.heave = 0;
      veh.yawRate = 0;
      veh.accel = 0;
      veh.steerAngle = 0;
      vehDyn.pitchVel = 0;
      vehDyn.rollVel = 0;
      vehDyn.heaveVel = 0;
      vehDyn.bumpVx = 0;
      vehDyn.bumpVz = 0;
    }

    function registerVehicleModel(kind, proto) {
      blenderVehModels[kind] = proto;
      if (kind === 'bus') {
        for (var i = 0; i < buses.length; i++) {
          var oldB = buses[i].mesh;
          var nb = proto.clone(true);
          nb.rotation.order = 'YXZ';
          nb.position.copy(oldB.position);
          nb.rotation.copy(oldB.rotation);
          root.remove(oldB);
          root.add(nb);
          buses[i].mesh = nb;
          buses[i].wheels = collectWheels(nb, 0.50);
        }
      } else if (veh.kind === kind) {
        var oldV = veh.mesh;
        var nv = proto.clone(true);
        nv.rotation.order = 'YXZ';
        veh.mesh = nv;
        vehDyn.wheels = collectWheels(nv, (VEH_SPECS[kind] || VEH_SPECS.car).wheelR);
        syncVehTransform();
        root.remove(oldV);
        root.add(nv);
      }
    }

    function switchVehicleKind(kind) {
      if (vehKinds.indexOf(kind) < 0) return;
      veh.kind = kind;
      root.remove(veh.mesh);
      var nm = createVehicleMesh(kind);
      nm.rotation.order = 'YXZ';
      veh.mesh = nm;
      vehDyn.wheels = collectWheels(nm, (VEH_SPECS[kind] || VEH_SPECS.car).wheelR);
      vehDyn.pitchVel = 0;
      vehDyn.rollVel = 0;
      vehDyn.heaveVel = 0;
      veh.pitch = 0;
      veh.roll = 0;
      veh.heave = 0;
      syncVehTransform();
      root.add(veh.mesh);
    }

    function summonNear(px, pz, yaw) {
      if (veh.driving) return;
      var spec = VEH_SPECS[veh.kind] || VEH_SPECS.car;
      var sr = resolveCollision(
        clamp(px + Math.sin(yaw) * 3.8, -1265, 1265),
        clamp(pz + Math.cos(yaw) * 3.8, -1265, 1265),
        spec.colRad || 1.35,
        false
      );
      veh.x = sr.x;
      veh.z = sr.z;
      veh.yaw = yaw;
      veh.speed = 0;
      resetVehDynamics();
      syncVehTransform();
    }

    function stepVehicle(dt, throttle, steer, handbrake) {
      var stepDt = clamp(dt || 0, 0, 0.1);
      var spec = VEH_SPECS[veh.kind] || VEH_SPECS.car;
      var thr = clamp(throttle || 0, -1, 1);
      var str = clamp(steer || 0, -1, 1);
      var brk = !!handbrake;
      var prevSpeed = veh.speed;

      // 1. Longitudinal traction, rolling resistance & quadratic aerodynamic drag:
      //    F_drag = c1 * v + c2 * v * |v|
      var drag = spec.c1 * veh.speed + spec.c2 * veh.speed * Math.abs(veh.speed);
      var drive = 0;
      if (brk) {
        if (Math.abs(veh.speed) > 0.08) {
          var sgnB = veh.speed > 0 ? 1 : -1;
          var brkStep = spec.handbrakeDecel * stepDt;
          if (Math.abs(veh.speed) <= brkStep) veh.speed = 0;
          else veh.speed -= sgnB * brkStep;
        } else {
          veh.speed = 0;
        }
        veh.speed -= drag * stepDt;
      } else if (thr > 0.05) {
        if (veh.speed < -0.25) {
          // Pressing gas while reversing applies strong forward braking first
          drive = spec.brakeDecel * thr;
        } else {
          // Smooth gentle top-end traction taper near maxSpd
          var ratio = Math.max(0, veh.speed / spec.maxSpd);
          var taper = 1.0 - 0.35 * ratio * ratio;
          drive = spec.accel * thr * Math.max(0.2, taper);
        }
        veh.speed = clamp(veh.speed + (drive - drag) * stepDt, -spec.maxRev, spec.maxSpd);
      } else if (thr < -0.05) {
        if (veh.speed > 0.25) {
          // Service braking while moving forward
          drive = spec.brakeDecel * thr;
        } else {
          drive = spec.revAccel * thr;
        }
        veh.speed = clamp(veh.speed + (drive - drag) * stepDt, -spec.maxRev, spec.maxSpd);
      } else {
        // Coasting with rolling resistance, aero drag & mild engine braking
        var coastDecel = drag + spec.engineBrake * veh.speed;
        var nextSpd = veh.speed - coastDecel * stepDt;
        if ((veh.speed > 0 && nextSpd < 0) || (veh.speed < 0 && nextSpd > 0)) veh.speed = 0;
        else veh.speed = nextSpd;
      }
      if (Math.abs(veh.speed) < 0.04 && Math.abs(thr) < 0.05) veh.speed = 0;

      // 2. Smooth speed-sensitive steering response & yaw rate
      var steerTarget = str * spec.maxSteerVis;
      var steerBlend = 1 - Math.exp(-11.0 * stepDt);
      veh.steerAngle += (steerTarget - veh.steerAngle) * steerBlend;
      var normSteer = veh.steerAngle / spec.maxSteerVis;

      var yawRate = 0;
      var absSpd = Math.abs(veh.speed);
      if (absSpd > 0.20) {
        var lowT = clamp(absSpd / 4.2, 0, 1);
        var lowFactor = lowT * (2 - lowT);
        var highFalloff = 1.0 / (1.0 + spec.steerFalloff * absSpd);
        var driftBoost = brk && absSpd > 5.0 ? 1.28 : 1.0;
        var turnRate = spec.baseYawRate * lowFactor * highFalloff * driftBoost * (veh.speed >= 0 ? 1 : -1);
        yawRate = -normSteer * turnRate;
        veh.yaw += yawRate * stepDt;
      }
      veh.yawRate = yawRate;

      // 3. Planar displacement + decaying collision rebound impulse
      var hx = Math.sin(veh.yaw);
      var hz = Math.cos(veh.yaw);
      var vx = hx * veh.speed + vehDyn.bumpVx;
      var vz = hz * veh.speed + vehDyn.bumpVz;
      var bumpDecay = Math.exp(-9.0 * stepDt);
      vehDyn.bumpVx *= bumpDecay;
      vehDyn.bumpVz *= bumpDecay;
      if (Math.abs(vehDyn.bumpVx) < 0.02) vehDyn.bumpVx = 0;
      if (Math.abs(vehDyn.bumpVz) < 0.02) vehDyn.bumpVz = 0;

      var nx = veh.x + vx * stepDt;
      var nz = veh.z + vz * stepDt;

      // Soft world boundary check with normal damping
      if (nx < -1270 || nx > 1270) {
        nx = clamp(nx, -1270, 1270);
        veh.speed *= 0.45;
      }
      if (nz < -1270 || nz > 1270) {
        nz = clamp(nz, -1270, 1270);
        veh.speed *= 0.45;
      }

      // 4. Gentle building collision normal bounce & tangent wall-slide damping
      var res = resolveCollision(nx, nz, spec.colRad, false);
      if (res.hit) {
        var cnx = res.nx, cnz = res.nz;
        var vn = vx * cnx + vz * cnz;
        var tx = -cnz, tz = cnx;
        var vt = vx * tx + vz * tz;
        var headingDotT = hx * tx + hz * tz;
        var impactSpd = vn < 0 ? -vn : 0;

        if (impactSpd > 0.25) {
          // Gentle normal rebound velocity away from wall
          var rebound = Math.min(4.2, impactSpd * 0.26);
          vehDyn.bumpVx += cnx * rebound;
          vehDyn.bumpVz += cnz * rebound;
          // Subtle suspension jolt proportional to impact strength
          vehDyn.pitchVel += clamp(impactSpd * 0.055, 0, 0.45) * (hx * cnx + hz * cnz < 0 ? 1 : -1);
          vehDyn.heaveVel += clamp(impactSpd * 0.015, 0, 0.14);
        }

        // Preserve smooth sliding along wall tangent on glancing scrapes, damp head-on hits
        var scrapeKeep = 0.78;
        var slideFactor = Math.abs(headingDotT);
        var dampedSpeed = vt * headingDotT * scrapeKeep;
        if (Math.abs(dampedSpeed) < Math.abs(veh.speed) * (0.20 + 0.62 * slideFactor)) {
          veh.speed = dampedSpeed;
        } else {
          veh.speed *= (0.22 + 0.56 * slideFactor);
        }
      }
      veh.x = res.x;
      veh.z = res.z;

      // 5. Longitudinal & centripetal acceleration -> true suspension pitch, roll & scooter lean
      var longAccel = stepDt > 1e-4 ? clamp((veh.speed - prevSpeed) / stepDt, -26, 20) : 0;
      veh.accel += (longAccel - veh.accel) * (1 - Math.exp(-12.0 * stepDt));
      var aLat = veh.speed * veh.yawRate; // m/s^2 (+ left, - right in Three.js +Z forward right-handed space)

      // Pitch: +X rotation dips nose (+Z) down on braking (longAccel < 0), lifts nose on squat (longAccel > 0)
      var targetPitch = clamp(-veh.accel * spec.pitchGain, -spec.maxPitch, spec.maxPitch);
      var targetRoll;
      if (spec.isTwoWheeler) {
        // Two-wheeler leans INTO the turn! With +Z forward & +X left: turning right gives aLat < 0 -> +roll tilts top toward -X (right).
        targetRoll = clamp(-aLat * spec.leanGain, -spec.maxRoll, spec.maxRoll);
      } else {
        // Car/Auto suspension rolls OUTWARD under centrifugal force (aLat < 0 right turn -> -roll tilts top toward +X left).
        targetRoll = clamp(aLat * spec.rollGain, -spec.maxRoll, spec.maxRoll);
      }

      // Run spring cleanly on vehDyn mirrors so veh stays crisp (no undefined pitchVel -> NaN!)
      var tmpP = { p: Number.isFinite(veh.pitch) ? veh.pitch : 0, v: Number.isFinite(vehDyn.pitchVel) ? vehDyn.pitchVel : 0 };
      stepSpring(tmpP, 'p', 'v', targetPitch, spec.kPitch, spec.dPitch, stepDt);
      veh.pitch = clamp(Number.isFinite(tmpP.p) ? tmpP.p : 0, -spec.maxPitch * 1.4, spec.maxPitch * 1.4);
      vehDyn.pitchVel = Number.isFinite(tmpP.v) ? tmpP.v : 0;

      var tmpR = { p: Number.isFinite(veh.roll) ? veh.roll : 0, v: Number.isFinite(vehDyn.rollVel) ? vehDyn.rollVel : 0 };
      stepSpring(tmpR, 'p', 'v', targetRoll, spec.kRoll, spec.dRoll, stepDt);
      veh.roll = clamp(Number.isFinite(tmpR.p) ? tmpR.p : 0, -spec.maxRoll * 1.35, spec.maxRoll * 1.35);
      vehDyn.rollVel = Number.isFinite(tmpR.v) ? tmpR.v : 0;

      // Subtle road-micro heave + braking squat drop so chassis feels planted on asphalt
      vehDyn.roadPhase += absSpd * stepDt * 3.8;
      var roadRipple = Math.sin(vehDyn.roadPhase) * 0.0045 * clamp(absSpd / 10, 0, 1);
      var targetHeave = roadRipple - Math.abs(veh.pitch) * 0.14;
      var tmpH = { p: veh.heave, v: vehDyn.heaveVel };
      stepSpring(tmpH, 'p', 'v', targetHeave, 75.0, 14.0, stepDt);
      veh.heave = clamp(tmpH.p, -0.025, 0.025);
      vehDyn.heaveVel = tmpH.v;

      // 6. Continuous wheel spin (omega = v / r) & front-wheel visual steering
      veh.wheelSpin += (veh.speed / spec.wheelR) * stepDt;
      stepWheels(vehDyn.wheels, veh.speed, stepDt, veh.steerAngle, brk);

      syncVehTransform();
      return veh;
    }

    function update(dt, under) {
      root.visible = !under;
      if (under) return;
      var stepDt = clamp(dt || 0, 0, 0.1);

      // Move PMPML City Buses with smooth accel/decel & C1 semicircular end-of-corridor U-turn easing
      for (var i = 0; i < buses.length; i++) {
        var b = buses[i], r = b.rt;
        var R = b.turnRadius;
        var leftBaseX = b.uz;
        var leftBaseZ = -b.ux;
        var prevYaw = b.yaw;
        var prevSpd = b.speed;
        var bx, bz, targetSpd;

        if (b.turning) {
          // Soft U-turn crawl around corridor endpoint between outbound and inbound left-hand lanes
          targetSpd = Math.min(2.35, r.spd * 0.48);
          var bAcc = targetSpd > b.speed ? 1.6 : 2.6;
          if (Math.abs(targetSpd - b.speed) <= bAcc * stepDt) b.speed = targetSpd;
          else b.speed += (targetSpd > b.speed ? 1 : -1) * bAcc * stepDt;

          b.turnAng += (b.speed / R) * stepDt;
          var fwdX = b.ux * b.dir, fwdZ = b.uz * b.dir;
          var leftX = leftBaseX * b.dir, leftZ = leftBaseZ * b.dir;
          var endX = b.dir > 0 ? r.x2 : r.x1;
          var endZ = b.dir > 0 ? r.z2 : r.z1;

          if (b.turnAng >= Math.PI) {
            b.turnAng = 0;
            b.turning = false;
            b.dir = -b.dir;
            b.s = b.dir > 0 ? 0 : b.len;
            fwdX = b.ux * b.dir; fwdZ = b.uz * b.dir;
            leftX = leftBaseX * b.dir; leftZ = leftBaseZ * b.dir;
            bx = endX + leftX * R;
            bz = endZ + leftZ * R;
            b.yaw = Math.atan2(fwdX, fwdZ);
          } else {
            var ca = Math.cos(b.turnAng), sa = Math.sin(b.turnAng);
            bx = endX + (leftX * ca + fwdX * sa) * R;
            bz = endZ + (leftZ * ca + fwdZ * sa) * R;
            var vxT = -leftX * sa + fwdX * ca;
            var vzT = -leftZ * sa + fwdZ * ca;
            b.yaw = Math.atan2(vxT, vzT);
          }
        } else {
          var distLeft = b.dir > 0 ? (b.len - b.s) : b.s;
          var easeZone = 26.0;
          var turnCrawl = Math.min(2.35, r.spd * 0.48);
          if (distLeft < easeZone) {
            var eT = smoothstep(distLeft / easeZone);
            targetSpd = turnCrawl + (r.spd - turnCrawl) * eT;
          } else {
            targetSpd = r.spd;
          }

          var accelLim = targetSpd > b.speed ? 1.75 : 2.35;
          if (Math.abs(targetSpd - b.speed) <= accelLim * stepDt) b.speed = targetSpd;
          else b.speed += (targetSpd > b.speed ? 1 : -1) * accelLim * stepDt;

          b.s += b.speed * stepDt * b.dir;
          if (b.s >= b.len) {
            b.s = b.len;
            b.turning = true;
            b.turnAng = 0;
          } else if (b.s <= 0) {
            b.s = 0;
            b.turning = true;
            b.turnAng = 0;
          }
          b.t = clamp(b.s / b.len, 0, 1);
          bx = r.x1 + (r.x2 - r.x1) * b.t + leftBaseX * b.dir * R;
          bz = r.z1 + (r.z2 - r.z1) * b.t + leftBaseZ * b.dir * R;
          b.yaw = Math.atan2(b.ux * b.dir, b.uz * b.dir);
        }

        // Subtle bus suspension pitch (braking dive / launch squat) & roll in U-turns
        var bLongAcc = stepDt > 1e-4 ? clamp((b.speed - prevSpd) / stepDt, -6, 6) : 0;
        var bYawRate = stepDt > 1e-4 ? wrapAngle(b.yaw - prevYaw) / stepDt : 0;
        var bLatAcc = b.speed * bYawRate;
        var busPitchT = clamp(-bLongAcc * 0.0085, -0.04, 0.04);
        var busRollT = clamp(bLatAcc * 0.011, -0.06, 0.06);

        var bP = { p: b.pitch, v: b.pitchVel };
        stepSpring(bP, 'p', 'v', busPitchT, 22.0, 6.8, stepDt);
        b.pitch = bP.p; b.pitchVel = bP.v;

        var bR = { p: b.roll, v: b.rollVel };
        stepSpring(bR, 'p', 'v', busRollT, 20.0, 6.4, stepDt);
        b.roll = bR.p; b.rollVel = bR.v;

        b.heavePhase += b.speed * stepDt * 1.45;
        var bHeave = Math.sin(b.heavePhase) * 0.010 * clamp(b.speed / 5, 0, 1);

        b.mesh.rotation.order = 'YXZ';
        b.mesh.position.set(bx, GY + 0.05 + bHeave, bz);
        b.mesh.rotation.set(b.pitch, b.yaw, b.roll);

        var busSteerVis = clamp(-bYawRate * 0.28, -0.38, 0.38);
        stepWheels(b.wheels, b.speed, stepDt, busSteerVis, false);
      }

      // Move Indian Railways broad-gauge trains across all 7 Pune/PCMC stations
      // with arc-length cruise pacing, station approach slowdown/brief dwell & bogie oscillation
      for (var j = 0; j < railTrains.length; j++) {
        var tr = railTrains[j];
        var prevRailSpd = tr.speed;

        if (tr.dwell > 0) {
          tr.dwell -= stepDt;
          tr.speed = 0;
          if (tr.dwell <= 0) {
            tr.dwell = 0;
            // Reverse cleanly at terminus once completely halted
            if (tr.dwellStation === 0) tr.dir = 1;
            else if (tr.dwellStation === railSegN) tr.dir = -1;
            tr.lastDwellStation = tr.dwellStation;
            tr.dwellStation = -1;
          }
        } else {
          // Determine nearest upcoming station along travel direction
          var nextIdx = -1;
          var distToNext = Infinity;
          for (var st = 0; st <= railSegN; st++) {
            var dAhead = (railCumLen[st] - tr.s) * tr.dir;
            if (dAhead >= -2.5 && dAhead < distToNext) {
              if (st === tr.lastDwellStation && Math.abs(dAhead) < 16) continue;
              distToNext = dAhead;
              nextIdx = st;
            }
          }
          // Re-arm lastDwellStation once clear of departure zone
          if (tr.lastDwellStation >= 0 && Math.abs(tr.s - railCumLen[tr.lastDwellStation]) > 22) {
            tr.lastDwellStation = -1;
          }

          var targetRailSpd = tr.cruiseSpd;
          var approachDist = 48.0;
          if (nextIdx >= 0 && distToNext < approachDist) {
            var isTerminus = (nextIdx === 0 || nextIdx === railSegN);
            var minCreep = isTerminus ? 0.65 : 1.6;
            var aFrac = smoothstep(Math.max(0, distToNext) / approachDist);
            targetRailSpd = minCreep + (tr.cruiseSpd - minCreep) * aFrac;
            if (distToNext <= 1.2) {
              // Brief realistic station dwell (longer at Chinchwad/Hadapsar termini)
              tr.s = railCumLen[nextIdx];
              tr.speed = 0;
              tr.dwellStation = nextIdx;
              tr.dwell = isTerminus ? 4.2 : 2.6;
              targetRailSpd = 0;
            }
          }

          if (tr.dwell <= 0) {
            var rAccLim = targetRailSpd > tr.speed ? 1.85 : 2.55;
            if (Math.abs(targetRailSpd - tr.speed) <= rAccLim * stepDt) tr.speed = targetRailSpd;
            else tr.speed += (targetRailSpd > tr.speed ? 1 : -1) * rAccLim * stepDt;

            tr.s = clamp(tr.s + tr.speed * stepDt * tr.dir, 0, railTotalLen);
          }
        }

        tr.prog = tr.s / railTotalLen;
        var rLongAcc = stepDt > 1e-4 ? clamp((tr.speed - prevRailSpd) / stepDt, -4, 4) : 0;
        tr.accel += (rLongAcc - tr.accel) * (1 - Math.exp(-6.0 * stepDt));

        var sp = sampleRail(tr.s);
        var targetYaw = Math.atan2(sp.dx * tr.dir, sp.dz * tr.dir);
        if (tr.dwell > 0 && tr.speed === 0 && (tr.dwellStation === 0 || tr.dwellStation === railSegN)) {
          // Keep terminus alignment steady while halted
        } else {
          var yDelta = wrapAngle(targetYaw - tr.yaw);
          var maxYawStep = 1.65 * stepDt;
          // Snap straight cleanly if facing exact opposite after terminus reversal
          if (Math.abs(yDelta) > 2.2) tr.yaw = targetYaw;
          else tr.yaw += clamp(yDelta, -maxYawStep, maxYawStep);
        }

        // Broad-gauge rail-joint oscillation & bogie hunting sway
        tr.oscPhase += (0.8 + tr.speed * 0.62) * stepDt;
        var spdFactor = clamp(tr.speed / tr.cruiseSpd, 0, 1);
        var surgePitch = clamp(-tr.accel * 0.0045, -0.014, 0.014);

        tr.mesh.rotation.order = 'YXZ';
        tr.mesh.position.set(sp.x - 3.6, GY + 0.12, sp.z);
        tr.mesh.rotation.set(0, tr.yaw, 0);

        var coaches = tr.mesh.userData && tr.mesh.userData._coaches;
        if (coaches) {
          for (var ci = 0; ci < coaches.length; ci++) {
            var ch = coaches[ci];
            var ph = tr.oscPhase - ch.idx * 1.15;
            var idleHum = ch.isLoco && tr.speed < 0.2 ? Math.sin(tr.oscPhase * 7.5) * 0.004 : 0;
            var heave = (Math.sin(ph) * 0.016 + Math.sin(ph * 2.3 + ch.idx) * 0.007) * spdFactor + idleHum;
            var sway = Math.sin(ph * 0.44 + ch.idx * 0.85) * 0.022 * spdFactor;
            var roll = Math.sin(ph * 0.44 + ch.idx * 0.85 + 0.55) * 0.013 * spdFactor;
            ch.node.position.x = ch.baseX + sway;
            ch.node.position.y = ch.baseY + heave;
            ch.node.rotation.x = surgePitch;
            ch.node.rotation.z = roll;
          }
        }
        var bogies = tr.mesh.userData && tr.mesh.userData._bogies;
        if (bogies) {
          for (var bi = 0; bi < bogies.length; bi++) {
            var bg = bogies[bi];
            var bph = tr.oscPhase * 0.72 + bg.idx * 1.35;
            bg.node.position.x = bg.baseX + Math.sin(bph) * 0.012 * spdFactor;
            bg.node.rotation.y = Math.sin(bph + 0.4) * 0.016 * spdFactor;
          }
        }
      }
    }

    return {
      root: root,
      veh: veh,
      colliders: colliders,
      addCollider: addCollider,
      clearDynamicColliders: clearDynamicColliders,
      resolveCollision: resolveCollision,
      switchVehicleKind: switchVehicleKind,
      registerVehicleModel: registerVehicleModel,
      summonNear: summonNear,
      stepVehicle: stepVehicle,
      update: update
    };
  }

  G.PM_PHYS = { buildPhysicsAndVehicles: buildPhysicsAndVehicles };
})(window);
