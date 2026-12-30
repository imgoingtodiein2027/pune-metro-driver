// ---------- Procedural PBR Look-Dev Texture & Material Library (256x256 Seamless) ----------
// Generates compact, tileable offscreen <canvas> albedo (map), Sobel normalMap, and roughnessMap
// textures for Pune Metro Driver with zero external assets, VRAM tracking, and dynamic monsoon wetness.
(function(G) {
  "use strict";

  var TEX_SIZE = 256;
  var PIXELS = TEX_SIZE * TEX_SIZE;
  var MATERIAL_NAMES = [
    'asphalt',
    'concrete',
    'plaster',
    'tactileYellow',
    'brushedSteel',
    'basaltStone',
    'terracottaTile'
  ];

  // Cached state so repeated getMaterialSet() calls never leak GPU textures or duplicate buffers.
  var _threeRef = null;
  var _materialSet = null;
  var _textures = [];
  var _dynamicTargets = {}; // { asphalt: {...}, concrete: {...}, ... }
  var _wetness = 0;
  var _appliedWetness = -1;
  var _baseBytes = 0;
  var _estimatedVramBytes = 0;
  var _buildTimeMs = 0;
  var _disposed = false;

  // ---------- Utility & Deterministic Periodic Noise ----------
  function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  function clamp255(v) {
    return v < 0 ? 0 : (v > 255 ? 255 : (v + 0.5) | 0);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function wrapInt(i, period) {
    var m = i % period;
    return m < 0 ? m + period : m;
  }

  function wrap01(v) {
    var m = v % 1;
    return m < 0 ? m + 1 : m;
  }

  function hash2(ix, iy, px, py, seed) {
    var x = wrapInt(ix, px);
    var y = wrapInt(iy, py);
    var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) | 0;
    h = Math.imul(h, 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function hash1(i, period, seed) {
    var x = wrapInt(i, period);
    var h = Math.imul(x, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) | 0;
    h = Math.imul(h, 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function makeRng(seed) {
    var a = seed >>> 0;
    return function() {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Strictly periodic bilinear-quintic value noise on [0, 1) x [0, 1)
  function vnoise(u, v, px, py, seed) {
    var x = u * px;
    var y = v * py;
    var ix = Math.floor(x);
    var iy = Math.floor(y);
    var fx = fade(x - ix);
    var fy = fade(y - iy);
    var n00 = hash2(ix, iy, px, py, seed);
    var n10 = hash2(ix + 1, iy, px, py, seed);
    var n01 = hash2(ix, iy + 1, px, py, seed);
    var n11 = hash2(ix + 1, iy + 1, px, py, seed);
    var nx0 = n00 + (n10 - n00) * fx;
    var nx1 = n01 + (n11 - n01) * fx;
    return nx0 + (nx1 - nx0) * fy;
  }

  // Strictly periodic multi-octave FBM
  function fbm(u, v, basePx, basePy, octaves, seed, persistence) {
    var sum = 0;
    var amp = 0.5;
    var norm = 0;
    var px = basePx;
    var py = basePy;
    var pers = persistence == null ? 0.5 : persistence;
    for (var o = 0; o < octaves; o++) {
      sum += amp * vnoise(u, v, px, py, seed + o * 101);
      norm += amp;
      px *= 2;
      py *= 2;
      amp *= pers;
    }
    return norm > 0 ? sum / norm : 0;
  }

  // Strictly periodic Worley/Voronoi noise returning { d1, d2, edge, id }
  function worley(u, v, cx, cy, seed, jitter) {
    var jit = jitter == null ? 0.85 : jitter;
    var x = u * cx;
    var y = v * cy;
    var ix = Math.floor(x);
    var iy = Math.floor(y);
    var fx = x - ix;
    var fy = y - iy;
    var d1 = 99;
    var d2 = 99;
    var id = 0;
    var halfJit = 0.5 * (1 - jit);

    for (var oy = -1; oy <= 1; oy++) {
      for (var ox = -1; ox <= 1; ox++) {
        var nx = ix + ox;
        var ny = iy + oy;
        var px = ox + halfJit + jit * hash2(nx, ny, cx, cy, seed);
        var py = oy + halfJit + jit * hash2(nx, ny, cx, cy, seed + 53);
        var dx = px - fx;
        var dy = py - fy;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = hash2(nx, ny, cx, cy, seed + 97);
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    return { d1: d1, d2: d2, edge: d2 - d1, id: id };
  }

  // ---------- Canvas & Sobel Height-to-Normal Helpers ----------
  function createCanvas(size) {
    var cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    return cv;
  }

  function buildAlbedoCanvas(rgbBuf) {
    var cv = createCanvas(TEX_SIZE);
    var ctx = cv.getContext('2d');
    var img = ctx.createImageData(TEX_SIZE, TEX_SIZE);
    var d = img.data;
    for (var i = 0; i < PIXELS; i++) {
      var o3 = i * 3;
      var o4 = i * 4;
      d[o4]     = clamp255(rgbBuf[o3]);
      d[o4 + 1] = clamp255(rgbBuf[o3 + 1]);
      d[o4 + 2] = clamp255(rgbBuf[o3 + 2]);
      d[o4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  function buildRoughnessCanvas(roughBuf) {
    var cv = createCanvas(TEX_SIZE);
    var ctx = cv.getContext('2d');
    var img = ctx.createImageData(TEX_SIZE, TEX_SIZE);
    var d = img.data;
    for (var i = 0; i < PIXELS; i++) {
      var v = clamp255(roughBuf[i] * 255);
      var o4 = i * 4;
      d[o4]     = v;
      d[o4 + 1] = v;
      d[o4 + 2] = v;
      d[o4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  // Periodic Sobel height-to-normal conversion (OpenGL tangent space: +X right, +Y up, +Z out).
  // Canvas row 0 is UV v=1 (flipY=true in Three.js), so +y in canvas corresponds to -V.
  function buildNormalCanvas(heightBuf, strength) {
    var cv = createCanvas(TEX_SIZE);
    var ctx = cv.getContext('2d');
    var img = ctx.createImageData(TEX_SIZE, TEX_SIZE);
    var d = img.data;
    var s = TEX_SIZE;
    var mask = s - 1; // TEX_SIZE = 256 (power of 2)

    for (var y = 0; y < s; y++) {
      var ym = ((y - 1) & mask) * s;
      var yc = y * s;
      var yp = ((y + 1) & mask) * s;
      for (var x = 0; x < s; x++) {
        var xm = (x - 1) & mask;
        var xp = (x + 1) & mask;

        var tl = heightBuf[ym + xm];
        var tc = heightBuf[ym + x];
        var tr = heightBuf[ym + xp];
        var ml = heightBuf[yc + xm];
        var mr = heightBuf[yc + xp];
        var bl = heightBuf[yp + xm];
        var bc = heightBuf[yp + x];
        var br = heightBuf[yp + xp];

        var dX = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
        var dY = (bl + 2 * bc + br) - (tl + 2 * tc + tr);

        var nx = -dX * strength;
        var ny =  dY * strength;
        var nz = 1.0;
        var invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);

        var o4 = (yc + x) * 4;
        d[o4]     = clamp255((nx * invLen * 0.5 + 0.5) * 255);
        d[o4 + 1] = clamp255((ny * invLen * 0.5 + 0.5) * 255);
        d[o4 + 2] = clamp255((nz * invLen * 0.5 + 0.5) * 255);
        d[o4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  function getMaxAnisotropy() {
    var renderer = G.PM_3D && G.PM_3D.R;
    if (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy) {
      return Math.min(16, Math.max(1, renderer.capabilities.getMaxAnisotropy()));
    }
    return 4;
  }

  function configureTexture(T, canvas, isSRGB, anisotropy) {
    var tex = new T.CanvasTexture(canvas);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.anisotropy = anisotropy;

    if (isSRGB) {
      if ('colorSpace' in tex && T.SRGBColorSpace) {
        tex.colorSpace = T.SRGBColorSpace;
      } else if ('encoding' in tex && T.sRGBEncoding !== undefined) {
        tex.encoding = T.sRGBEncoding;
      }
    } else {
      if ('colorSpace' in tex && T.NoColorSpace) {
        tex.colorSpace = T.NoColorSpace;
      } else if ('encoding' in tex && T.LinearEncoding !== undefined) {
        tex.encoding = T.LinearEncoding;
      }
    }
    tex.needsUpdate = true;

    // RGBA8 GPU footprint: base level + full mip pyramid (~4/3x)
    var base = TEX_SIZE * TEX_SIZE * 4;
    var vram = Math.ceil(base * 4 / 3);
    _baseBytes += base;
    _estimatedVramBytes += vram;
    _textures.push(tex);
    return tex;
  }

  // ---------- 1. Weathered Indian Urban Asphalt (with monsoon puddle mask) ----------
  function genAsphalt() {
    var rgb = new Uint8Array(PIXELS * 3);
    var height = new Float32Array(PIXELS);
    var rough = new Float32Array(PIXELS);
    var puddle = new Float32Array(PIXELS);
    var inv = 1 / TEX_SIZE;

    for (var y = 0; y < TEX_SIZE; y++) {
      var v = y * inv;
      for (var x = 0; x < TEX_SIZE; x++) {
        var u = x * inv;
        var i = y * TEX_SIZE + x;

        // Multi-scale aggregate + road surface undulation
        var macro = fbm(u, v, 3, 3, 3, 11, 0.52);
        var mid = fbm(u, v, 12, 12, 3, 47, 0.55);
        var fine = hash2(x, y, TEX_SIZE, TEX_SIZE, 89);
        var speck = hash2(x, y, TEX_SIZE, TEX_SIZE, 131);
        var chip = worley(u, v, 28, 28, 211, 0.9);
        var chip2 = worley(u, v, 44, 44, 307, 0.85);

        // Tire wear tracks along V (periodic dual wheel-path bands at u=0.25 and u=0.75)
        var trackL = Math.exp(-Math.pow((u - 0.25) / 0.105, 2));
        var trackR = Math.exp(-Math.pow((u - 0.75) / 0.105, 2));
        var tireWear = clamp01((trackL + trackR) * (0.72 + 0.35 * vnoise(u, v, 4, 2, 173)));

        // Subtle center oil/diesel drip band along u=0.5
        var centerBand = Math.exp(-Math.pow((u - 0.50) / 0.055, 2));
        var oilPatch = centerBand * smoothstep(0.56, 0.80, fbm(u, v, 4, 3, 3, 251, 0.5));

        // Alligator & hairline fatigue cracks warped periodically
        var wu = wrap01(u + 0.032 * (fbm(u, v, 3, 3, 2, 353, 0.5) - 0.5));
        var wv = wrap01(v + 0.032 * (fbm(u, v, 3, 3, 2, 419, 0.5) - 0.5));
        var crackMask = smoothstep(0.42, 0.66, fbm(u, v, 3, 3, 2, 491, 0.5));
        var c1 = worley(wu, wv, 5, 5, 521, 0.92);
        var c2 = worley(wrap01(wu + 0.13), wrap01(wv + 0.27), 9, 9, 607, 0.9);
        var crack1 = (1 - smoothstep(0.008, 0.036, c1.edge)) * (0.35 + 0.65 * crackMask);
        var crack2 = (1 - smoothstep(0.006, 0.024, c2.edge)) * crackMask * 0.72;
        var crack = clamp01(Math.max(crack1, crack2));

        // Heightfield: aggregate bumps + compacted tire ruts + recessed cracks
        var aggH = (1 - clamp01(chip.d1 * 1.15)) * 0.18 + (1 - clamp01(chip2.d1 * 1.35)) * 0.10;
        var h = 0.50 + (macro - 0.5) * 0.16 + (mid - 0.5) * 0.13 + (fine - 0.5) * 0.09 + aggH * 0.28;
        h -= tireWear * 0.065;
        h -= crack * 0.36;
        height[i] = clamp01(h);

        // Albedo: weathered Pune grey-charcoal bitumen with pale basalt/quartz aggregate and subtle warm dust
        var baseL = 69 + (macro - 0.5) * 18 + (mid - 0.5) * 16 + (fine - 0.5) * 14;
        // Exposed pale stone aggregate flecks
        if (chip.id > 0.78 && chip.d1 < 0.34) {
          baseL += 22 * (1 - chip.d1 / 0.34);
        } else if (speck > 0.935) {
          baseL += 26;
        }
        // Subtle ochre road dust outside polished wheel tracks
        var dust = clamp01((1 - tireWear * 0.85) * smoothstep(0.45, 0.82, fbm(u, v, 5, 5, 2, 701, 0.5))) * 0.45;
        var r = baseL + 2 + dust * 22;
        var g = baseL + 3 + dust * 16;
        var b = baseL + 6 + dust * 4;

        // Tire tracks darker and cooler
        r -= tireWear * 13;
        g -= tireWear * 12;
        b -= tireWear * 10;

        // Oil stain darkening with faint cool-iridescent slate tint
        r -= oilPatch * 20;
        g -= oilPatch * 19;
        b -= oilPatch * 14;

        // Crack recess AO darkening
        var ao = 1 - crack * 0.62;
        var o3 = i * 3;
        rgb[o3]     = clamp255(r * ao);
        rgb[o3 + 1] = clamp255(g * ao);
        rgb[o3 + 2] = clamp255(b * ao);

        // Dry roughness: matte weathered aggregate (0.78-0.96), slightly polished tire tracks (~0.68-0.78)
        var rg = 0.88 + (mid - 0.5) * 0.12 + (fine - 0.5) * 0.06;
        rg -= tireWear * 0.14;
        rg -= oilPatch * 0.24;
        rg += dust * 0.07;
        rg += crack * 0.09;
        rough[i] = clamp01(Math.max(0.56, Math.min(0.98, rg)));

        // Puddle basin mask: water gathers naturally in tire ruts and low FBM depressions
        var basin = (1 - macro) * 0.68 + tireWear * 0.34 - (mid - 0.5) * 0.16;
        puddle[i] = smoothstep(0.46, 0.64, basin);
      }
    }

    return {
      rgb: rgb,
      height: height,
      rough: rough,
      puddle: puddle,
      normalStrength: 2.25,
      normalScale: [1.15, 1.15],
      metalness: 0.0,
      dryEnv: 0.80,
      wetEnv: 2.15,
      dryColor: [1.0, 1.0, 1.0],
      wetColor: [0.46, 0.49, 0.54],
      dryRoughScalar: 1.0,
      wetRoughScalar: 0.64
    };
  }

  // ---------- 2. Poured Metro Viaduct Concrete (formwork tie-holes, staining, pitting) ----------
  function genConcrete() {
    var rgb = new Uint8Array(PIXELS * 3);
    var height = new Float32Array(PIXELS);
    var rough = new Float32Array(PIXELS);
    var puddle = new Float32Array(PIXELS);
    var inv = 1 / TEX_SIZE;

    // 2x2 formwork panels per tile (128x128 each), tie-rod holes symmetrically positioned
    var tiePts = [
      [30, 32], [98, 32], [30, 96], [98, 96],
      [158, 32], [226, 32], [158, 96], [226, 96],
      [30, 160], [98, 160], [30, 224], [98, 224],
      [158, 160], [226, 160], [158, 224], [226, 224]
    ];

    for (var y = 0; y < TEX_SIZE; y++) {
      var v = y * inv;
      var pyPanel = (y / 128) | 0;
      var lyPanel = y & 127;
      for (var x = 0; x < TEX_SIZE; x++) {
        var u = x * inv;
        var i = y * TEX_SIZE + x;
        var pxPanel = (x / 128) | 0;
        var lxPanel = x & 127;
        var panelTone = (hash2(pxPanel, pyPanel, 2, 2, 919) - 0.5) * 14;

        var macro = fbm(u, v, 3, 3, 3, 1009, 0.52);
        var mid = fbm(u, v, 10, 10, 3, 1061, 0.55);
        var fine = hash2(x, y, TEX_SIZE, TEX_SIZE, 1103);

        // Micro-pitting / concrete bug-holes
        var pitField = fbm(u, v, 32, 32, 2, 1151, 0.55);
        var pit = (pitField < 0.25 && fine < 0.55) ? smoothstep(0.25, 0.16, pitField) : 0;

        // Faint wooden/steel formwork seam joints
        var dEdge = Math.min(lxPanel, 127 - lxPanel, lyPanel, 127 - lyPanel);
        var seam = 1 - smoothstep(0.5, 2.8, dEdge);
        var seamLip = smoothstep(2.0, 4.2, dEdge) * (1 - smoothstep(4.2, 6.2, dEdge));

        // Vertical monsoon rain-wash streaks bleeding down from horizontal seams
        var streakNoise = fbm(u, v, 16, 2, 3, 1213, 0.52);
        var distFromTopJoint = lyPanel / 128;
        var monsoonStain = Math.exp(-distFromTopJoint * 3.1) * smoothstep(0.42, 0.78, streakNoise);
        var overallDamp = smoothstep(0.48, 0.84, fbm(u, v, 4, 2, 3, 1277, 0.5)) * 0.42;

        // Formwork tie-rod cones & subtle rust/water weep beneath each hole
        var tieDepth = 0;
        var tieDark = 0;
        var weep = 0;
        for (var t = 0; t < tiePts.length; t++) {
          var tx = tiePts[t][0];
          var ty = tiePts[t][1];
          var dx = x - tx;
          if (dx > 128) dx -= 256;
          else if (dx < -128) dx += 256;
          var dy = y - ty;
          if (dy > 128) dy -= 256;
          else if (dy < -128) dy += 256;

          if (Math.abs(dx) < 8 && dy > -8 && dy < 44) {
            var rd = Math.sqrt(dx * dx + dy * dy);
            if (rd < 4.5) {
              var cone = 1 - smoothstep(1.2, 4.3, rd);
              if (cone > tieDepth) tieDepth = cone;
              var center = 1 - smoothstep(1.0, 2.3, rd);
              if (0.45 * cone + 0.55 * center > tieDark) tieDark = 0.45 * cone + 0.55 * center;
            }
            if (dy > 2 && dy < 38) {
              var wd = Math.exp(-(dx * dx) / 7.5) * Math.exp(-(dy - 2) / 14.0);
              if (wd > weep) weep = wd;
            }
          }
        }

        // Subtle hairline shrinkage crack
        var cField = worley(wrap01(u + 0.02 * (macro - 0.5)), wrap01(v + 0.02 * (mid - 0.5)), 3, 3, 1327, 0.9);
        var hairCrack = (1 - smoothstep(0.004, 0.015, cField.edge)) * smoothstep(0.58, 0.78, fbm(u, v, 2, 2, 2, 1381, 0.5)) * 0.55;

        var h = 0.56 + (macro - 0.5) * 0.14 + (mid - 0.5) * 0.10 + (fine - 0.5) * 0.05;
        h += seamLip * 0.035;
        h -= seam * 0.24;
        h -= pit * 0.22;
        h -= tieDepth * 0.42;
        h -= hairCrack * 0.18;
        height[i] = clamp01(h);

        // Warm-cool poured concrete grey (#a4a29c avg) with monsoon olive-slate staining
        var base = 166 + panelTone + (macro - 0.5) * 20 + (mid - 0.5) * 14 + (fine - 0.5) * 10;
        var r = base + 1;
        var g = base;
        var b = base - 5;

        // Monsoon algae/soot darkening (slightly olive-charcoal)
        var stain = clamp01(monsoonStain * 0.78 + overallDamp * 0.55);
        r -= stain * 42;
        g -= stain * 36;
        b -= stain * 40;

        // Tie-hole rust weep stain
        r -= weep * 16;
        g -= weep * 24;
        b -= weep * 32;

        // Crevice / pit / tie-hole AO
        var ao = 1 - seam * 0.34 - pit * 0.26 - tieDark * 0.62 - hairCrack * 0.38;
        if (ao < 0.25) ao = 0.25;
        var o3 = i * 3;
        rgb[o3]     = clamp255(r * ao);
        rgb[o3 + 1] = clamp255(g * ao);
        rgb[o3 + 2] = clamp255(b * ao);

        // Dry roughness: matte cement (0.80-0.96), rougher inside pits/joints
        var rg = 0.87 + (mid - 0.5) * 0.10 + (fine - 0.5) * 0.05 + pit * 0.08 + seam * 0.06 - stain * 0.05;
        rough[i] = clamp01(Math.max(0.72, Math.min(0.98, rg)));

        // Subtle shallow pooling for viaduct decks in heavy monsoon
        puddle[i] = smoothstep(0.50, 0.70, (1 - macro) * 0.80 + (1 - mid) * 0.20 - seamLip * 0.2);
      }
    }

    return {
      rgb: rgb,
      height: height,
      rough: rough,
      puddle: puddle,
      normalStrength: 2.0,
      normalScale: [1.0, 1.0],
      metalness: 0.0,
      dryEnv: 0.70,
      wetEnv: 1.45,
      dryColor: [1.0, 1.0, 1.0],
      wetColor: [0.60, 0.63, 0.67],
      dryRoughScalar: 1.0,
      wetRoughScalar: 0.72
    };
  }

  // ---------- 3. Warm Weathered Pune Residential Lime-Plaster Stucco ----------
  function genPlaster() {
    var rgb = new Uint8Array(PIXELS * 3);
    var height = new Float32Array(PIXELS);
    var rough = new Float32Array(PIXELS);
    var inv = 1 / TEX_SIZE;
    var twoPi = Math.PI * 2;

    for (var y = 0; y < TEX_SIZE; y++) {
      var v = y * inv;
      for (var x = 0; x < TEX_SIZE; x++) {
        var u = x * inv;
        var i = y * TEX_SIZE + x;

        // Broad hand-troweled lime plaster undulations (periodic arcs + warped FBM)
        var warp = fbm(u, v, 3, 3, 2, 1511, 0.5);
        var swirl = 0.5 + 0.5 * Math.sin((u * 4 + v * 2 + warp * 1.15) * twoPi);
        var trowel = fbm(wrap01(u + 0.04 * warp), wrap01(v + 0.03 * (1 - warp)), 6, 6, 3, 1571, 0.52);
        var stipple = fbm(u, v, 24, 24, 2, 1627, 0.55);
        var grit = hash2(x, y, TEX_SIZE, TEX_SIZE, 1693);

        // Subtle weathering: soft rain wash streaks and efflorescence chalk patches
        var wash = fbm(u, v, 10, 2, 3, 1747, 0.5) * smoothstep(0.35, 0.85, fbm(u, v, 2, 2, 2, 1801, 0.5));
        var chalk = smoothstep(0.62, 0.84, fbm(u, v, 5, 5, 2, 1867, 0.5));

        // Very fine hairline crazing crack
        var cz = worley(wrap01(u + 0.025 * (warp - 0.5)), wrap01(v + 0.025 * (trowel - 0.5)), 4, 4, 1913, 0.88);
        var craze = (1 - smoothstep(0.003, 0.012, cz.edge)) * smoothstep(0.54, 0.72, chalk) * 0.42;

        // Flaked micro-spots exposing dusty inner lime mortar
        var flakeMask = smoothstep(0.76, 0.86, fbm(u, v, 7, 7, 2, 1973, 0.5));

        var h = 0.52 + (trowel - 0.5) * 0.24 + (swirl - 0.5) * 0.10 + (stipple - 0.5) * 0.12 + (grit - 0.5) * 0.05;
        h -= flakeMask * 0.16;
        h -= craze * 0.12;
        height[i] = clamp01(h);

        // Warm weathered Pune cream-ochre lime wash (#d8c7ad avg — warm solo, also tints cleanly)
        var base = 216 + (trowel - 0.5) * 18 + (stipple - 0.5) * 10 + (grit - 0.5) * 8;
        var r = base + 8;
        var g = base - 8;
        var b = base - 30;

        // Chalky lime bloom brightens slightly and desaturates
        r = lerp(r, 232, chalk * 0.26);
        g = lerp(g, 224, chalk * 0.26);
        b = lerp(b, 208, chalk * 0.26);

        // Subtle warm-umber monsoon weathering wash
        r -= wash * 26;
        g -= wash * 27;
        b -= wash * 28;

        // Exposed inner patch
        r -= flakeMask * 20;
        g -= flakeMask * 24;
        b -= flakeMask * 28;

        var ao = 1 - craze * 0.28 - flakeMask * 0.14;
        var o3 = i * 3;
        rgb[o3]     = clamp255(r * ao);
        rgb[o3 + 1] = clamp255(g * ao);
        rgb[o3 + 2] = clamp255(b * ao);

        var rg = 0.88 + (stipple - 0.5) * 0.09 + (grit - 0.5) * 0.04 + chalk * 0.05 - swirl * 0.03;
        rough[i] = clamp01(Math.max(0.78, Math.min(0.98, rg)));
      }
    }

    return {
      rgb: rgb,
      height: height,
      rough: rough,
      puddle: null,
      normalStrength: 1.95,
      normalScale: [0.95, 0.95],
      metalness: 0.0,
      dryEnv: 0.45,
      wetEnv: 0.78,
      dryColor: [1.0, 1.0, 1.0],
      wetColor: [0.82, 0.82, 0.84],
      dryRoughScalar: 1.0,
      wetRoughScalar: 0.84
    };
  }

  // ---------- 4. Authentic Raised Ribbed & Blistered Yellow Platform Tactile Paving ----------
  function genTactileYellow() {
    var rgb = new Uint8Array(PIXELS * 3);
    var height = new Float32Array(PIXELS);
    var rough = new Float32Array(PIXELS);
    var inv = 1 / TEX_SIZE;

    // 2x2 tiles (128x128 each): alternating blistered warning & ribbed directional tiles
    for (var y = 0; y < TEX_SIZE; y++) {
      var v = y * inv;
      var ty = y >> 7;
      var ly = y & 127;
      for (var x = 0; x < TEX_SIZE; x++) {
        var u = x * inv;
        var i = y * TEX_SIZE + x;
        var tx = x >> 7;
        var lx = x & 127;
        var isBlister = ((tx + ty) & 1) === 0;
        var tileShift = (hash2(tx, ty, 2, 2, 2111) - 0.5) * 10;

        var fine = hash2(x, y, TEX_SIZE, TEX_SIZE, 2153);
        var scuff = fbm(u, v, 8, 8, 2, 2203, 0.5);
        var grime = fbm(u, v, 14, 14, 2, 2251, 0.55);

        // Tile border bevel & grout joint
        var edgeDist = Math.min(lx, 127 - lx, ly, 127 - ly);
        var inGrout = edgeDist < 2.2;
        var plateH = 0.08;
        if (!inGrout) {
          plateH = lerp(0.10, 0.36, smoothstep(2.0, 5.2, edgeDist));
        }

        var featureH = 0;
        var isRaisedTop = 0;
        if (edgeDist >= 5.0) {
          if (isBlister) {
            // 5x5 grid of chamfered truncated-dome tactile warning blisters
            var gx = (lx - 9) / 22;
            var gy = (ly - 9) / 22;
            if (gx >= 0 && gx < 5 && gy >= 0 && gy < 5) {
              var cx = Math.floor(gx) * 22 + 20;
              var cy = Math.floor(gy) * 22 + 20;
              var rd = Math.sqrt((lx - cx) * (lx - cx) + (ly - cy) * (ly - cy));
              if (rd < 8.6) {
                var crown = 1 - smoothstep(4.6, 8.5, rd);
                var dome = rd < 4.6 ? 0.04 * (1 - (rd / 4.6) * (rd / 4.6)) : 0;
                featureH = crown * 0.60 + dome;
                isRaisedTop = 1 - smoothstep(3.6, 6.2, rd);
              }
            }
          } else {
            // 5 raised rounded directional guidance ribs with chamfered capsule end-caps
            var rx = (lx - 9) / 22;
            if (rx >= 0 && rx < 5) {
              var rcx = Math.floor(rx) * 22 + 20;
              var dx = Math.abs(lx - rcx);
              var dy = 0;
              if (ly < 16) dy = 16 - ly;
              else if (ly > 111) dy = ly - 111;
              var cd = Math.sqrt(dx * dx + dy * dy);
              if (cd < 7.8) {
                var rib = 1 - smoothstep(3.8, 7.6, cd);
                var ribCrown = cd < 3.8 ? 0.04 * (1 - (cd / 3.8) * (cd / 3.8)) : 0;
                featureH = rib * 0.60 + ribCrown;
                isRaisedTop = 1 - smoothstep(3.0, 5.4, cd);
              }
            }
          }
        }

        // Subtle anti-slip micro-grain on tile flats
        var antiSlip = (!inGrout ? (fine - 0.5) * 0.032 : (fine - 0.5) * 0.05);
        var h = plateH + featureH + antiSlip;
        height[i] = clamp01(h);

        // Safety yellow (#efc01c) with dusty crevices, subtle shoe scuffing, and cement grout
        var o3 = i * 3;
        if (inGrout) {
          var gv = 104 + (fine - 0.5) * 18 + (grime - 0.5) * 16;
          rgb[o3]     = clamp255(gv + 2);
          rgb[o3 + 1] = clamp255(gv - 2);
          rgb[o3 + 2] = clamp255(gv - 12);
          rough[i] = 0.94;
        } else {
          // Crevice AO immediately around raised bases & tile edge
          var baseAO = lerp(0.84, 1.0, smoothstep(2.2, 7.0, edgeDist));
          var footWear = isRaisedTop * smoothstep(0.45, 0.85, scuff);
          var dirt = (1 - isRaisedTop) * smoothstep(0.46, 0.84, grime) * 0.24;

          var r = 238 + tileShift + (fine - 0.5) * 8 + isRaisedTop * 12;
          var g = 190 + tileShift * 0.85 + (fine - 0.5) * 7 + isRaisedTop * 10;
          var b = 22 + (fine - 0.5) * 6 + footWear * 26;

          // Subtle grey commuter dirt in lower valleys between blisters/ribs
          r = lerp(r, 118, dirt);
          g = lerp(g, 110, dirt);
          b = lerp(b, 86, dirt);

          rgb[o3]     = clamp255(r * baseAO);
          rgb[o3 + 1] = clamp255(g * baseAO);
          rgb[o3 + 2] = clamp255(b * baseAO);

          // Worn polished tops vs matte textured valley floor
          var rg = lerp(0.76, 0.44, isRaisedTop) - footWear * 0.10 + dirt * 0.18 + (fine - 0.5) * 0.05;
          rough[i] = clamp01(Math.max(0.32, Math.min(0.94, rg)));
        }
      }
    }

    return {
      rgb: rgb,
      height: height,
      rough: rough,
      puddle: null,
      normalStrength: 3.1,
      normalScale: [1.6, 1.6],
      metalness: 0.0,
      dryEnv: 0.65,
      wetEnv: 1.25,
      dryColor: [1.0, 1.0, 1.0],
      wetColor: [0.80, 0.80, 0.78],
      dryRoughScalar: 1.0,
      wetRoughScalar: 0.68
    };
  }

  // ---------- 5. Brushed Stainless Steel (Titagarh metro coach skins & handrails) ----------
  function genBrushedSteel() {
    var rgb = new Uint8Array(PIXELS * 3);
    var height = new Float32Array(PIXELS);
    var rough = new Float32Array(PIXELS);
    var rng = makeRng(31337);
    var inv = 1 / TEX_SIZE;

    // Base continuous anisotropic horizontal brushing field
    for (var y = 0; y < TEX_SIZE; y++) {
      var v = y * inv;
      var rowTone = (hash1(y, TEX_SIZE, 2411) - 0.5) * 0.24;
      var rowFine = (hash1(y, TEX_SIZE, 2459) - 0.5) * 0.14;
      for (var x = 0; x < TEX_SIZE; x++) {
        var u = x * inv;
        var i = y * TEX_SIZE + x;
        var longStreak = fbm(u, v, 2, 64, 2, 2503, 0.55) - 0.5;
        var microStreak = vnoise(u, v, 4, 128, 2557) - 0.5;
        height[i] = 0.5 + rowTone * 0.35 + rowFine * 0.25 + longStreak * 0.28 + microStreak * 0.16;
      }
    }

    // Add 220 crisp wrapped horizontal abrasive brush passes
    for (var s = 0; s < 220; s++) {
      var sy = (rng() * TEX_SIZE) | 0;
      var sx = (rng() * TEX_SIZE) | 0;
      var len = 28 + ((rng() * 140) | 0);
      var amp = (rng() - 0.5) * 0.18;
      var rowOff = sy * TEX_SIZE;
      for (var k = 0; k < len; k++) {
        var px = (sx + k) & 255;
        var fadeEnd = Math.sin((k / len) * Math.PI);
        height[rowOff + px] += amp * fadeEnd;
      }
    }

    for (var y2 = 0; y2 < TEX_SIZE; y2++) {
      var v2 = y2 * inv;
      for (var x2 = 0; x2 < TEX_SIZE; x2++) {
        var u2 = x2 * inv;
        var j = y2 * TEX_SIZE + x2;
        var h = clamp01(height[j]);
        height[j] = h;

        // Faint rolling-mill tonal sheen + subtle oil/fingerprint cloudiness
        var mill = fbm(u2, v2, 1, 6, 2, 2617, 0.5);
        var smudge = smoothstep(0.56, 0.84, fbm(u2, v2, 3, 3, 2, 2677, 0.5));

        var base = 212 + (h - 0.5) * 32 + (mill - 0.5) * 14 - smudge * 8;
        var o3 = j * 3;
        rgb[o3]     = clamp255(base - 4);
        rgb[o3 + 1] = clamp255(base);
        rgb[o3 + 2] = clamp255(base + 7);

        // Realistic satin stainless roughness [0.20..0.39]
        var rg = 0.27 + (0.5 - h) * 0.14 + (mill - 0.5) * 0.06 + smudge * 0.09;
        rough[j] = clamp01(Math.max(0.18, Math.min(0.42, rg)));
      }
    }

    return {
      rgb: rgb,
      height: height,
      rough: rough,
      puddle: null,
      normalStrength: 1.55,
      normalScale: [0.42, 0.92],
      metalness: 0.88,
      dryEnv: 1.35,
      wetEnv: 1.55,
      dryColor: [1.0, 1.0, 1.0],
      wetColor: [0.96, 0.97, 0.99],
      dryRoughScalar: 1.0,
      wetRoughScalar: 0.86
    };
  }

  // ---------- 6. Deccan Black-Grey Basalt Masonry (Shaniwar Wada / Old Pune plinths) ----------
  function genBasaltStone() {
    var rgb = new Uint8Array(PIXELS * 3);
    var height = new Float32Array(PIXELS);
    var rough = new Float32Array(PIXELS);
    var inv = 1 / TEX_SIZE;

    // 4 staggered ashlar courses (64px tall each); vertical seams wrap seamlessly mod 256
    var courses = [
      [0, 88, 172],
      [44, 134, 214],
      [0, 74, 166],
      [36, 118, 206]
    ];

    function courseBlockInfo(row, x) {
      var seams = courses[row];
      var n = seams.length;
      var minDist = 999;
      var bIdx = 0;
      for (var k = 0; k < n; k++) {
        var s0 = seams[k];
        var s1 = seams[(k + 1) % n];
        var inside = s1 > s0 ? (x >= s0 && x < s1) : (x >= s0 || x < s1);
        if (inside) bIdx = k;
        var d = Math.abs(x - s0);
        if (d > 128) d = 256 - d;
        if (d < minDist) minDist = d;
      }
      return { dist: minDist, idx: bIdx };
    }

    for (var y = 0; y < TEX_SIZE; y++) {
      var v = y * inv;
      var row = y >> 6;
      var ly = y & 63;
      for (var x = 0; x < TEX_SIZE; x++) {
        var u = x * inv;
        var i = y * TEX_SIZE + x;

        var info = courseBlockInfo(row, x);
        // Subtle hand-dressed wobble on mortar joints (periodic!)
        var wobble = (fbm(u, v, 8, 8, 2, 2801, 0.5) - 0.5) * 3.4;
        var dV = Math.min(ly, 63 - ly) + wobble * 0.7;
        var dH = info.dist + wobble * 0.8;
        var dEdge = Math.min(dV, dH);

        var macro = fbm(u, v, 6, 6, 3, 2861, 0.54);
        var chisel = fbm(u, v, 18, 18, 3, 2917, 0.55);
        var fine = hash2(x, y, TEX_SIZE, TEX_SIZE, 2971);
        var crystal = worley(u, v, 24, 24, 3023, 0.9);

        var o3 = i * 3;
        var inMortar = dEdge < 2.6;
        if (inMortar) {
          var mN = (macro - 0.5) * 18 + (fine - 0.5) * 16;
          height[i] = clamp01(0.14 + (chisel - 0.5) * 0.08 + (fine - 0.5) * 0.05);
          // Warm dusty lime-sand mortar between dark basalt blocks
          rgb[o3]     = clamp255(116 + mN);
          rgb[o3 + 1] = clamp255(111 + mN);
          rgb[o3 + 2] = clamp255(99 + mN);
          rough[i] = 0.96;
        } else {
          // Chiseled dressed pillow bevel around block perimeter
          var bevel = smoothstep(2.4, 9.5, dEdge);
          var blockRand = hash2(info.idx, row, 4, 4, 3109);
          var blockWarm = hash2(info.idx, row, 4, 4, 3169);
          var lichen = smoothstep(0.66, 0.86, fbm(u, v, 5, 5, 3, 3229, 0.5)) * (1 - bevel * 0.55);

          var h = 0.36 + bevel * 0.44 + (macro - 0.5) * 0.16 + (chisel - 0.5) * 0.14 + (fine - 0.5) * 0.06;
          h -= (1 - clamp01(crystal.d1 * 1.1)) * 0.05;
          height[i] = clamp01(h);

          // Authentic Deccan basalt: blue-black to iron-brown weathered slate
          var base = 66 + blockRand * 28 + (macro - 0.5) * 20 + (chisel - 0.5) * 16 + (fine - 0.5) * 10;
          var r = base + (blockWarm - 0.4) * 14;
          var g = base + (blockWarm - 0.5) * 6 + 2;
          var b = base + (0.6 - blockWarm) * 12 + 5;

          // Subtle pale mineral flecks in fractured basalt
          if (crystal.id > 0.84 && crystal.d1 < 0.25) {
            r += 16; g += 16; b += 15;
          }
          // Subtle Deccan monsoon moss/lichen tint near joint shoulders
          r = lerp(r, 82, lichen * 0.32);
          g = lerp(g, 88, lichen * 0.36);
          b = lerp(b, 64, lichen * 0.28);

          var ao = lerp(0.62, 1.0, smoothstep(2.4, 7.2, dEdge));
          rgb[o3]     = clamp255(r * ao);
          rgb[o3 + 1] = clamp255(g * ao);
          rgb[o3 + 2] = clamp255(b * ao);

          var rg = 0.78 + (1 - blockRand) * 0.10 + (chisel - 0.5) * 0.12 + lichen * 0.10;
          rough[i] = clamp01(Math.max(0.66, Math.min(0.96, rg)));
        }
      }
    }

    return {
      rgb: rgb,
      height: height,
      rough: rough,
      puddle: null,
      normalStrength: 2.9,
      normalScale: [1.45, 1.45],
      metalness: 0.0,
      dryEnv: 0.55,
      wetEnv: 1.25,
      dryColor: [1.0, 1.0, 1.0],
      wetColor: [0.62, 0.65, 0.70],
      dryRoughScalar: 1.0,
      wetRoughScalar: 0.66
    };
  }

  // ---------- 7. Scalloped Mangalore Clay Roof Tiles (Puneri Wadas & Heritage Roofs) ----------
  function genTerracottaTile() {
    var rgb = new Uint8Array(PIXELS * 3);
    var height = new Float32Array(PIXELS);
    var rough = new Float32Array(PIXELS);
    var inv = 1 / TEX_SIZE;
    var twoPi = Math.PI * 2;

    // 4 tiles across (64px each) x 4 overlapping courses vertically (64px each)
    for (var y = 0; y < TEX_SIZE; y++) {
      var v = y * inv;
      var baseRow = y >> 6;
      var ly = y & 63;

      for (var x = 0; x < TEX_SIZE; x++) {
        var u = x * inv;
        var i = y * TEX_SIZE + x;
        var col = x >> 6;
        var lx = x & 63;
        var lt = lx / 64; // [0..1) across a single Mangalore tile width

        // Scalloped overhang shape extending below row boundary (center convex lobe)
        var scallop = 10.5 * Math.sin(lt * Math.PI);
        var tileRow = baseRow;
        var localY = ly;
        var underLipDist = 99;

        // Check if pixel lies beneath the scalloped drip lip of the row directly above
        if (ly < scallop) {
          tileRow = (baseRow + 3) & 3;
          localY = ly + 64;
        } else {
          underLipDist = ly - scallop;
        }

        // Authentic Mangalore tile profile: central bold rib + water flutes + interlocking side lip
        var centralRidge = 0.5 + 0.5 * Math.cos((lt - 0.5) * twoPi);
        var doubleFlute = 0.5 + 0.5 * Math.cos((lt - 0.5) * twoPi * 2);
        var sideLock = Math.exp(-Math.pow(Math.min(lt, 1 - lt) / 0.085, 2));
        var profile = centralRidge * 0.56 + doubleFlute * 0.22 + sideLock * 0.34;
        if (profile > 1) profile = 1;

        // Subtle overlap slope (lower half slightly elevated as it rests on the next tile)
        var courseSlope = (localY / 74) * 0.30;
        var lipDrop = localY > 60 ? smoothstep(60, 74.5, localY) : 0;

        var grain = fbm(u, v, 20, 20, 2, 3331, 0.55);
        var fine = hash2(x, y, TEX_SIZE, TEX_SIZE, 3389);
        var tileVar = hash2(col, tileRow, 4, 4, 3449);
        var tileSmoke = hash2(col, tileRow, 4, 4, 3511);

        var seamEdge = Math.exp(-Math.pow(Math.min(lt, 1 - lt) / 0.045, 2));

        var h = 0.18 + profile * 0.46 + courseSlope;
        h -= seamEdge * 0.20;
        h -= lipDrop * 0.08;
        if (underLipDist < 6) {
          // Sharp drop immediately below overhanging scalloped bottom edge
          h *= lerp(0.42, 1.0, smoothstep(0.0, 4.5, underLipDist));
        }
        h += (grain - 0.5) * 0.06 + (fine - 0.5) * 0.03;
        height[i] = clamp01(h);

        // Warm kiln-fired clay terracotta palette with per-tile shade variation
        var r = 158 + tileVar * 34 + (grain - 0.5) * 18 + (fine - 0.5) * 10;
        var g = 68 + tileVar * 22 + (grain - 0.5) * 12 + (fine - 0.5) * 7;
        var b = 42 + tileVar * 12 + (grain - 0.5) * 9 + (fine - 0.5) * 5;

        // Occasional darker kiln-smoked tile
        if (tileSmoke > 0.72) {
          var smk = (tileSmoke - 0.72) / 0.28;
          r = lerp(r, 108, smk * 0.55);
          g = lerp(g, 52, smk * 0.50);
          b = lerp(b, 38, smk * 0.45);
        }

        // Subtle Pune monsoon moss & rain soot tucked in lower overlap & valleys
        var valley = 1 - profile;
        var mossMask = smoothstep(0.55, 0.85, fbm(u, v, 8, 8, 2, 3571, 0.5));
        var moss = clamp01((underLipDist < 12 ? (1 - underLipDist / 12) * 0.75 : 0) + valley * 0.35) * mossMask;
        r = lerp(r, 76, moss * 0.48);
        g = lerp(g, 74, moss * 0.42);
        b = lerp(b, 44, moss * 0.42);

        // Contact AO under each scalloped overlap and along vertical interlocking seam
        var overlapAO = underLipDist < 10 ? lerp(0.46, 1.0, smoothstep(0.0, 9.5, underLipDist)) : 1.0;
        var seamAO = 1 - seamEdge * 0.38;
        var crestLift = 1 + centralRidge * 0.08;
        var ao = overlapAO * seamAO * crestLift;

        var o3 = i * 3;
        rgb[o3]     = clamp255(r * ao);
        rgb[o3 + 1] = clamp255(g * ao);
        rgb[o3 + 2] = clamp255(b * ao);

        // Matte raw clay (0.76-0.93), slightly smoother along rain-washed central crests
        var rg = 0.86 - centralRidge * 0.11 + moss * 0.08 + seamEdge * 0.07 + (grain - 0.5) * 0.06;
        rough[i] = clamp01(Math.max(0.68, Math.min(0.96, rg)));
      }
    }

    return {
      rgb: rgb,
      height: height,
      rough: rough,
      puddle: null,
      normalStrength: 3.0,
      normalScale: [1.5, 1.5],
      metalness: 0.0,
      dryEnv: 0.50,
      wetEnv: 1.08,
      dryColor: [1.0, 1.0, 1.0],
      wetColor: [0.68, 0.68, 0.66],
      dryRoughScalar: 1.0,
      wetRoughScalar: 0.68
    };
  }

  // ---------- Material Assembly & Dynamic Rain Wetness ----------
  function buildSingleMaterial(T, name, spec, anisotropy, envTex) {
    var albedoCanvas = buildAlbedoCanvas(spec.rgb);
    var normalCanvas = buildNormalCanvas(spec.height, spec.normalStrength);
    var roughCanvas  = buildRoughnessCanvas(spec.rough);

    var map = configureTexture(T, albedoCanvas, true, anisotropy);
    var normalMap = configureTexture(T, normalCanvas, false, anisotropy);
    var roughnessMap = configureTexture(T, roughCanvas, false, anisotropy);

    var params = {
      color: 0xffffff,
      map: map,
      normalMap: normalMap,
      normalScale: new T.Vector2(spec.normalScale[0], spec.normalScale[1]),
      roughnessMap: roughnessMap,
      roughness: spec.dryRoughScalar,
      metalness: spec.metalness,
      envMapIntensity: spec.dryEnv
    };
    if (envTex) {
      params.envMap = envTex;
    }

    var mat = new T.MeshStandardMaterial(params);
    mat.name = 'pm_pbr_' + name;
    mat.userData = {
      pbrName: name,
      resolution: TEX_SIZE,
      vramBytes: Math.ceil(TEX_SIZE * TEX_SIZE * 4 * 4 / 3) * 3,
      dryColor: spec.dryColor.slice(),
      wetColor: spec.wetColor.slice(),
      dryRoughScalar: spec.dryRoughScalar,
      wetRoughScalar: spec.wetRoughScalar,
      dryEnv: spec.dryEnv,
      wetEnv: spec.wetEnv
    };

    // Keep compact typed-array source buffers only for puddle-capable surfaces so wetness
    // updates the existing 256x256 GPU texture in-place with zero extra VRAM allocation.
    var target = {
      mat: mat,
      spec: spec,
      map: map,
      roughnessMap: roughnessMap,
      albedoCanvas: null,
      albedoCtx: null,
      albedoImg: null,
      roughCanvas: null,
      roughCtx: null,
      roughImg: null,
      dryRgb: null,
      dryRough: null,
      puddle: null
    };

    if (spec.puddle) {
      target.albedoCanvas = albedoCanvas;
      target.albedoCtx = albedoCanvas.getContext('2d');
      target.albedoImg = target.albedoCtx.getImageData(0, 0, TEX_SIZE, TEX_SIZE);
      target.roughCanvas = roughCanvas;
      target.roughCtx = roughCanvas.getContext('2d');
      target.roughImg = target.roughCtx.getImageData(0, 0, TEX_SIZE, TEX_SIZE);
      target.dryRgb = spec.rgb;
      target.dryRough = spec.rough;
      target.puddle = spec.puddle;
    }

    _dynamicTargets[name] = target;
    return mat;
  }

  function applyRainWetness(amt) {
    var w = clamp01(Number(amt) || 0);
    _wetness = w;
    if (!_materialSet || _disposed) return _wetness;

    // Lazy-attach environment map if engine3d initialized it after getMaterialSet()
    var envTex = (G.PM_3D && G.PM_3D.getEnvMap) ? G.PM_3D.getEnvMap() : null;

    var forcePuddleRedraw = (_appliedWetness < 0) ||
      (w === 0 && _appliedWetness !== 0) ||
      (w === 1 && _appliedWetness !== 1) ||
      (Math.abs(w - _appliedWetness) >= 0.015);

    for (var i = 0; i < MATERIAL_NAMES.length; i++) {
      var name = MATERIAL_NAMES[i];
      var t = _dynamicTargets[name];
      if (!t || !t.mat) continue;
      var mat = t.mat;
      var sp = t.spec;

      if (envTex && !mat.envMap) {
        mat.envMap = envTex;
        mat.needsUpdate = true;
      }

      // Dynamically darken albedo tint, lower scalar roughness, and boost env reflections
      mat.color.setRGB(
        lerp(sp.dryColor[0], sp.wetColor[0], w),
        lerp(sp.dryColor[1], sp.wetColor[1], w),
        lerp(sp.dryColor[2], sp.wetColor[2], w)
      );
      mat.roughness = lerp(sp.dryRoughScalar, sp.wetRoughScalar, w);
      mat.envMapIntensity = lerp(sp.dryEnv, sp.wetEnv, w);

      // Update puddle-capable surfaces (asphalt & concrete) in-place on existing canvas textures
      if (forcePuddleRedraw && t.puddle) {
        var ad = t.albedoImg.data;
        var rd = t.roughImg.data;
        var dryRgb = t.dryRgb;
        var dryRough = t.dryRough;
        var pud = t.puddle;
        var poolGrow = smoothstep(0.10, 0.90, w);

        for (var p = 0; p < PIXELS; p++) {
          var pm = pud[p];
          var pool = smoothstep(1.0 - poolGrow * 0.96, 1.0 - poolGrow * 0.35 + 0.001, pm) * poolGrow;

          // Deepen puddles in albedo with faint cool sky attenuation
          var o3 = p * 3;
          var o4 = p * 4;
          var pDark = 1 - pool * 0.24;
          ad[o4]     = clamp255(dryRgb[o3] * pDark);
          ad[o4 + 1] = clamp255(dryRgb[o3 + 1] * (pDark + pool * 0.015));
          ad[o4 + 2] = clamp255(dryRgb[o3 + 2] * (pDark + pool * 0.045));

          // Lower roughness sharply inside monsoon puddles (~0.06-0.11 effective glossy mirror)
          var dampBase = lerp(dryRough[p], Math.min(dryRough[p], 0.56), w * 0.85);
          var wetR = lerp(dampBase, 0.075, pool);
          var rv = clamp255(wetR * 255);
          rd[o4]     = rv;
          rd[o4 + 1] = rv;
          rd[o4 + 2] = rv;
        }

        t.albedoCtx.putImageData(t.albedoImg, 0, 0);
        t.roughCtx.putImageData(t.roughImg, 0, 0);
        t.map.needsUpdate = true;
        t.roughnessMap.needsUpdate = true;
      }
    }

    if (forcePuddleRedraw) {
      _appliedWetness = w;
    }
    return _wetness;
  }

  function getMaterialSet(THREE) {
    var T = THREE || G.THREE;
    if (!T) {
      throw new Error('PM_PBR.getMaterialSet requires a THREE reference');
    }
    if (_materialSet && !_disposed && _threeRef === T) {
      return _materialSet;
    }
    if (_materialSet && !_disposed) {
      dispose();
    }

    var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    _threeRef = T;
    _textures = [];
    _dynamicTargets = {};
    _baseBytes = 0;
    _estimatedVramBytes = 0;
    _appliedWetness = -1;
    _disposed = false;

    var anisotropy = getMaxAnisotropy();
    var envTex = (G.PM_3D && G.PM_3D.getEnvMap) ? G.PM_3D.getEnvMap() : null;

    var generators = {
      asphalt:        genAsphalt,
      concrete:       genConcrete,
      plaster:        genPlaster,
      tactileYellow:  genTactileYellow,
      brushedSteel:   genBrushedSteel,
      basaltStone:    genBasaltStone,
      terracottaTile: genTerracottaTile
    };

    var set = {};
    for (var i = 0; i < MATERIAL_NAMES.length; i++) {
      var name = MATERIAL_NAMES[i];
      set[name] = buildSingleMaterial(T, name, generators[name](), anisotropy, envTex);
    }

    _materialSet = set;
    var t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    _buildTimeMs = Math.round((t1 - t0) * 100) / 100;

    if (_wetness > 0) {
      applyRainWetness(_wetness);
    } else {
      _appliedWetness = 0;
    }
    return _materialSet;
  }

  function getStats() {
    var initialized = !!_materialSet && !_disposed;
    return {
      initialized: initialized,
      resolution: TEX_SIZE,
      materialCount: initialized ? MATERIAL_NAMES.length : 0,
      textureCount: initialized ? _textures.length : 0,
      baseBytes: _baseBytes,
      estimatedVramBytes: _estimatedVramBytes,
      estimatedVramMB: Math.round((_estimatedVramBytes / (1024 * 1024)) * 100) / 100,
      wetness: _wetness,
      materials: MATERIAL_NAMES.slice(),
      buildTimeMs: _buildTimeMs,
      disposed: _disposed
    };
  }

  function dispose() {
    for (var i = 0; i < _textures.length; i++) {
      if (_textures[i] && _textures[i].dispose) {
        _textures[i].dispose();
      }
    }
    if (_materialSet) {
      for (var k = 0; k < MATERIAL_NAMES.length; k++) {
        var m = _materialSet[MATERIAL_NAMES[k]];
        if (m && m.dispose) m.dispose();
      }
    }
    _textures = [];
    _dynamicTargets = {};
    _materialSet = null;
    _threeRef = null;
    _baseBytes = 0;
    _estimatedVramBytes = 0;
    _appliedWetness = -1;
    _disposed = true;
  }

  G.PM_PBR = {
    getMaterialSet: getMaterialSet,
    applyRainWetness: applyRainWetness,
    getStats: getStats,
    dispose: dispose
  };
})(typeof window !== 'undefined' ? window : this);
