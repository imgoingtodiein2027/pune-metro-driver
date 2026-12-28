// ---------- High-Graphic 3D Engine: PMREM Environment Reflections, Shader Precompile, Butter-Smooth Damping ----------
(function(G) {
  "use strict";

  var T = G.THREE;

  var QUALITY_PRESETS = {
    low:      { dpr: 1.0,  shadows: false, shadowSize: 512,  shadowEvery: 99, maxCrowd: 18, fogFar: 460, exposure: 1.08, clouds: 0.35, aniso: 4 },
    balanced: { dpr: 1.25, shadows: true,  shadowSize: 1024, shadowEvery: 6,  maxCrowd: 28, fogFar: 580, exposure: 1.07, clouds: 0.72, aniso: 8 },
    high:     { dpr: 2.0,  shadows: true,  shadowSize: 2048, shadowEvery: 3,  maxCrowd: 36, fogFar: 740, exposure: 1.09, clouds: 1.0,  aniso: 16 }
  };

  var quality = 'balanced';
  var canvas = document.getElementById('c');
  var shell = document.getElementById('shell');

  var R = new T.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false
  });

  R.outputEncoding = T.sRGBEncoding;
  R.toneMapping = T.ACESFilmicToneMapping;
  R.toneMappingExposure = QUALITY_PRESETS[quality].exposure;
  R.physicallyCorrectLights = false;
  R.shadowMap.enabled = QUALITY_PRESETS[quality].shadows;
  R.shadowMap.type = T.PCFSoftShadowMap;
  R.shadowMap.autoUpdate = false;
  R.shadowMap.needsUpdate = true;
  var _shadowFrame = 0;

  var scene = new T.Scene();
  var cam = new T.PerspectiveCamera(58, 16 / 9, 0.14, 920);

  scene.background = new T.Color(0xc4daf0);
  scene.fog = new T.Fog(0xc4daf0, 125, QUALITY_PRESETS[quality].fogFar);

  // Selective PMREM Environment Map (applied ONLY to glass, steel & glossy cab mask so FPS stays blazing!)
  var _envTex = null;
  function buildEnvMap() {
    var ec = document.createElement('canvas');
    ec.width = 256; ec.height = 128;
    var g = ec.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0.0, '#3a78cb');
    gr.addColorStop(0.42, '#cde2f6');
    gr.addColorStop(0.50, '#f4f7fb');
    gr.addColorStop(0.55, '#6e7278');
    gr.addColorStop(1.0, '#262b34');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = 'rgba(255,255,255,0.72)';
    g.fillRect(20, 22, 56, 9);
    g.fillRect(108, 16, 70, 11);
    g.fillRect(198, 25, 42, 8);

    var tex = new T.CanvasTexture(ec);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.encoding = T.sRGBEncoding;
    var pmrem = new T.PMREMGenerator(R);
    pmrem.compileEquirectangularShader();
    var rt = pmrem.fromEquirectangular(tex);
    _envTex = rt.texture;
    tex.dispose();
    pmrem.dispose();
  }
  buildEnvMap();

  // Crisp 2-Light Rig (sky/ground hemisphere + directional sun)
  var hemi = new T.HemisphereLight(0xe8f4ff, 0x706960, 1.15);
  scene.add(hemi);

  var sun = new T.DirectionalLight(0xfff4df, 1.35);
  sun.position.set(42, 78, 32);
  sun.castShadow = QUALITY_PRESETS[quality].shadows;
  sun.shadow.mapSize.set(QUALITY_PRESETS[quality].shadowSize, QUALITY_PRESETS[quality].shadowSize);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 200;
  var sd = 54;
  sun.shadow.camera.left = -sd;
  sun.shadow.camera.right = sd;
  sun.shadow.camera.top = sd;
  sun.shadow.camera.bottom = -sd;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(sun.target);

  // Atmospheric Sky Dome Shader (Mie scatter + drifting volumetric clouds + stars at night)
  var skyUniforms = {
    topColor: { value: new T.Color(0x4b89d4) },
    horColor: { value: new T.Color(0xcde2f3) },
    sunColor: { value: new T.Color(0xfff4d6) },
    sunDir:   { value: new T.Vector3(0.4, 0.65, 0.3).normalize() },
    nightAmt: { value: 0.0 },
    timeSec:  { value: 0.0 },
    cloudAmt: { value: QUALITY_PRESETS[quality].clouds }
  };

  var skyMat = new T.ShaderMaterial({
    uniforms: skyUniforms,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: [
      'varying vec3 vWorldPos;',
      'void main() {',
      '  vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  vWorldPos = normalize(position);',
      '  gl_Position = projectionMatrix * viewMatrix * wp;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 topColor;',
      'uniform vec3 horColor;',
      'uniform vec3 sunColor;',
      'uniform vec3 sunDir;',
      'uniform float nightAmt;',
      'uniform float timeSec;',
      'uniform float cloudAmt;',
      'varying vec3 vWorldPos;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }',
      'float vnoise(vec2 p){',
      '  vec2 i = floor(p), f = fract(p);',
      '  f = f * f * (3.0 - 2.0 * f);',
      '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
      '}',
      'void main() {',
      '  vec3 d = normalize(vWorldPos);',
      '  float h = clamp(d.y, 0.0, 1.0);',
      '  vec3 col = mix(horColor, topColor, pow(h, 0.50));',
      '  float sDot = max(dot(d, normalize(sunDir)), 0.0);',
      '  float sunDisc = smoothstep(0.9982, 0.9994, sDot);',
      '  float sunGlow = (pow(sDot, 16.0) * 0.42 + pow(sDot, 4.0) * 0.14) * (1.0 - nightAmt * 0.85);',
      '  col += sunColor * (sunDisc * (1.0 - nightAmt * 0.8) + sunGlow);',
      '  if (cloudAmt > 0.05 && nightAmt < 0.85 && h > 0.06) {',
      '    vec2 uv = d.xz / (h + 0.22) * 1.45 + vec2(timeSec * 0.008, timeSec * 0.003);',
      '    float n = vnoise(uv) * 0.62 + vnoise(uv * 2.3 + 4.1) * 0.38;',
      '    float c = smoothstep(0.54, 0.82, n) * smoothstep(0.06, 0.24, h) * (1.0 - nightAmt * 0.8) * cloudAmt;',
      '    vec3 cCol = mix(vec3(0.92, 0.94, 0.98), sunColor * 1.08, pow(sDot, 3.0) * 0.55);',
      '    col = mix(col, cCol, c * 0.58);',
      '  }',
      '  if (nightAmt > 0.15 && h > 0.08) {',
      '    vec2 sg = vec2(atan(d.z, d.x) * 210.0, asin(d.y) * 210.0);',
      '    vec2 grid = floor(sg);',
      '    vec2 gf = fract(sg) - 0.5;',
      '    float st = hash(grid);',
      '    if (st > 0.992) {',
      '      float pt = smoothstep(0.26, 0.0, length(gf));',
      '      float tw = 0.60 + 0.40 * sin(timeSec * 2.8 + st * 120.0);',
      '      col += vec3(0.88, 0.93, 1.0) * pt * tw * nightAmt * smoothstep(0.08, 0.28, h);',
      '    }',
      '  }',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });

  var skyDome = new T.Mesh(new T.SphereGeometry(760, 20, 12), skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  function resize() {
    var r = shell.getBoundingClientRect();
    var p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.dpr));
    R.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
    cam.aspect = (r.width / Math.max(1, r.height)) || 1.78;
    cam.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function setQuality(q) {
    if (!QUALITY_PRESETS[q]) return;
    quality = q;
    var p = QUALITY_PRESETS[q];
    R.toneMappingExposure = p.exposure;
    R.shadowMap.enabled = p.shadows;
    sun.castShadow = p.shadows;
    skyUniforms.cloudAmt.value = p.clouds;
    if (sun.shadow && sun.shadow.mapSize.x !== p.shadowSize) {
      sun.shadow.mapSize.set(p.shadowSize, p.shadowSize);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    R.shadowMap.needsUpdate = p.shadows;
    scene.fog.far = p.fogFar;
    resize();
  }

  // Material & Geometry Cache
  var mats = {};
  var BG = new T.BoxGeometry(1, 1, 1);

  function M(c, opts) {
    opts = opts || {};
    var pbr = !!opts.pbr;
    var key = c + '|' + (opts.basic ? 1 : 0) + '|' + (pbr ? 1 : 0) + '|' + (opts.metal || 0) + '|' + (opts.rough != null ? opts.rough : 0.65) + '|' + (opts.emissive || 0) + '|' + (opts.opacity != null ? opts.opacity : 1) + '|' + (opts.side || 0) + '|' + (opts.env != null ? opts.env : 1);
    if (mats[key]) return mats[key];
    if (opts.basic) {
      return mats[key] = new T.MeshBasicMaterial({
        color: c,
        transparent: opts.opacity != null && opts.opacity < 1,
        opacity: opts.opacity != null ? opts.opacity : 1,
        depthWrite: opts.depthWrite !== undefined ? opts.depthWrite : true,
        side: opts.side || T.FrontSide
      });
    }
    if (pbr) {
      var params = {
        color: c,
        metalness: opts.metal != null ? opts.metal : 0.15,
        roughness: opts.rough != null ? opts.rough : 0.35,
        envMapIntensity: opts.env != null ? opts.env : 1.0
      };
      if (_envTex && (opts.env == null || opts.env > 0)) params.envMap = _envTex;
      if (opts.emissive) {
        params.emissive = new T.Color(opts.emissiveColor || c);
        params.emissiveIntensity = opts.emissive;
      }
      if (opts.opacity != null && opts.opacity < 1) {
        params.transparent = true;
        params.opacity = opts.opacity;
        params.depthWrite = opts.depthWrite !== undefined ? opts.depthWrite : false;
      }
      if (opts.side) params.side = opts.side;
      return mats[key] = new T.MeshStandardMaterial(params);
    }
    var lp = { color: c };
    if (opts.emissive) {
      lp.emissive = new T.Color(opts.emissiveColor || c);
      lp.emissiveIntensity = opts.emissive;
    }
    if (opts.opacity != null && opts.opacity < 1) {
      lp.transparent = true;
      lp.opacity = opts.opacity;
      lp.depthWrite = opts.depthWrite !== undefined ? opts.depthWrite : false;
    }
    if (opts.side) lp.side = opts.side;
    return mats[key] = new T.MeshLambertMaterial(lp);
  }

  function box(p, c, w, h, d, x, y, z, opts) {
    var mat = typeof c === 'object' ? c : M(c, opts);
    var m = new T.Mesh(BG, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    if (opts && opts.cast) m.castShadow = true;
    if (opts && opts.receive) m.receiveShadow = true;
    p.add(m);
    return m;
  }

  // Batch multiple boxes [{ w, h, d, x, y, z, rx, ry, rz }] into ONE BufferGeometry draw call
  var _bPos = BG.attributes.position.array;
  var _bNorm = BG.attributes.normal.array;
  var _bIdx = BG.index.array;
  var _vCount = BG.attributes.position.count;
  var _iCount = BG.index.count;
  var _m4 = new T.Matrix4(), _nm = new T.Matrix3(), _v3 = new T.Vector3(), _n3 = new T.Vector3();
  var _quat = new T.Quaternion(), _eul = new T.Euler(), _scl = new T.Vector3(), _pos = new T.Vector3();

  function batchBoxes(items) {
    var totalV = items.length * _vCount;
    var totalI = items.length * _iCount;
    var pos = new Float32Array(totalV * 3);
    var norm = new Float32Array(totalV * 3);
    var idx = new (totalV > 65535 ? Uint32Array : Uint16Array)(totalI);

    for (var b = 0; b < items.length; b++) {
      var it = items[b];
      _pos.set(it.x || 0, it.y || 0, it.z || 0);
      _eul.set(it.rx || 0, it.ry || 0, it.rz || 0);
      _quat.setFromEuler(_eul);
      _scl.set(it.w, it.h, it.d);
      _m4.compose(_pos, _quat, _scl);
      _nm.getNormalMatrix(_m4);

      var vOff = b * _vCount;
      for (var v = 0; v < _vCount; v++) {
        _v3.set(_bPos[v * 3], _bPos[v * 3 + 1], _bPos[v * 3 + 2]).applyMatrix4(_m4);
        pos[(vOff + v) * 3] = _v3.x;
        pos[(vOff + v) * 3 + 1] = _v3.y;
        pos[(vOff + v) * 3 + 2] = _v3.z;

        _n3.set(_bNorm[v * 3], _bNorm[v * 3 + 1], _bNorm[v * 3 + 2]).applyMatrix3(_nm).normalize();
        norm[(vOff + v) * 3] = _n3.x;
        norm[(vOff + v) * 3 + 1] = _n3.y;
        norm[(vOff + v) * 3 + 2] = _n3.z;
      }

      var iOff = b * _iCount;
      for (var i = 0; i < _iCount; i++) {
        idx[iOff + i] = _bIdx[i] + vOff;
      }
    }

    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.BufferAttribute(norm, 3));
    geo.setIndex(new T.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    return geo;
  }

  function addBatched(parent, items, mat, opts) {
    if (!items.length) return null;
    var m = new T.Mesh(batchBoxes(items), mat);
    if (opts && opts.cast) m.castShadow = true;
    if (opts && opts.receive) m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function makeCanvasTex(w, h, fn, repeatX, repeatY) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    fn(c.getContext('2d'));
    var t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy() || 4);
    if (repeatX || repeatY) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(repeatX || 1, repeatY || 1);
    }
    return { cnv: c, tex: t, repaint: function() { fn(c.getContext('2d')); t.needsUpdate = true; } };
  }

  // Draw the authentic tricolor circular Pune Metro roundel logo onto any 2D canvas
  function drawPuneMetroLogo(g, cx, cy, r, showText, txtColor) {
    var cols = ['#f58220', '#1f57a8', '#8a3fae', '#e6308a', '#18b8a8'];
    for (var i = 0; i < cols.length; i++) {
      g.strokeStyle = cols[i];
      g.lineWidth = r * 0.22;
      g.beginPath();
      var a0 = -Math.PI * 0.5 + (i / cols.length) * Math.PI * 2;
      var a1 = -Math.PI * 0.5 + ((i + 1) / cols.length) * Math.PI * 2 + 0.05;
      g.arc(cx, cy, r * 0.88, a0, a1);
      g.stroke();
    }
    // Stylized train icon inside ring
    g.fillStyle = txtColor || '#ffffff';
    var w = r * 0.72, h = r * 0.86;
    g.beginPath();
    g.roundRect ? g.roundRect(cx - w / 2, cy - h / 2, w, h, r * 0.2) : g.fillRect(cx - w / 2, cy - h / 2, w, h);
    g.fill();
    g.fillStyle = '#182230';
    g.fillRect(cx - w * 0.34, cy - h * 0.32, w * 0.68, h * 0.34);
    g.fillStyle = '#e6308a';
    g.fillRect(cx - w * 0.34, cy + h * 0.16, w * 0.68, h * 0.10);

    if (showText) {
      g.fillStyle = txtColor || '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'top';
      g.font = '700 ' + Math.round(r * 0.52) + 'px system-ui, sans-serif';
      g.fillText('पुणे मेट्रो', cx, cy + r * 1.15);
      g.font = '700 ' + Math.round(r * 0.36) + 'px system-ui, sans-serif';
      g.fillText('PUNE METRO', cx, cy + r * 1.72);
    }
  }

  // Sky Keyframes
  var SKY_KEYS = [
    [0.0,  0x060914, 0x10182b, 0x0d1424, 0.08, 0.36, 0.12, 1.0],
    [5.2,  0x080d1d, 0x162038, 0x121a2e, 0.10, 0.40, 0.15, 0.92],
    [6.3,  0x354d82, 0xf2a56b, 0xe8ad7a, 0.72, 0.74, 0.25, 0.2],
    [7.8,  0x3878c9, 0xc9dff2, 0xc6dcf0, 1.25, 1.05, 0.55, 0.0],
    [12.0, 0x2d6ec4, 0xc8e2f6, 0xc8e0f4, 1.40, 1.12, 0.88, 0.0],
    [16.2, 0x3b7bc8, 0xd1e2ef, 0xccdce8, 1.28, 1.06, 0.52, 0.0],
    [17.8, 0x454678, 0xee9564, 0xd48b6c, 0.85, 0.78, 0.22, 0.15],
    [19.1, 0x161c36, 0x3f375c, 0x2a2740, 0.22, 0.48, 0.10, 0.72],
    [20.4, 0x060914, 0x10182b, 0x0d1424, 0.08, 0.36, 0.10, 1.0],
    [24.0, 0x060914, 0x10182b, 0x0d1424, 0.08, 0.36, 0.12, 1.0]
  ];
  var _c1 = new T.Color(), _c2 = new T.Color(), _cTop = new T.Color(), _cHor = new T.Color(), _cFog = new T.Color();

  function updateSky(tSec, under, camPos) {
    skyDome.position.copy(camPos);
    skyUniforms.timeSec.value = performance.now() * 0.001;
    if (under) {
      skyDome.visible = false;
      scene.background.setHex(0x0b0c12);
      scene.fog.color.setHex(0x0b0c12);
      scene.fog.near = 25;
      scene.fog.far = 210;
      sun.intensity = 0.05;
      hemi.intensity = 0.32;
      return { nightAmt: 1.0, sunInt: 0.05 };
    }
    skyDome.visible = true;
    var p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
    scene.fog.near = 125;
    scene.fog.far = p.fogFar;

    var h = ((tSec / 3600) % 24 + 24) % 24;
    var k = 0;
    for (var q = 0; q < SKY_KEYS.length - 1; q++) {
      if (h >= SKY_KEYS[q][0] && h <= SKY_KEYS[q + 1][0]) { k = q; break; }
    }
    var a = SKY_KEYS[k], b = SKY_KEYS[k + 1];
    var f = Math.max(0, Math.min(1, (h - a[0]) / Math.max(0.01, b[0] - a[0])));

    _cTop.setHex(a[1]).lerp(_c2.setHex(b[1]), f);
    _cHor.setHex(a[2]).lerp(_c2.setHex(b[2]), f);
    _cFog.setHex(a[3]).lerp(_c2.setHex(b[3]), f);

    skyUniforms.topColor.value.copy(_cTop);
    skyUniforms.horColor.value.copy(_cHor);
    scene.background.copy(_cFog);
    scene.fog.color.copy(_cFog);

    var sunI = a[4] + (b[4] - a[4]) * f;
    var hemiI = a[5] + (b[5] - a[5]) * f;
    var elev = a[6] + (b[6] - a[6]) * f;
    var night = a[7] + (b[7] - a[7]) * f;

    skyUniforms.nightAmt.value = night;
    skyUniforms.sunDir.value.set(0.45, elev, 0.35).normalize();
    _c1.setHex(0xffd2a0).lerp(_c2.setHex(0xfff6e3), Math.max(0, 1 - Math.abs(elev - 0.25) * 2));
    skyUniforms.sunColor.value.copy(_c1);

    sun.intensity = sunI;
    sun.color.copy(_c1);
    hemi.intensity = hemiI;

    return { nightAmt: night, sunInt: sunI };
  }

  var _lastSunAz = -99999;
  function updateSunAnchor(targetZ) {
    if (!sun.castShadow) return;
    var az = Math.round(targetZ / 8) * 8;
    if (az !== _lastSunAz) {
      _lastSunAz = az;
      sun.position.set(42, 78, az + 32);
      sun.target.position.set(-2, 0, az - 10);
      sun.target.updateMatrixWorld();
      R.shadowMap.needsUpdate = true;
    }
  }

  function tickShadow() {
    if (!sun.castShadow) return;
    var p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.balanced;
    if (++_shadowFrame >= (p.shadowEvery || 4)) {
      _shadowFrame = 0;
      R.shadowMap.needsUpdate = true;
    }
  }

  function freezeStatic(root) {
    if (!root) return;
    root.traverse(function(obj) {
      if (obj.userData && obj.userData.dynamic) return;
      obj.updateMatrix();
      obj.matrixAutoUpdate = false;
    });
  }

  function precompileShaders() {
    try { R.compile(scene, cam); } catch (e) {}
  }

  G.PM_3D = {
    T: T,
    R: R,
    scene: scene,
    cam: cam,
    hemi: hemi,
    sun: sun,
    BG: BG,
    M: M,
    box: box,
    batchBoxes: batchBoxes,
    addBatched: addBatched,
    makeCanvasTex: makeCanvasTex,
    drawPuneMetroLogo: drawPuneMetroLogo,
    updateSky: updateSky,
    updateSunAnchor: updateSunAnchor,
    tickShadow: tickShadow,
    freezeStatic: freezeStatic,
    precompileShaders: precompileShaders,
    getEnvMap: function() { return _envTex; },
    setQuality: setQuality,
    getQuality: function() { return quality; },
    getPreset: function() { return QUALITY_PRESETS[quality] || QUALITY_PRESETS.high; },
    resize: resize
  };
})(window);
