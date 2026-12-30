// ---------- Ultra-Realistic Anatomical Human Rig: Skin SSS, Micro-Pores, Vellus Hair, Melanin Variance, Asymmetry & 3D Corneal Eyes ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;
  var D = G.PM_DATA;
  var A = G.PM_AUDIO;

  var HG = {};
  var mats = {};

  function geo(k, fn) {
    return HG[k] || (HG[k] = fn());
  }

  function lathe(k, pts, segs) {
    return geo(k, function() {
      return new T.LatheGeometry(pts.map(function(p) { return new T.Vector2(p[0], p[1]); }), segs || 14);
    });
  }

  // Diverse South Asian / Indian Fitzpatrick II–VI Melanin Palette
  var MELANIN_TONES = [
    { id: 'porcelain_warm', label: 'Warm Fair',  hex: '#ebd0b8', sss: '#d96b52', blush: 'rgba(205,98,88,0.14)',  lipF: '#b05a5c', lipM: '#9c5c56' },
    { id: 'wheatish_light', label: 'Light Wheat',hex: '#e2bc9a', sss: '#d2583e', blush: 'rgba(195,90,74,0.13)',  lipF: '#a45454', lipM: '#8e514a' },
    { id: 'wheatish_gold',  label: 'Golden',     hex: '#d1a37b', sss: '#c44b32', blush: 'rgba(175,78,62,0.12)',  lipF: '#934a48', lipM: '#7e4842' },
    { id: 'olive_med',      label: 'Olive Med',  hex: '#bd8c64', sss: '#b5402a', blush: 'rgba(155,68,54,0.11)',  lipF: '#854242', lipM: '#6e3d39' },
    { id: 'caramel',        label: 'Caramel',    hex: '#a6744e', sss: '#9e3522', blush: 'rgba(140,56,42,0.10)',  lipF: '#763b3b', lipM: '#623532' },
    { id: 'bronze',         label: 'Warm Bronze',hex: '#8e5d3b', sss: '#8c2c1b', blush: 'rgba(125,46,35,0.09)',  lipF: '#663434', lipM: '#542d2a' },
    { id: 'deep_umber',     label: 'Rich Umber', hex: '#70452b', sss: '#782518', blush: 'rgba(110,38,30,0.09)',  lipF: '#572c2e', lipM: '#462626' },
    { id: 'espresso',       label: 'Deep Melanin',hex: '#573521', sss: '#661f14', blush: 'rgba(92,30,24,0.08)',  lipF: '#4a2426', lipM: '#3b1f20' }
  ];

  var IRIS_COLORS = ['#2a1a12', '#3a2417', '#4a311d', '#5c3f22', '#261a14', '#4d3b26'];

  function findTone(hexOrId) {
    for (var i = 0; i < MELANIN_TONES.length; i++) {
      if (MELANIN_TONES[i].id === hexOrId || MELANIN_TONES[i].hex.toLowerCase() === String(hexOrId || '').toLowerCase()) {
        return MELANIN_TONES[i];
      }
    }
    return MELANIN_TONES[2];
  }

  // Shared high-frequency procedural Skin Micro-Pore Bump & T-Zone Roughness Maps
  var _poreBumpTex = null;
  var _skinRoughTex = null;
  function getSkinMicroMaps() {
    if (_poreBumpTex && _skinRoughTex) return { bump: _poreBumpTex, rough: _skinRoughTex };
    var sz = 256;

    // 1) Micro-pores, fine skin grain & natural forehead/cheek texture
    var cvB = document.createElement('canvas');
    cvB.width = cvB.height = sz;
    var gb = cvB.getContext('2d');
    gb.fillStyle = '#808080';
    gb.fillRect(0, 0, sz, sz);
    for (var i = 0; i < 4200; i++) {
      var px = (i * 97 + Math.floor(Math.sin(i * 1.7) * 23)) & 255;
      var py = (i * 151 + Math.floor(Math.cos(i * 2.3) * 19)) & 255;
      var r = (i % 7 === 0) ? 1.5 : 0.85;
      gb.fillStyle = (i % 3 === 0) ? 'rgba(38,38,38,0.42)' : 'rgba(205,205,205,0.22)';
      gb.beginPath(); gb.arc(px, py, r, 0, Math.PI * 2); gb.fill();
    }
    // Delicate skin tension lines around cheeks/forehead
    gb.strokeStyle = 'rgba(60,60,60,0.10)';
    gb.lineWidth = 0.8;
    for (var fy = 80; fy < 160; fy += 9) {
      gb.beginPath(); gb.moveTo(20, fy); gb.quadraticCurveTo(128, fy + ((fy % 2) ? 2 : -2), 236, fy); gb.stroke();
    }
    _poreBumpTex = new T.CanvasTexture(cvB);
    _poreBumpTex.wrapS = _poreBumpTex.wrapT = T.RepeatWrapping;
    _poreBumpTex.repeat.set(2, 2);

    // 2) T-zone sebum/roughness variation (forehead/nose dewier = darker, cheeks/jaw matte = brighter)
    var cvR = document.createElement('canvas');
    cvR.width = cvR.height = sz;
    var gr = cvR.getContext('2d');
    gr.fillStyle = '#b4b4b4'; // ~0.70 matte base
    gr.fillRect(0, 0, sz, sz);
    // Slightly dewier T-zone (+Z face center is u=0.25 -> x=64)
    var tz = gr.createRadialGradient(64, 122, 6, 64, 122, 54);
    tz.addColorStop(0, 'rgba(90,90,90,0.58)');
    tz.addColorStop(1, 'rgba(180,180,180,0.0)');
    gr.fillStyle = tz; gr.fillRect(0, 0, sz, sz);
    // Dewy lip & tear-line sheen zone
    gr.fillStyle = 'rgba(55,55,55,0.6)';
    gr.beginPath(); gr.ellipse(64, 154, 10, 4, 0, 0, Math.PI * 2); gr.fill();
    // Micro-roughness pore speckle
    for (var j = 0; j < 1800; j++) {
      var rx = (j * 73) & 255, ry = (j * 131) & 255;
      gr.fillStyle = (j % 2 === 0) ? 'rgba(255,255,255,0.08)' : 'rgba(60,60,60,0.08)';
      gr.fillRect(rx, ry, 1.5, 1.5);
    }
    _skinRoughTex = new T.CanvasTexture(cvR);

    if (G.PM_TEX_STREAM && G.PM_TEX_STREAM.trackDirect) {
      G.PM_TEX_STREAM.trackDirect('skin_pore_bump', _poreBumpTex, sz, sz);
      G.PM_TEX_STREAM.trackDirect('skin_tzone_rough', _skinRoughTex, sz, sz);
    }
    return { bump: _poreBumpTex, rough: _skinRoughTex };
  }

  // Inject real-time Subsurface Scattering (SSS) + Vellus Hair peach fuzz Fresnel into MeshStandardMaterial
  function applySkinShader(mat, sssHex) {
    try {
      var sc = new T.Color(sssHex || '#cf5236');
      mat.customProgramCacheKey = function() { return 'pm_skin_sss_v1'; };
      mat.onBeforeCompile = function(shader) {
        shader.uniforms.uSssColor = { value: sc };
        shader.fragmentShader = 'uniform vec3 uSssColor;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          [
            '{',
            '  vec3 _sn = normalize(normal);',
            '  vec3 _sv = normalize(vViewPosition);',
            '  float _ndv = max(dot(_sn, _sv), 0.0);',
            '  // Vellus hair grazing sheen (fine peach fuzz catching rim light)',
            '  float _vellus = pow(1.0 - _ndv, 3.6);',
            '  gl_FragColor.rgb += mix(vec3(0.95, 0.80, 0.65), gl_FragColor.rgb + 0.25, 0.35) * _vellus * 0.13;',
            '  // Warm dermal Subsurface Scattering (wrap-lit hemoglobin bleed & back-edge glow)',
            '  vec3 _sl = normalize(vec3(0.45, 0.65, 0.55));',
            '  float _ndl = dot(_sn, _sl);',
            '  float _wrap = smoothstep(-0.50, 0.32, _ndl) * (1.0 - smoothstep(0.18, 0.78, _ndl));',
            '  float _rimSSS = pow(1.0 - _ndv, 2.2) * (0.45 + 0.55 * max(dot(-_sl, _sv), 0.0));',
            '  gl_FragColor.rgb += uSssColor * (_wrap * 0.14 + _rimSSS * 0.10) * (0.35 + gl_FragColor.rgb);',
            '}',
            '#include <dithering_fragment>'
          ].join('\n')
        );
      };
    } catch (_) {}
    return mat;
  }

  function headGeo() {
    return geo('head_real_v2', function() {
      var g = new T.SphereGeometry(0.114, 24, 18);
      var a = g.attributes.position;
      for (var k = 0; k < a.count; k++) {
        var x = a.getX(k), y = a.getY(k), z = a.getZ(k);
        var jaw = y < -0.01 ? 0.94 + y * 2.0 : (y > 0.04 ? 0.96 - (y - 0.04) * 0.38 : 1.0);
        var chinZ = (y < -0.035 && z > 0.02) ? (-y - 0.035) * 0.24 : 0;
        var browZ = (y > 0.018 && y < 0.052 && z > 0.072) ? 0.0065 : 0;
        var cheek = (y > -0.022 && y < 0.012 && z > 0.05 && Math.abs(x) > 0.028) ? 0.0045 : 0;
        var socket = (y > 0.006 && y < 0.028 && z > 0.08 && Math.abs(x) > 0.016 && Math.abs(x) < 0.046) ? -0.0042 : 0;
        var nose = z > 0.074 ? Math.max(0, 1 - Math.hypot(x * 1.15, y + 0.011) / 0.034) * 0.024 : 0;
        var lip = (y > -0.044 && y < -0.024 && z > 0.072) ? Math.max(0, 1 - Math.hypot(x * 1.6, y + 0.034) / 0.024) * 0.006 : 0;
        a.setXYZ(k, x * 0.89 * jaw, y * 1.16, z * (y < -0.02 ? 0.92 : 0.98) + nose + chinZ + browZ + cheek + socket + lip);
      }
      g.computeVertexNormals();
      return g;
    });
  }

  // Woven cotton / knit upper garment texture with collar shadow & subtle folds
  function clothMat(c) {
    var k = 'cl2_' + c;
    if (mats[k]) return mats[k];
    var cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    var g = cv.getContext('2d');
    g.fillStyle = c;
    g.fillRect(0, 0, 128, 128);
    for (var y = 0; y < 128; y += 2) {
      g.fillStyle = (y % 4 === 0) ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.032)';
      g.fillRect(0, y, 128, 1);
    }
    for (var x = 0; x < 128; x += 6) {
      g.fillStyle = 'rgba(0,0,0,0.018)';
      g.fillRect(x, 0, 1, 128);
    }
    var gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0.07)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.0)');
    gr.addColorStop(1, 'rgba(0,0,0,0.16)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    return mats[k] = new T.MeshLambertMaterial({ map: tex });
  }

  // Denim / chino lower garment texture with vertical twill grain & subtle crease shading
  function denimMat(c) {
    var k = 'dn_' + c;
    if (mats[k]) return mats[k];
    var cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    var g = cv.getContext('2d');
    g.fillStyle = c;
    g.fillRect(0, 0, 128, 128);
    for (var y = 0; y < 128; y += 2) {
      for (var x = (y % 4); x < 128; x += 4) {
        g.fillStyle = 'rgba(255,255,255,0.032)';
        g.fillRect(x, y, 2, 1);
      }
    }
    var gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0.0, 'rgba(0,0,0,0.12)');
    gr.addColorStop(0.32, 'rgba(255,255,255,0.07)');
    gr.addColorStop(0.68, 'rgba(0,0,0,0.02)');
    gr.addColorStop(1.0, 'rgba(0,0,0,0.20)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    return mats[k] = new T.MeshLambertMaterial({ map: tex });
  }

  // Hyper-real PBR Skin Material with SSS, Micro-Pores, T-zone Roughness & Vellus Hair Sheen
  function skinMat(toneOrHex) {
    var tone = typeof toneOrHex === 'object' ? toneOrHex : findTone(toneOrHex);
    var k = 'sk3_' + tone.hex;
    if (mats[k]) return mats[k];
    var maps = getSkinMicroMaps();
    var m = new T.MeshStandardMaterial({
      color: tone.hex,
      roughness: 0.64,
      metalness: 0.02,
      bumpMap: maps.bump,
      bumpScale: 0.0022,
      roughnessMap: maps.rough,
      envMap: E.getEnvMap(),
      envMapIntensity: 0.32
    });
    return mats[k] = applySkinShader(m, tone.sss);
  }

  // High-detail 512x512 Face Texture with Melanin Variation, Micro-Pores, Natural Asymmetry & Lip Detail
  function faceMat(toneOrHex, hairCol, isFemale, seed) {
    var tone = typeof toneOrHex === 'object' ? toneOrHex : findTone(toneOrHex);
    var asymBucket = (seed || 0) % 6; // reuse textures smoothly across crowd while giving natural asymmetry
    var k = 'fc3_' + tone.hex + '_' + hairCol + (isFemale ? '_f_' : '_m_') + asymBucket;
    if (mats[k]) return mats[k];

    var r1 = D.hashSeed(asymBucket * 3.17 + 1.1) - 0.5;
    var r2 = D.hashSeed(asymBucket * 7.41 + 2.3) - 0.5;
    var r3 = D.hashSeed(asymBucket * 5.09 + 4.7) - 0.5;

    var cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    var g = cv.getContext('2d');
    g.fillStyle = tone.hex;
    g.fillRect(0, 0, 512, 512);

    // Melanin subcutaneous tonal variation (forehead slightly warmer, jaw darker, cheek blush)
    var cheekG = g.createRadialGradient(256, 256, 24, 256, 256, 260);
    cheekG.addColorStop(0, 'rgba(255,244,230,0.05)');
    cheekG.addColorStop(1, 'rgba(28,12,8,0.12)');
    g.fillStyle = cheekG; g.fillRect(0, 0, 512, 512);

    // Micro-pore stippling across face skin
    for (var pi = 0; pi < 2800; pi++) {
      var sx = 52 + ((pi * 83) % 156);
      var sy = 175 + ((pi * 137) % 168);
      g.fillStyle = (pi % 3 === 0) ? 'rgba(32,14,10,0.06)' : 'rgba(255,238,220,0.04)';
      g.fillRect(sx, sy, 1.4, 1.4);
    }

    // Fine vellus peach-fuzz glow dots along jaw/cheeks
    g.fillStyle = 'rgba(255,240,210,0.03)';
    g.fillRect(62, 260, 26, 48);
    g.fillRect(168, 260, 26, 48);

    // Back & top scalp base paint matching hair color (zero seams!)
    g.fillStyle = hairCol;
    g.fillRect(0, 0, 512, 162);
    g.fillRect(216, 150, 296, 165);
    g.fillRect(0, 150, 40, 165);

    var cx = 128; // +Z face center
    // Subtle bridge highlight & side nose contour
    g.fillStyle = 'rgba(0,0,0,0.065)';
    g.beginPath(); g.ellipse(cx - 7, 264, 5, 22, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + 7, 264, 5, 22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,245,235,0.09)';
    g.beginPath(); g.ellipse(cx, 262, 3.2, 20, 0, 0, Math.PI * 2); g.fill();

    // Subdermal cheek blush (melanin-matched hemoglobin tint!)
    g.fillStyle = tone.blush;
    g.beginPath();
    g.arc(cx - 33, 274 + r1 * 2, 17, 0, Math.PI * 2);
    g.arc(cx + 33, 274 - r1 * 2, 17, 0, Math.PI * 2);
    g.fill();

    // Tiny natural freckle/beauty-mark asymmetry
    if (asymBucket % 2 === 0) {
      g.fillStyle = 'rgba(42,22,14,0.38)';
      g.beginPath();
      g.arc(cx + (r3 > 0 ? 22 : -26), 278 + r2 * 8, 1.4, 0, Math.PI * 2);
      g.fill();
    }

    // Eye sockets, individual eyebrow hairs, lash line & caruncle (3D eye spheres sit cleanly in front!)
    [-1, 1].forEach(function(side) {
      var dx = side * (23.5 + (side > 0 ? r1 * 1.4 : -r2 * 1.2));
      var eyOff = side > 0 ? r2 * 1.8 : -r2 * 1.4;
      var ex = cx + dx;
      var ey = 236 + eyOff;

      // Natural asymmetric eyebrow with individual fine hair strokes
      g.strokeStyle = hairCol;
      g.lineWidth = isFemale ? 1.5 : 1.9;
      var bY = 213 + (side > 0 ? r1 * 2.2 : -r1 * 1.6);
      for (var hs = -13; hs <= 13; hs += 2.2) {
        g.beginPath();
        var arch = -Math.pow(hs / 14, 2) * (isFemale ? 3.5 : 2.0);
        g.moveTo(ex + hs, bY + arch + 2.5);
        g.lineTo(ex + hs + side * 2.0, bY + arch - (isFemale ? 2.2 : 3.2));
        g.stroke();
      }
      // Sclera (clean white visible cleanly at all angles & LODs)
      g.fillStyle = '#f2ede6';
      g.beginPath(); g.ellipse(ex, ey, 10.6, 5.1, 0, 0, Math.PI * 2); g.fill();
      // Subtle upper eyelid cast shadow across top of sclera
      g.fillStyle = 'rgba(40,22,16,0.22)';
      g.beginPath(); g.ellipse(ex, ey - 1.5, 10.5, 3.6, 0, Math.PI, Math.PI * 2); g.fill();
      // Limbal ring, radial iris & pupil
      g.fillStyle = '#1b110c';
      g.beginPath(); g.arc(ex, ey, 5.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3b2416';
      g.beginPath(); g.arc(ex, ey, 4.7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0c0705';
      g.beginPath(); g.arc(ex, ey, 2.3, 0, Math.PI * 2); g.fill();
      // Dual corneal catchlight reflections
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.beginPath(); g.arc(ex - 1.6, ey - 1.6, 1.35, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(235,245,255,0.5)';
      g.beginPath(); g.arc(ex + 1.8, ey + 1.2, 0.7, 0, Math.PI * 2); g.fill();
      // Upper eyelid crease & soft socket shadow
      g.strokeStyle = 'rgba(30,14,10,0.44)';
      g.lineWidth = 1.6;
      g.beginPath(); g.arc(ex, ey + 2, 11.5, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      // Dark upper lash line
      g.strokeStyle = 'rgba(18,12,10,0.82)';
      g.lineWidth = isFemale ? 2.6 : 1.9;
      g.beginPath(); g.ellipse(ex, ey, 11.0, 5.1, 0, Math.PI * 1.06, Math.PI * 1.94); g.stroke();
      // Inner tear-duct caruncle pink glint
      g.fillStyle = 'rgba(205,105,105,0.72)';
      g.beginPath(); g.arc(ex - side * 9.5, ey + 0.8, 1.9, 0, Math.PI * 2); g.fill();
      // Lower wet tear-line sheen strip along lower lid
      g.strokeStyle = 'rgba(255,245,242,0.52)';
      g.lineWidth = 1.1;
      g.beginPath(); g.ellipse(ex, ey + 3.4, 8.8, 1.6, 0, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
      // Subtle lower lash line
      g.strokeStyle = 'rgba(60,28,20,0.28)';
      g.lineWidth = 1.1;
      g.beginPath(); g.ellipse(ex, ey + 4.3, 10.2, 1.8, 0, Math.PI * 0.14, Math.PI * 0.86); g.stroke();
    });

    // Subtle nostrils with slight natural asymmetry
    g.fillStyle = 'rgba(36,16,12,0.34)';
    g.beginPath();
    g.ellipse(cx - 5.2, 282 + r3 * 0.8, 2.6, 1.8, -0.25, 0, Math.PI * 2);
    g.ellipse(cx + 5.2, 282 - r3 * 0.8, 2.8, 1.9, 0.25, 0, Math.PI * 2);
    g.fill();

    // Detailed lips with cupid's bow, slight asymmetry, and vertical micro-creases
    var mTilt = r1 * 1.8;
    g.fillStyle = isFemale ? tone.lipF : tone.lipM;
    g.beginPath();
    g.moveTo(cx - 16.5, 306 + mTilt);
    g.quadraticCurveTo(cx - 6, 300.5, cx, 303.2);
    g.quadraticCurveTo(cx + 6, 300.5, cx + 16.5, 306 - mTilt);
    g.quadraticCurveTo(cx, 314.5, cx - 16.5, 306 + mTilt);
    g.fill();
    // Gloss highlight on lower lip
    g.fillStyle = 'rgba(255,235,232,0.20)';
    g.beginPath(); g.ellipse(cx, 309.5, 8, 2.0, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(38,14,12,0.48)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(cx - 15.5, 306 + mTilt);
    g.quadraticCurveTo(cx, 307.6, cx + 15.5, 306 - mTilt);
    g.stroke();

    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    var maps = getSkinMicroMaps();
    var mat = new T.MeshStandardMaterial({
      map: tex,
      roughness: 0.72,
      metalness: 0.01,
      bumpMap: maps.bump,
      bumpScale: 0.00085,
      roughnessMap: maps.rough,
      envMap: E.getEnvMap(),
      envMapIntensity: 0.22
    });
    if (G.PM_TEX_STREAM && G.PM_TEX_STREAM.trackDirect) {
      G.PM_TEX_STREAM.trackDirect('face_' + k, tex, 512, 512);
    }
    return mats[k] = applySkinShader(mat, tone.sss);
  }

  // Realistic 3D Corneal Eye Material (iris fibers, limbal ring, pupil, sharp corneal specular + PMREM reflection!)
  function eyeMat(irisHex) {
    var k = 'eye_' + irisHex;
    if (mats[k]) return mats[k];
    var sz = 128;
    var cv = document.createElement('canvas');
    cv.width = cv.height = sz;
    var g = cv.getContext('2d');
    g.fillStyle = '#f3eee8';
    g.fillRect(0, 0, sz, sz);
    // Faint sclera capillary veins near edges
    g.strokeStyle = 'rgba(195,90,85,0.18)';
    g.lineWidth = 1;
    for (var v = 0; v < 8; v++) {
      g.beginPath();
      g.moveTo(v < 4 ? 0 : sz, 48 + (v % 4) * 10);
      g.quadraticCurveTo(v < 4 ? 22 : sz - 22, 64 + ((v % 2) ? 8 : -8), v < 4 ? 38 : sz - 38, 64);
      g.stroke();
    }
    var cx = sz * 0.25; // +Z center on SphereGeometry
    var cy = sz * 0.5;
    // Outer limbal ring
    g.fillStyle = '#18100c';
    g.beginPath(); g.arc(cx, cy, 18.5, 0, Math.PI * 2); g.fill();
    // Iris melanin base + radial fibers
    g.fillStyle = irisHex;
    g.beginPath(); g.arc(cx, cy, 16.5, 0, Math.PI * 2); g.fill();
    for (var ang = 0; ang < 36; ang++) {
      var a = (ang / 36) * Math.PI * 2;
      g.strokeStyle = (ang % 2 === 0) ? 'rgba(225,180,120,0.22)' : 'rgba(20,10,6,0.28)';
      g.lineWidth = 1.0;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 6.5, cy + Math.sin(a) * 6.5);
      g.lineTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
      g.stroke();
    }
    // Sharp jet-black pupil
    g.fillStyle = '#090605';
    g.beginPath(); g.arc(cx, cy, 7.6, 0, Math.PI * 2); g.fill();
    // Dual corneal catchlight reflections (sky window + warm key sun)
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.beginPath(); g.arc(cx - 4.8, cy - 5.2, 3.0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(235,245,255,0.55)';
    g.beginPath(); g.arc(cx + 5.2, cy + 3.6, 1.5, 0, Math.PI * 2); g.fill();

    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    return mats[k] = new T.MeshStandardMaterial({
      map: tex,
      roughness: 0.04,
      metalness: 0.06,
      envMap: E.getEnvMap(),
      envMapIntensity: 1.75
    });
  }

  // Wet glistening tear-line material along lower eyelid rim
  function tearLineMat() {
    var k = 'tear_wet_v1';
    if (mats[k]) return mats[k];
    return mats[k] = new T.MeshStandardMaterial({
      color: 0xf7e4e0,
      roughness: 0.02,
      metalness: 0.25,
      transparent: true,
      opacity: 0.72,
      envMap: E.getEnvMap(),
      envMapIntensity: 2.2
    });
  }

  function shoeMat(c) {
    var k = 'sh_' + c;
    if (mats[k]) return mats[k];
    var cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    var g = cv.getContext('2d');
    g.fillStyle = c;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#e8eaee';
    g.fillRect(0, 50, 64, 14);
    g.fillStyle = 'rgba(0,0,0,0.14)';
    g.fillRect(0, 48, 64, 2);
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    return mats[k] = new T.MeshLambertMaterial({ map: tex });
  }

  function msh(p, g, m, x, y, z) {
    var k = new T.Mesh(g, m);
    k.position.set(x || 0, y || 0, z || 0);
    p.add(k);
    return k;
  }

  function joint(p, x, y) {
    var g = new T.Group();
    g.position.set(x, y, 0);
    p.add(g);
    return g;
  }

  // Exact Male / Female player turnaround presets from reference images
  var PLAYER_PRESETS = {
    male:   { gender: 'male',   skin: '#dfb695', top: '#1d2b44', bottom: '#27466e', hair: '#3b291d', shoe: '#f2f3f5', fullSleeve: false, scale: 1.00 },
    female: { gender: 'female', skin: '#e6bfa0', top: '#1d2b44', bottom: '#27466e', hair: '#3f2a1d', shoe: '#f2f3f5', fullSleeve: false, scale: 0.945 }
  };

  // 4 Distinct Realistic Male NPC Body Archetypes (inspired by user body-build references; original Pune clothing, zero copyrighted logos/costumes)
  var BODY_ARCHETYPES = {
    athletic_jacket: {
      id: 'athletic_jacket',
      label: 'Athletic Casual',
      scale: 1.015,
      shoulderX: 0.188,
      hipX: 0.084,
      torsoBaseX: 1.03,
      torsoBaseZ: 0.68,
      torsoPts: [[0,0],[0.140,0],[0.138,0.16],[0.172,0.38],[0.186,0.49],[0.138,0.555],[0.058,0.59],[0,0.60]],
      thighScale: 1.08,
      shinScale: 1.05,
      armScale: 1.12,
      foreScale: 1.10,
      fullSleeve: true,
      hairStyle: 'swept_quiff',
      jacketPalette: [['#6d1f2a','#a8afb5','#212a3a'], ['#28413a','#cbd2d6','#20252d'], ['#31394d','#c2c6ca','#1f2430'], ['#5c3224','#b9bfc4','#222833']],
      shoeColor: '#24272e'
    },
    muscular_v_taper: {
      id: 'muscular_v_taper',
      label: 'Muscular V-Taper',
      scale: 1.045,
      shoulderX: 0.212,
      hipX: 0.086,
      torsoBaseX: 1.06,
      torsoBaseZ: 0.72,
      torsoPts: [[0,0],[0.130,0],[0.128,0.14],[0.184,0.37],[0.208,0.485],[0.156,0.558],[0.068,0.60],[0,0.61]],
      thighScale: 1.24,
      shinScale: 1.18,
      armScale: 1.32,
      foreScale: 1.22,
      fullSleeve: false,
      hairStyle: 'athletic_fade',
      athPalette: [['#19202e','#d95f2e','#161a24'], ['#1e262e','#2f80ed','#1b1f26'], ['#281d22','#e05252','#1a1c22'], ['#1f2a24','#4aa96c','#181d1c']],
      shoeColor: '#1f2430'
    },
    slim_commuter: {
      id: 'slim_commuter',
      label: 'Tall Slim Commuter',
      scale: 1.03,
      shoulderX: 0.172,
      hipX: 0.078,
      torsoBaseX: 0.96,
      torsoBaseZ: 0.61,
      torsoPts: [[0,0],[0.132,0],[0.126,0.16],[0.150,0.38],[0.164,0.49],[0.120,0.555],[0.052,0.59],[0,0.60]],
      thighScale: 0.94,
      shinScale: 0.92,
      armScale: 0.92,
      foreScale: 0.92,
      fullSleeve: true,
      hairStyle: 'side_part',
      commuterPalette: [['#efeae0','#242e3d','#968670'], ['#dce6f2','#1e2633','#5a5f66'], ['#eceef0','#2b3038','#8c7b66']],
      shoeColor: '#1c1e22'
    },
    lean_youth: {
      id: 'lean_youth',
      label: 'Lean Youth Casual',
      scale: 0.955,
      shoulderX: 0.160,
      hipX: 0.074,
      torsoBaseX: 0.93,
      torsoBaseZ: 0.59,
      torsoPts: [[0,0],[0.124,0],[0.118,0.16],[0.138,0.38],[0.152,0.49],[0.112,0.555],[0.049,0.59],[0,0.60]],
      thighScale: 0.88,
      shinScale: 0.86,
      armScale: 0.86,
      foreScale: 0.86,
      fullSleeve: false,
      hairStyle: 'tousled',
      youthPalette: [['#9c292b','#294b7a','#c99c38'], ['#2b5c54','#38485c','#c49a5c'], ['#b44a2a','#2c3f58','#b5a684'], ['#344e75','#424b59','#c89b3b']],
      shoeColor: '#5c3c24'
    }
  };
  var ARCH_KEYS = ['athletic_jacket', 'muscular_v_taper', 'slim_commuter', 'lean_youth'];

  function pickMaleArch(n, tp) {
    if (tp === D.NPC_TYPES.student) return (n % 2 === 0) ? BODY_ARCHETYPES.lean_youth : BODY_ARCHETYPES.athletic_jacket;
    if (tp === D.NPC_TYPES.office) return (n % 3 === 0) ? BODY_ARCHETYPES.muscular_v_taper : (n % 3 === 1 ? BODY_ARCHETYPES.slim_commuter : BODY_ARCHETYPES.athletic_jacket);
    return BODY_ARCHETYPES[ARCH_KEYS[Math.abs(n) % ARCH_KEYS.length]];
  }

  function makeHandGeo() {
    return geo('hand_anat_v4', function() {
      var g = new T.SphereGeometry(0.036, 10, 8);
      g.scale(0.54, 1.48, 0.92);
      var a = g.attributes.position;
      for (var i = 0; i < a.count; i++) {
        var x = a.getX(i), y = a.getY(i), z = a.getZ(i);
        // Taper fingers slightly toward tip, broaden palm slightly toward knuckle base
        var f = y < -0.01 ? 0.88 + (y + 0.05) * 1.6 : 1.0;
        a.setXYZ(i, x * (y < -0.025 ? 0.85 : 1.0), y, z * Math.max(0.68, f));
      }
      g.computeVertexNormals();
      return g;
    });
  }

  function makeShoeGeo() {
    return geo('shoe_anat_v4', function() {
      var g = new T.SphereGeometry(0.054, 12, 8);
      g.scale(0.92, 0.68, 2.28);
      var a = g.attributes.position;
      for (var i = 0; i < a.count; i++) {
        var x = a.getX(i), y = a.getY(i), z = a.getZ(i);
        if (y < -0.018) y = -0.032; // flat outsole gripping ground
        if (z < -0.03 && y > 0) y *= 0.82; // heel counter slope
        if (z > 0.05) { x *= 0.92; y = Math.min(y, 0.012); } // sleek rounded toe box
        a.setXYZ(i, x, y, z);
      }
      g.computeVertexNormals();
      return g;
    });
  }

  var HAIR_COLORS = ['#1d1612', '#38261a', '#4e3524', '#271e18'];

  function person(p, x, y, z, n, type, playerPreset, isSeated, forcedArch) {
    var s = D.PASSENGER_STYLES[n % D.PASSENGER_STYLES.length];
    var tp = type || null;
    var pal = tp ? tp.pal[Math.floor(D.hashSeed(n * 4.7) * tp.pal.length) % tp.pal.length] : null;
    var isElderly = !playerPreset && tp === D.NPC_TYPES.elderly;

    var woman = playerPreset
      ? (playerPreset.gender === 'female')
      : (tp && tp.gender ? (tp.gender === 'female') : (forcedArch ? false : (tp ? (tp === D.NPC_TYPES.shopper || tp === D.NPC_TYPES.elderly ? D.hashSeed(n * 2.71) > 0.42 : D.hashSeed(n * 1.93) > 0.56) : !!s.w)));

    var arch = null;
    if (!playerPreset && !woman && !isElderly) {
      arch = (forcedArch && BODY_ARCHETYPES[forcedArch]) ? BODY_ARCHETYPES[forcedArch] : pickMaleArch(n, tp);
    }

    var topCol = playerPreset ? playerPreset.top : (pal ? pal[0] : s.top);
    var lowCol = playerPreset ? playerPreset.bottom : (pal ? pal[1] : s.bottom);
    var accentCol = '#c8ccd0';
    var drapeCol = '#968670';
    if (arch) {
      var pIdx = Math.abs(n) % (arch.jacketPalette ? arch.jacketPalette.length : arch.athPalette ? arch.athPalette.length : arch.commuterPalette ? arch.commuterPalette.length : arch.youthPalette.length);
      if (arch.id === 'athletic_jacket') {
        var jp = arch.jacketPalette[pIdx];
        topCol = jp[0]; accentCol = jp[1]; lowCol = jp[2];
      } else if (arch.id === 'muscular_v_taper') {
        var ap = arch.athPalette[pIdx];
        topCol = ap[0]; accentCol = ap[1]; lowCol = ap[2];
      } else if (arch.id === 'slim_commuter') {
        var cp = arch.commuterPalette[pIdx];
        topCol = cp[0]; lowCol = cp[1]; drapeCol = cp[2];
      } else if (arch.id === 'lean_youth') {
        var yp = arch.youthPalette[pIdx];
        topCol = yp[0]; lowCol = yp[1]; accentCol = yp[2];
      }
    }

    // Melanin variation seeded naturally across every NPC (and customizable for player!)
    var tone = playerPreset ? findTone(playerPreset.skin) : MELANIN_TONES[Math.floor(D.hashSeed(n * 6.31 + 1.4) * MELANIN_TONES.length) % MELANIN_TONES.length];
    var shoeCol = playerPreset ? playerPreset.shoe : (arch ? arch.shoeColor : (s.shoe || '#26282e'));
    var top = clothMat(topCol);
    var low = denimMat(lowCol);
    var sk = skinMat(tone);
    var hairCol = playerPreset ? playerPreset.hair : (isElderly || (n % 9 === 0 && !arch) ? '#6e6a64' : HAIR_COLORS[n % HAIR_COLORS.length]);
    var hair = E.M(hairCol, { pbr: true, metal: 0.04, rough: 0.86, env: 0.16 });
    var darkLeather = E.M('#1b1d22', { pbr: true, metal: 0.12, rough: 0.42 });
    var brassMat = E.M('#c9a24b', { pbr: true, metal: 0.82, rough: 0.28 });
    var silverMat = E.M('#b8c0c8', { pbr: true, metal: 0.85, rough: 0.24 });

    var fullSleeve = playerPreset ? !!playerPreset.fullSleeve : (arch ? !!arch.fullSleeve : (D.hashSeed(n * 3.17) > 0.42));

    var lod = new T.LOD();
    var g = new T.Group();
    var far = new T.Group();
    var J = { leg: [], knee: [], ankle: [], arm: [], elbow: [], wrist: [] };
    var pelvis = joint(g, 0, 0.900);
    var spine = joint(pelvis, 0, 0);

    // Sculpted Anatomical Torso (distinct silhouette per archetype!)
    var torsoKey = arch ? ('torso_' + arch.id + '_v4') : (woman ? 'torso_f_v3' : 'torso_m_v3');
    var torsoPts = arch ? arch.torsoPts : (woman
      ? [[0,0],[0.132,0],[0.122,0.13],[0.115,0.25],[0.148,0.40],[0.155,0.49],[0.115,0.55],[0.052,0.58],[0,0.59]]
      : [[0,0],[0.142,0],[0.138,0.16],[0.160,0.38],[0.172,0.49],[0.128,0.555],[0.056,0.59],[0,0.60]]);
    var torsoBaseX = arch ? arch.torsoBaseX : 1.0;
    var torsoBaseZ = arch ? arch.torsoBaseZ : (woman ? 0.61 : 0.65);
    var torso = msh(spine, lathe(torsoKey, torsoPts, 16), top, 0, -0.01, 0);
    torso.scale.set(torsoBaseX, 1.0, torsoBaseZ);

    // Archetype Layered Clothing Details on Torso (zero copyrighted logos!)
    if (arch && arch.id === 'athletic_jacket') {
      // Inner grey crew tee peeking cleanly down center open zipper (tilted to follow chest curve!)
      var teeMat = clothMat(accentCol);
      var innerTee = msh(spine, geo('arch_jk_tee', function() { return new T.BoxGeometry(0.112, 0.49, 0.036); }), teeMat, 0, 0.26, 0.106);
      innerTee.rotation.x = -0.075;
      // Folded bomber collar & front open lapels + silver zipper tracks
      [-1, 1].forEach(function(side) {
        var lapel = msh(spine, geo('arch_jk_lapel', function() { return new T.BoxGeometry(0.036, 0.48, 0.026); }), top, side * 0.068, 0.265, 0.116);
        lapel.rotation.set(-0.075, 0, side * -0.04);
        var zip = msh(spine, geo('arch_jk_zip', function() { return new T.BoxGeometry(0.009, 0.46, 0.012); }), silverMat, side * 0.052, 0.26, 0.126);
        zip.rotation.x = -0.075;
        var colFlap = msh(spine, geo('arch_jk_col', function() { return new T.BoxGeometry(0.074, 0.048, 0.026); }), top, side * 0.058, 0.535, 0.078);
        colFlap.rotation.set(0.28, side * 0.35, side * -0.25);
      });
      // Ribbed bottom hem band + black belt with warm brass buckle
      var ribMat = E.M('#1f1216', { pbr: true, rough: 0.9 });
      msh(spine, geo('arch_jk_hem', function() { return new T.CylinderGeometry(0.146, 0.144, 0.042, 14); }), ribMat, 0, 0.012, 0).scale.set(torsoBaseX * 0.99, 1, torsoBaseZ * 1.01);
      msh(pelvis, geo('arch_belt', function() { return new T.CylinderGeometry(0.143, 0.143, 0.034, 14); }), darkLeather, 0, 0.002, 0).scale.set(1.01, 1, 0.69);
      msh(pelvis, geo('arch_buckle', function() { return new T.BoxGeometry(0.044, 0.032, 0.014); }), brassMat, 0, 0.002, 0.099);
    } else if (arch && arch.id === 'muscular_v_taper') {
      // Sculpted athletic pectoral plates + shoulder/chest performance seam piping (neutral sports apparel!)
      var trimMat = E.M(accentCol, { pbr: true, metal: 0.15, rough: 0.45 });
      [-1, 1].forEach(function(side) {
        var pec = msh(spine, geo('arch_pec', function() { return new T.SphereGeometry(0.092, 12, 8); }), top, side * 0.082, 0.405, 0.094);
        pec.scale.set(1.06, 0.68, 0.72);
        // Diagonal subtle sports compression piping on chest/shoulder
        var pipe = msh(spine, geo('arch_pipe', function() { return new T.BoxGeometry(0.142, 0.018, 0.022); }), trimMat, side * 0.104, 0.468, 0.114);
        pipe.rotation.z = side * -0.32;
        pipe.rotation.y = side * -0.35;
      });
      // Center athletic chevron / tapered waist seam + joggers waistband
      msh(spine, geo('arch_belt_ath', function() { return new T.CylinderGeometry(0.134, 0.134, 0.030, 14); }), trimMat, 0, 0.010, 0).scale.set(1.03, 1, 0.71);
    } else if (arch && arch.id === 'slim_commuter') {
      // Crisp button-down dress shirt spread collar + placket + tiny pocket pen + leather belt
      [-1, 1].forEach(function(side) {
        var scFlap = msh(spine, geo('arch_scol', function() { return new T.BoxGeometry(0.064, 0.044, 0.022); }), top, side * 0.048, 0.545, 0.072);
        scFlap.rotation.set(0.32, side * 0.28, side * -0.26);
      });
      var plk = msh(spine, geo('arch_placket', function() { return new T.BoxGeometry(0.024, 0.49, 0.016); }), clothMat('#e2ddd2'), 0, 0.275, 0.093);
      plk.rotation.x = -0.055;
      for (var bt = 0; bt < 4; bt++) {
        msh(spine, geo('arch_btn', function() { return new T.SphereGeometry(0.0055, 6, 5); }), silverMat, 0, 0.14 + bt * 0.105, 0.095 + bt * 0.004);
      }
      // Tailored trouser belt + matte silver buckle + pocket pen
      msh(pelvis, geo('arch_belt_cm', function() { return new T.CylinderGeometry(0.135, 0.135, 0.032, 14); }), darkLeather, 0, 0.004, 0).scale.set(0.97, 1, 0.62);
      msh(pelvis, geo('arch_buckle_cm', function() { return new T.BoxGeometry(0.038, 0.028, 0.012); }), silverMat, 0, 0.004, 0.088);
      msh(spine, geo('arch_pen', function() { return new T.CylinderGeometry(0.004, 0.004, 0.048, 6); }), brassMat, 0.068, 0.39, 0.100);
    } else if (arch && arch.id === 'lean_youth') {
      // Open casual short-sleeve camp shirt revealing warm chest V + ochre cloth waist sash
      var vChest = msh(spine, geo('arch_open_v', function() { return new T.BoxGeometry(0.072, 0.42, 0.036); }), sk, 0, 0.295, 0.076);
      vChest.rotation.x = -0.055;
      [-1, 1].forEach(function(side) {
        var shirtLap = msh(spine, geo('arch_ylap', function() { return new T.BoxGeometry(0.032, 0.46, 0.022); }), top, side * 0.050, 0.255, 0.088);
        shirtLap.rotation.set(-0.055, 0, side * -0.05);
        msh(spine, geo('arch_ybtn', function() { return new T.SphereGeometry(0.0055, 6, 5); }), brassMat, side * 0.042, 0.18, 0.098);
      });
      var sashMat = clothMat(accentCol);
      msh(pelvis, geo('arch_sash', function() { return new T.CylinderGeometry(0.132, 0.132, 0.048, 12); }), sashMat, 0, 0.008, 0).scale.set(0.96, 1, 0.62);
      msh(pelvis, geo('arch_sash_knot', function() { return new T.BoxGeometry(0.028, 0.11, 0.022); }), sashMat, -0.052, -0.045, 0.082).rotation.z = 0.22;
    }

    // Neck (thicker muscular traps on athletic/muscular builds!)
    var neckTop = arch && arch.id === 'muscular_v_taper' ? 0.058 : 0.042;
    var neckBot = arch && arch.id === 'muscular_v_taper' ? 0.068 : 0.046;
    msh(spine, lathe(arch && arch.id === 'muscular_v_taper' ? 'neck_musc_v4' : 'neck_v3', [[neckBot,0],[neckTop,0.118]]), sk, 0, 0.562, 0);
    var hM = msh(spine, headGeo(), faceMat(tone, hairCol, woman, n), 0, 0.735, 0);

    // Subtle 3D glossy corneal reflection domes right over crisp painted eyes
    var eyeGeo = geo('cornea_cap_v2', function() { return new T.SphereGeometry(0.0118, 12, 10); });
    var lidGeo = geo('eyelid_v1', function() { return new T.SphereGeometry(0.0124, 10, 8); });
    var corneaMat = mats.cornea_v2 || (mats.cornea_v2 = new T.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.02, metalness: 0.08, transparent: true, opacity: 0.14,
      depthWrite: false, envMap: E.getEnvMap(), envMapIntensity: 2.2
    }));
    var asymY = (D.hashSeed(n * 4.3) - 0.5) * 0.0014;
    var eyes = [];
    var lids = [];
    [-1, 1].forEach(function(side) {
      var eyY = 0.017 + side * asymY;
      var eyMesh = msh(hM, eyeGeo, corneaMat, side * 0.0285, eyY, 0.100);
      eyMesh.scale.set(1.12, 0.62, 0.45);
      eyes.push(eyMesh);

      var lid = msh(hM, lidGeo, sk, side * 0.0285, eyY, 0.1002);
      lid.scale.set(1.16, 0.01, 0.50);
      lid.visible = false;
      lid.userData._baseY = eyY;
      lids.push(lid);
    });

    // Natural Ears with subtle organic asymmetry
    var earGeo = geo('ear_v3', function() { return new T.SphereGeometry(0.022, 8, 6); });
    [-1, 1].forEach(function(ek) {
      var ear = msh(hM, earGeo, sk, ek * 0.102, -0.004 + ek * asymY, -0.01);
      ear.scale.set(0.45, 0.95, 0.65);
    });

    // Subtle 3D animated inner-mouth cavity for speech syllable lip-sync (hidden at rest!)
    var hasMask = arch && arch.id === 'slim_commuter' && (n % 2 === 1);
    var mouthMesh = null;
    if (!hasMask) {
      var mMat = mats.mouth_cav || (mats.mouth_cav = new T.MeshBasicMaterial({ color: 0x3b1818 }));
      mouthMesh = msh(hM, geo('mouth_cav_v1', function() { return new T.SphereGeometry(0.016, 10, 8); }), mMat, 0, -0.036, 0.106);
      mouthMesh.scale.set(1.05, 0.08, 0.25);
      mouthMesh.visible = false;
    }

    // Protective Cloth Face Mask for Slim Commuters (authentic Pune urban commuter look!)
    if (hasMask) {
      var maskMat = E.M('#1e2228', { pbr: true, rough: 0.88 });
      var mk = msh(hM, geo('face_mask_v4', function() { return new T.CylinderGeometry(0.094, 0.072, 0.078, 12, 1, false, -0.95, 1.9); }), maskMat, 0, -0.036, 0.026);
      mk.scale.set(0.95, 1.0, 1.12);
      [-1, 1].forEach(function(ek) {
        var strap = msh(hM, geo('mask_strap', function() { return new T.BoxGeometry(0.006, 0.008, 0.095); }), maskMat, ek * 0.092, -0.018, 0.034);
        strap.rotation.y = ek * 0.25;
      });
    }

    // Sculpted Natural Hair hugging skull tightly per archetype!
    var hairCrown = msh(hM, geo('hcrown_v4', function() {
      return new T.SphereGeometry(0.118, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.46);
    }), hair, 0, -0.003, -0.010);
    hairCrown.scale.set(0.95, 1.11, 1.04);
    hairCrown.rotation.x = -0.36;

    if (woman) {
      msh(hM, lathe('ponytail_v3', [[0,0],[0.016,0.02],[0.028,0.12],[0.032,0.22],[0.018,0.29],[0,0.31]]), hair, 0, -0.315, -0.105).rotation.x = -0.16;
    } else if (arch && arch.hairStyle === 'swept_quiff') {
      var qMain = msh(hM, geo('h_quiff_m', function() { return new T.SphereGeometry(0.092, 12, 8); }), hair, 0.008, 0.092, 0.022);
      qMain.scale.set(0.96, 0.48, 1.18); qMain.rotation.set(-0.22, 0.14, -0.12);
      var qSide = msh(hM, geo('h_quiff_s', function() { return new T.SphereGeometry(0.068, 10, 7); }), hair, -0.032, 0.078, 0.044);
      qSide.scale.set(0.75, 0.36, 0.92); qSide.rotation.set(0.12, -0.25, 0.28);
    } else if (arch && arch.hairStyle === 'athletic_fade') {
      var crop = msh(hM, geo('h_fade_top', function() { return new T.SphereGeometry(0.088, 12, 8); }), hair, 0, 0.080, 0.004);
      crop.scale.set(0.88, 0.34, 1.02);
    } else if (arch && arch.hairStyle === 'side_part') {
      [-1, 1].forEach(function(side) {
        var lock = msh(hM, geo('h_part_l', function() { return new T.SphereGeometry(0.072, 10, 7); }), hair, side * 0.042, 0.074, 0.036);
        lock.scale.set(0.78, 0.40, 0.96); lock.rotation.set(0.18, side * 0.22, side * -0.26);
      });
    } else if (arch && arch.hairStyle === 'tousled') {
      var tuftG = geo('h_tuft', function() { return new T.ConeGeometry(0.032, 0.088, 6); });
      [[0,0.115,0.03,-0.5,0,0], [-0.048,0.095,0.035,-0.3,0.4,0.6], [0.052,0.092,0.03,-0.3,-0.4,-0.6],
       [0,0.092,-0.075,1.0,0,0], [-0.058,0.068,-0.055,0.6,0.5,0.85], [0.058,0.068,-0.055,0.6,-0.5,-0.85]].forEach(function(tp2) {
        var tf = msh(hM, tuftG, hair, tp2[0], tp2[1], tp2[2]);
        tf.rotation.set(tp2[3], tp2[4], tp2[5]);
      });
    } else {
      var topWave = msh(hM, geo('mwave_v4', function() { return new T.SphereGeometry(0.090, 12, 8); }), hair, 0, 0.079, 0.006);
      topWave.scale.set(0.92, 0.42, 1.08);
    }

    // Seamless Tucked Joints, Rounded Deltoid Caps & Anatomically Tapered Limbs
    var shoulderX = arch ? arch.shoulderX : (woman ? 0.156 : 0.175);
    var hipX = arch ? arch.hipX : (woman ? 0.078 : 0.082);
    var tSc = arch ? arch.thighScale : 1.0;
    var sSc = arch ? arch.shinScale : 1.0;
    var aSc = arch ? arch.armScale : 1.0;
    var fSc = arch ? arch.foreScale : 1.0;
    var isShorts = arch && arch.id === 'lean_youth';
    var sleeveKey = fullSleeve ? 'up_long_v3' : 'up_short_v3';
    var sleevePts = fullSleeve
      ? [[0,-0.275],[0.036,-0.27],[0.045,-0.02],[0.038,0.035],[0,0.045]]
      : [[0,-0.155],[0.046,-0.15],[0.050,-0.02],[0.039,0.035],[0,0.045]];
    var handGeo = makeHandGeo();
    var shoeGeo = makeShoeGeo();
    var elbCapGeo = geo('ecap_v3', function() { return new T.SphereGeometry(0.036, 8, 6); });
    var deltCapGeo = geo('delt_v4', function() { return new T.SphereGeometry(0.052, 10, 8); });
    var hipCol = clothMat(topCol);
    var shMat = isShorts ? E.M('#5e3d24', { pbr: true, rough: 0.72 }) : shoeMat(shoeCol);
    var cuffMat = clothMat('#c9d2dc');

    [-1, 1].forEach(function(k) {
      var hip = joint(pelvis, k * hipX, 0);
      var knee = joint(hip, 0, -0.440);
      var ankle = joint(knee, 0, -0.426);

      if (isShorts) {
        // Rolled denim shorts upper thigh + bare lower thigh/calf + leather strap sandal!
        msh(hip, lathe('thigh_short_v4', [[0,-0.25],[0.068,-0.25],[0.076,-0.07],[0.066,0.02],[0,0.035]]), low).scale.set(tSc, 1, tSc * 1.02);
        msh(hip, geo('short_cuff', function() { return new T.CylinderGeometry(0.071 * tSc, 0.071 * tSc, 0.038, 12); }), cuffMat, 0, -0.255, 0);
        msh(hip, lathe('thigh_bare_v4', [[0,-0.44],[0.052,-0.435],[0.063,-0.25],[0,-0.24]]), sk).scale.set(tSc, 1, tSc);
        msh(knee, elbCapGeo, sk, 0, 0, 0).scale.setScalar(sSc * 1.15);
        msh(knee, lathe('shin_anat_v4', [[0,-0.435],[0.038,-0.43],[0.044,-0.32],[0.059,-0.15],[0.053,0],[0,0.02]]), sk).scale.set(sSc, 1, sSc * 1.04);
        // Bare foot + leather flip-flop sandal sole & straps
        msh(ankle, shoeGeo, sk, 0, 0.008, 0.044).scale.set(0.92, 0.72, 0.96);
        msh(ankle, geo('sandal_sole', function() { return new T.BoxGeometry(0.098, 0.020, 0.242); }), shMat, 0, -0.024, 0.042);
        msh(ankle, geo('sandal_strap', function() { return new T.TorusGeometry(0.042, 0.007, 6, 12, Math.PI); }), shMat, 0, 0.004, 0.058).rotation.x = 0.35;
      } else {
        msh(hip, lathe('thigh_anat_v4', [[0,-0.45],[0.056,-0.44],[0.070,-0.26],[0.080,-0.11],[0.068,0.02],[0,0.035]]), low).scale.set(tSc, 1, tSc * 1.03);
        msh(knee, elbCapGeo, low, 0, 0, 0).scale.setScalar(sSc * 1.25);
        msh(knee, lathe('shin_anat_v4', [[0,-0.435],[0.038,-0.43],[0.044,-0.32],[0.059,-0.15],[0.053,0],[0,0.02]]), low).scale.set(sSc, 1, sSc * 1.04);
        msh(ankle, shoeGeo, shMat, 0, 0.004, 0.044);
        if (arch && arch.id === 'muscular_v_taper') {
          // Subtle athletic side stripe along jogger thigh
          msh(hip, geo('jog_stripe', function() { return new T.BoxGeometry(0.012, 0.38, 0.018); }), E.M(accentCol, { pbr: true, rough: 0.5 }), k * (0.076 * tSc), -0.22, 0.0);
        }
      }

      var sh = joint(spine, k * shoulderX, 0.485);
      var el = joint(sh, 0, -0.265);
      var wrist = joint(el, 0, -0.250);
      sh.rotation.z = k * (arch && arch.id === 'muscular_v_taper' ? 0.082 : 0.045);

      // Rounded deltoid shoulder cap merges arm cleanly into torso during swings
      var delt = msh(sh, deltCapGeo, hipCol, 0, 0.002, 0);
      delt.scale.set(aSc * (arch && arch.id === 'muscular_v_taper' ? 1.18 : 0.96), 1.04, aSc * 0.98);

      msh(sh, lathe(sleeveKey, sleevePts), hipCol).scale.set(aSc, 1, aSc);
      if (!fullSleeve) {
        msh(sh, lathe('up_bicep_v4', [[0,-0.27],[0.034,-0.265],[0.046,-0.19],[0.044,-0.14],[0,-0.14]]), sk).scale.set(aSc, 1, aSc * 1.04);
      }
      var foreMat = fullSleeve ? top : sk;
      msh(el, elbCapGeo, foreMat, 0, 0, 0).scale.setScalar(fSc * 0.98);
      msh(el, lathe('fore_anat_v4', [[0,-0.255],[0.025,-0.25],[0.035,-0.12],[0.040,-0.04],[0.035,0],[0,0.02]]), foreMat).scale.set(fSc, 1, fSc * 1.03);
      // Wrist cuff or athletic smartwatch
      if (arch && arch.id === 'athletic_jacket') {
        msh(wrist, geo('jk_cuff', function() { return new T.CylinderGeometry(0.033 * fSc, 0.031 * fSc, 0.032, 10); }), E.M('#1f1216'), 0, 0.012, 0);
      } else if (arch && arch.id === 'muscular_v_taper' && k === 1) {
        msh(wrist, geo('fit_watch', function() { return new T.TorusGeometry(0.030 * fSc, 0.008, 6, 12); }), darkLeather, 0, 0.018, 0).rotation.x = Math.PI / 2;
      }
      msh(wrist, handGeo, sk, 0, -0.042, 0.005);

      J.leg.push(hip); J.knee.push(knee); J.ankle.push(ankle);
      J.arm.push(sh); J.elbow.push(el); J.wrist.push(wrist);
    });

    var rA = D.hashSeed(n * 3.71 + 2.3), rB = D.hashSeed(n * 5.13 + 4.7), rC = D.hashSeed(n * 7.77 + 6.1), rD = D.hashSeed(n * 9.31 + 8.9);
    function bpAdd() {
      msh(spine, geo('bp', function() { return new T.BoxGeometry(0.26, 0.36, 0.13); }), E.M(['#2e3a4d','#6e2a2a','#4a5230','#23262b'][Math.floor(rA * 13) % 4]), 0, 0.28, -0.17);
    }
    function sbAdd() {
      msh(spine, geo('sb', function() { return new T.BoxGeometry(0.17, 0.15, 0.08); }), E.M(['#8a4fae','#b5651d','#26635a','#c05555'][Math.floor(rA * 29) % 4]), rB < 0.5 ? 0.23 : -0.23, 0.06, 0.02);
    }
    function shbAdd(side) {
      msh(J.elbow[side], geo('shb', function() { return new T.BoxGeometry(0.15, 0.21, 0.07); }), E.M(['#d24b3e','#3f8f7a','#d9ab2e','#e6308a'][Math.floor(rB * 17) % 4]), 0, -0.39, 0.02);
    }
    function phAdd() {
      msh(J.elbow[1], geo('ph', function() { return new T.BoxGeometry(0.065, 0.125, 0.012); }), E.M('#101218', { basic: true }), 0, -0.39, 0.04).rotation.x = -0.9;
      if (J.arm[1].rotation.x > -0.45) { J.arm[1].rotation.x = -0.45; J.elbow[1].rotation.x = -1.45; }
    }
    function hpAdd() {
      msh(hM, geo('hband', function() { return new T.TorusGeometry(0.118, 0.014, 6, 12); }), E.M('#15161a'), 0, 0.045, 0);
      [-1, 1].forEach(function(k) { msh(hM, geo('hcup', function() { return new T.BoxGeometry(0.030, 0.052, 0.046); }), E.M('#15161a'), k * 0.118, -0.015, 0); });
    }

    // Archetype signature carried props (draped beige blazer + smartphone on slim commuter!)
    if (arch && arch.id === 'slim_commuter') {
      var drMat = clothMat(drapeCol);
      var dr = msh(J.elbow[0], geo('draped_coat_v4', function() { return new T.BoxGeometry(0.16, 0.34, 0.14); }), drMat, -0.03, -0.17, 0.05);
      dr.rotation.z = 0.08;
      var drFold = msh(J.elbow[0], geo('draped_fold_v4', function() { return new T.CylinderGeometry(0.052, 0.062, 0.16, 10); }), drMat, -0.03, -0.02, 0.045);
      drFold.rotation.z = Math.PI / 2;
      phAdd();
    }

    if (!playerPreset && tp && !arch) {
      var a1 = tp.acc;
      if (a1 === 'briefcase' && rA < 0.55) {
        msh(J.elbow[0], geo('brf', function() { return new T.BoxGeometry(0.26, 0.19, 0.065); }), E.M(['#2a221c','#1e2228','#4e3422'][Math.floor(rA * 19) % 3]), 0, -0.37, 0.04);
        if (rC < 0.45) {
          msh(J.elbow[1], geo('cup', function() { return new T.CylinderGeometry(0.030, 0.024, 0.13, 8); }), E.M('#c8c2b6'), 0, -0.31, 0.055);
          msh(J.elbow[1], geo('cuplid', function() { return new T.CylinderGeometry(0.032, 0.032, 0.02, 8); }), E.M('#1f2228'), 0, -0.24, 0.055);
        } else if (rD < 0.4) phAdd();
      } else if (a1 === 'briefcase') {
        msh(spine, geo('msg', function() { return new T.BoxGeometry(0.24, 0.19, 0.075); }), E.M('#24272e'), rB < 0.5 ? 0.22 : -0.22, 0.04, 0.03);
        msh(spine, geo('strap_d', function() { return new T.BoxGeometry(0.025, 0.54, 0.02); }), E.M('#1c1d22'), rB < 0.5 ? 0.06 : -0.06, 0.34, 0.105).rotation.z = rB < 0.5 ? -0.58 : 0.58;
      }

      if (a1 === 'backpack') {
        if (!isSeated && rA < 0.55) {
          bpAdd();
          if (rB > 0.45) {
            msh(spine, geo('bttl', function() { return new T.CylinderGeometry(0.026, 0.026, 0.18, 7); }), E.M('#9aa6b2', { pbr: true, metal: 0.75, rough: 0.25 }), 0.15, 0.23, -0.17);
          } else {
            msh(spine, geo('umb_p', function() { return new T.CylinderGeometry(0.018, 0.022, 0.28, 7); }), E.M('#1e2a42'), -0.15, 0.28, -0.17);
          }
        } else if (!isSeated && rA < 0.78) {
          msh(spine, geo('guitar', function() { return new T.BoxGeometry(0.28, 0.74, 0.10); }), E.M('#1e2026'), 0, 0.32, -0.18).rotation.z = 0.12;
          msh(spine, geo('gneck', function() { return new T.BoxGeometry(0.07, 0.28, 0.06); }), E.M('#1e2026'), -0.07, 0.76, -0.18).rotation.z = 0.12;
        } else {
          msh(hM, geo('cap_d', function() { return new T.SphereGeometry(0.124, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45); }), E.M(['#1d2d44','#3d4a3d','#25272d'][n % 3]), 0, 0.040, 0);
          msh(hM, geo('cap_b', function() { return new T.BoxGeometry(0.14, 0.014, 0.09); }), E.M(['#1d2d44','#3d4a3d','#25272d'][n % 3]), 0, 0.053, 0.125).rotation.x = 0.12;
        }
      }

      if (a1 === 'camera') {
        msh(spine, geo('cam', function() { return new T.BoxGeometry(0.085, 0.065, 0.05); }), E.M('#17181c'), 0, 0.4, 0.13);
        if (!isSeated && rA < 0.65) {
          msh(g, geo('suitc', function() { return new T.BoxGeometry(0.32, 0.48, 0.20); }), E.M(['#262d38','#485260','#3b2a2a'][n % 3]), 0.36, 0.28, 0.02);
          msh(g, geo('suith', function() { return new T.BoxGeometry(0.14, 0.34, 0.02); }), E.M('#9098a4'), 0.36, 0.66, 0.02);
          [-0.12, 0.12].forEach(function(wx) {
            msh(g, geo('suitw', function() { return new T.SphereGeometry(0.032, 6, 5); }), E.M('#151618'), 0.36 + wx, 0.032, -0.06);
            msh(g, geo('suitw', function() { return new T.SphereGeometry(0.032, 6, 5); }), E.M('#151618'), 0.36 + wx, 0.032, 0.08);
          });
        }
      }

      if (a1 === 'cane') {
        msh(J.elbow[1], geo('cane', function() { return new T.CylinderGeometry(0.012, 0.018, 0.62, 6); }), E.M('#6e4a28'), 0, -0.34, 0.03).rotation.x = -0.04;
        if (rB > 0.5) {
          msh(J.elbow[0], geo('news', function() { return new T.BoxGeometry(0.18, 0.24, 0.024); }), E.M('#dad6cc'), 0, -0.34, 0.05).rotation.x = -0.45;
        }
      }

      if (a1 === 'bags') {
        if (rA < 0.52) {
          msh(J.elbow[0], geo('tote', function() { return new T.BoxGeometry(0.24, 0.28, 0.08); }), E.M(rB > 0.5 ? '#ded8c8' : '#588c52'), 0, -0.38, 0.02);
          if (rC > 0.4) shbAdd(1);
        } else if (!isSeated && rA < 0.85) {
          msh(g, geo('trol', function() { return new T.BoxGeometry(0.26, 0.46, 0.20); }), E.M('#30435c'), -0.34, 0.28, 0.02);
          msh(g, geo('trolh', function() { return new T.BoxGeometry(0.14, 0.36, 0.025); }), E.M('#1f2228'), -0.34, 0.66, 0.02);
          msh(g, geo('trolw', function() { return new T.CylinderGeometry(0.045, 0.045, 0.03, 7); }), E.M('#1b1c1f'), -0.47, 0.045, -0.04).rotation.z = Math.PI / 2;
          msh(g, geo('trolw', function() { return new T.CylinderGeometry(0.045, 0.045, 0.03, 7); }), E.M('#1b1c1f'), -0.21, 0.045, -0.04).rotation.z = Math.PI / 2;
        } else {
          sbAdd();
        }
        if (rD < 0.35) phAdd();
      }

      if (a1 === 'phones') {
        hpAdd();
        if (rD < 0.65) phAdd();
        else if (rB < 0.5) {
          msh(J.elbow[0], geo('umb_f', function() { return new T.CylinderGeometry(0.016, 0.022, 0.72, 7); }), E.M('#222630'), 0, -0.42, 0.02).rotation.x = 0.08;
        }
      }

      if (a1 !== 'phones' && rC < 0.16) hpAdd();
      else if (a1 !== 'phones' && rC < 0.30) {
        msh(spine, geo('neckb', function() { return new T.TorusGeometry(0.072, 0.008, 6, 12); }), E.M('#1a1c22'), 0, 0.58, 0.01).rotation.x = Math.PI / 2;
      }
      if (rD > 0.72 && woman) {
        msh(spine, geo('scarf', function() { return new T.TorusGeometry(0.078, 0.022, 7, 12); }), E.M(['#8a929c','#9e4c52','#c8b698'][n % 3]), 0, 0.57, 0.005).rotation.x = Math.PI / 2;
      }
      if (rC > 0.80 && a1 !== 'phones' && a1 !== 'cane' && a1 !== 'briefcase' && a1 !== 'bags') {
        msh(J.elbow[0], geo('book', function() { return new T.BoxGeometry(0.13, 0.18, 0.028); }), E.M(['#c8c0a8','#364c6b','#70403a'][n % 3]), 0, -0.32, 0.06).rotation.x = -0.65;
      }
    }

    // Low-poly far LOD
    msh(far, lathe('farb', [[0,0],[0.11,0],[0.18,1.35],[0,1.48]]), top);
    msh(far, geo('farh', function() { return new T.SphereGeometry(0.115, 7, 6); }), sk, 0, 1.635, 0);

    lod.addLevel(g, 0);
    lod.addLevel(far, 38);
    lod.position.set(x, y, z);
    var sc = playerPreset
      ? playerPreset.scale
      : (arch ? arch.scale : ((woman ? 0.92 : 0.96) + D.hashSeed(n + x) * 0.07));
    lod.scale.setScalar(sc);
    lod.userData.sc = sc;
    lod.userData.j = J;
    lod.userData.type = tp;
    lod.userData.head = hM;
    lod.userData.gender = woman ? 'female' : 'male';
    lod.userData.bodyArchetype = arch ? arch.id : (woman ? 'female_standard' : 'male_standard');
    lod.userData.ageGroup = isElderly ? 'elderly' : (tp === D.NPC_TYPES.student ? 'youth' : 'adult');
    lod.userData.voiceId = n;
    lod.userData.melaninId = tone.id;
    lod.userData.rig = {
      root: g,
      pelvis: pelvis,
      spine: spine,
      torso: torso,
      torsoBaseX: torsoBaseX,
      torsoBaseZ: torsoBaseZ,
      head: hM,
      eyes: eyes,
      lids: lids,
      mouth: mouthMesh
    };
    p.add(lod);
    return lod;
  }

  function seatYFor(lod) {
    var sc = (lod && lod.userData && lod.userData.sc) ? lod.userData.sc : 1.0;
    return 1.00 - 0.412 * sc;
  }

  // ---------- Biomechanical Animation Engine (Damped, Organic, Zero-Snap) ----------
  function damp(cur, target, lambda, dt) {
    return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function getNowSec() {
    if (typeof performance !== 'undefined' && performance.now) return performance.now() * 0.001;
    return Date.now() * 0.001;
  }

  function seeded01(seed) {
    if (D && D.hashSeed) return D.hashSeed(seed);
    var v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return v - Math.floor(v);
  }

  function getAnimState(o) {
    var ud = o.userData;
    var st = ud._animState;
    if (st) return st;
    var vid = ud.voiceId || 0;
    var s1 = seeded01(vid * 3.17 + 0.7);
    var s2 = seeded01(vid * 7.41 + 1.9);
    var s3 = seeded01(vid * 11.13 + 3.1);
    var now = getNowSec();
    st = ud._animState = {
      initialized: false,
      lastNow: now,
      lastCallerT: null,
      gaitPhase: s1 * Math.PI * 2,
      gaitFreq: 5.6,
      breathPhase: s2 * Math.PI * 2,
      breathRate: 1.50 + s1 * 0.45, // ~14-19 breaths/min
      swaySeed: s3 * Math.PI * 2,
      weightShift: (s2 - 0.5) * 0.8,
      weightTarget: (s2 - 0.5) * 1.4,
      weightNext: now + 2.5 + s3 * 3.8,
      walkBlend: 0,
      sprintBlend: 0,
      sitBlend: 0,
      phoneBlend: 0,
      mode: 'idle',
      // Smoothed pose state
      pelvisY: 0.900,
      pelvisX: 0,
      pelvisRotX: 0,
      pelvisRotY: 0,
      pelvisRotZ: 0,
      spineRotX: 0,
      spineRotY: 0,
      spineRotZ: 0,
      headRotX: 0,
      headRotY: 0,
      headRotZ: 0,
      legX: [0, 0],
      legZ: [0, 0],
      kneeX: [0, 0],
      ankleX: [0, 0],
      armX: [0, 0],
      armY: [0, 0],
      armZ: [-0.045, 0.045],
      elbowX: [-0.10, -0.10],
      wristX: [0, 0],
      wristZ: [0, 0],
      shY: [0.485, 0.485],
      breathAmp: 0,
      // Natural blink & micro-saccade scheduler
      blinkNext: now + 1.0 + s1 * 4.0,
      blinkT: -1,
      blinkDur: 0.16,
      blinkDouble: false,
      blinkVal: 0,
      saccNext: now + 0.8 + s2 * 2.4,
      saccTargetX: 0,
      saccTargetY: 0,
      saccX: 0,
      saccY: 0
    };
    return st;
  }

  function stepClock(st) {
    var now = getNowSec();
    var rawDt = now - st.lastNow;
    st.lastNow = now;
    if (!(rawDt > 0) || rawDt > 0.35) rawDt = 0.0167;
    else if (rawDt > 0.08) rawDt = 0.08;
    else if (rawDt < 0.001) rawDt = 0.001;
    st.breathPhase += rawDt * st.breathRate;
    return { now: now, dt: rawDt };
  }

  // Natural asymmetric inhale/exhale breathing cycle in ~[-1, 1]
  function breathCycle(st) {
    return (Math.sin(st.breathPhase) - 0.20 * Math.sin(st.breathPhase * 2)) / 1.08;
  }

  // Update randomized spontaneous blinking (with occasional double-blinks) & eye/head micro-saccades
  function updateBlinkAndSaccade(o, st, now, dt, gazeScale, forceClosed) {
    if (forceClosed) {
      st.blinkVal = damp(st.blinkVal, 0.92, 8.0, dt);
      st.blinkT = -1;
    } else {
      if (st.blinkT < 0 && now >= st.blinkNext) {
        st.blinkT = 0;
        var rnd = Math.random();
        st.blinkDur = 0.135 + rnd * 0.055;
        st.blinkDouble = !st.blinkDouble && rnd < 0.18;
      }
      var bTarget = 0;
      if (st.blinkT >= 0) {
        st.blinkT += dt;
        var u = st.blinkT / st.blinkDur;
        if (u >= 1) {
          st.blinkT = -1;
          st.blinkNext = now + (st.blinkDouble ? (0.16 + Math.random() * 0.10) : (2.6 + Math.random() * 3.8));
          bTarget = 0;
        } else if (u < 0.38) {
          bTarget = Math.sin((u / 0.38) * Math.PI * 0.5);
        } else if (u < 0.50) {
          bTarget = 1;
        } else {
          var v = (u - 0.50) / 0.50;
          bTarget = Math.cos(v * Math.PI * 0.5);
        }
      }
      st.blinkVal = bTarget;
    }

    if (now >= st.saccNext) {
      st.saccNext = now + 1.3 + Math.random() * 2.6;
      st.saccTargetY = (Math.random() * 2 - 1) * 0.058 * gazeScale;
      st.saccTargetX = (Math.random() * 2 - 1) * 0.028 * gazeScale;
    }
    st.saccX = damp(st.saccX, st.saccTargetX, 7.5, dt);
    st.saccY = damp(st.saccY, st.saccTargetY, 7.5, dt);

    var rig = o.userData.rig;
    if (!rig) return;
    var b = st.blinkVal;
    if (rig.lids && rig.lids.length) {
      for (var i = 0; i < rig.lids.length; i++) {
        var lid = rig.lids[i];
        if (!lid) continue;
        if (b > 0.025) {
          lid.visible = true;
          lid.scale.y = 0.68 * b;
          if (lid.userData && typeof lid.userData._baseY === 'number') {
            // Upper-lid dominant closure (80% down, 20% lower-lid lift)
            lid.position.y = lid.userData._baseY + 0.0042 * (1 - b);
          }
        } else {
          lid.visible = false;
        }
      }
    }
    if (rig.eyes && rig.eyes.length) {
      var eySy = 0.62 * (1 - b * 0.85);
      for (var j = 0; j < rig.eyes.length; j++) {
        if (rig.eyes[j]) rig.eyes[j].scale.y = eySy;
      }
    }
  }

  function applyDampedPose(o, st, tgt, dt, lambdaBody, lambdaLimb, lambdaHead, snap) {
    var J = o.userData.j;
    var rig = o.userData.rig;
    var head = o.userData.head || (rig && rig.head);

    if (snap) {
      st.initialized = true;
      st.pelvisY = tgt.pelvisY;
      st.pelvisX = tgt.pelvisX;
      st.pelvisRotX = tgt.pelvisRotX;
      st.pelvisRotY = tgt.pelvisRotY;
      st.pelvisRotZ = tgt.pelvisRotZ;
      st.spineRotX = tgt.spineRotX;
      st.spineRotY = tgt.spineRotY;
      st.spineRotZ = tgt.spineRotZ;
      st.headRotX = tgt.headRotX;
      st.headRotY = tgt.headRotY;
      st.headRotZ = tgt.headRotZ;
      st.breathAmp = tgt.breath;
      for (var s = 0; s < 2; s++) {
        st.legX[s] = tgt.legX[s];
        st.legZ[s] = tgt.legZ[s];
        st.kneeX[s] = tgt.kneeX[s];
        st.ankleX[s] = tgt.ankleX[s];
        st.armX[s] = tgt.armX[s];
        st.armY[s] = tgt.armY[s];
        st.armZ[s] = tgt.armZ[s];
        st.elbowX[s] = tgt.elbowX[s];
        st.wristX[s] = tgt.wristX[s];
        st.wristZ[s] = tgt.wristZ[s];
        st.shY[s] = tgt.shY[s];
      }
    } else {
      st.pelvisY = damp(st.pelvisY, tgt.pelvisY, lambdaBody, dt);
      st.pelvisX = damp(st.pelvisX, tgt.pelvisX, lambdaBody, dt);
      st.pelvisRotX = damp(st.pelvisRotX, tgt.pelvisRotX, lambdaBody, dt);
      st.pelvisRotY = damp(st.pelvisRotY, tgt.pelvisRotY, lambdaBody, dt);
      st.pelvisRotZ = damp(st.pelvisRotZ, tgt.pelvisRotZ, lambdaBody, dt);
      st.spineRotX = damp(st.spineRotX, tgt.spineRotX, lambdaBody, dt);
      st.spineRotY = damp(st.spineRotY, tgt.spineRotY, lambdaBody, dt);
      st.spineRotZ = damp(st.spineRotZ, tgt.spineRotZ, lambdaBody, dt);
      st.headRotX = damp(st.headRotX, tgt.headRotX, lambdaHead, dt);
      st.headRotY = damp(st.headRotY, tgt.headRotY, lambdaHead, dt);
      st.headRotZ = damp(st.headRotZ, tgt.headRotZ, lambdaHead, dt);
      st.breathAmp = damp(st.breathAmp, tgt.breath, 8.0, dt);
      for (var k = 0; k < 2; k++) {
        st.legX[k] = damp(st.legX[k], tgt.legX[k], lambdaLimb, dt);
        st.legZ[k] = damp(st.legZ[k], tgt.legZ[k], lambdaLimb, dt);
        st.kneeX[k] = damp(st.kneeX[k], tgt.kneeX[k], lambdaLimb, dt);
        st.ankleX[k] = damp(st.ankleX[k], tgt.ankleX[k], lambdaLimb, dt);
        st.armX[k] = damp(st.armX[k], tgt.armX[k], lambdaLimb, dt);
        st.armY[k] = damp(st.armY[k], tgt.armY[k], lambdaLimb, dt);
        st.armZ[k] = damp(st.armZ[k], tgt.armZ[k], lambdaLimb, dt);
        st.elbowX[k] = damp(st.elbowX[k], tgt.elbowX[k], lambdaLimb, dt);
        st.wristX[k] = damp(st.wristX[k], tgt.wristX[k], lambdaLimb, dt);
        st.wristZ[k] = damp(st.wristZ[k], tgt.wristZ[k], lambdaLimb, dt);
        st.shY[k] = damp(st.shY[k], tgt.shY[k], 8.0, dt);
      }
    }

    if (rig && rig.pelvis) {
      rig.pelvis.position.x = st.pelvisX;
      rig.pelvis.position.y = st.pelvisY;
      rig.pelvis.rotation.set(st.pelvisRotX, st.pelvisRotY, st.pelvisRotZ);
    }
    if (rig && rig.spine) {
      rig.spine.rotation.set(st.spineRotX, st.spineRotY, st.spineRotZ);
    }
    if (rig && rig.torso) {
      var bc = st.breathAmp;
      rig.torso.scale.set((rig.torsoBaseX || 1.0) * (1.0 + bc * 0.009), 1.0, (rig.torsoBaseZ || 0.65) * (1.0 + bc * 0.024));
    }
    if (J) {
      for (var i = 0; i < 2; i++) {
        if (J.leg && J.leg[i]) {
          J.leg[i].rotation.x = st.legX[i];
          J.leg[i].rotation.z = st.legZ[i];
        }
        if (J.knee && J.knee[i]) J.knee[i].rotation.x = st.kneeX[i];
        if (J.ankle && J.ankle[i]) J.ankle[i].rotation.x = st.ankleX[i];
        if (J.arm && J.arm[i]) {
          J.arm[i].position.y = st.shY[i];
          J.arm[i].rotation.set(st.armX[i], st.armY[i], st.armZ[i]);
        }
        if (J.elbow && J.elbow[i]) J.elbow[i].rotation.x = st.elbowX[i];
        if (J.wrist && J.wrist[i]) {
          J.wrist[i].rotation.x = st.wristX[i];
          J.wrist[i].rotation.z = st.wristZ[i];
        }
      }
    }
    if (head) {
      head.rotation.set(st.headRotX, st.headRotY, st.headRotZ);
    }
  }

  function walkPose(o, t, isSprint) {
    if (!o || !o.userData || !o.userData.j) return;
    var st = getAnimState(o);
    var clk = stepClock(st);
    var dt = clk.dt;
    var now = clk.now;
    var sprintFlag = isSprint ? 1 : 0;

    st.mode = isSprint ? 'sprint' : 'walk';
    st.walkBlend = damp(st.walkBlend, 1, 10.0, dt);
    st.sprintBlend = damp(st.sprintBlend, sprintFlag, 8.5, dt);
    st.sitBlend = damp(st.sitBlend, 0, 12.0, dt);
    st.phoneBlend = damp(st.phoneBlend, 0, 12.0, dt);

    // Phase-continuous stride cadence accumulator (zero snap when toggling sprint or speed)
    var callerDt = (typeof t === 'number' && st.lastCallerT !== null) ? (t - st.lastCallerT) : -1;
    st.lastCallerT = (typeof t === 'number') ? t : null;
    var targetFreq = lerp(5.6, 8.8, st.sprintBlend);
    st.gaitFreq = damp(st.gaitFreq, targetFreq, 9.0, dt);
    var phaseDt = (callerDt > 0 && callerDt < 0.25) ? callerDt : dt;
    st.gaitPhase += phaseDt * st.gaitFreq;

    var sp = st.sprintBlend;
    var ph0 = st.gaitPhase;
    var s0 = Math.sin(ph0);
    var c0 = Math.cos(ph0);
    var b = breathCycle(st) * (1.0 + sp * 0.45);

    updateBlinkAndSaccade(o, st, now, dt, lerp(0.55, 0.35, sp), false);

    // Double-frequency (2ω) vertical pelvis bob: peaks at mid-stance, dips at double support
    var bobBase = lerp(-0.015, -0.010, sp);
    var bobAmp = lerp(0.022, 0.044, sp);
    var pelvisY = 0.900 + bobBase + Math.cos(2 * ph0 - 0.18) * bobAmp;
    // Lateral hip sway toward stance leg + pelvic obliquity (drops swing hip) + pelvic yaw
    var pelvisX = -c0 * lerp(0.022, 0.014, sp);
    var pelvisRotZ = -c0 * lerp(0.056, 0.072, sp);
    var pelvisRotY = -s0 * lerp(0.068, 0.115, sp);
    var pelvisRotX = lerp(0.022, 0.085, sp);

    // Counter-rotating torso/shoulder yaw & roll + athletic forward lean on sprint
    var spineRotY = s0 * lerp(0.145, 0.255, sp);
    var spineRotZ = -pelvisRotZ * lerp(1.38, 1.25, sp);
    var spineRotX = lerp(0.040, 0.215, sp) + Math.cos(2 * ph0 - 0.28) * lerp(0.014, 0.028, sp) - b * 0.014;

    // Vestibulo-ocular head stabilization against pelvis & spine oscillation
    var netX = pelvisRotX + spineRotX;
    var netY = pelvisRotY + spineRotY;
    var netZ = pelvisRotZ + spineRotZ;
    var headRotX = -netX * 0.72 + Math.cos(2 * ph0 + 0.35) * lerp(0.012, 0.020, sp) + st.saccX * 0.5;
    var headRotY = -netY * 0.80 + st.saccY * 0.55;
    var headRotZ = -netZ * 0.72;

    var hipAmp = lerp(0.47, 0.72, sp);
    var armAmp = lerp(0.40, 0.68, sp);
    var legX = [0, 0], legZ = [0, 0], kneeX = [0, 0], ankleX = [0, 0];
    var armX = [0, 0], armY = [0, 0], armZ = [0, 0], elbowX = [0, 0];
    var wristX = [0, 0], wristZ = [0, 0], shY = [0.485, 0.485];

    for (var k = 0; k < 2; k++) {
      var side = k === 0 ? -1 : 1;
      var ph = ph0 + k * Math.PI;
      var a = Math.sin(ph);
      var c = Math.cos(ph);

      // Hip stride with subtle asymmetric forward bias & double-harmonic grace
      legX[k] = a * hipAmp - lerp(0.04, 0.09, sp) + 0.04 * Math.sin(2 * ph);
      // Slight medial tracking keeps gait narrow without thigh clipping
      legZ[k] = side * lerp(0.012, 0.008, sp);

      // Asymmetric knee flexion: higher lift on swing phase + soft loading cushioning on stance
      var swingBell = Math.pow(Math.max(0, -Math.cos(ph + lerp(0.18, 0.34, sp))), lerp(1.25, 1.10, sp));
      var swingKnee = swingBell * lerp(0.86, 1.42, sp);
      var stanceCushion = Math.pow(Math.max(0, Math.cos(ph - 0.22)), 2.2) * lerp(0.18, 0.34, sp);
      kneeX[k] = lerp(0.04, 0.09, sp) + swingKnee + stanceCushion;

      // Subtle heel-strike dorsiflexion & toe-off plantarflexion
      ankleX[k] = a * lerp(0.20, 0.34, sp) - Math.max(0, -c) * lerp(0.10, 0.16, sp);

      // Counter-swinging arms with natural elbow bend (0.22–0.72 rad walk, deeper on sprint)
      var fwd = 0.5 + 0.5 * a; // 1 at forward swing peak, 0 at backswing
      armX[k] = -a * armAmp - lerp(0.02, 0.18, sp);
      armY[k] = -side * (0.04 + Math.max(0, a) * lerp(0.06, 0.16, sp));
      armZ[k] = side * (lerp(0.055, 0.095, sp) + Math.abs(a) * lerp(0.020, 0.036, sp));
      elbowX[k] = -(lerp(0.22, 0.88, sp) + fwd * lerp(0.50, 0.52, sp));

      // Gentle wrist damping & subtle shoulder breathing rise
      wristX[k] = -armX[k] * 0.12 - elbowX[k] * 0.08;
      wristZ[k] = -side * 0.04 * a;
      shY[k] = 0.485 + b * 0.005 + Math.max(0, a) * lerp(0.003, 0.009, sp);
    }

    var tgt = {
      pelvisY: pelvisY, pelvisX: pelvisX,
      pelvisRotX: pelvisRotX, pelvisRotY: pelvisRotY, pelvisRotZ: pelvisRotZ,
      spineRotX: spineRotX, spineRotY: spineRotY, spineRotZ: spineRotZ,
      headRotX: headRotX, headRotY: headRotY, headRotZ: headRotZ,
      legX: legX, legZ: legZ, kneeX: kneeX, ankleX: ankleX,
      armX: armX, armY: armY, armZ: armZ, elbowX: elbowX,
      wristX: wristX, wristZ: wristZ, shY: shY, breath: b
    };

    var lamLimb = lerp(13.5, 17.5, sp);
    var lamBody = lerp(10.5, 13.5, sp);
    applyDampedPose(o, st, tgt, dt, lamBody, lamLimb, 9.0, !st.initialized);
  }

  function pose(o, sit, phone, modeOpt) {
    if (!o || !o.userData || !o.userData.j) return;
    var st = getAnimState(o);
    var clk = stepClock(st);
    var dt = clk.dt;
    var now = clk.now;
    st.lastCallerT = null;

    var sitFlag = sit ? 1 : 0;
    var phoneFlag = phone ? 1 : 0;
    var mode = modeOpt || (phone ? 'phone' : (sit ? 'sit' : 'idle'));
    var talking = (o.userData.talkUntil || 0) > now;
    if (talking && mode !== 'sleep' && mode !== 'phone') mode = 'chat';
    st.mode = mode;

    // 3D mouth cavity lip-sync oscillation while speaking (zero rest distortion!)
    if (o.userData.rig && o.userData.rig.mouth) {
      var mm = o.userData.rig.mouth;
      if (talking) {
        var syll = Math.max(0.08, Math.abs(Math.sin(now * 16.5 + st.swaySeed)) * (0.45 + 0.55 * Math.abs(Math.sin(now * 5.8 + st.swaySeed * 1.4))));
        mm.visible = true;
        mm.scale.set(0.95 + syll * 0.28, 0.14 + syll * 0.62, 0.25);
      } else {
        mm.visible = false;
      }
    }

    st.walkBlend = damp(st.walkBlend, 0, 10.0, dt);
    st.sprintBlend = damp(st.sprintBlend, 0, 10.0, dt);
    st.sitBlend = damp(st.sitBlend, sitFlag, 9.5, dt);
    st.phoneBlend = damp(st.phoneBlend, phoneFlag, 10.5, dt);

    // Asymmetrical per-character weight-shift shifting every 3.5-7.5s
    if (now >= st.weightNext) {
      st.weightNext = now + 3.5 + Math.random() * 4.2;
      st.weightTarget = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.55);
    }
    st.weightShift = damp(st.weightShift, st.weightTarget, 1.35, dt);

    var sitB = sitFlag;
    var b = breathCycle(st) * (mode === 'sleep' ? 1.25 : 1.0);
    var slowSway = Math.sin(now * 0.62 + st.swaySeed) * 0.6 + Math.sin(now * 0.29 + st.swaySeed * 1.7) * 0.4;
    var gazeScale = mode === 'phone' ? 0.35 : (mode === 'sleep' ? 0.0 : 1.0);
    updateBlinkAndSaccade(o, st, now, dt, gazeScale, mode === 'sleep');

    // Standing organic contrapposto sway (muted cleanly when seated)
    var w = sitB ? (slowSway * 0.22) : (st.weightShift * 0.72 + slowSway * 0.28);
    var pelvisY = 0.900 - (sitB ? 0 : Math.abs(w) * 0.008);
    var pelvisX = sitB ? (slowSway * 0.005) : (w * 0.022);
    var pelvisRotZ = sitB ? (slowSway * 0.008) : (w * 0.032);
    var pelvisRotY = sitB ? 0 : (w * 0.026);
    var pelvisRotX = sitB ? -0.04 : 0;

    // Breathing chest/ribcage rise & subtle shoulder contrapposto
    var spineRotZ = -pelvisRotZ * (sitB ? 0.8 : 1.25);
    var spineRotY = sitB ? (slowSway * 0.020) : (-pelvisRotY * 0.85 + slowSway * 0.022);
    var spineRotX = (sitB ? 0.03 : 0.015) - b * 0.022;

    var headRotX = b * 0.016 + st.saccX;
    var headRotY = st.saccY + slowSway * 0.025;
    var headRotZ = -spineRotZ * 0.65 + slowSway * 0.012;

    var legX = [sitB ? -1.51 : 0, sitB ? -1.51 : 0];
    var legZ = [-0.015, 0.015];
    var kneeX = [sitB ? 1.51 : 0.02, sitB ? 1.51 : 0.02];
    var ankleX = [0, 0];
    var armX = [0, 0], armY = [0, 0], armZ = [-0.045, 0.045];
    var elbowX = [sitB ? -0.75 : -0.10, sitB ? -0.75 : -0.10];
    var wristX = [0, 0], wristZ = [0, 0];
    var shY = [0.485 + b * 0.0045, 0.485 + b * 0.0045];

    for (var k = 0; k < 2; k++) {
      var side = k === 0 ? -1 : 1;
      if (!sitB) {
        // Relax unloaded knee slightly during contrapposto weight shift
        var unload = Math.max(0, side * -w);
        kneeX[k] = 0.02 + unload * 0.085;
        legX[k] = -unload * 0.042;
        legZ[k] = side * (0.015 + unload * 0.016);
        ankleX[k] = -unload * 0.032;
        armX[k] = b * 0.024 * side + slowSway * 0.018 * side;
        armZ[k] = side * (0.048 + b * 0.009 + Math.max(0, side * w) * 0.018);
        elbowX[k] = -0.11 - b * 0.022 - Math.abs(slowSway) * 0.025;
      } else {
        legZ[k] = side * 0.032;
        armX[k] = -0.24 + b * 0.020;
        armZ[k] = side * (0.068 + b * 0.008);
        elbowX[k] = -0.76 - b * 0.018;
      }
      wristX[k] = b * 0.018;
    }

    // Natural phone-holding elbow raise, sternum adduction, and downward gaze toward screen
    if (phone || mode === 'phone') {
      spineRotX += sitB ? 0.065 : 0.045;
      armX[1] = sitB ? -0.58 : -0.52;
      armY[1] = -0.06;
      armZ[1] = -0.105;
      elbowX[1] = sitB ? -1.56 : -1.62;
      wristX[1] = 0.14;
      headRotX = (sitB ? 0.24 : 0.28) + b * 0.014 + st.saccX * 0.4;
      headRotY = 0.068 + st.saccY * 0.5;
      headRotZ = -0.032;
    } else if (mode === 'sleep') {
      spineRotX += 0.11;
      armX[0] = -1.02; armX[1] = -1.02;
      armZ[0] = 0.08; armZ[1] = -0.08;
      elbowX[0] = -1.48; elbowX[1] = -1.48;
      headRotX = 0.36 + Math.sin(now * 0.9 + st.swaySeed) * 0.042;
      headRotY = Math.sin(now * 0.45 + st.swaySeed) * 0.055;
      headRotZ = 0.095;
    } else if (mode === 'read') {
      spineRotX += 0.05;
      armX[0] = -0.88; armX[1] = -0.88;
      armZ[0] = 0.06; armZ[1] = -0.06;
      elbowX[0] = -0.78; elbowX[1] = -0.78;
      headRotX = 0.22 + b * 0.012;
      headRotY = Math.sin(now * 1.15 + st.swaySeed) * 0.055;
    } else if (mode === 'music') {
      armX[1] = -0.50;
      armZ[1] = -0.06;
      elbowX[1] = -1.35 + Math.sin(now * 4.2 + st.swaySeed) * 0.09;
      headRotX = Math.sin(now * 4.2 + st.swaySeed) * 0.045;
      headRotZ = Math.sin(now * 2.1 + st.swaySeed) * 0.035;
    } else if (mode === 'hold') {
      armX[0] = -2.72;
      armZ[0] = -0.08;
      elbowX[0] = -0.24;
      spineRotZ += Math.sin(now * 1.3 + st.swaySeed) * 0.022;
      pelvisX += Math.sin(now * 1.3 + st.swaySeed) * 0.012;
    } else if (mode === 'chat') {
      var gest = Math.sin(now * 2.6 + st.swaySeed);
      armX[1] = -0.34 + gest * 0.12;
      armZ[1] = 0.05 + Math.max(0, gest) * 0.04;
      elbowX[1] = -0.82 + Math.cos(now * 2.6 + st.swaySeed) * 0.18;
      headRotX = Math.sin(now * 1.9 + st.swaySeed) * 0.05 + st.saccX;
      headRotY = Math.sin(now * 1.2 + st.swaySeed) * 0.09 + st.saccY;
    }

    var tgt = {
      pelvisY: pelvisY, pelvisX: pelvisX,
      pelvisRotX: pelvisRotX, pelvisRotY: pelvisRotY, pelvisRotZ: pelvisRotZ,
      spineRotX: spineRotX, spineRotY: spineRotY, spineRotZ: spineRotZ,
      headRotX: headRotX, headRotY: headRotY, headRotZ: headRotZ,
      legX: legX, legZ: legZ, kneeX: kneeX, ankleX: ankleX,
      armX: armX, armY: armY, armZ: armZ, elbowX: elbowX,
      wristX: wristX, wristZ: wristZ, shY: shY, breath: b
    };

    applyDampedPose(o, st, tgt, dt, 7.2, 10.5, 6.8, !st.initialized);
  }

  // ---------- Pooled Speech Bubbles ----------
  var MAX_BUBBLES = 6;
  var bubblePool = [];
  var activeBubbles = [];
  var _wp = new T.Vector3();

  function initBubbles() {
    if (bubblePool.length) return;
    for (var i = 0; i < MAX_BUBBLES; i++) {
      var c = document.createElement('canvas');
      c.width = 320; c.height = 84;
      var tex = new T.CanvasTexture(c);
      tex.encoding = T.sRGBEncoding;
      var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sp.scale.set(1.85, 0.48, 1);
      sp.renderOrder = 8;
      sp.visible = false;
      E.scene.add(sp);
      bubblePool.push({ cnv: c, tex: tex, sp: sp, owner: null, until: 0 });
    }
  }

  function drawBubble(c, tex, text, gender) {
    var g = c.getContext('2d');
    g.clearRect(0, 0, 320, 84);
    g.font = '600 17px system-ui, sans-serif';
    var w = Math.min(300, g.measureText(text).width + 28);
    var h = 40, x = (320 - w) / 2, y = 10;
    g.fillStyle = 'rgba(18, 21, 30, 0.92)';
    g.strokeStyle = gender === 'female' ? 'rgba(244, 36, 154, 0.55)' : 'rgba(24, 184, 168, 0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x + 12, y); g.lineTo(x + w - 12, y);
    g.quadraticCurveTo(x + w, y, x + w, y + 12);
    g.lineTo(x + w, y + h - 12);
    g.quadraticCurveTo(x + w, y + h, x + w - 12, y + h);
    g.lineTo(170, y + h); g.lineTo(160, y + h + 11); g.lineTo(150, y + h);
    g.lineTo(x + 12, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - 12);
    g.lineTo(x, y + 12);
    g.quadraticCurveTo(x, y, x + 12, y);
    g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = '#f4f6fb';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 160, y + h / 2, w - 18);
    tex.needsUpdate = true;
  }

  function npcSay(owner, text, secs, camPos) {
    initBubbles();
    var slot = null;
    for (var i = 0; i < activeBubbles.length; i++) {
      if (activeBubbles[i].owner === owner) { slot = activeBubbles[i]; break; }
    }
    if (!slot) {
      for (var j = 0; j < bubblePool.length; j++) {
        if (!bubblePool[j].owner) { slot = bubblePool[j]; break; }
      }
      if (!slot) slot = activeBubbles.shift();
      activeBubbles.push(slot);
    }
    slot.owner = owner;
    var dur = secs || 2.8;
    slot.until = performance.now() / 1000 + dur;
    if (owner && owner.userData) owner.userData.talkUntil = slot.until;
    slot.sp.visible = true;
    drawBubble(slot.cnv, slot.tex, text, owner.userData.gender);

    if (camPos && A.speakNPC) {
      owner.getWorldPosition(_wp);
      var dist = _wp.distanceTo(camPos);
      if (dist < 10) {
        A.speakNPC({
          text: text,
          gender: owner.userData.gender || 'male',
          ageGroup: owner.userData.ageGroup || 'adult',
          voiceId: owner.userData.voiceId || 0,
          dist: dist
        });
      }
    }
  }

  function updateBubbles(tNow, camPos) {
    for (var i = activeBubbles.length - 1; i >= 0; i--) {
      var b = activeBubbles[i];
      if (tNow > b.until || !b.owner || !b.owner.visible) {
        b.sp.visible = false;
        b.owner = null;
        activeBubbles.splice(i, 1);
        continue;
      }
      b.owner.getWorldPosition(_wp);
      var dist = camPos ? _wp.distanceTo(camPos) : 0;
      if (dist > 28) {
        b.sp.visible = false;
      } else {
        b.sp.visible = true;
        b.sp.position.set(_wp.x, _wp.y + 2.04, _wp.z);
      }
    }
  }

  function npcline(s, lineKey) {
    var oth = Object.keys(D.LINES).filter(function(q) { return q !== lineKey; });
    return s.replace('{LINE}', D.LINES[lineKey].label)
            .replace('{OTHER}', D.LINES[oth[Math.floor(Math.random() * oth.length)]].label);
  }

  var CHAT_RATE = [0.08,0.06,0.05,0.05,0.08,0.12,0.25,0.35,0.3,0.4,0.5,0.55,0.55,0.5,0.45,0.45,0.5,0.45,0.4,0.3,0.2,0.15,0.1,0.08];

  function createCoachCrowd(coachGroup, seats, doorZs) {
    var riders = [];
    for (var n = 0; n < 36; n++) {
      var tk = D.TYPE_KEYS[n % D.TYPE_KEYS.length];
      var tp = D.NPC_TYPES[tk];
      var st0 = seats[(n * 7 + 3) % seats.length];
      var stand = n % 2 === 1;
      var r = person(coachGroup, 0, 0, 0, n + 1, tp, null, !stand);
      var dz = doorZs[n % doorZs.length];
      var z0 = Math.max(4.5, Math.min(66.5, dz + (n % 3 - 1) * 0.95));
      var sx = (n % 4 < 2) ? 0.44 : -0.44;
      r.position.set(stand ? sx : st0.x, stand ? 1.00 : seatYFor(r), stand ? z0 : st0.z);
      r.rotation.y = stand ? ((sx > 0 ? -1.4 : 1.4) + (n % 3 - 1) * 0.3) : (st0.x > 0 ? -Math.PI / 2 : Math.PI / 2);
      pose(r, !stand, n % 4 === 1);
      riders.push({ g: r, s: stand ? null : st0, tk: tk, z0: stand ? z0 : 0, mode: n % 4 === 1 ? 'phone' : 'idle', next: 0, peer: null, sayT: 0 });
    }
    return riders;
  }

  function refreshRiderVisibility(riders, load, nowSec, playerSeat) {
    var want = Math.max(6, Math.min(36, Math.round((load || 0) / 14) + 6));
    var wts = D.typeWeights((nowSec / 3600) % 24);
    var order = riders.slice().sort(function(a, b) { return (wts[b.tk] || 0) - (wts[a.tk] || 0); });
    var sR = [], tR = [];
    for (var i = 0; i < order.length; i++) {
      if (order[i].s) sR.push(order[i]); else tR.push(order[i]);
    }
    var nS = Math.min(sR.length, Math.round(want * 0.58));
    var nT = Math.min(tR.length, want - nS);
    for (var j = 0; j < riders.length; j++) riders[j].g.visible = false;
    for (var a = 0; a < nS; a++) sR[a].g.visible = sR[a].s !== playerSeat;
    for (var b = 0; b < nT; b++) tR[b].g.visible = true;
  }

  function pickMode(r, night) {
    var seated = !!r.s, tk = r.tk, w = Math.random();
    if (seated) {
      if (night && w < 0.4) return 'sleep';
      if (w < 0.34) return 'idle';
      if (w < 0.55) return 'phone';
      if (w < 0.68 && (tk === 'student' || tk === 'office' || tk === 'tourist')) return 'read';
      if (w < 0.84) return 'chat';
      return 'music';
    }
    if (w < 0.42) return 'hold';
    if (w < 0.64) return 'phone';
    if (w < 0.80) return 'chat';
    if (night && w < 0.90) return 'sleep';
    return 'music';
  }

  function findPeer(riders, r) {
    var best = null, bd = 2.0;
    for (var i = 0; i < riders.length; i++) {
      var q = riders[i];
      if (q !== r && q.g.visible && !!q.s === !!r.s && !q.peer) {
        var d = r.g.position.distanceTo(q.g.position);
        if (d < bd) { bd = d; best = q; }
      }
    }
    return best;
  }

  function applyMode(riders, r, t) {
    var m = r.mode;
    r.peer = null;
    if (m === 'chat') {
      var p2 = findPeer(riders, r);
      if (p2) {
        r.peer = p2; p2.peer = r; p2.mode = 'chat';
        p2.next = t + 7 + Math.random() * 5;
      } else r.mode = 'idle';
    }
  }

  var _lastCrowdTick = 0;
  function tickCrowd(riders, platPeople, nowSec, lineKey, showBubbles, camPos) {
    var t = performance.now() / 1000;
    if (activeBubbles.length) updateBubbles(t, camPos);
    if (t - _lastCrowdTick < 0.066) return;
    _lastCrowdTick = t;

    var hr = ((nowSec / 3600) % 24 + 24) % 24;
    var night = hr >= 21 || hr < 5.5;
    var rate = CHAT_RATE[Math.floor(hr) % 24] || 0.3;

    for (var n = 0; n < riders.length; n++) {
      var r = riders[n];
      if (!r.g.visible) continue;
      if (t > r.next) {
        r.next = t + 4 + Math.random() * 7;
        r.mode = pickMode(r, night);
        applyMode(riders, r, t);
      }
      var near = !camPos || r.g.position.distanceToSquared(camPos) < 256;
      if (near) {
        pose(r.g, !!r.s, r.mode === 'phone', r.mode);
      }
      if (showBubbles && r.mode === 'chat' && r.peer && t > r.sayT) {
        r.sayT = t + 4.2 + Math.random() * 3;
        var src = (Math.random() < 0.5 && r.peer) ? r.peer : r;
        var L = src.g.userData.type ? src.g.userData.type.say : [];
        if (L.length) npcSay(src.g, npcline(L[Math.floor(Math.random() * L.length)], lineKey), 2.8, camPos);
      } else if (near && r.mode === 'hold' && r.z0) {
        r.g.position.z = r.z0 + Math.sin(t * 1.3 + n) * 0.02;
      } else if (near && showBubbles && r.mode === 'sleep' && Math.random() < 0.002) {
        npcSay(r.g, 'Zzz…', 1.5, null);
      }
    }

    if (platPeople && platPeople.length) {
      for (var p = 0; p < platPeople.length; p++) {
        var pp = platPeople[p];
        if (!pp.g.visible) continue;
        var pNear = !camPos || pp.g.position.distanceToSquared(camPos) < 1024;
        if (pNear) pose(pp.g, false, (p % 5 === 0));
        if (showBubbles && t > (pp.next || 0) && Math.random() < 0.018 * rate) {
          pp.next = t + 10 + Math.random() * 18;
          var list = pp.g.userData.type ? pp.g.userData.type.say : [];
          if (list.length) npcSay(pp.g, npcline(list[Math.floor(Math.random() * list.length)], lineKey), 2.8, camPos);
        }
      }
    }
  }

  G.PM_NPC = {
    PLAYER_PRESETS: PLAYER_PRESETS,
    BODY_ARCHETYPES: BODY_ARCHETYPES,
    MELANIN_TONES: MELANIN_TONES,
    person: person,
    seatYFor: seatYFor,
    walkPose: walkPose,
    pose: pose,
    createCoachCrowd: createCoachCrowd,
    refreshRiderVisibility: refreshRiderVisibility,
    tickCrowd: tickCrowd,
    npcSay: npcSay
  };
})(window);
