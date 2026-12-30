// ---------- Autonomous Virtual Human NPC AI: Identities, Schedules, Utility FSM, Memory, Perception & Throttling ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;
  var D = G.PM_DATA;
  var NPC = G.PM_NPC;

  var PROFILES = [
    { id: 'npc_0',  name: 'Aarav Deshmukh',  gender: 'male',   age: 29, occ: 'Software Engineer', trait: 'confident', arch: 'athletic_jacket',  spd: 1.32, home: 'apartment', x: 3.4,  y: 0.915, z: 12,  lines: { hi: 'Running late for the Hinjawadi sprint!', bump: 'Whoa, easy buddy—mind the gap.', stare: 'Need directions to District Court?', rain: 'Good thing the canopy is huge!' } },
    { id: 'npc_1',  name: 'Priya Kulkarni',  gender: 'female', age: 24, occ: 'UI Designer',       trait: 'friendly',  spd: 1.20, home: 'apartment', x: 4.5,  y: 0.915, z: 20,  lines: { hi: 'Morning! Lovely day on Purple Line.', bump: 'Oh sorry! Are you okay?', stare: 'Hi! Do we know each other?', rain: 'Monsoon in Pune hits so fast!' } },
    { id: 'npc_2',  name: 'Rohan Patil',     gender: 'male',   age: 21, occ: 'College Student',   trait: 'energetic', arch: 'lean_youth',       spd: 1.48, home: 'street',    x: 3.8,  y: 0.915, z: 30,  lines: { hi: 'Bro, did the Swargate train leave?', bump: 'Oops! Sorry bro!', stare: 'Yo, cool outfit!', rain: 'Chai tapri weather for sure!' } },
    { id: 'npc_3',  name: 'Sneha Joshi',     gender: 'female', age: 34, occ: 'Bank Manager',      trait: 'shy',       spd: 1.08, home: 'office',    x: 4.9,  y: 0.915, z: 38,  lines: { hi: 'Hello… excuse me.', bump: 'Oh! Please be careful.', stare: 'Um… can I help you?', rain: 'I hope my train isn’t delayed.' } },
    { id: 'npc_4',  name: 'Prakash Shinde',  gender: 'male',   age: 62, occ: 'Retired Teacher',   trait: 'calm',      spd: 0.88, home: 'apartment', x: 3.5,  y: 0.915, z: 48,  lines: { hi: 'Namaskar! Metro is such a blessing.', bump: 'Steady, beta—no hurry.', stare: 'You remind me of my student.', rain: 'Better wait under the roof.' } },
    { id: 'npc_5',  name: 'Meera Gokhale',   gender: 'female', age: 41, occ: 'Boutique Owner',    trait: 'friendly',  spd: 1.15, home: 'grocery',   x: 15.2, y: -13.93, z: 28, lines: { hi: 'Checking Pimpri market prices today!', bump: 'Watch the bags please!', stare: 'Looking for the garment shop?', rain: 'Let me stand under the awning!' } },
    { id: 'npc_6',  name: 'Siddharth More',  gender: 'male',   age: 27, occ: 'Data Analyst',      trait: 'nervous',   arch: 'slim_commuter',    spd: 1.28, home: 'office',    x: 16.0, y: -13.93, z: 16, lines: { hi: 'Hi—sorry, checking my emails!', bump: 'Ah! Sorry, my fault!', stare: 'Uh… is something wrong?', rain: 'My laptop is getting wet!' } },
    { id: 'npc_7',  name: 'Ananya Nair',     gender: 'female', age: 26, occ: 'Architect',         trait: 'confident', spd: 1.25, home: 'office',    x: 18.2, y: -13.93, z: 32, lines: { hi: 'Love the vaulted roof geometry here.', bump: 'Please give some space.', stare: 'Yes? Admiring the PCMC station?', rain: 'Let’s shelter by the concourse!' } },
    { id: 'npc_8',  name: 'Vikram Pawar',    gender: 'male',   age: 37, occ: 'Kirana Owner',      trait: 'friendly',  arch: 'muscular_v_taper', spd: 1.05, home: 'grocery',   x: 25.0, y: -13.93, z: 38, lines: { hi: 'Fresh stock arrived at Shree Ganesh Kirana!', bump: 'Easy friend, careful!', stare: 'Need milk, bread or snacks?', rain: 'Come inside the shop till it passes!' } },
    { id: 'npc_9',  name: 'Kavita Chavan',   gender: 'female', age: 31, occ: 'Cafe Chef',         trait: 'warm',      spd: 1.18, home: 'restaurant',x: 25.0, y: -13.93, z: 12, lines: { hi: 'Hot masala dosa ready at Vaishali!', bump: 'Oh, careful near the cafe!', stare: 'Hungry? Come grab filter coffee!', rain: 'Hot chai & bhaji weather!' } },
    { id: 'npc_10', name: 'Nikhil Bhosale',  gender: 'male',   age: 22, occ: 'Musician',          trait: 'relaxed',   arch: 'athletic_jacket',  spd: 1.10, home: 'street',    x: 19.5, y: -13.93, z: -6.5, lines: { hi: 'Practicing acoustic chords by the fountain.', bump: 'Chill bro, all good.', stare: 'Want to hear a tune?', rain: 'Gotta protect the guitar!' } },
    { id: 'npc_11', name: 'Tanvi Sawant',    gender: 'female', age: 28, occ: 'Pharmacist',        trait: 'shy',       spd: 1.12, home: 'street',    x: -19.5,y: -13.93, z: 24, lines: { hi: 'Hello, Apollo store is just ahead.', bump: 'Oh! Sorry.', stare: 'Need medicine or directions?', rain: 'Getting under cover now!' } }
  ];

  // ---------- Geometry, Shelter & Steering Constants ----------
  var TWO_PI = Math.PI * 2;

  // Accurate awning, canopy & overhang coordinates matching world.js & pcmc_city.js
  var SHELTERS = [
    // Elevated platform barrel-vault canopy bays (inward away from open track edge x=1.8)
    { id: 'plat_n',    level: 'elevated',  side: 0,  x: 4.55,  z: 12.0, halfZ: 3.5, faceYaw: -Math.PI / 2 },
    { id: 'plat_mid',  level: 'elevated',  side: 0,  x: 4.65,  z: 24.0, halfZ: 3.5, faceYaw: -Math.PI / 2 },
    { id: 'plat_sky',  level: 'elevated',  side: 0,  x: 4.75,  z: 32.0, halfZ: 2.2, faceYaw: -Math.PI / 2 },
    { id: 'plat_c',    level: 'elevated',  side: 0,  x: 4.55,  z: 40.0, halfZ: 3.5, faceYaw: -Math.PI / 2 },
    { id: 'plat_s',    level: 'elevated',  side: 0,  x: 4.55,  z: 50.0, halfZ: 3.5, faceYaw: -Math.PI / 2 },
    // Concourse interior
    { id: 'conc_main', level: 'concourse', side: 0,  x: 14.0,  z: 26.0, halfZ: 6.0, faceYaw: Math.PI / 2 },
    // East Pimpri market row awnings (facade x=27.0, awning spans 25.2..27.0) + skywalk + chai tapri
    { id: 'bakery',    level: 'street',    side: 1,  x: 25.8,  z: -38.0, halfZ: 4.4, faceYaw: -Math.PI / 2 },
    { id: 'apollo',    level: 'street',    side: 1,  x: 25.8,  z: -20.0, halfZ: 4.8, faceYaw: -Math.PI / 2 },
    { id: 'vaishali',  level: 'street',    side: 1,  x: 25.8,  z: 12.0,  halfZ: 5.8, faceYaw: -Math.PI / 2 },
    { id: 'skywalk_e', level: 'street',    side: 1,  x: 15.9,  z: 29.8,  halfZ: 1.4, faceYaw: Math.PI / 2 },
    { id: 'kirana',    level: 'street',    side: 1,  x: 25.8,  z: 38.0,  halfZ: 5.2, faceYaw: -Math.PI / 2 },
    { id: 'chai_tapri',level: 'street',    side: 1,  x: 13.8,  z: 56.0,  halfZ: 1.2, faceYaw: Math.PI / 2 },
    // West Chinchwad mixed row awnings (facade x=-29.0, awning spans -29.0..-27.2)
    { id: 'garments',  level: 'street',    side: -1, x: -27.9, z: -28.0, halfZ: 4.8, faceYaw: Math.PI / 2 },
    { id: 'residency', level: 'street',    side: -1, x: -27.9, z: -2.0,  halfZ: 5.2, faceYaw: Math.PI / 2 },
    { id: 'techhub',   level: 'street',    side: -1, x: -27.9, z: 22.0,  halfZ: 5.2, faceYaw: Math.PI / 2 },
    { id: 'mobile',    level: 'street',    side: -1, x: -27.9, z: 46.0,  halfZ: 4.8, faceYaw: Math.PI / 2 }
  ];

  // Street solid obstacles to steer smoothly around (circular/capsule centers)
  var STREET_OBSTACLES = [
    { x: 22.5, z: 0.0,  r: 5.00 }, // Garden water fountain basin (world.js r=4.7)
    { x: 17.2, z: 14.0, r: 1.65 }, // Glass lift shaft
    { x: 14.2, z: 32.0, r: 0.90 }, // Skywalk street pier
    { x: 16.2, z: 56.0, r: 1.35 }  // Chai tapri counter core (moved clear of skywalk stair)
  ];

  // Reusable scratch output to avoid GC pressure inside hot loop
  var _sfOut = { fx: 0, fz: 0, depenX: 0, depenZ: 0 };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function shortestAngleDiff(target, current) {
    var d = (target - current) % TWO_PI;
    if (d > Math.PI) d -= TWO_PI;
    else if (d < -Math.PI) d += TWO_PI;
    return d;
  }

  function turnToward(n, targetYaw, dt, rateMult) {
    if (targetYaw == null || !isFinite(targetYaw)) return;
    var diff = shortestAngleDiff(targetYaw, n.yaw);
    var stiffness = 7.5 * (rateMult || 1.0);
    var step = diff * (1 - Math.exp(-stiffness * dt));
    var maxStep = n.turnRate * (rateMult || 1.0) * dt;
    if (step > maxStep) step = maxStep;
    else if (step < -maxStep) step = -maxStep;
    n.yaw += step;
    if (n.yaw > Math.PI) n.yaw -= TWO_PI;
    else if (n.yaw < -Math.PI) n.yaw += TWO_PI;
  }

  function npcLevel(y) {
    if (y > 0) return 'elevated';
    if (y > -8) return 'concourse';
    return 'street';
  }

  function findNearestShelter(n, idx) {
    var lvl = npcLevel(n.y);
    var bestSh = null, bestX = n.tx, bestZ = n.tz, bestD = Infinity;
    var zSpread = ((idx % 5) - 2) * 0.95;
    var xSpread = (((idx * 3) % 3) - 1) * 0.16;

    for (var i = 0; i < SHELTERS.length; i++) {
      var sh = SHELTERS[i];
      if (sh.level !== lvl) continue;
      if (lvl === 'street' && sh.side !== n.homeSide) continue;
      var cz = clamp(n.z + zSpread * 0.45, sh.z - sh.halfZ, sh.z + sh.halfZ);
      var cx = sh.x + (lvl === 'elevated' ? xSpread * 1.4 : xSpread * 0.6);
      var d = Math.hypot(cx - n.x, cz - n.z);
      if (d < bestD) {
        bestD = d;
        bestSh = sh;
        bestX = cx;
        bestZ = clamp(cz + zSpread * 0.35, sh.z - sh.halfZ, sh.z + sh.halfZ);
      }
    }
    return bestSh ? { shelter: bestSh, tx: bestX, tz: bestZ } : null;
  }

  function rainSpeedMult(trait) {
    if (trait === 'nervous' || trait === 'energetic') return 1.32;
    if (trait === 'calm' || trait === 'relaxed') return 1.15;
    return 1.24;
  }

  function clampBounds(n) {
    if (n.y > 0) {
      // Keep elevated platform NPCs strictly off tracks & balustrades
      if (n.x < 2.35) { n.x = 2.35; if (n.vx < 0) n.vx = 0; }
      else if (n.x > 5.75) { n.x = 5.75; if (n.vx > 0) n.vx = 0; }
      if (n.z < 2.0) { n.z = 2.0; if (n.vz < 0) n.vz = 0; }
      else if (n.z > 62.0) { n.z = 62.0; if (n.vz > 0) n.vz = 0; }
    } else if (n.y > -8) {
      // Concourse deck bounds
      if (n.x < 7.6) { n.x = 7.6; if (n.vx < 0) n.vx = 0; }
      else if (n.x > 20.4) { n.x = 20.4; if (n.vx > 0) n.vx = 0; }
      if (n.z < 8.6) { n.z = 8.6; if (n.vz < 0) n.vz = 0; }
      else if (n.z > 43.4) { n.z = 43.4; if (n.vz > 0) n.vz = 0; }
    } else {
      // Keep street NPCs safely on their sidewalk apron (off traffic lanes & outside shop walls)
      if (n.homeSide >= 0) {
        if (n.x < 13.2) { n.x = 13.2; if (n.vx < 0) n.vx = 0; }
        else if (n.x > 26.4) { n.x = 26.4; if (n.vx > 0) n.vx = 0; }
        if (n.z < -43.0) { n.z = -43.0; if (n.vz < 0) n.vz = 0; }
        else if (n.z > 56.0) { n.z = 56.0; if (n.vz > 0) n.vz = 0; }
      } else {
        if (n.x < -28.4) { n.x = -28.4; if (n.vx < 0) n.vx = 0; }
        else if (n.x > -17.4) { n.x = -17.4; if (n.vx > 0) n.vx = 0; }
        if (n.z < -34.0) { n.z = -34.0; if (n.vz < 0) n.vz = 0; }
        else if (n.z > 53.0) { n.z = 53.0; if (n.vz > 0) n.vz = 0; }
      }
    }
  }

  // Craig Reynolds / Helbing 1/d² interpersonal social-force separation + solid obstacle avoidance
  function computeSocialForces(npcs, idx, n, px, py, pz, sameFloor, distP, out) {
    var fx = 0, fz = 0, depenX = 0, depenZ = 0;
    var sepRadius = 2.15;
    var sepR2 = sepRadius * sepRadius;
    var invSepR2 = 1.0 / sepR2;
    var bodySep = 0.62;

    // 1. Peer NPC separation (1/d² soft push, smoothly zeroed at sepRadius)
    for (var j = 0; j < npcs.length; j++) {
      if (j === idx) continue;
      var o = npcs[j];
      if (Math.abs(o.y - n.y) > 1.8) continue;
      var dx = n.x - o.x;
      var dz = n.z - o.z;
      var d2 = dx * dx + dz * dz;
      if (d2 > sepR2) continue;

      var ux, uz, d;
      if (d2 < 1e-5) {
        var ang = (idx * 1.618 + j * 2.399) % TWO_PI;
        ux = Math.cos(ang);
        uz = Math.sin(ang);
        d = 0.05;
      } else {
        d = Math.sqrt(d2);
        ux = dx / d;
        uz = dz / d;
      }

      var dEff = d > 0.32 ? d : 0.32;
      var falloff = (1.0 / (dEff * dEff)) - invSepR2;
      if (falloff > 0) {
        var fMag = falloff * 0.72;
        if (fMag > 3.6) fMag = 3.6;
        fx += ux * fMag;
        fz += uz * fMag;
      }
      if (d < bodySep) {
        var push = (bodySep - d) * 0.32;
        depenX += ux * push;
        depenZ += uz * push;
      }
    }

    // 2. Player interpersonal space (soft push, tighter comfort zone when greeting warmly)
    if (sameFloor) {
      var pRadius = n.mood === 'annoyed' ? 2.35 : (n.waveTimer > 0 || n.mood === 'friendly' ? 1.25 : 1.9);
      if (distP < pRadius) {
        var pdx = n.x - px, pdz = n.z - pz;
        var pd = distP > 0.05 ? distP : 0.05;
        var pux = pdx / pd, puz = pdz / pd;
        if (distP < 1e-3) {
          var pa = idx * 2.09;
          pux = Math.cos(pa);
          puz = Math.sin(pa);
        }
        var pdEff = pd > 0.35 ? pd : 0.35;
        var pFalloff = (1.0 / (pdEff * pdEff)) - (1.0 / (pRadius * pRadius));
        if (pFalloff > 0) {
          var pMag = pFalloff * 0.85;
          if (pMag > 3.4) pMag = 3.4;
          fx += pux * pMag;
          fz += puz * pMag;
        }
        if (pd < 0.68) {
          var pPush = (0.68 - pd) * 0.45;
          depenX += pux * pPush;
          depenZ += puz * pPush;
        }
      }
    }

    // 3. Static street obstacles (elevator shaft, skywalk pier, chai tapri counter)
    if (n.y <= -8 && n.homeSide >= 0) {
      for (var k = 0; k < STREET_OBSTACLES.length; k++) {
        var ob = STREET_OBSTACLES[k];
        var odx = n.x - ob.x, odz = n.z - ob.z;
        var od = Math.hypot(odx, odz);
        var padR = ob.r + 0.85;
        if (od < padR) {
          var oux = od > 1e-3 ? odx / od : -1;
          var ouz = od > 1e-3 ? odz / od : 0;
          var oMag = ((padR - od) / 0.85) * 2.6;
          if (oMag > 3.8) oMag = 3.8;
          fx += oux * oMag;
          fz += ouz * oMag;
          if (od < ob.r) {
            depenX += oux * (ob.r - od);
            depenZ += ouz * (ob.r - od);
          }
        }
      }
    }

    out.fx = fx;
    out.fz = fz;
    out.depenX = depenX;
    out.depenZ = depenZ;
    return out;
  }

  // Blend friendly greeting wave arm gesture & subtle head glance without sticking joints
  function applyWaveAndLook(n, safeDt, tNow, sameFloor, distP, px, pz) {
    var ud = n.mesh && n.mesh.userData;
    if (!ud) return;
    var J = ud.j;

    var waveActive = n.waveTimer > 0;
    var targetBlend = waveActive ? 1.0 : 0.0;
    var wRate = waveActive ? 9.5 : 6.5;
    n.waveBlend += (targetBlend - n.waveBlend) * (1 - Math.exp(-wRate * safeDt));

    if (J && J.arm && J.arm[1] && J.elbow && J.elbow[1]) {
      if (n.waveBlend > 0.005) {
        var wb = n.waveBlend;
        var wag = Math.sin(tNow * 11.5 + n._npcIndex * 0.7);
        var armX = -2.35;
        var armZ = 0.36;
        var elX = -0.40;
        var elZ = 0.16 + wag * 0.34;
        J.arm[1].rotation.x += (armX - J.arm[1].rotation.x) * wb;
        J.arm[1].rotation.z += (armZ - J.arm[1].rotation.z) * wb;
        J.elbow[1].rotation.x += (elX - J.elbow[1].rotation.x) * wb;
        J.elbow[1].rotation.z += (elZ - J.elbow[1].rotation.z) * wb;
      } else {
        n.waveBlend = 0;
      }
    }

    if (ud.head) {
      var lookingAtPlayer = sameFloor && distP < 5.6 && (
        n.waveTimer > 0 ||
        n.stareBackTimer > 0 ||
        (distP < 3.5 && n.mood === 'friendly')
      );
      if (lookingAtPlayer) {
        var relYaw = shortestAngleDiff(Math.atan2(px - n.x, pz - n.z), n.yaw);
        var clamped = clamp(relYaw, -0.58, 0.58);
        n.headLookYaw += (clamped - n.headLookYaw) * (1 - Math.exp(-7.0 * safeDt));
      } else if (Math.abs(n.headLookYaw) > 0.005) {
        n.headLookYaw *= Math.exp(-5.0 * safeDt);
      } else {
        n.headLookYaw = 0;
      }
      if (Math.abs(n.headLookYaw) > 0.002) {
        ud.head.rotation.y = clamp(ud.head.rotation.y + n.headLookYaw, -0.65, 0.65);
      }
    }
  }

  // Utility AI Schedules by Hour (0..23)
  function scheduleGoal(prof, hr) {
    if (hr >= 22 || hr < 6) return { state: 'home', tx: prof.x, tz: prof.z };
    if (hr >= 7 && hr < 10.5) return { state: 'commute', tx: prof.y > 0 ? 3.5 : 16.5, tz: prof.y > 0 ? 22 : 26 };
    if (hr >= 12.5 && hr < 14) return { state: 'eat', tx: prof.y > 0 ? 4.8 : 25.5, tz: prof.y > 0 ? 36 : 12 };
    if (hr >= 16.5 && hr < 19) return { state: 'park', tx: prof.y > 0 ? 4.2 : 22.0, tz: prof.y > 0 ? 18 : 2 };
    if (hr >= 19 && hr < 22) return { state: 'shop', tx: prof.y > 0 ? 3.8 : 25.5, tz: prof.y > 0 ? 44 : 38 };
    return { state: 'walk', tx: prof.x, tz: prof.z };
  }

  function createWorldNPCs(parentGroup) {
    var list = [];
    for (var i = 0; i < PROFILES.length; i++) {
      var pf = PROFILES[i];
      var tk = pf.occ.indexOf('Student') >= 0 ? 'student'
        : pf.occ.indexOf('Retired') >= 0 ? 'elderly'
        : pf.occ.indexOf('Owner') >= 0 ? 'shopper'
        : 'office';
      var typeObj = Object.assign({}, D.NPC_TYPES[tk], { gender: pf.gender });
      var mesh = NPC.person(parentGroup, pf.x, pf.y, pf.z, i + 40, typeObj, null, false, pf.arch || null);
      var turnRate = 3.4 + (pf.trait === 'energetic' ? 1.0 : (pf.trait === 'calm' || pf.age > 55 ? -0.75 : 0));
      var initYaw = i % 2 ? -Math.PI / 2 : Math.PI / 2;
      list.push({
        id: pf.id,
        profile: pf,
        mesh: mesh,
        x: pf.x, y: pf.y, z: pf.z, yaw: initYaw,
        tx: pf.x, tz: pf.z + (i % 2 ? 4 : -4),
        homeSide: pf.x >= 0 ? 1 : -1,
        vx: 0, vz: 0,
        groundSpeed: 0,
        desiredYaw: initYaw,
        walkPhase: (i * 1.13) % TWO_PI,
        turnRate: turnRate,
        netX: null, netY: null, netZ: null, netYaw: null,
        state: 'walk',
        mood: 'neutral',
        moodTimer: 0,
        needs: { energy: 0.85, hunger: 0.35, social: 0.55 },
        memory: { lastGreet: 0, lastBump: 0, stareTime: 0, followTime: 0, trust: 0, events: [] },
        decisionTimer: Math.random() * 2.5,
        sayCooldown: 0,
        rainCooldown: 0,
        stareBackTimer: 0,
        stareCooldown: 0,
        stepAsideTimer: 0,
        stepAsideCooldown: 0,
        waveTimer: 0,
        waveCooldown: 0,
        waveBlend: 0,
        chatTimer: 0,
        headLookYaw: 0,
        shelterRef: null,
        aiAccum: Math.random() * 0.05,
        _moving: false,
        _npcIndex: i,
        onWave: null // optional external animation/audio hook callback(npc)
      });
    }
    return list;
  }

  function applyNetState(npcs, netArr) {
    if (!netArr || !netArr.length) return;
    for (var i = 0; i < netArr.length; i++) {
      var sn = netArr[i];
      for (var j = 0; j < npcs.length; j++) {
        if (npcs[j].id === sn.id) {
          npcs[j].netX = sn.x;
          npcs[j].netY = sn.y;
          npcs[j].netZ = sn.z;
          npcs[j].netYaw = sn.yaw;
          npcs[j].state = sn.state;
          npcs[j].mood = sn.mood;
          break;
        }
      }
    }
  }

  function remember(npc, tag, deltaTrust) {
    npc.memory.trust = clamp(npc.memory.trust + (deltaTrust || 0), -100, 100);
    npc.memory.events.push({ tag: tag, t: performance.now() / 1000 });
    if (npc.memory.events.length > 8) npc.memory.events.shift();
  }

  function triggerWave(npc, dur, cooldown) {
    npc.waveTimer = Math.max(npc.waveTimer || 0, dur || 2.0);
    if (cooldown != null) npc.waveCooldown = Math.max(npc.waveCooldown || 0, cooldown);
    if (typeof npc.onWave === 'function') npc.onWave(npc);
  }

  function greetNearest(npcs, px, py, pz, camPos, onSendEvent) {
    var best = null, bd = 4.0;
    for (var i = 0; i < npcs.length; i++) {
      var n = npcs[i];
      if (Math.abs(n.y - py) > 2.2) continue;
      var d = Math.hypot(n.x - px, n.z - pz);
      if (d < bd) { bd = d; best = n; }
    }
    if (!best) return null;
    var tNow = performance.now() / 1000;
    best.memory.lastGreet = tNow;
    remember(best, 'greet', 12);
    var annoyed = best.memory.trust < -15;
    var line = annoyed
      ? ('Oh, it’s you again… ' + best.profile.lines.bump)
      : (best.profile.name.split(' ')[0] + ': ' + best.profile.lines.hi);
    NPC.npcSay(best.mesh, line, 3.2, camPos);
    best.mood = annoyed ? 'annoyed' : 'friendly';
    best.moodTimer = 30.0;
    best.desiredYaw = Math.atan2(px - best.x, pz - best.z);
    best.stareBackTimer = Math.max(best.stareBackTimer || 0, 2.8);
    if (!annoyed) triggerWave(best, 2.1, 14.0);
    if (onSendEvent) onSendEvent({ npcId: best.id, event: 'greet', mood: best.mood });
    return best;
  }

  function updateWorldNPCs(npcs, dt, simSec, weather, playerPos, playerSpeed, playerYaw, useNet, onSendEvent, camPos) {
    var safeDt = dt > 0 ? (dt > 0.25 ? 0.25 : dt) : 0;
    var tNow = performance.now() / 1000;
    var hr = ((simSec / 3600) % 24 + 24) % 24;
    var raining = weather === 'rain';
    var px = playerPos.x, py = playerPos.y, pz = playerPos.z;
    var pfwdX = -Math.sin(playerYaw), pfwdZ = -Math.cos(playerYaw);
    var netMode = !!(useNet);

    for (var i = 0; i < npcs.length; i++) {
      var n = npcs[i];
      var distP = Math.hypot(n.x - px, n.z - pz);
      var sameFloor = Math.abs(n.y - py) < 2.5;
      var nearAnim = distP < 36;

      // Distance-based AI throttling (Full near player, throttled far away -> high FPS!)
      var interval = (sameFloor && distP < 18) ? 0.05 : (distP < 48 ? 0.25 : 0.75);
      n.aiAccum += safeDt;
      var runAI = n.aiAccum >= interval;
      var stepDt = runAI ? Math.min(0.85, n.aiAccum) : 0;
      if (runAI) n.aiAccum = 0;

      // Smooth cooldown & wave timers every frame when nearby, or inside stepDt when far
      var timerDt = nearAnim ? safeDt : stepDt;
      if (timerDt > 0) {
        if (n.waveTimer > 0) n.waveTimer = Math.max(0, n.waveTimer - timerDt);
        if (n.waveCooldown > 0) n.waveCooldown = Math.max(0, n.waveCooldown - timerDt);
        if (n.sayCooldown > 0) n.sayCooldown = Math.max(0, n.sayCooldown - timerDt);
        if (n.rainCooldown > 0) n.rainCooldown = Math.max(0, n.rainCooldown - timerDt);
        if (n.stareCooldown > 0) n.stareCooldown = Math.max(0, n.stareCooldown - timerDt);
        if (n.stareBackTimer > 0) n.stareBackTimer = Math.max(0, n.stareBackTimer - timerDt);
        if (n.stepAsideTimer > 0) n.stepAsideTimer = Math.max(0, n.stepAsideTimer - timerDt);
        if (n.stepAsideCooldown > 0) n.stepAsideCooldown = Math.max(0, n.stepAsideCooldown - timerDt);
        if (n.chatTimer > 0) n.chatTimer = Math.max(0, n.chatTimer - timerDt);
      }

      if (netMode && n.netX != null) {
        // Smooth interpolation toward server-authoritative 10 Hz NPC positions!
        var prevNX = n.x, prevNZ = n.z;
        var sm = 1 - Math.exp(-8 * safeDt);
        n.x += (n.netX - n.x) * sm;
        n.y += (n.netY - n.y) * sm;
        n.z += (n.netZ - n.z) * sm;
        turnToward(n, n.netYaw, safeDt, 1.3);
        if (safeDt > 1e-4) {
          var instNetSpd = Math.hypot(n.x - prevNX, n.z - prevNZ) / safeDt;
          n.groundSpeed += (instNetSpd - n.groundSpeed) * (1 - Math.exp(-10 * safeDt));
        }
        n._moving = n.groundSpeed > 0.14;
      } else {
        if (runAI) {
          // 1. Needs & Memory Decay (grudges & euphoria relax gently toward neutral)
          n.needs.hunger = Math.min(1, n.needs.hunger + stepDt * 0.004);
          n.needs.social = Math.max(0, n.needs.social - stepDt * 0.002);
          n.decisionTimer -= stepDt;

          if (Math.abs(n.memory.trust) > 0.25) {
            n.memory.trust *= Math.exp(-0.012 * stepDt);
            if (Math.abs(n.memory.trust) <= 0.25) n.memory.trust = 0;
          }
          if (n.memory.events.length && (tNow - n.memory.events[0].t) > 120) {
            while (n.memory.events.length && (tNow - n.memory.events[0].t) > 120) {
              n.memory.events.shift();
            }
          }
          if (n.moodTimer > 0) {
            n.moodTimer -= stepDt;
            if (n.moodTimer <= 0) {
              n.moodTimer = 0;
              n.mood = n.memory.trust > 20 ? 'friendly' : (n.memory.trust < -20 ? 'annoyed' : 'neutral');
            }
          }

          // 2. Perception vectors relative to player
          var toX = (n.x - px) / (distP || 1);
          var toZ = (n.z - pz) / (distP || 1);
          var gazeDot = toX * pfwdX + toZ * pfwdZ;

          // Track close shadowing behind NPC (gentle memory decay when player backs off)
          if (sameFloor && distP > 1.3 && distP < 3.8 && playerSpeed > 0.45 && gazeDot > 0.5) {
            n.memory.followTime = Math.min(12, n.memory.followTime + stepDt);
          } else {
            n.memory.followTime = Math.max(0, n.memory.followTime - stepDt * 0.6);
          }

          // 3. Context-aware Monsoon Rain Reaction
          if (raining) {
            if (n.state !== 'shelter' && n.state !== 'flee') {
              var picked = findNearestShelter(n, i);
              n.state = 'shelter';
              if (picked) {
                n.shelterRef = picked.shelter;
                n.tx = picked.tx;
                n.tz = picked.tz;
              } else {
                n.shelterRef = null;
                n.tx = n.y > 0 ? 4.55 : (n.homeSide >= 0 ? 25.8 : -27.9);
                n.tz = n.z;
              }
              if (sameFloor && distP < 8.5 && n.rainCooldown <= 0 && n.sayCooldown <= 0) {
                n.rainCooldown = 26.0;
                n.sayCooldown = 10.0;
                NPC.npcSay(n.mesh, n.profile.lines.rain, 3.0, camPos);
              }
            } else if (n.state === 'shelter' && n.shelterRef) {
              var dSh = Math.hypot(n.tx - n.x, n.tz - n.z);
              if (dSh < 0.65) {
                n.desiredYaw = n.shelterRef.faceYaw;
              }
            }
          } else if (n.state === 'shelter') {
            // Rain stopped -> smoothly resume scheduled activities
            n.shelterRef = null;
            n.state = 'walk';
            n.decisionTimer = 0;
          }

          // 4. Player Reaction Hysteresis (Bump / Step-aside / Stare-back / Friendly wave)
          var shy = n.profile.trait === 'shy' || n.profile.trait === 'nervous';
          var warm = n.profile.trait === 'friendly' || n.profile.trait === 'warm' || n.profile.trait === 'relaxed';

          // Hysteresis exit for step-aside/flee
          if (n.state === 'flee' && n.stepAsideTimer <= 0 && (distP > 6.2 || playerSpeed < 1.8)) {
            if (raining) {
              n.state = 'shelter';
              var shR = findNearestShelter(n, i);
              if (shR) { n.shelterRef = shR; n.tx = shR.x; n.tz = shR.z; }
            } else {
              n.state = 'walk';
            }
            n.stepAsideCooldown = 2.8;
            n.decisionTimer = Math.min(n.decisionTimer, 0.25);
          }

          if (sameFloor && distP < 1.0 && (tNow - n.memory.lastBump) > 5.0) {
            // Player bumped into NPC!
            n.memory.lastBump = tNow;
            remember(n, 'bump', -18);
            n.mood = 'annoyed';
            n.moodTimer = 28.0;
            n.waveTimer = 0;
            n.chatTimer = 0;
            n.stareBackTimer = Math.max(n.stareBackTimer || 0, 1.8);
            n.desiredYaw = Math.atan2(px - n.x, pz - n.z);
            // Gentle step back away from collision
            n.tx = n.x + toX * 1.4;
            n.tz = n.z + toZ * 1.4;
            if (n.sayCooldown <= 0) {
              n.sayCooldown = 6.0;
              NPC.npcSay(n.mesh, n.profile.lines.bump, 2.8, camPos);
            }
            if (onSendEvent) onSendEvent({ npcId: n.id, event: 'bump', mood: 'annoyed' });
          } else if (
            sameFloor &&
            distP < 4.6 &&
            playerSpeed > 3.0 &&
            n.stepAsideCooldown <= 0 &&
            (distP < 2.2 || gazeDot > 0.52)
          ) {
            // Player rushing toward NPC -> perpendicular sidestep + slight retreat!
            if (n.state !== 'flee') {
              n.state = 'flee';
              n.stepAsideTimer = 1.6;
              n.chatTimer = 0;
              var cross = pfwdX * toZ - pfwdZ * toX;
              var sideSign = cross >= 0 ? -1 : 1;
              var sx = -pfwdZ * sideSign * 2.2 + toX * 1.5;
              var sz = pfwdX * sideSign * 2.2 + toZ * 1.5;
              n.tx = n.x + sx;
              n.tz = n.z + sz;
              if (n.y > 0) {
                n.tx = clamp(n.tx, 2.45, 5.65);
                n.tz = clamp(n.tz, 2.5, 61.5);
              } else if (n.y <= -8) {
                n.tx = n.homeSide >= 0 ? clamp(n.tx, 13.5, 26.1) : clamp(n.tx, -28.1, -17.7);
              }
            }
          } else if (sameFloor && distP < 5.2 && distP > 1.0 && playerSpeed < 0.35) {
            // Gaze hysteresis: enter accumulation > 0.86, hold deadband 0.72..0.86, decay < 0.72
            if (gazeDot > 0.86) {
              n.memory.stareTime += stepDt;
            } else if (gazeDot < 0.72) {
              n.memory.stareTime = Math.max(0, n.memory.stareTime - stepDt * 0.75);
              if (n.stareBackTimer > 0 && gazeDot < 0.60) {
                n.stareBackTimer = Math.max(0, n.stareBackTimer - stepDt * 2.2);
              }
            }

            var stareThresh = shy ? 1.85 : (n.profile.trait === 'confident' ? 2.65 : 2.25);
            if (n.memory.stareTime > stareThresh && n.stareCooldown <= 0) {
              n.memory.stareTime = 0;
              n.stareCooldown = 11.0;
              n.stareBackTimer = 3.2;
              n.desiredYaw = Math.atan2(px - n.x, pz - n.z);
              if (warm && n.mood !== 'annoyed' && n.waveCooldown <= 0) {
                triggerWave(n, 1.9, 26.0);
              }
              if (n.sayCooldown <= 0) {
                n.sayCooldown = 10.0;
                NPC.npcSay(n.mesh, n.profile.lines.stare, 2.8, camPos);
              }
              if (onSendEvent) onSendEvent({ npcId: n.id, event: 'stare', mood: n.mood });
            } else if (n.stareBackTimer > 0) {
              n.desiredYaw = Math.atan2(px - n.x, pz - n.z);
            }
          } else {
            n.memory.stareTime = Math.max(0, n.memory.stareTime - stepDt * 0.65);
            if (n.stareBackTimer > 0 && (!sameFloor || distP > 6.5)) {
              n.stareBackTimer = Math.max(0, n.stareBackTimer - stepDt * 2.5);
            }
          }

          // Occasional spontaneous friendly wave when welcoming NPC actually sees approaching player in front FOV
          var npcFwdDot = Math.sin(n.yaw) * (-toX) + Math.cos(n.yaw) * (-toZ);
          if (
            sameFloor &&
            !raining &&
            n.state !== 'flee' &&
            n.mood !== 'annoyed' &&
            distP > 1.8 && distP < 4.8 &&
            playerSpeed < 2.4 &&
            gazeDot > 0.55 &&
            npcFwdDot > 0.35 &&
            n.waveCooldown <= 0 &&
            (warm || n.memory.trust > 10)
          ) {
            triggerWave(n, 1.9, 28 + Math.random() * 18);
            n.stareBackTimer = Math.max(n.stareBackTimer, 2.2);
            n.desiredYaw = Math.atan2(px - n.x, pz - n.z);
            if (n.sayCooldown <= 0 && distP < 4.0) {
              n.sayCooldown = 14.0;
              NPC.npcSay(n.mesh, n.profile.lines.hi, 2.6, camPos);
            }
            if (onSendEvent) onSendEvent({ npcId: n.id, event: 'wave', mood: n.mood });
          }

          // Release chat cleanly once timer ends
          if (n.state === 'chat' && n.chatTimer <= 0) {
            n.state = raining ? 'shelter' : 'walk';
            n.decisionTimer = Math.min(n.decisionTimer, 0.4);
          }

          // 5. Scheduled Utility AI decisions when idle
          if (n.decisionTimer <= 0 && n.state !== 'flee') {
            n.decisionTimer = 5 + Math.random() * 8;
            var sg = scheduleGoal(n.profile, hr);
            if (!raining) {
              n.state = sg.state;
              if (n.y > 0) {
                n.tx = 2.55 + Math.random() * 2.95;
                n.tz = clamp(sg.tz + (Math.random() - 0.5) * 14, 4, 56);
              } else if (n.y <= -8) {
                if (n.homeSide >= 0) {
                  n.tx = clamp(sg.tx + (Math.random() - 0.5) * 7, 13.8, 25.6);
                  n.tz = clamp(sg.tz + (Math.random() - 0.5) * 14, -36, 48);
                } else {
                  n.tx = clamp(n.profile.x + (Math.random() - 0.5) * 6, -27.8, -18.0);
                  n.tz = clamp(sg.tz + (Math.random() - 0.5) * 14, -28, 46);
                }
              }
            } else if (n.shelterRef) {
              n.tx = clamp(n.shelterRef.x + (Math.random() - 0.5) * 0.4, n.y > 0 ? 2.6 : (n.homeSide >= 0 ? 14.3 : -28.2), n.y > 0 ? 5.4 : (n.homeSide >= 0 ? 26.1 : -17.8));
              n.tz = clamp(n.shelterRef.z + (Math.random() - 0.5) * n.shelterRef.halfZ * 1.6, n.shelterRef.z - n.shelterRef.halfZ, n.shelterRef.z + n.shelterRef.halfZ);
            }

            // Two-sided NPC-to-NPC conversation when two peers stand close
            if (distP < 18 && n.sayCooldown <= 0 && !raining) {
              for (var j = 0; j < npcs.length; j++) {
                var peer = npcs[j];
                if (j !== i && peer.state !== 'flee' && peer.state !== 'chat' && Math.abs(peer.y - n.y) < 1 && Math.hypot(peer.x - n.x, peer.z - n.z) < 2.6) {
                  var cDur = 4.2 + Math.random() * 2.8;
                  n.state = 'chat';
                  n.chatTimer = cDur;
                  n.sayCooldown = 16 + Math.random() * 8;
                  n.desiredYaw = Math.atan2(peer.x - n.x, peer.z - n.z);
                  peer.state = 'chat';
                  peer.chatTimer = cDur;
                  peer.sayCooldown = Math.max(peer.sayCooldown, cDur + 4);
                  peer.desiredYaw = Math.atan2(n.x - peer.x, n.z - peer.z);
                  NPC.npcSay(n.mesh, n.profile.lines.hi, 2.6, camPos);
                  break;
                }
              }
            }
          }

          // 6. Steering Velocity (Seek + Arrive Deceleration + Social-Force Separation)
          var dx = n.tx - n.x, dz = n.tz - n.z;
          var distT = Math.hypot(dx, dz);
          var stationaryState = n.state === 'chat' || n.state === 'phone' || n.stareBackTimer > 0.35;
          var wantMove = distT > 0.35 && !stationaryState;

          var baseSpd = n.profile.spd;
          var maxSpd = n.state === 'flee'
            ? baseSpd * 1.65
            : ((raining && n.state === 'shelter') ? baseSpd * rainSpeedMult(n.profile.trait) : baseSpd);

          var seekVx = 0, seekVz = 0;
          if (wantMove) {
            var arriveR = n.state === 'flee' ? 0.9 : 1.65;
            var targetSpd = distT < arriveR ? maxSpd * (distT / arriveR) : maxSpd;
            seekVx = (dx / distT) * targetSpd;
            seekVz = (dz / distT) * targetSpd;
          }

          var sf = computeSocialForces(npcs, i, n, px, py, pz, sameFloor, distP, _sfOut);
          var desVx = seekVx + sf.fx;
          var desVz = seekVz + sf.fz;
          var desLen = Math.hypot(desVx, desVz);
          var capSpd = wantMove ? Math.max(maxSpd, 1.35) : 1.85;
          if (desLen > capSpd) {
            desVx = (desVx / desLen) * capSpd;
            desVz = (desVz / desLen) * capSpd;
          }

          var accelRate = n.state === 'flee' ? 6.5 : (wantMove ? 4.4 : 6.2);
          var vBlend = 1 - Math.exp(-accelRate * stepDt);
          n.vx += (desVx - n.vx) * vBlend;
          n.vz += (desVz - n.vz) * vBlend;

          // Subtle hard-core de-penetration so meshes never stack visually
          if (sf.depenX !== 0 || sf.depenZ !== 0) {
            n.x += sf.depenX * 0.5;
            n.z += sf.depenZ * 0.5;
          }

          if (!nearAnim) {
            var prevFX = n.x, prevFZ = n.z;
            n.x += n.vx * stepDt;
            n.z += n.vz * stepDt;
            clampBounds(n);
            var farSpd = Math.hypot(n.x - prevFX, n.z - prevFZ) / (stepDt || 1);
            n.groundSpeed = farSpd;
            if (farSpd > 0.20) {
              n.desiredYaw = Math.atan2(n.vx, n.vz);
            }
            turnToward(n, n.desiredYaw, stepDt, n.state === 'flee' ? 1.5 : 1.0);
            n._moving = farSpd > 0.14;
          }
        }

        if (nearAnim && safeDt > 0) {
          var prevX = n.x, prevZ = n.z;
          n.x += n.vx * safeDt;
          n.z += n.vz * safeDt;
          clampBounds(n);

          var instSpd = Math.hypot(n.x - prevX, n.z - prevZ) / safeDt;
          n.groundSpeed += (instSpd - n.groundSpeed) * (1 - Math.exp(-12 * safeDt));

          var movingHeading = n.groundSpeed > 0.22 && n.stareBackTimer <= 0.2 && n.waveTimer <= 0.2 && n.state !== 'chat';
          if (movingHeading) {
            n.desiredYaw = Math.atan2(n.vx, n.vz);
          }
          turnToward(n, n.desiredYaw, safeDt, n.state === 'flee' ? 1.55 : (n.waveTimer > 0 ? 1.25 : 1.0));
          n._moving = n.groundSpeed > 0.14;
        }
      }

      // Smooth ground surface height on street park plaza (-13.87) & lawn (-13.90) so shoes never sink!
      if (n.y <= -8) {
        var surfY = -13.93;
        if (n.x >= 19.4 && n.x <= 23.6 && Math.abs(n.z) <= 55) surfY = -13.87;
        else if (n.x >= 13.5 && n.x < 24.8 && Math.abs(n.z) <= 59) surfY = -13.90;
        n.y += (surfY - n.y) * Math.min(1, safeDt * 12);
      }

      // Apply transform & smooth animation pose every visual frame (only full rig when near!)
      n.mesh.position.set(n.x, n.y, n.z);
      n.mesh.rotation.y = n.yaw;
      if (nearAnim) {
        if (n._moving) {
          var useSprint = n.groundSpeed > 1.85;
          var sc = (n.mesh.userData && n.mesh.userData.sc) ? n.mesh.userData.sc : 1.0;
          var stepLen = (useSprint ? 1.08 : 0.76) * sc;
          var freq = useSprint ? 8.8 : 5.6;
          n._walkTime = (n._walkTime || 0) + ((n.groundSpeed / Math.max(0.4, stepLen)) * Math.PI * safeDt) / freq;
          NPC.walkPose(n.mesh, n._walkTime, useSprint);
        } else {
          NPC.pose(n.mesh, false, n.state === 'phone', n.state);
        }
        applyWaveAndLook(n, safeDt, tNow, sameFloor, distP, px, pz);
      }
    }
  }

  G.PM_NPC_AI = {
    PROFILES: PROFILES,
    createWorldNPCs: createWorldNPCs,
    applyNetState: applyNetState,
    greetNearest: greetNearest,
    updateWorldNPCs: updateWorldNPCs
  };
})(window);
