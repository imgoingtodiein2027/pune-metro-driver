// ---------- Ultra-Realistic Anatomical Human Rig (Male/Female Player & Crowd), Denim/Fabric Textures & Voice Dispatch ----------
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

  function headGeo() {
    return geo('head_real', function() {
      var g = new T.SphereGeometry(0.114, 20, 16);
      var a = g.attributes.position;
      for (var k = 0; k < a.count; k++) {
        var x = a.getX(k), y = a.getY(k), z = a.getZ(k);
        var jaw = y < -0.01 ? 0.94 + y * 2.1 : (y > 0.04 ? 0.96 - (y - 0.04) * 0.4 : 1.0);
        var chinZ = (y < -0.035 && z > 0.02) ? (-y - 0.035) * 0.22 : 0;
        var browZ = (y > 0.015 && y < 0.05 && z > 0.07) ? 0.006 : 0;
        var nose = z > 0.075 ? Math.max(0, 1 - Math.hypot(x * 1.15, y + 0.012) / 0.034) * 0.022 : 0;
        a.setXYZ(k, x * 0.89 * jaw, y * 1.16, z * (y < -0.02 ? 0.92 : 0.98) + nose + chinZ + browZ);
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
    // Soft thigh fade & lower hem shadow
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

  function skinMat(c) {
    var k = 'sk2_' + c;
    if (mats[k]) return mats[k];
    return mats[k] = new T.MeshLambertMaterial({ color: c });
  }

  // High-detail 512x512 SphereGeometry UV face texture (+Z front is u = 0.25 -> x = 128)
  function faceMat(c, hairCol, isFemale) {
    var k = 'fc2_' + c + '_' + hairCol + (isFemale ? '_f' : '_m');
    if (mats[k]) return mats[k];
    var cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    var g = cv.getContext('2d');
    g.fillStyle = c;
    g.fillRect(0, 0, 512, 512);

    // Subtle facial tonal gradient (forehead, cheeks, under-jaw shadow)
    var cheekG = g.createRadialGradient(256, 256, 20, 256, 256, 256);
    cheekG.addColorStop(0, 'rgba(255,255,255,0.04)');
    cheekG.addColorStop(1, 'rgba(0,0,0,0.10)');
    g.fillStyle = cheekG;
    g.fillRect(0, 0, 512, 512);

    // Back & top scalp base paint matching hair color so zero scalp seams show
    g.fillStyle = hairCol;
    g.fillRect(0, 0, 512, 162);
    g.fillRect(216, 150, 296, 165);
    g.fillRect(0, 150, 40, 165);

    var cx = 128; // +Z face center
    // Soft cheek contour & bridge shading
    g.fillStyle = 'rgba(0,0,0,0.06)';
    g.beginPath(); g.ellipse(cx, 266, 7, 22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(175,85,72,0.08)';
    g.beginPath();
    g.arc(cx - 34, 276, 16, 0, Math.PI * 2);
    g.arc(cx + 34, 276, 16, 0, Math.PI * 2);
    g.fill();

    // Eyes & eyebrows
    [-24, 24].forEach(function(dx) {
      var ex = cx + dx;
      // Eyebrow
      g.fillStyle = hairCol;
      g.beginPath();
      g.ellipse(ex, 214, 14, isFemale ? 3.0 : 4.0, dx > 0 ? 0.08 : -0.08, 0, Math.PI * 2);
      g.fill();
      // Eyelid crease & lash line
      g.fillStyle = 'rgba(35,20,14,0.35)';
      g.beginPath(); g.ellipse(ex, 232, 11, 6.2, 0, Math.PI, Math.PI * 2); g.fill();
      // Sclera
      g.fillStyle = '#f5f2ed';
      g.beginPath(); g.ellipse(ex, 236, 10.5, 5.4, 0, 0, Math.PI * 2); g.fill();
      // Iris & Pupil
      g.fillStyle = '#332016';
      g.beginPath(); g.arc(ex, 236, 5.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#120b08';
      g.beginPath(); g.arc(ex, 236, 2.7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex - 1.6, 234.2, 1.4, 0, Math.PI * 2); g.fill();
    });

    // Subtle nostrils
    g.fillStyle = 'rgba(40,20,15,0.22)';
    g.beginPath();
    g.arc(cx - 5, 282, 2.4, 0, Math.PI * 2);
    g.arc(cx + 5, 282, 2.4, 0, Math.PI * 2);
    g.fill();

    // Natural calm mouth
    g.fillStyle = isFemale ? '#9c5250' : '#854c46';
    g.beginPath();
    g.moveTo(cx - 16, 306);
    g.quadraticCurveTo(cx, 303, cx + 16, 306);
    g.quadraticCurveTo(cx, 313, cx - 16, 306);
    g.fill();
    g.strokeStyle = 'rgba(45,18,16,0.45)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(cx - 15, 306);
    g.quadraticCurveTo(cx, 308, cx + 15, 306);
    g.stroke();

    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    return mats[k] = new T.MeshLambertMaterial({ map: tex });
  }

  function shoeMat(c) {
    var k = 'sh_' + c;
    if (mats[k]) return mats[k];
    var cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    var g = cv.getContext('2d');
    g.fillStyle = c;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#e8eaee'; // Clean white midsole trim (matching image.png & image_2.png sneakers!)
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

  var HAIR_COLORS = ['#1d1612', '#38261a', '#4e3524', '#271e18'];

  function person(p, x, y, z, n, type, playerPreset, isSeated) {
    var s = D.PASSENGER_STYLES[n % D.PASSENGER_STYLES.length];
    var tp = type || null;
    var pal = tp ? tp.pal[Math.floor(D.hashSeed(n * 4.7) * tp.pal.length) % tp.pal.length] : null;
    var topCol = playerPreset ? playerPreset.top : (pal ? pal[0] : s.top);
    var lowCol = playerPreset ? playerPreset.bottom : (pal ? pal[1] : s.bottom);
    var skinCol = playerPreset ? playerPreset.skin : s.skin;
    var shoeCol = playerPreset ? playerPreset.shoe : (s.shoe || '#26282e');
    var top = clothMat(topCol);
    var low = denimMat(lowCol);
    var sk = skinMat(skinCol);
    var isElderly = !playerPreset && tp === D.NPC_TYPES.elderly;
    var hairCol = playerPreset ? playerPreset.hair : (isElderly || (n % 9 === 0) ? '#7a756f' : HAIR_COLORS[n % HAIR_COLORS.length]);
    var hair = E.M(hairCol, { rough: 0.85 });

    var woman = playerPreset
      ? (playerPreset.gender === 'female')
      : (tp ? (tp === D.NPC_TYPES.shopper || tp === D.NPC_TYPES.elderly ? D.hashSeed(n * 2.71) > 0.42 : D.hashSeed(n * 1.93) > 0.52) : !!s.w);

    var fullSleeve = playerPreset ? !!playerPreset.fullSleeve : (D.hashSeed(n * 3.17) > 0.42);

    var lod = new T.LOD();
    var g = new T.Group();
    var far = new T.Group();
    var J = { leg: [], knee: [], arm: [], elbow: [] };

    // Sleek Anatomical Torso (no boxy pads or sticking ball joints!)
    var torsoKey = woman ? 'torso_f_v3' : 'torso_m_v3';
    var torsoPts = woman
      ? [[0,0],[0.132,0],[0.122,0.13],[0.115,0.25],[0.148,0.40],[0.155,0.49],[0.115,0.55],[0.052,0.58],[0,0.59]]
      : [[0,0],[0.142,0],[0.138,0.16],[0.160,0.38],[0.172,0.49],[0.128,0.555],[0.056,0.59],[0,0.60]];
    var torso = msh(g, lathe(torsoKey, torsoPts), top, 0, 0.89, 0);
    torso.scale.set(1.0, 1.0, woman ? 0.61 : 0.65);

    // Crew-neck collar rim + natural neck
    msh(g, lathe('neck_v3', [[0.046,0],[0.042,0.115]]), sk, 0, 1.465, 0);
    var hM = msh(g, headGeo(), faceMat(skinCol, hairCol, woman), 0, 1.635, 0);

    // Natural Ears
    var earGeo = geo('ear_v3', function() { return new T.SphereGeometry(0.022, 8, 6); });
    [-1, 1].forEach(function(ek) {
      var ear = msh(hM, earGeo, sk, ek * 0.102, -0.004, -0.01);
      ear.scale.set(0.45, 0.95, 0.65);
    });

    // Sculpted Natural Hair hugging skull (cropped brunette male vs center-part ponytail female)
    var hairCrown = msh(g, geo('hcrown_v3', function() {
      return new T.SphereGeometry(0.118, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.44);
    }), hair, 0, 1.646, -0.008);
    hairCrown.scale.set(0.93, 1.13, 1.02);
    hairCrown.rotation.x = -0.34;

    if (woman) {
      // Smooth low ponytail resting behind upper back (image_2.png)
      msh(g, lathe('ponytail_v3', [[0,0],[0.016,0.02],[0.028,0.12],[0.032,0.22],[0.018,0.29],[0,0.31]]), hair, 0, 1.32, -0.105).rotation.x = -0.16;
    } else {
      // Subtle top swept volume for short styled male hair (image.png)
      var topWave = msh(g, geo('mwave_v3', function() { return new T.SphereGeometry(0.088, 12, 8); }), hair, 0, 1.725, 0.015);
      topWave.scale.set(0.92, 0.48, 1.12);
    }

    // Seamless Tucked Joints & Tapered Denim/Casual Limbs (NO oversized ball joints!)
    var shoulderX = woman ? 0.156 : 0.175;
    var sleeveKey = fullSleeve ? 'up_long_v3' : 'up_short_v3';
    var sleevePts = fullSleeve
      ? [[0,-0.275],[0.036,-0.27],[0.044,-0.02],[0.034,0.03],[0,0.04]]
      : [[0,-0.155],[0.046,-0.15],[0.049,-0.02],[0.036,0.03],[0,0.04]];
    var upperSkinKey = 'up_skin_v3';
    var handGeo = geo('hand_v3', function() { return new T.BoxGeometry(0.028, 0.092, 0.064); });
    var shoeGeo = geo('shoe_v3', function() {
      var sg = new T.BoxGeometry(0.092, 0.068, 0.222);
      return sg;
    });
    var elbCapGeo = geo('ecap_v3', function() { return new T.SphereGeometry(0.035, 8, 6); });
    var hipCol = clothMat(topCol);
    var shMat = shoeMat(shoeCol);

    [-1, 1].forEach(function(k) {
      // Hip & Seamless Leg (hip y = 0.900 -> knee -0.440 = 0.460 -> shoe bottom -0.460 = 0.000m!)
      var hip = joint(g, k * (woman ? 0.078 : 0.082), 0.900);
      var knee = joint(hip, 0, -0.440);
      msh(hip, lathe('thigh_v3', [[0,-0.45],[0.056,-0.44],[0.074,-0.08],[0.064,0.02],[0,0.035]]), low);
      msh(knee, elbCapGeo, low, 0, 0, 0);
      msh(knee, lathe('shin_v3', [[0,-0.435],[0.042,-0.43],[0.054,-0.14],[0.052,0],[0,0.02]]), low);
      // Shoe bottom = -0.426 - 0.034 = -0.460 -> total height at foot = 0.000m!
      msh(knee, shoeGeo, shMat, 0, -0.426, 0.042);

      // Shoulder tucked INSIDE chest contour (zero sticking balls!)
      var sh = joint(g, k * shoulderX, 1.385);
      var el = joint(sh, 0, -0.265);
      sh.rotation.z = k * 0.045;

      // Sleeve + Arm
      msh(sh, lathe(sleeveKey, sleevePts), hipCol);
      if (!fullSleeve) {
        msh(sh, lathe(upperSkinKey, [[0,-0.27],[0.035,-0.265],[0.042,-0.14],[0,-0.14]]), sk);
      }
      var foreMat = fullSleeve ? top : sk;
      msh(el, elbCapGeo, foreMat, 0, 0, 0);
      msh(el, lathe('fore_v3', [[0,-0.255],[0.027,-0.25],[0.036,0],[0,0.02]]), foreMat);
      msh(el, handGeo, sk, 0, -0.285, 0.006);

      J.leg.push(hip); J.knee.push(knee); J.arm.push(sh); J.elbow.push(el);
    });

    var rA = D.hashSeed(n * 3.71 + 2.3), rB = D.hashSeed(n * 5.13 + 4.7), rC = D.hashSeed(n * 7.77 + 6.1), rD = D.hashSeed(n * 9.31 + 8.9);
    function bpAdd() {
      msh(g, geo('bp', function() { return new T.BoxGeometry(0.26, 0.36, 0.13); }), E.M(['#2e3a4d','#6e2a2a','#4a5230','#23262b'][Math.floor(rA * 13) % 4]), 0, 1.18, -0.17);
    }
    function sbAdd() {
      msh(g, geo('sb', function() { return new T.BoxGeometry(0.17, 0.15, 0.08); }), E.M(['#8a4fae','#b5651d','#26635a','#c05555'][Math.floor(rA * 29) % 4]), rB < 0.5 ? 0.23 : -0.23, 0.96, 0.02);
    }
    function shbAdd(side) {
      msh(J.elbow[side], geo('shb', function() { return new T.BoxGeometry(0.15, 0.21, 0.07); }), E.M(['#d24b3e','#3f8f7a','#d9ab2e','#e6308a'][Math.floor(rB * 17) % 4]), 0, -0.39, 0.02);
    }
    function phAdd() {
      msh(J.elbow[1], geo('ph', function() { return new T.BoxGeometry(0.065, 0.125, 0.012); }), E.M('#101218', { basic: true }), 0, -0.39, 0.04).rotation.x = -0.9;
      if (J.arm[1].rotation.x > -0.45) { J.arm[1].rotation.x = -0.45; J.elbow[1].rotation.x = -1.45; }
    }
    function hpAdd() {
      msh(g, geo('hband', function() { return new T.TorusGeometry(0.118, 0.014, 6, 12); }), E.M('#15161a'), 0, 1.68, 0);
      [-1, 1].forEach(function(k) { msh(g, geo('hcup', function() { return new T.BoxGeometry(0.030, 0.052, 0.046); }), E.M('#15161a'), k * 0.118, 1.62, 0); });
    }

    if (!playerPreset && tp) {
      var a1 = tp.acc;
      // 1. Bags & Carry
      if (a1 === 'briefcase' && rA < 0.55) {
        msh(J.elbow[0], geo('brf', function() { return new T.BoxGeometry(0.26, 0.19, 0.065); }), E.M(['#2a221c','#1e2228','#4e3422'][Math.floor(rA * 19) % 3]), 0, -0.37, 0.04);
        if (rC < 0.45) { // insulated coffee tumbler in other hand
          msh(J.elbow[1], geo('cup', function() { return new T.CylinderGeometry(0.030, 0.024, 0.13, 8); }), E.M('#c8c2b6'), 0, -0.31, 0.055);
          msh(J.elbow[1], geo('cuplid', function() { return new T.CylinderGeometry(0.032, 0.032, 0.02, 8); }), E.M('#1f2228'), 0, -0.24, 0.055);
        } else if (rD < 0.4) phAdd();
      } else if (a1 === 'briefcase') {
        // Laptop sleeve / messenger crossbody bag
        msh(g, geo('msg', function() { return new T.BoxGeometry(0.24, 0.19, 0.075); }), E.M('#24272e'), rB < 0.5 ? 0.22 : -0.22, 0.94, 0.03);
        msh(g, geo('strap_d', function() { return new T.BoxGeometry(0.025, 0.54, 0.02); }), E.M('#1c1d22'), rB < 0.5 ? 0.06 : -0.06, 1.24, 0.105).rotation.z = rB < 0.5 ? -0.58 : 0.58;
      }

      if (a1 === 'backpack') {
        if (!isSeated && rA < 0.55) {
          bpAdd();
          // Optional water bottle or folded umbrella tucked into backpack side pocket
          if (rB > 0.45) {
            msh(g, geo('bttl', function() { return new T.CylinderGeometry(0.026, 0.026, 0.18, 7); }), E.M('#9aa6b2', { pbr: true, metal: 0.75, rough: 0.25 }), 0.15, 1.13, -0.17);
          } else {
            msh(g, geo('umb_p', function() { return new T.CylinderGeometry(0.018, 0.022, 0.28, 7); }), E.M('#1e2a42'), -0.15, 1.18, -0.17);
          }
        } else if (!isSeated && rA < 0.78) {
          // Acoustic guitar gig bag
          msh(g, geo('guitar', function() { return new T.BoxGeometry(0.28, 0.74, 0.10); }), E.M('#1e2026'), 0, 1.22, -0.18).rotation.z = 0.12;
          msh(g, geo('gneck', function() { return new T.BoxGeometry(0.07, 0.28, 0.06); }), E.M('#1e2026'), -0.07, 1.66, -0.18).rotation.z = 0.12;
        } else {
          // Baseball cap for college student
          msh(g, geo('cap_d', function() { return new T.SphereGeometry(0.124, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45); }), E.M(['#1d2d44','#3d4a3d','#25272d'][n % 3]), 0, 1.675, 0);
          msh(g, geo('cap_b', function() { return new T.BoxGeometry(0.14, 0.014, 0.09); }), E.M(['#1d2d44','#3d4a3d','#25272d'][n % 3]), 0, 1.688, 0.125).rotation.x = 0.12;
        }
      }

      if (a1 === 'camera') {
        msh(g, geo('cam', function() { return new T.BoxGeometry(0.085, 0.065, 0.05); }), E.M('#17181c'), 0, 1.3, 0.13);
        if (!isSeated && rA < 0.65) {
          // Rolling carry-on suitcase beside traveler (resting on floor y=0!)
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
          // Folded newspaper tucked in left hand
          msh(J.elbow[0], geo('news', function() { return new T.BoxGeometry(0.18, 0.24, 0.024); }), E.M('#dad6cc'), 0, -0.34, 0.05).rotation.x = -0.45;
        }
      }

      if (a1 === 'bags') {
        if (rA < 0.52) {
          // Canvas tote bag / reusable green grocery tote
          msh(J.elbow[0], geo('tote', function() { return new T.BoxGeometry(0.24, 0.28, 0.08); }), E.M(rB > 0.5 ? '#ded8c8' : '#588c52'), 0, -0.38, 0.02);
          if (rC > 0.4) shbAdd(1);
        } else if (!isSeated && rA < 0.85) {
          // Wheeled shopping trolley bag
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
          // Full folded umbrella held in hand
          msh(J.elbow[0], geo('umb_f', function() { return new T.CylinderGeometry(0.016, 0.022, 0.72, 7); }), E.M('#222630'), 0, -0.42, 0.02).rotation.x = 0.08;
        }
      }

      if (a1 !== 'phones' && rC < 0.16) hpAdd();
      else if (a1 !== 'phones' && rC < 0.30) {
        // Neckband earphones collar ring
        msh(g, geo('neckb', function() { return new T.TorusGeometry(0.072, 0.008, 6, 12); }), E.M('#1a1c22'), 0, 1.48, 0.01).rotation.x = Math.PI / 2;
      }
      if (rD > 0.72 && woman) {
        // Soft knit scarf draped gently around neck
        msh(g, geo('scarf', function() { return new T.TorusGeometry(0.078, 0.022, 7, 12); }), E.M(['#8a929c','#9e4c52','#c8b698'][n % 3]), 0, 1.47, 0.005).rotation.x = Math.PI / 2;
      }
      if (rC > 0.80 && a1 !== 'phones' && a1 !== 'cane' && a1 !== 'briefcase' && a1 !== 'bags') {
        // Paperback book in free left hand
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
      : ((woman ? 0.92 : 0.96) + D.hashSeed(n + x) * 0.07);
    lod.scale.setScalar(sc);
    lod.userData.sc = sc;
    lod.userData.j = J;
    lod.userData.type = tp;
    lod.userData.head = hM;
    lod.userData.gender = woman ? 'female' : 'male';
    lod.userData.ageGroup = isElderly ? 'elderly' : (tp === D.NPC_TYPES.student ? 'youth' : 'adult');
    lod.userData.voiceId = n;
    p.add(lod);
    return lod;
  }

  function seatYFor(lod) {
    var sc = (lod && lod.userData && lod.userData.sc) ? lod.userData.sc : 1.0;
    return 1.00 - 0.412 * sc;
  }

  function walkPose(o, t) {
    var J = o.userData.j;
    var kBlend = 0.24;
    for (var k = 0; k < 2; k++) {
      var ph = t * 5.6 + k * Math.PI;
      var a = Math.sin(ph);
      var tl = a * 0.46;
      var tk = Math.max(0, -Math.cos(ph)) * 0.72;
      var ta = -a * 0.36;
      var te = -0.22 - Math.max(0, -a) * 0.28;
      J.leg[k].rotation.x += (tl - J.leg[k].rotation.x) * kBlend;
      J.knee[k].rotation.x += (tk - J.knee[k].rotation.x) * kBlend;
      J.arm[k].rotation.x += (ta - J.arm[k].rotation.x) * kBlend;
      J.elbow[k].rotation.x += (te - J.elbow[k].rotation.x) * kBlend;
    }
    if (o.userData.head) {
      o.userData.head.rotation.y += (Math.sin(t * 0.9) * 0.04 - o.userData.head.rotation.y) * 0.1;
    }
  }

  // Smooth damped pose blending with subtle breathing idle (eliminates stiff robot snapping!)
  function pose(o, sit, phone) {
    var J = o.userData.j;
    var kBlend = 0.18;
    var breath = Math.sin(performance.now() * 0.002 + (o.userData.voiceId || 0)) * 0.025;
    for (var k = 0; k < 2; k++) {
      var tl = sit ? -1.51 : 0;
      var tk = sit ? 1.51 : 0;
      var ta = sit ? (-0.24 + breath) : breath * (k ? 1 : -1);
      var te = sit ? -0.75 : -0.10;
      if (phone && k === 1) { ta = -0.55; te = -1.58; }
      J.leg[k].rotation.x += (tl - J.leg[k].rotation.x) * kBlend;
      J.knee[k].rotation.x += (tk - J.knee[k].rotation.x) * kBlend;
      J.arm[k].rotation.x += (ta - J.arm[k].rotation.x) * kBlend;
      J.elbow[k].rotation.x += (te - J.elbow[k].rotation.x) * kBlend;
    }
    if (o.userData.head) {
      var targetHx = phone ? 0.22 : (breath * 0.5);
      o.userData.head.rotation.x += (targetHx - o.userData.head.rotation.x) * 0.12;
    }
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
    slot.until = performance.now() / 1000 + (secs || 2.8);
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
      var dist = _wp.distanceTo(camPos);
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

  // Richer 36-commuter coach crowd with exact seated floor height per scale and standing aisle positions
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
      riders.push({ g: r, s: stand ? null : st0, tk: tk, z0: stand ? z0 : 0, mode: 'idle', next: 0, peer: null, sayT: 0 });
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
    var J = r.g.userData.j, m = r.mode;
    r.peer = null;
    pose(r.g, !!r.s, m === 'phone');
    if (r.g.userData.head) r.g.userData.head.rotation.x = 0;
    if (m === 'sleep') {
      J.arm[0].rotation.x = -1.05; J.arm[1].rotation.x = -1.05;
      J.elbow[0].rotation.x = -1.5; J.elbow[1].rotation.x = -1.5;
      if (r.g.userData.head) r.g.userData.head.rotation.x = 0.38;
    } else if (m === 'read') {
      J.arm[0].rotation.x = -0.9; J.arm[1].rotation.x = -0.9;
      J.elbow[0].rotation.x = -0.7; J.elbow[1].rotation.x = -0.7;
    } else if (m === 'music') {
      J.arm[1].rotation.x = -0.5; J.elbow[1].rotation.x = -1.35;
    } else if (m === 'hold') {
      J.arm[0].rotation.x = -2.75; J.elbow[0].rotation.x = -0.22;
    } else if (m === 'chat') {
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
    if (t - _lastCrowdTick < 0.066) return; // 15 Hz crowd logic keeps 200 FPS CPU budget < 1ms!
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
      if (showBubbles && r.mode === 'chat' && r.peer && t > r.sayT) {
        r.sayT = t + 4.2 + Math.random() * 3;
        var src = (Math.random() < 0.5 && r.peer) ? r.peer : r;
        var L = src.g.userData.type ? src.g.userData.type.say : [];
        if (L.length) npcSay(src.g, npcline(L[Math.floor(Math.random() * L.length)], lineKey), 2.8, camPos);
      } else if (near && r.mode === 'music') {
        r.g.userData.j.elbow[1].rotation.x = -1.35 + Math.sin(t * 4 + n) * 0.12;
      } else if (near && r.mode === 'hold' && r.z0) {
        r.g.position.z = r.z0 + Math.sin(t * 1.3 + n) * 0.02;
      } else if (near && showBubbles && r.mode === 'sleep' && Math.random() < 0.002) {
        npcSay(r.g, 'Zzz…', 1.5, null);
      }
    }

    if (showBubbles && platPeople && platPeople.length) {
      for (var p = 0; p < platPeople.length; p++) {
        var pp = platPeople[p];
        if (!pp.g.visible) continue;
        if (t > (pp.next || 0) && Math.random() < 0.018 * rate) {
          pp.next = t + 10 + Math.random() * 18;
          var list = pp.g.userData.type ? pp.g.userData.type.say : [];
          if (list.length) npcSay(pp.g, npcline(list[Math.floor(Math.random() * list.length)], lineKey), 2.8, camPos);
        }
      }
    }
  }

  G.PM_NPC = {
    PLAYER_PRESETS: PLAYER_PRESETS,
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
