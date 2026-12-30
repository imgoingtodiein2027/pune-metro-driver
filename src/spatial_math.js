// ---------- Applied Mathematics & Zero-GC Spatial Utilities for Pune Metro Driver ----------
(function (root) {
  "use strict";

  var TWO_PI = Math.PI * 2.0;
  var DEG_TO_RAD = Math.PI / 180.0;

  // PCMC Metro Station origin (matches project reference frame)
  var ORIGIN_LAT = 18.6285;
  var ORIGIN_LON = 73.8007;
  var EARTH_RADIUS_M = 6371008.8; // IUGG mean Earth radius (meters)

  var _originLatRad = ORIGIN_LAT * DEG_TO_RAD;
  // WGS84 local meters-per-degree evaluated at PCMC latitude (18.6285 N)
  var M_PER_DEG_LAT = 111132.92
    - 559.82 * Math.cos(2.0 * _originLatRad)
    + 1.175 * Math.cos(4.0 * _originLatRad)
    - 0.0023 * Math.cos(6.0 * _originLatRad);
  var M_PER_DEG_LON = 111412.84 * Math.cos(_originLatRad)
    - 93.5 * Math.cos(3.0 * _originLatRad)
    + 0.118 * Math.cos(5.0 * _originLatRad);

  /**
   * Wrap an angle in radians into [-PI, PI).
   */
  function wrapAngle(angle) {
    var a = (angle + Math.PI) % TWO_PI;
    if (a < 0.0) a += TWO_PI;
    return a - Math.PI;
  }

  /**
   * Critically-damped spring smoothing (Game Programming Gems 4, §1.10).
   * Mutates velObj.v (or velObj.value if that property is used) in-place with zero allocation.
   *
   * @param {number} cur - Current value.
   * @param {number} target - Desired target value.
   * @param {{v?: number, value?: number}} velObj - Mutable velocity holder.
   * @param {number} smoothTime - Approximate time to reach target (seconds).
   * @param {number} [maxSpeed=Infinity] - Optional maximum speed clamp.
   * @param {number} dt - Frame delta time (seconds).
   * @returns {number} Smoothed value.
   */
  function smoothDamp(cur, target, velObj, smoothTime, maxSpeed, dt) {
    if (!Number.isFinite(dt) || dt <= 0.0) return cur;

    var hasV = velObj != null && (typeof velObj.v === 'number' || !('value' in velObj));
    var vel = velObj ? (hasV ? (velObj.v || 0.0) : (velObj.value || 0.0)) : 0.0;

    var st = (Number.isFinite(smoothTime) && smoothTime > 0.0001) ? smoothTime : 0.0001;
    var omega = 2.0 / st;
    var x = omega * dt;
    // Cubic Padé approximation of exp(-omega * dt)
    var exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);

    var change = cur - target;
    var originalTo = target;

    if (maxSpeed !== undefined && maxSpeed !== null && Number.isFinite(maxSpeed) && maxSpeed >= 0.0) {
      var maxChange = maxSpeed * st;
      if (change > maxChange) change = maxChange;
      else if (change < -maxChange) change = -maxChange;
    }

    var clampedTarget = cur - change;
    var temp = (vel + omega * change) * dt;
    vel = (vel - omega * temp) * exp;
    var output = clampedTarget + (change + temp) * exp;

    // Prevent overshooting the original target
    if ((originalTo - cur > 0.0) === (output > originalTo)) {
      output = originalTo;
      vel = 0.0;
    }

    if (velObj) {
      if (hasV) velObj.v = vel;
      else velObj.value = vel;
    }
    return output;
  }

  /**
   * Frame-rate-independent shortest-arc exponential angle damping (radians).
   *
   * @param {number} cur - Current angle (radians).
   * @param {number} target - Target angle (radians).
   * @param {number} lambda - Damping stiffness (>= 0, higher = faster).
   * @param {number} dt - Frame delta time (seconds).
   * @returns {number} Damped angle continuing smoothly across the +/-PI seam.
   */
  function dampAngle(cur, target, lambda, dt) {
    if (!Number.isFinite(dt) || dt <= 0.0 || !Number.isFinite(lambda) || lambda <= 0.0) return cur;
    var diff = wrapAngle(target - cur);
    var t = 1.0 - Math.exp(-lambda * dt);
    return cur + diff * t;
  }

  /**
   * Uniform Catmull-Rom spline position evaluation between p1 (t=0) and p2 (t=1).
   * Supports {x, z} (default Pune Metro XZ ground plane), {x, y}, THREE.Vector3, or [x, z] tuples.
   * Pass an optional `out` object/array to avoid heap allocation.
   */
  function catmullRom2D(p0, p1, p2, p3, t, out) {
    var isArr = Array.isArray(p1);
    var useZ = !isArr && p1.z !== undefined;

    var x0, y0, x1, y1, x2, y2, x3, y3;
    if (isArr) {
      x0 = p0[0]; y0 = p0[1];
      x1 = p1[0]; y1 = p1[1];
      x2 = p2[0]; y2 = p2[1];
      x3 = p3[0]; y3 = p3[1];
    } else if (useZ) {
      x0 = p0.x; y0 = p0.z;
      x1 = p1.x; y1 = p1.z;
      x2 = p2.x; y2 = p2.z;
      x3 = p3.x; y3 = p3.z;
    } else {
      x0 = p0.x; y0 = p0.y;
      x1 = p1.x; y1 = p1.y;
      x2 = p2.x; y2 = p2.y;
      x3 = p3.x; y3 = p3.y;
    }

    var t2 = t * t;
    var t3 = t2 * t;

    var rx = 0.5 * (
      (2.0 * x1) +
      (-x0 + x2) * t +
      (2.0 * x0 - 5.0 * x1 + 4.0 * x2 - x3) * t2 +
      (-x0 + 3.0 * x1 - 3.0 * x2 + x3) * t3
    );
    var ry = 0.5 * (
      (2.0 * y1) +
      (-y0 + y2) * t +
      (2.0 * y0 - 5.0 * y1 + 4.0 * y2 - y3) * t2 +
      (-y0 + 3.0 * y1 - 3.0 * y2 + y3) * t3
    );

    if (out) {
      if (Array.isArray(out)) {
        out[0] = rx;
        out[1] = ry;
      } else if (out.z !== undefined || useZ) {
        out.x = rx;
        out.z = ry;
      } else {
        out.x = rx;
        out.y = ry;
      }
      return out;
    }
    if (isArr) return [rx, ry];
    return useZ ? { x: rx, z: ry } : { x: rx, y: ry };
  }

  /**
   * Analytical first derivative (tangent vector dP/dt) of uniform Catmull-Rom spline.
   * Supports {x, z}, {x, y}, THREE.Vector3, or [x, z] tuples. Pass `out` for zero-GC evaluation.
   * Divide by Math.hypot(tx, tz) if a unit-length heading vector is needed.
   */
  function catmullRomTangent2D(p0, p1, p2, p3, t, out) {
    var isArr = Array.isArray(p1);
    var useZ = !isArr && p1.z !== undefined;

    var x0, y0, x1, y1, x2, y2, x3, y3;
    if (isArr) {
      x0 = p0[0]; y0 = p0[1];
      x1 = p1[0]; y1 = p1[1];
      x2 = p2[0]; y2 = p2[1];
      x3 = p3[0]; y3 = p3[1];
    } else if (useZ) {
      x0 = p0.x; y0 = p0.z;
      x1 = p1.x; y1 = p1.z;
      x2 = p2.x; y2 = p2.z;
      x3 = p3.x; y3 = p3.z;
    } else {
      x0 = p0.x; y0 = p0.y;
      x1 = p1.x; y1 = p1.y;
      x2 = p2.x; y2 = p2.y;
      x3 = p3.x; y3 = p3.y;
    }

    var t2 = t * t;
    var tx = 0.5 * (
      (-x0 + x2) +
      2.0 * (2.0 * x0 - 5.0 * x1 + 4.0 * x2 - x3) * t +
      3.0 * (-x0 + 3.0 * x1 - 3.0 * x2 + x3) * t2
    );
    var ty = 0.5 * (
      (-y0 + y2) +
      2.0 * (2.0 * y0 - 5.0 * y1 + 4.0 * y2 - y3) * t +
      3.0 * (-y0 + 3.0 * y1 - 3.0 * y2 + y3) * t2
    );

    if (out) {
      if (Array.isArray(out)) {
        out[0] = tx;
        out[1] = ty;
      } else if (out.z !== undefined || useZ) {
        out.x = tx;
        out.z = ty;
      } else {
        out.x = tx;
        out.y = ty;
      }
      return out;
    }
    if (isArr) return [tx, ty];
    return useZ ? { x: tx, z: ty } : { x: tx, y: ty };
  }

  /**
   * Zero-GC 2D (XZ) broadphase spatial hash grid using flat typed-array linked buckets.
   * Uses dirty-bucket tracking for O(occupied) clear() and integer hashing (no string keys).
   *
   * @param {number} [cellSize=16] - World-space grid cell edge length.
   */
  function createSpatialHash(cellSize) {
    var size = (Number.isFinite(cellSize) && cellSize > 0.0) ? cellSize : 16.0;
    var invCell = 1.0 / size;

    var tableSize = 4096; // power of 2
    var mask = tableSize - 1;
    var heads = new Int32Array(tableSize);
    heads.fill(-1);
    var dirtyBuckets = new Int32Array(tableSize);
    var dirtyCount = 0;

    var bucketStamp = new Int32Array(tableSize);
    var stamp = 0;

    var capacity = 256;
    var entryCount = 0;
    var ids = new Array(capacity);
    var xs = new Float64Array(capacity);
    var zs = new Float64Array(capacity);
    var next = new Int32Array(capacity);

    function hashCell(cx, cz) {
      var h = Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663);
      return (h ^ (h >>> 16)) & mask;
    }

    function growEntries() {
      var newCap = capacity << 1;
      var newXs = new Float64Array(newCap);
      var newZs = new Float64Array(newCap);
      var newNext = new Int32Array(newCap);
      newXs.set(xs);
      newZs.set(zs);
      newNext.set(next);
      ids.length = newCap;
      xs = newXs;
      zs = newZs;
      next = newNext;
      capacity = newCap;
    }

    function rehash() {
      tableSize = tableSize << 1;
      mask = tableSize - 1;
      heads = new Int32Array(tableSize);
      heads.fill(-1);
      dirtyBuckets = new Int32Array(tableSize);
      dirtyCount = 0;
      bucketStamp = new Int32Array(tableSize);
      stamp = 0;

      for (var i = 0; i < entryCount; i++) {
        var cx = Math.floor(xs[i] * invCell);
        var cz = Math.floor(zs[i] * invCell);
        var h = hashCell(cx, cz);
        var head = heads[h];
        if (head === -1) dirtyBuckets[dirtyCount++] = h;
        next[i] = head;
        heads[h] = i;
      }
    }

    function clear() {
      for (var i = 0; i < dirtyCount; i++) {
        heads[dirtyBuckets[i]] = -1;
      }
      dirtyCount = 0;
      entryCount = 0;
    }

    function insert(id, x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      if (entryCount >= capacity) growEntries();
      if (entryCount >= tableSize * 2) rehash();

      var idx = entryCount++;
      ids[idx] = id;
      xs[idx] = x;
      zs[idx] = z;

      var cx = Math.floor(x * invCell);
      var cz = Math.floor(z * invCell);
      var h = hashCell(cx, cz);
      var head = heads[h];
      if (head === -1) dirtyBuckets[dirtyCount++] = h;
      next[idx] = head;
      heads[h] = idx;
    }

    function queryRadius(x, z, r, outArr) {
      var out = outArr || [];
      out.length = 0;
      if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(r) || r < 0.0 || entryCount === 0) {
        return out;
      }

      stamp++;
      if (stamp === 0x7fffffff) {
        bucketStamp.fill(0);
        stamp = 1;
      }

      var rSq = r * r;
      var pad = r > 0.0 ? size * 1e-9 : 0.0;
      var minCx = Math.floor((x - r - pad) * invCell);
      var maxCx = Math.floor((x + r + pad) * invCell);
      var minCz = Math.floor((z - r - pad) * invCell);
      var maxCz = Math.floor((z + r + pad) * invCell);

      for (var cz = minCz; cz <= maxCz; cz++) {
        for (var cx = minCx; cx <= maxCx; cx++) {
          var h = hashCell(cx, cz);
          // Guard against hash collisions revisiting the same bucket within one query
          if (bucketStamp[h] === stamp) continue;
          bucketStamp[h] = stamp;

          var idx = heads[h];
          while (idx !== -1) {
            var dx = xs[idx] - x;
            var dz = zs[idx] - z;
            if (dx * dx + dz * dz <= rSq) {
              out.push(ids[idx]);
            }
            idx = next[idx];
          }
        }
      }
      return out;
    }

    return {
      cellSize: size,
      clear: clear,
      insert: insert,
      queryRadius: queryRadius,
      size: function () { return entryCount; }
    };
  }

  /**
   * Fast 2D slab intersection test between closed segment (x0,z0)-(x1,z1)
   * and closed AABB [minX, maxX] x [minZ, maxZ]. Zero allocations.
   */
  function segmentIntersectsAABB(x0, z0, x1, z1, minX, maxX, minZ, maxZ) {
    if (minX > maxX || minZ > maxZ) return false;

    var tMin = 0.0;
    var tMax = 1.0;
    var dx = x1 - x0;
    var dz = z1 - z0;

    if (dx === 0.0) {
      if (x0 < minX || x0 > maxX) return false;
    } else {
      var invDx = 1.0 / dx;
      var tx1 = (minX - x0) * invDx;
      var tx2 = (maxX - x0) * invDx;
      if (tx1 > tx2) { var tmpX = tx1; tx1 = tx2; tx2 = tmpX; }
      if (tx1 > tMin) tMin = tx1;
      if (tx2 < tMax) tMax = tx2;
      if (tMin > tMax) return false;
    }

    if (dz === 0.0) {
      if (z0 < minZ || z0 > maxZ) return false;
    } else {
      var invDz = 1.0 / dz;
      var tz1 = (minZ - z0) * invDz;
      var tz2 = (maxZ - z0) * invDz;
      if (tz1 > tz2) { var tmpZ = tz1; tz1 = tz2; tz2 = tmpZ; }
      if (tz1 > tMin) tMin = tz1;
      if (tz2 < tMax) tMax = tz2;
      if (tMin > tMax) return false;
    }

    return true;
  }

  /**
   * PCMC-centered equirectangular projection (origin 18.6285 N, 73.8007 E).
   * Matches Pune Metro Three.js world frame: +X East, +Z South (-Z North).
   * Pass optional `out` ({x, z}) for zero-GC calls.
   */
  function projectLatLonPune(lat, lon, out) {
    var x = (lon - ORIGIN_LON) * M_PER_DEG_LON;
    var z = (ORIGIN_LAT - lat) * M_PER_DEG_LAT;
    if (out) {
      out.x = x;
      out.z = z;
      return out;
    }
    return { x: x, z: z };
  }

  /**
   * Great-circle surface distance in meters between two WGS84 lat/lon coordinates (degrees).
   * Uses atan2 form for numerical stability near zero and antipodal points.
   */
  function haversineMeters(lat1, lon1, lat2, lon2) {
    var phi1 = lat1 * DEG_TO_RAD;
    var phi2 = lat2 * DEG_TO_RAD;
    var dPhi = (lat2 - lat1) * DEG_TO_RAD;
    var dLam = (lon2 - lon1) * DEG_TO_RAD;
    var sinHalfPhi = Math.sin(dPhi * 0.5);
    var sinHalfLam = Math.sin(dLam * 0.5);
    var a = sinHalfPhi * sinHalfPhi
      + Math.cos(phi1) * Math.cos(phi2) * sinHalfLam * sinHalfLam;
    if (a > 1.0) a = 1.0;
    else if (a < 0.0) a = 0.0;
    return 2.0 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));
  }

  /**
   * Kinematic stopping distance v^2 / (2 * decel) in meters.
   */
  function computeStoppingDistance(v, decel) {
    if (!Number.isFinite(v) || v === 0.0) return 0.0;
    if (!Number.isFinite(decel) || decel <= 0.0) return Infinity;
    var speed = v < 0.0 ? -v : v;
    return (speed * speed) / (2.0 * decel);
  }

  /**
   * Exact 1D time-optimal trapezoidal/triangular ETA in seconds from current speed `v`
   * to a full stop across distance `dist`, bounded by `maxV`, `accel`, and `decel`.
   */
  function computeEtaSeconds(dist, v, maxV, accel, decel) {
    if (!Number.isFinite(dist) || dist <= 0.0) return 0.0;
    var curV = (Number.isFinite(v) && v > 0.0) ? v : 0.0;
    if (!Number.isFinite(maxV) || maxV <= 0.0) return Infinity;

    var hasAccel = Number.isFinite(accel) && accel > 0.0;
    var hasDecel = Number.isFinite(decel) && decel > 0.0;

    if (!hasDecel) {
      if (curV >= maxV) return dist / curV;
      if (!hasAccel) return curV > 0.0 ? dist / curV : Infinity;
      var dAccFree = (maxV * maxV - curV * curV) / (2.0 * accel);
      if (dAccFree >= dist) {
        return (-curV + Math.sqrt(curV * curV + 2.0 * accel * dist)) / accel;
      }
      return (maxV - curV) / accel + (dist - dAccFree) / maxV;
    }

    var dStopFromV = (curV * curV) / (2.0 * decel);
    // Already within service braking envelope: arrive under constant deceleration
    if (dStopFromV >= dist) {
      var disc = curV * curV - 2.0 * decel * dist;
      if (disc < 0.0) disc = 0.0;
      return (curV - Math.sqrt(disc)) / decel;
    }

    // At or above cruise limit: slow down cleanly to maxV, cruise, then brake to stop
    if (curV >= maxV) {
      return curV / decel + (dist - dStopFromV) / maxV;
    }

    if (!hasAccel) {
      return curV > 0.0 ? ((dist - dStopFromV) / curV + curV / decel) : Infinity;
    }

    var dAcc = (maxV * maxV - curV * curV) / (2.0 * accel);
    var dDec = (maxV * maxV) / (2.0 * decel);

    if (dAcc + dDec <= dist) {
      // Trapezoidal profile: accelerate -> cruise -> decelerate
      var dCruise = dist - dAcc - dDec;
      return (maxV - curV) / accel + dCruise / maxV + maxV / decel;
    }

    // Triangular profile: peak speed below maxV, accelerate -> decelerate
    var vPeakSq = (decel * (2.0 * accel * dist + curV * curV)) / (accel + decel);
    var vPeak = Math.sqrt(vPeakSq);
    return (vPeak - curV) / accel + vPeak / decel;
  }

  var PM_MATH = {
    ORIGIN_LAT: ORIGIN_LAT,
    ORIGIN_LON: ORIGIN_LON,
    EARTH_RADIUS_M: EARTH_RADIUS_M,
    M_PER_DEG_LAT: M_PER_DEG_LAT,
    M_PER_DEG_LON: M_PER_DEG_LON,
    wrapAngle: wrapAngle,
    smoothDamp: smoothDamp,
    dampAngle: dampAngle,
    catmullRom2D: catmullRom2D,
    catmullRomTangent2D: catmullRomTangent2D,
    createSpatialHash: createSpatialHash,
    segmentIntersectsAABB: segmentIntersectsAABB,
    projectLatLonPune: projectLatLonPune,
    haversineMeters: haversineMeters,
    computeStoppingDistance: computeStoppingDistance,
    computeEtaSeconds: computeEtaSeconds
  };

  if (root) root.PM_MATH = PM_MATH;
  if (typeof window !== 'undefined') window.PM_MATH = PM_MATH;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = PM_MATH;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
