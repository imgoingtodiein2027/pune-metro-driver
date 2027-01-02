// ---------- High-Graphic 3D Engine: Ultra/Cinematic Tiers, GI Rig, SSAO, FXAA/TAA+RCAS, Dynamic Texture Streaming & Auto VRAM Scaler ----------
(function(G) {
  "use strict";

  var T = G.THREE;

  var QUALITY_PRESETS = {
    low:       { label: 'Low (HD)',  dpr: 1.0,  resScale: 1.00, shadows: false, shadowSize: 0,    shadowEvery: 99, maxCrowd: 18, fogFar: 950,  exposure: 1.08, clouds: 0.75, aniso: 8,  gi: 0.62, ao: 0.00, aa: 'off',      aaMode: 0, bloom: 0.00, texPoolMB: 32,  texRes: 256 },
    balanced:  { label: 'Balanced',  dpr: 1.25, resScale: 1.00, shadows: true,  shadowSize: 1024, shadowEvery: 6,  maxCrowd: 28, fogFar: 1020, exposure: 1.07, clouds: 0.85, aniso: 8,  gi: 0.80, ao: 0.18, aa: 'fxaa',     aaMode: 1, bloom: 0.00, texPoolMB: 64,  texRes: 256 },
    high:      { label: 'High',      dpr: 1.75, resScale: 1.00, shadows: true,  shadowSize: 2048, shadowEvery: 3,  maxCrowd: 36, fogFar: 1250, exposure: 1.08, clouds: 1.00, aniso: 16, gi: 0.95, ao: 0.42, aa: 'fxaa',     aaMode: 1, bloom: 0.12, texPoolMB: 128, texRes: 256 },
    ultra:     { label: 'Ultra',     dpr: 2.0,  resScale: 1.00, shadows: true,  shadowSize: 4096, shadowEvery: 2,  maxCrowd: 48, fogFar: 1650, exposure: 1.06, clouds: 1.00, aniso: 16, gi: 1.05, ao: 0.70, aa: 'taa_cas',  aaMode: 2, bloom: 0.20, texPoolMB: 256, texRes: 512 },
    cinematic: { label: 'Cinematic', dpr: 2.0,  resScale: 1.12, shadows: true,  shadowSize: 4096, shadowEvery: 1,  maxCrowd: 60, fogFar: 2100, exposure: 1.05, clouds: 1.00, aniso: 16, gi: 1.22, ao: 0.88, aa: 'ssaa_taa', aaMode: 3, bloom: 0.28, texPoolMB: 384, texRes: 512 }
  };

  var quality = 'low';
  var _gpuName = 'WebGL GPU';
  var _autoBudgetMB = 128;
  var _isSoftwareGPU = false;
  var _isNoVram = true;
  var canvas = document.getElementById('c');
  var shell = document.getElementById('shell');

  // Quick pre-probe to avoid allocating expensive software MSAA on CPU-only browsers
  var R = new T.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    powerPreference: 'default',
    stencil: false,
    preserveDrawingBuffer: false
  });

  var maxTexSize = (R.capabilities && R.capabilities.maxTextureSize) ? R.capabilities.maxTextureSize : 2048;
  var isWebGL2 = !!(R.capabilities && R.capabilities.isWebGL2);
  var hasDepthTex = isWebGL2 || !!R.extensions.get('WEBGL_depth_texture');

  // Detect GPU renderer string heuristically; default strictly to 128 MB max VRAM budget
  (function detectGPU() {
    try {
      var gl = R.getContext();
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        _gpuName = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || 'WebGL GPU');
      }
      var low = _gpuName.toLowerCase();
      if (/swiftshader|llvmpipe|software/.test(low)) {
        _isSoftwareGPU = true;
        _isNoVram = true;
        _autoBudgetMB = 128;
        quality = 'low';
      } else if (/rtx|radeon rx|apple m[1-9]|quadro|arc a7/.test(low)) {
        _isNoVram = false;
        _autoBudgetMB = 128; // Respect user's 128 MB default cap; user can select 512M/1G/2G in Quality modal
      } else {
        _isNoVram = true;
        _autoBudgetMB = 128;
        quality = 'low';
      }
    } catch (_) {}
  })();

  R.outputEncoding = T.sRGBEncoding;
  R.toneMapping = T.ACESFilmicToneMapping;
  R.toneMappingExposure = QUALITY_PRESETS[quality].exposure;
  R.physicallyCorrectLights = false;
  R.shadowMap.enabled = QUALITY_PRESETS[quality].shadows;
  R.shadowMap.type = T.PCFSoftShadowMap;
  R.shadowMap.autoUpdate = false;
  R.shadowMap.needsUpdate = false;
  var _shadowFrame = 0;

  var scene = new T.Scene();
  var cam = new T.PerspectiveCamera(58, 16 / 9, 0.14, 2800);

  scene.background = new T.Color(0xc4daf0);
  scene.fog = new T.Fog(0xc4daf0, 145, QUALITY_PRESETS[quality].fogFar);

  // Automatic VRAM Budget Scaler state (capped at 128 MB by default for low-VRAM GPUs)
  var vramState = {
    manualBudgetMB: 128, // 0 = auto, 128 = strict 128 MB VRAM max
    budgetMB: 128,
    usedMB: 0,
    texPoolMB: 0,
    shadowMB: 0,
    fboMB: 0,
    geomMB: 0,
    resScale: 1.0,
    effShadowSize: 0,
    effTexRes: 256,
    effPoolMB: 32,
    scalerLevel: 0, // 0 = full preset, 1 = slight step-down, 2 = strong step-down, 3 = safe low
    scaledNote: '',
    lastCheck: 0,
    slowStreak: 0
  };

  function getActiveBudgetMB() {
    return vramState.manualBudgetMB > 0 ? vramState.manualBudgetMB : _autoBudgetMB;
  }

  // Selective PMREM Environment Map (applied to glass, steel, glossy cab & human corneas!)
  var _envTex = null;
  function buildEnvMap() {
    var ec = document.createElement('canvas');
    ec.width = 256; ec.height = 128;
    var g = ec.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0.0, '#2e6ec4');
    gr.addColorStop(0.36, '#8abef0');
    gr.addColorStop(0.49, '#f6f9fd');
    gr.addColorStop(0.53, '#9a8f7e');
    gr.addColorStop(0.68, '#555b62');
    gr.addColorStop(1.0, '#202630');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = 'rgba(255,252,240,0.88)';
    g.beginPath(); g.arc(178, 30, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.68)';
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

  // Multi-Bounce Global Illumination Light Rig
  // 1) Sky/ground hemisphere fill
  var hemi = new T.HemisphereLight(0xe8f4ff, 0x766c5e, 1.05);
  scene.add(hemi);

  // 2) Key directional sun (up to 4096x4096 PCFSoftShadowMap on Ultra/Cinematic!)
  var sun = new T.DirectionalLight(0xfff4df, 1.32);
  sun.position.set(42, 78, 32);
  sun.castShadow = QUALITY_PRESETS[quality].shadows;
  sun.shadow.mapSize.set(QUALITY_PRESETS[quality].shadowSize, QUALITY_PRESETS[quality].shadowSize);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 220;
  var sd = 64;
  sun.shadow.camera.left = -sd;
  sun.shadow.camera.right = sd;
  sun.shadow.camera.top = sd;
  sun.shadow.camera.bottom = -sd;
  sun.shadow.bias = -0.00035;
  scene.add(sun);
  scene.add(sun.target);

  // 3) GI Warm Ground-Bounce Fill Light (simulates indirect sun scatter off asphalt/concrete)
  var giBounce = new T.DirectionalLight(0xffdcb8, 0.24);
  giBounce.position.set(-48, -18, -32);
  giBounce.castShadow = false;
  scene.add(giBounce);

  // 4) GI Cool Sky Rim Fill Light (reveals architectural depth & vellus skin silhouette)
  var giRim = new T.DirectionalLight(0xa6cbff, 0.22);
  giRim.position.set(-34, 42, -55);
  giRim.castShadow = false;
  scene.add(giRim);

  // Atmospheric Sky Dome Shader (Mie scatter + drifting volumetric clouds + pinpoint twinkling stars)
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

  var skyDome = new T.Mesh(new T.SphereGeometry(2350, 24, 14), skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // ---------- Dynamic Texture Streaming Pool (LRU + Distance Priority + Frame-Sliced Upload) ----------
  var texPool = {
    entries: {}, // id -> { tex, bytes, res, lastUsed, priority, genFn, onReady, onEvict, pending }
    queue: [],
    totalBytes: 0,
    count: 0,
    uploadsThisSession: 0,
    evictions: 0
  };

  function texBytes(w, h) {
    return Math.round(w * h * 4 * 1.33); // RGBA + mip chain estimate
  }

  function evictPoolIfNeeded(budgetBytes) {
    if (texPool.totalBytes <= budgetBytes) return;
    var list = [];
    for (var k in texPool.entries) {
      var e = texPool.entries[k];
      if (e.tex && !e.staticRef) list.push(e);
    }
    list.sort(function(a, b) {
      // Evict lowest priority first, then oldest LRU timestamp
      if (Math.abs(a.priority - b.priority) > 25) return a.priority - b.priority;
      return a.lastUsed - b.lastUsed;
    });
    for (var i = 0; i < list.length && texPool.totalBytes > budgetBytes * 0.85; i++) {
      var victim = list[i];
      if (victim.onEvict) { try { victim.onEvict(victim.tex); } catch (_) {} }
      if (victim.tex && victim.tex.dispose) victim.tex.dispose();
      texPool.totalBytes -= victim.bytes;
      texPool.count = Math.max(0, texPool.count - 1);
      victim.tex = null;
      victim.bytes = 0;
      victim.res = 0;
      texPool.evictions++;
    }
  }

  function registerStreamTex(id, opts) {
    var existing = texPool.entries[id];
    if (existing) return existing;
    var entry = {
      id: id,
      tex: null,
      bytes: 0,
      res: 0,
      lastUsed: performance.now(),
      priority: opts.priority || 50,
      genFn: opts.genFn,
      onReady: opts.onReady,
      onEvict: opts.onEvict,
      repeatX: opts.repeatX || 1,
      repeatY: opts.repeatY || 1,
      pending: false,
      baseRes: opts.baseRes || 256
    };
    texPool.entries[id] = entry;
    return entry;
  }

  function requestStreamTex(id, distToCam) {
    var e = texPool.entries[id];
    if (!e) return null;
    e.lastUsed = performance.now();
    e.priority = Math.max(1, 500 - Math.min(480, distToCam || 0));
    var targetRes = Math.min(e.baseRes || 512, vramState.effTexRes);
    if (e.tex && e.res >= targetRes) return e.tex;
    if (!e.pending) {
      e.pending = true;
      texPool.queue.push(e);
    }
    return e.tex;
  }

  function trackDirectTex(id, tex, w, h) {
    var b = texBytes(w || 128, h || 128);
    if (texPool.entries[id]) {
      texPool.totalBytes -= texPool.entries[id].bytes;
    } else {
      texPool.count++;
    }
    texPool.entries[id] = {
      id: id, tex: tex, bytes: b, res: Math.max(w || 128, h || 128),
      lastUsed: performance.now(), priority: 999, staticRef: true, pending: false
    };
    texPool.totalBytes += b;
  }

  function tickTexStream() {
    var budgetBytes = Math.max(16, vramState.effPoolMB) * 1048576;
    if (texPool.queue.length) {
      texPool.queue.sort(function(a, b) { return b.priority - a.priority; });
      var t0 = performance.now();
      var done = 0;
      while (texPool.queue.length && done < 2 && (performance.now() - t0) < 2.2) {
        var e = texPool.queue.shift();
        e.pending = false;
        if (!e.genFn) continue;
        var res = Math.min(e.baseRes || 512, vramState.effTexRes);
        if (e.tex && e.res === res) continue;
        try {
          var cv = e.genFn(res);
          var newTex = new T.CanvasTexture(cv);
          newTex.encoding = T.sRGBEncoding;
          newTex.anisotropy = Math.min((QUALITY_PRESETS[quality] || QUALITY_PRESETS.balanced).aniso, R.capabilities.getMaxAnisotropy() || 4);
          if (e.repeatX > 1 || e.repeatY > 1) {
            newTex.wrapS = newTex.wrapT = T.RepeatWrapping;
            newTex.repeat.set(e.repeatX, e.repeatY);
          }
          if (e.tex) {
            texPool.totalBytes -= e.bytes;
            if (e.tex.dispose) e.tex.dispose();
          } else {
            texPool.count++;
          }
          e.tex = newTex;
          e.res = res;
          e.bytes = texBytes(cv.width, cv.height);
          texPool.totalBytes += e.bytes;
          texPool.uploadsThisSession++;
          if (e.onReady) e.onReady(newTex, res);
        } catch (_) {}
        done++;
      }
    }
    evictPoolIfNeeded(budgetBytes);
    vramState.texPoolMB = +(texPool.totalBytes / 1048576).toFixed(1);
  }

  G.PM_TEX_STREAM = {
    register: registerStreamTex,
    request: requestStreamTex,
    trackDirect: trackDirectTex,
    tick: tickTexStream,
    getStats: function() {
      return {
        count: texPool.count,
        mb: +(texPool.totalBytes / 1048576).toFixed(1),
        poolLimitMB: vramState.effPoolMB,
        queued: texPool.queue.length,
        uploads: texPool.uploadsThisSession,
        evictions: texPool.evictions,
        targetRes: vramState.effTexRes
      };
    }
  };

  // ---------- Lightweight Screen-Space Post-Processing Pipeline (SSAO + Bloom + FXAA + TAA + RCAS) ----------
  var postOk = true;
  var rtScene = null, rtHistA = null, rtHistB = null;
  var postScene = new T.Scene();
  var postCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  var histIdx = 0;

  var postUniforms = {
    tColor:   { value: null },
    tDepth:   { value: null },
    tHistory: { value: null },
    uHasDepth:{ value: 0.0 },
    uRes:     { value: new T.Vector2(1280, 720) },
    uAO:      { value: 0.0 },
    uBloom:   { value: 0.0 },
    uAAMode:  { value: 0.0 }, // 0=off, 1=FXAA, 2=TAA+CAS, 3=SSAA+TAA+CAS
    uFirst:   { value: 1.0 },
    uNear:    { value: 0.14 },
    uFar:     { value: 2800.0 },
    uVig:     { value: 0.0 },
    uExposure:{ value: 1.07 },
    uOutput:  { value: 0.0 }
  };

  var postMat = new T.ShaderMaterial({
    uniforms: postUniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: [
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv;',
      '  gl_Position = vec4(position.xy, 0.0, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D tColor;',
      'uniform sampler2D tDepth;',
      'uniform sampler2D tHistory;',
      'uniform float uHasDepth;',
      'uniform vec2 uRes;',
      'uniform float uAO;',
      'uniform float uBloom;',
      'uniform float uAAMode;',
      'uniform float uFirst;',
      'uniform float uNear;',
      'uniform float uFar;',
      'uniform float uVig;',
      'varying vec2 vUv;',
      'float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }',
      'float linDepth(float d) {',
      '  float z = d * 2.0 - 1.0;',
      '  return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));',
      '}',
      'vec3 sampleFXAA(vec2 uv, vec2 px) {',
      '  vec3 cM = texture2D(tColor, uv).rgb;',
      '  float lM = luma(cM);',
      '  float lNW = luma(texture2D(tColor, uv + vec2(-1.0, -1.0) * px).rgb);',
      '  float lNE = luma(texture2D(tColor, uv + vec2( 1.0, -1.0) * px).rgb);',
      '  float lSW = luma(texture2D(tColor, uv + vec2(-1.0,  1.0) * px).rgb);',
      '  float lSE = luma(texture2D(tColor, uv + vec2( 1.0,  1.0) * px).rgb);',
      '  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));',
      '  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));',
      '  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));',
      '  float dirRed = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);',
      '  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirRed);',
      '  dir = clamp(dir * rcp, vec2(-6.0), vec2(6.0)) * px;',
      '  vec3 rA = 0.5 * (texture2D(tColor, uv + dir * (1.0/3.0 - 0.5)).rgb + texture2D(tColor, uv + dir * (2.0/3.0 - 0.5)).rgb);',
      '  vec3 rB = rA * 0.5 + 0.25 * (texture2D(tColor, uv + dir * -0.5).rgb + texture2D(tColor, uv + dir * 0.5).rgb);',
      '  float lB = luma(rB);',
      '  return (lB < lMin || lB > lMax) ? rA : rB;',
      '}',
      'void main() {',
      '  vec2 px = 1.0 / max(uRes, vec2(1.0));',
      '  vec3 col = (uAAMode >= 0.5) ? sampleFXAA(vUv, px) : texture2D(tColor, vUv).rgb;',
      '  // Depth-aware SSAO (falls back to micro-luma cavity AO if depth texture unsupported)',
      '  if (uAO > 0.01) {',
      '    float ao = 1.0;',
      '    if (uHasDepth > 0.5) {',
      '      float dc = linDepth(texture2D(tDepth, vUv).r);',
      '      if (dc < 180.0) {',
      '        float occ = 0.0;',
      '        float rad = clamp(2.6 / max(dc, 1.5), 1.0, 5.5);',
      '        vec2 offs[8];',
      '        offs[0] = vec2( 1.0,  0.0); offs[1] = vec2(-1.0,  0.0);',
      '        offs[2] = vec2( 0.0,  1.0); offs[3] = vec2( 0.0, -1.0);',
      '        offs[4] = vec2( 0.7,  0.7); offs[5] = vec2(-0.7,  0.7);',
      '        offs[6] = vec2( 0.7, -0.7); offs[7] = vec2(-0.7, -0.7);',
      '        for (int i = 0; i < 8; i++) {',
      '          float ds = linDepth(texture2D(tDepth, vUv + offs[i] * px * rad).r);',
      '          float diff = dc - ds;',
      '          if (diff > 0.08 && diff < 3.6) occ += smoothstep(3.6, 0.2, diff);',
      '        }',
      '        float fade = 1.0 - smoothstep(90.0, 180.0, dc);',
      '        ao = 1.0 - clamp((occ / 8.0) * 0.52 * uAO * fade, 0.0, 0.44);',
      '      }',
      '    } else {',
      '      float lm = luma(col);',
      '      float la = 0.25 * (luma(texture2D(tColor, vUv + vec2(px.x*2.0, 0.0)).rgb) + luma(texture2D(tColor, vUv - vec2(px.x*2.0, 0.0)).rgb) + luma(texture2D(tColor, vUv + vec2(0.0, px.y*2.0)).rgb) + luma(texture2D(tColor, vUv - vec2(0.0, px.y*2.0)).rgb));',
      '      ao = 1.0 - clamp((la - lm) * 0.85 * uAO, 0.0, 0.22);',
      '    }',
      '    col *= ao;',
      '  }',
      '  // Subtle bright highlight bloom / GI bounce glow',
      '  if (uBloom > 0.01) {',
      '    vec3 bSum = vec3(0.0);',
      '    vec2 bo[4];',
      '    bo[0] = vec2(3.5, 2.5); bo[1] = vec2(-3.5, 2.5); bo[2] = vec2(3.5, -2.5); bo[3] = vec2(-3.5, -2.5);',
      '    for (int i = 0; i < 4; i++) {',
      '      vec3 s = texture2D(tColor, vUv + bo[i] * px).rgb;',
      '      bSum += max(s - vec3(0.76), vec3(0.0));',
      '    }',
      '    col += bSum * 0.25 * uBloom * 0.65;',
      '  }',
      '  // FSR1-inspired RCAS contrast-adaptive sharpening (TAA+CAS & SSAA+TAA)',
      '  if (uAAMode >= 1.5) {',
      '    vec3 cN = texture2D(tColor, vUv + vec2(0.0, -px.y)).rgb;',
      '    vec3 cS = texture2D(tColor, vUv + vec2(0.0,  px.y)).rgb;',
      '    vec3 cW = texture2D(tColor, vUv + vec2(-px.x, 0.0)).rgb;',
      '    vec3 cE = texture2D(tColor, vUv + vec2( px.x, 0.0)).rgb;',
      '    vec3 sharp = col + (col - 0.25 * (cN + cS + cW + cE)) * (uAAMode >= 2.5 ? 0.30 : 0.22);',
      '    col = clamp(sharp, min(min(cN, cS), min(cW, cE)) * 0.92, max(max(cN, cS), max(cW, cE)) * 1.06 + 0.02);',
      '  }',
      '  // Neighborhood-clamped TAA temporal accumulation (anti-shimmer, zero heavy ghosting)',
      '  if (uAAMode >= 1.5 && uFirst < 0.5) {',
      '    vec3 prev = texture2D(tHistory, vUv).rgb;',
      '    vec3 cN2 = texture2D(tColor, vUv + vec2(0.0, -px.y)).rgb;',
      '    vec3 cS2 = texture2D(tColor, vUv + vec2(0.0,  px.y)).rgb;',
      '    vec3 cW2 = texture2D(tColor, vUv + vec2(-px.x, 0.0)).rgb;',
      '    vec3 cE2 = texture2D(tColor, vUv + vec2( px.x, 0.0)).rgb;',
      '    vec3 mn = min(col, min(min(cN2, cS2), min(cW2, cE2)));',
      '    vec3 mx = max(col, max(max(cN2, cS2), max(cW2, cE2)));',
      '    prev = clamp(prev, mn, mx);',
      '    col = mix(col, prev, uAAMode >= 2.5 ? 0.22 : 0.16);',
      '  }',
      '  // Gentle cinematic lens vignette',
      '  if (uVig > 0.01) {',
      '    vec2 dv = vUv - 0.5;',
      '    col *= 1.0 - dot(dv, dv) * uVig;',
      '  }',
      '  // ACES filmic tone mapping + sRGB encoding when rendering post-process directly to screen (balanced/high)',
      '  if (uOutput > 0.5) {',
      '    col *= uExposure;',
      '    col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);',
      '    col = pow(col, vec3(1.0 / 2.2));',
      '  }',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });

  var postQuad = new T.Mesh(new T.PlaneGeometry(2, 2), postMat);
  postQuad.frustumCulled = false;
  postScene.add(postQuad);

  var blitMat = new T.MeshBasicMaterial({ map: null, depthTest: false, depthWrite: false });
  var blitScene = new T.Scene();
  blitScene.add(new T.Mesh(new T.PlaneGeometry(2, 2), blitMat));

  var _firstPostFrame = true;
  function disposeRTs() {
    if (rtScene) { if (rtScene.depthTexture) rtScene.depthTexture.dispose(); rtScene.dispose(); rtScene = null; }
    if (rtHistA) { rtHistA.dispose(); rtHistA = null; }
    if (rtHistB) { rtHistB.dispose(); rtHistB = null; }
  }

  function ensureRTs(w, h) {
    var p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.balanced;
    if (p.aaMode === 0 && p.ao <= 0.01 && p.bloom <= 0.01) {
      disposeRTs();
      vramState.fboMB = 0;
      return;
    }
    var rw = Math.max(64, Math.min(maxTexSize, Math.floor(w)));
    var rh = Math.max(64, Math.min(maxTexSize, Math.floor(h)));
    var needHist = p.aaMode >= 2;
    if (rtScene && rtScene.width === rw && rtScene.height === rh && (!!rtHistA === needHist)) return;
    disposeRTs();
    try {
      var opts = {
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
        format: T.RGBAFormat,
        stencilBuffer: false,
        depthBuffer: true
      };
      rtScene = new T.WebGLRenderTarget(rw, rh, opts);
      if (hasDepthTex) {
        var dt = new T.DepthTexture(rw, rh);
        dt.type = T.UnsignedShortType;
        rtScene.depthTexture = dt;
      }
      if (needHist) {
        var ho = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, depthBuffer: false, stencilBuffer: false };
        rtHistA = new T.WebGLRenderTarget(rw, rh, ho);
        rtHistB = new T.WebGLRenderTarget(rw, rh, ho);
      }
      postUniforms.uRes.value.set(rw, rh);
      _firstPostFrame = true;
      var fboBytes = rw * rh * 4 * (hasDepthTex ? 1.5 : 1.0) * (rtHistA ? 3.0 : 1.0);
      vramState.fboMB = +(fboBytes / 1048576).toFixed(1);
    } catch (_) {
      postOk = false;
      disposeRTs();
      vramState.fboMB = 0;
    }
  }

  function computeEffectiveParams() {
    var p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.balanced;
    var activeBudget = getActiveBudgetMB();
    var is128 = activeBudget <= 160;
    var lvl = vramState.scalerLevel;
    var scaleMul = lvl === 0 ? 1.0 : lvl === 1 ? 0.85 : lvl === 2 ? 0.72 : 0.62;
    var effResScale = Math.max(0.55, +(p.resScale * scaleMul).toFixed(2));
    var effShadow = p.shadows ? Math.min(maxTexSize, p.shadowSize) : 0;
    if (is128 && effShadow > 512) effShadow = 512;
    else if (lvl === 1 && effShadow > 2048) effShadow = 2048;
    else if (lvl === 2 && effShadow > 1024) effShadow = 1024;
    else if (lvl >= 3 && effShadow > 512) effShadow = 512;
    var effTexRes = p.texRes;
    if (is128 && effTexRes > 256) effTexRes = 256;
    if (lvl === 1 && effTexRes > 256) effTexRes = 256;
    else if (lvl >= 2 && effTexRes > 128) effTexRes = 128;
    var effPoolMB = is128
      ? Math.max(16, Math.min(32, p.texPoolMB * scaleMul))
      : Math.max(24, Math.min(activeBudget * 0.62, p.texPoolMB * scaleMul));

    vramState.budgetMB = activeBudget;
    vramState.resScale = effResScale;
    vramState.effShadowSize = effShadow;
    vramState.effTexRes = effTexRes;
    vramState.effPoolMB = Math.round(effPoolMB);
    vramState.shadowMB = effShadow > 0 ? +((effShadow * effShadow * 4) / 1048576).toFixed(1) : 0;
    return { p: p, effResScale: effResScale, effShadow: effShadow };
  }

  function resize() {
    if (!shell) return;
    var r = shell.getBoundingClientRect();
    var eff = computeEffectiveParams();
    var w = Math.max(1, r.width);
    var h = Math.max(1, r.height);
    var effDpr = Math.min(window.devicePixelRatio || 1, eff.p.dpr) * eff.effResScale;
    R.setPixelRatio(Math.max(0.5, effDpr));
    R.setSize(w, h, false);
    cam.aspect = (w / h) || 1.78;
    cam.updateProjectionMatrix();
    var bufW = Math.floor(w * Math.max(0.5, effDpr));
    var bufH = Math.floor(h * Math.max(0.5, effDpr));
    var needPost = eff.p.aaMode > 0 || eff.p.ao > 0.01 || eff.p.bloom > 0.01;
    if (postOk && needPost) {
      ensureRTs(bufW, bufH);
    } else if (typeof disposeRTs === 'function') {
      disposeRTs();
      vramState.fboMB = 0;
    }
  }
  window.addEventListener('resize', resize);

  function applyShadowSize(sz) {
    if (sz <= 0) {
      sun.castShadow = false;
      R.shadowMap.enabled = false;
      if (sun.shadow && sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      return;
    }
    sun.castShadow = true;
    R.shadowMap.enabled = true;
    if (sun.shadow && sun.shadow.mapSize.x !== sz) {
      sun.shadow.mapSize.set(sz, sz);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      R.shadowMap.needsUpdate = true;
    }
  }

  function setQuality(q) {
    if (!QUALITY_PRESETS[q]) return;
    quality = q;
    vramState.scalerLevel = 0;
    vramState.scaledNote = '';
    vramState.slowStreak = 0;
    vramState.upStreak = 0;
    var eff = computeEffectiveParams();
    var p = eff.p;
    R.toneMappingExposure = p.exposure;
    skyUniforms.cloudAmt.value = p.clouds;
    applyShadowSize(eff.effShadow);
    scene.fog.far = p.fogFar;
    postUniforms.uAO.value = p.ao;
    postUniforms.uBloom.value = p.bloom;
    postUniforms.uAAMode.value = p.aaMode;
    postUniforms.uVig.value = (q === 'cinematic') ? 0.32 : (q === 'ultra' ? 0.14 : 0.0);
    _firstPostFrame = true;
    resize();
    if (p.shadows) R.shadowMap.needsUpdate = true;
  }

  function setVramBudgetMB(mb) {
    vramState.manualBudgetMB = Number(mb) || 0;
    vramState.scalerLevel = 0;
    vramState.scaledNote = '';
    vramState.upStreak = 0;
    var eff = computeEffectiveParams();
    applyShadowSize(eff.effShadow);
    resize();
  }

  function updateVramAndScale(fps, nowMs) {
    if (nowMs - vramState.lastCheck < 900) return;
    vramState.lastCheck = nowMs;

    var info = R.info || {};
    var mem = info.memory || {};
    var geomEst = ((mem.geometries || 0) * 0.12);
    var rawTexEst = Math.max(vramState.texPoolMB, (mem.textures || 0) * 0.45);
    var totalMB = geomEst + rawTexEst + vramState.shadowMB + vramState.fboMB + 6.0;
    vramState.geomMB = +geomEst.toFixed(1);
    vramState.usedMB = +totalMB.toFixed(1);
    vramState.budgetMB = getActiveBudgetMB();

    var changed = false;
    if (totalMB > vramState.budgetMB * 0.88 && vramState.scalerLevel < 3) {
      vramState.scalerLevel++;
      vramState.upStreak = 0;
      vramState.scaledNote = 'VRAM auto-scale L' + vramState.scalerLevel;
      changed = true;
    } else if (totalMB < vramState.budgetMB * 0.42 && vramState.scalerLevel > 0 && fps > 50) {
      vramState.upStreak = (vramState.upStreak || 0) + 1;
      if (vramState.upStreak >= 4) {
        vramState.scalerLevel--;
        vramState.upStreak = 0;
        vramState.scaledNote = vramState.scalerLevel ? ('VRAM auto-scale L' + vramState.scalerLevel) : '';
        changed = true;
      }
    } else if ((fps < 22 && quality !== 'low') || (fps < 18 && (quality === 'cinematic' || quality === 'ultra'))) {
      vramState.upStreak = 0;
      vramState.slowStreak++;
      if (vramState.slowStreak >= 6 && vramState.scalerLevel < 2 && !/swiftshader|llvmpipe/i.test(_gpuName)) {
        vramState.scalerLevel++;
        vramState.scaledNote = 'FPS auto-scale L' + vramState.scalerLevel;
        vramState.slowStreak = 0;
        changed = true;
      }
    } else {
      vramState.upStreak = 0;
      vramState.slowStreak = Math.max(0, vramState.slowStreak - 1);
    }

    if (changed) {
      var eff = computeEffectiveParams();
      applyShadowSize(eff.effShadow);
      resize();
      if (G.PM_TEX_STREAM) G.PM_TEX_STREAM.tick();
    }
  }

  var _sceneCalls = 0, _sceneTris = 0;
  function renderFrame() {
    tickTexStream();
    var p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.balanced;
    var usePost = postOk && rtScene && (p.aaMode > 0 || p.ao > 0.01 || p.bloom > 0.01);
    if (!usePost) {
      R.setRenderTarget(null);
      R.render(scene, cam);
      _sceneCalls = (R.info.render && R.info.render.calls) || 0;
      _sceneTris = (R.info.render && R.info.render.triangles) || 0;
      return;
    }
    try {
      R.setRenderTarget(rtScene);
      R.render(scene, cam);
      _sceneCalls = (R.info.render && R.info.render.calls) || 0;
      _sceneTris = (R.info.render && R.info.render.triangles) || 0;

      var useTaa = !!(rtHistA && rtHistB && p.aaMode >= 2);
      postUniforms.tColor.value = rtScene.texture;
      postUniforms.tDepth.value = rtScene.depthTexture || null;
      postUniforms.uHasDepth.value = rtScene.depthTexture ? 1.0 : 0.0;
      postUniforms.uAO.value = p.ao;
      postUniforms.uBloom.value = p.bloom;
      postUniforms.uAAMode.value = p.aaMode;
      postUniforms.uFirst.value = _firstPostFrame ? 1.0 : 0.0;
      postUniforms.uNear.value = cam.near;
      postUniforms.uFar.value = cam.far;
      if (postUniforms.uExposure) postUniforms.uExposure.value = R.toneMappingExposure;
      if (postUniforms.uOutput) postUniforms.uOutput.value = useTaa ? 0.0 : 1.0;

      if (useTaa) {
        var readH = histIdx === 0 ? rtHistA : rtHistB;
        var writeH = histIdx === 0 ? rtHistB : rtHistA;
        postUniforms.tHistory.value = readH.texture;
        R.setRenderTarget(writeH);
        R.render(postScene, postCam);
        blitMat.map = writeH.texture;
        R.setRenderTarget(null);
        R.render(blitScene, postCam);
        histIdx = 1 - histIdx;
        _firstPostFrame = false;
      } else {
        R.setRenderTarget(null);
        R.render(postScene, postCam);
      }
    } catch (_) {
      disposeRTs();
      vramState.fboMB = 0;
      R.setRenderTarget(null);
      R.render(scene, cam);
    }
  }

  // Initial preset sync
  setQuality(quality);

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
    trackDirectTex('cnv_' + w + 'x' + h + '_' + Math.random().toString(36).slice(2, 7), t, w, h);
    return { cnv: c, tex: t, repaint: function() { fn(c.getContext('2d')); t.needsUpdate = true; } };
  }

  // Authentic tricolor circular Pune Metro roundel logo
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
    [0.0,  0x060914, 0x10182b, 0x0d1424, 0.08, 0.34, 0.12, 1.0],
    [5.2,  0x080d1d, 0x162038, 0x121a2e, 0.10, 0.38, 0.15, 0.92],
    [6.3,  0x354d82, 0xf2a56b, 0xe8ad7a, 0.72, 0.72, 0.25, 0.2],
    [7.8,  0x3878c9, 0xc9dff2, 0xc6dcf0, 1.25, 1.00, 0.55, 0.0],
    [12.0, 0x2d6ec4, 0xc8e2f6, 0xc8e0f4, 1.40, 1.06, 0.88, 0.0],
    [16.2, 0x3b7bc8, 0xd1e2ef, 0xccdce8, 1.28, 1.02, 0.52, 0.0],
    [17.8, 0x454678, 0xee9564, 0xd48b6c, 0.85, 0.74, 0.22, 0.15],
    [19.1, 0x161c36, 0x3f375c, 0x2a2740, 0.22, 0.46, 0.10, 0.72],
    [20.4, 0x060914, 0x10182b, 0x0d1424, 0.08, 0.34, 0.10, 1.0],
    [24.0, 0x060914, 0x10182b, 0x0d1424, 0.08, 0.34, 0.12, 1.0]
  ];
  var _c1 = new T.Color(), _c2 = new T.Color(), _cTop = new T.Color(), _cHor = new T.Color(), _cFog = new T.Color();

  var _lastSkyTimeMs = 0;
  function updateSky(tSec, under, camPos) {
    skyDome.position.copy(camPos);
    var nowSky = performance.now();
    if (quality !== 'low' || nowSky - _lastSkyTimeMs > 250) {
      _lastSkyTimeMs = nowSky;
      skyUniforms.timeSec.value = nowSky * 0.001;
    }
    var p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.balanced;
    if (under) {
      skyDome.visible = false;
      scene.background.setHex(0x0b0c12);
      scene.fog.color.setHex(0x0b0c12);
      scene.fog.near = 25;
      scene.fog.far = 210;
      sun.intensity = 0.05;
      hemi.intensity = 0.32;
      giBounce.intensity = 0.04 * p.gi;
      giRim.intensity = 0.08 * p.gi;
      return { nightAmt: 1.0, sunInt: 0.05 };
    }
    skyDome.visible = true;
    scene.fog.near = 145;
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
    hemi.intensity = hemiI * (0.88 + 0.16 * p.gi);
    // Multi-bounce GI fill lights scale smoothly with preset GI strength
    giBounce.intensity = (1.0 - night * 0.85) * 0.34 * p.gi;
    giRim.intensity = (0.28 + night * 0.18) * p.gi;
    giBounce.color.copy(_c1).lerp(_c2.setHex(0xd4b692), 0.55);

    return { nightAmt: night, sunInt: sunI };
  }

  var _lastSunAx = -99999, _lastSunAz = -99999;
  function updateSunAnchor(targetZ, targetX) {
    if (!sun.castShadow) return;
    var ax = Math.round((targetX || 0) / 8) * 8;
    var az = Math.round(targetZ / 8) * 8;
    if (az !== _lastSunAz || ax !== _lastSunAx) {
      _lastSunAz = az;
      _lastSunAx = ax;
      sun.position.set(ax + 42, 78, az + 32);
      sun.target.position.set(ax - 2, -6, az - 10);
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

  function getRenderStats() {
    var info = R.info || {};
    var p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.balanced;
    return {
      quality: quality,
      label: p.label,
      aa: p.aa.toUpperCase().replace('_', '+'),
      gi: p.gi > 0.35,
      ao: p.ao > 0.05 && postOk,
      bloom: p.bloom > 0.01 && postOk,
      shadowSize: vramState.effShadowSize,
      resScalePct: Math.round(vramState.resScale * 100),
      vramUsedMB: vramState.usedMB,
      vramBudgetMB: vramState.budgetMB,
      texPoolMB: vramState.texPoolMB,
      texPoolCount: texPool.count,
      texPoolLimitMB: vramState.effPoolMB,
      scalerLevel: vramState.scalerLevel,
      scaledNote: vramState.scaledNote,
      drawCalls: _sceneCalls || (info.render && info.render.calls) || 0,
      triangles: _sceneTris || (info.render && info.render.triangles) || 0,
      gpuName: _gpuName,
      manualBudgetMB: vramState.manualBudgetMB,
      hasDepthTex: hasDepthTex,
      isNoVram: _isNoVram,
      isSoftwareGPU: _isSoftwareGPU
    };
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
    renderFrame: renderFrame,
    updateVramAndScale: updateVramAndScale,
    getRenderStats: getRenderStats,
    getEnvMap: function() { return _envTex; },
    isNoVram: function() { return _isNoVram; },
    isSoftwareGPU: function() { return _isSoftwareGPU; },
    setQuality: setQuality,
    setVramBudgetMB: setVramBudgetMB,
    getQuality: function() { return quality; },
    getPreset: function() { return QUALITY_PRESETS[quality] || QUALITY_PRESETS.balanced; },
    PRESETS: QUALITY_PRESETS,
    resize: resize
  };
})(window);
