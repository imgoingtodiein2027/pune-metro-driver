// ---------- Autonomous Virtual Human NPC AI: Identities, Schedules, Utility FSM, Memory, Perception & Throttling ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;
  var D = G.PM_DATA;
  var NPC = G.PM_NPC;

  var PROFILES = [
    { id: 'npc_0',  name: 'Aarav Deshmukh',  age: 29, occ: 'Software Engineer', trait: 'confident', spd: 1.32, home: 'apartment', x: 3.4,  y: 0.915, z: 12,  lines: { hi: 'Running late for the Hinjawadi sprint!', bump: 'Whoa, easy buddy—mind the gap.', stare: 'Need directions to District Court?', rain: 'Good thing the canopy is huge!' } },
    { id: 'npc_1',  name: 'Priya Kulkarni',  age: 24, occ: 'UI Designer',       trait: 'friendly',  spd: 1.20, home: 'apartment', x: 4.5,  y: 0.915, z: 20,  lines: { hi: 'Morning! Lovely day on Purple Line.', bump: 'Oh sorry! Are you okay?', stare: 'Hi! Do we know each other?', rain: 'Monsoon in Pune hits so fast!' } },
    { id: 'npc_2',  name: 'Rohan Patil',     age: 21, occ: 'College Student',   trait: 'energetic', spd: 1.48, home: 'street',    x: 3.8,  y: 0.915, z: 30,  lines: { hi: 'Bro, did the Swargate train leave?', bump: 'Oops! Sorry bro!', stare: 'Yo, cool outfit!', rain: 'Chai tapri weather for sure!' } },
    { id: 'npc_3',  name: 'Sneha Joshi',     age: 34, occ: 'Bank Manager',      trait: 'shy',       spd: 1.08, home: 'office',    x: 4.9,  y: 0.915, z: 38,  lines: { hi: 'Hello… excuse me.', bump: 'Oh! Please be careful.', stare: 'Um… can I help you?', rain: 'I hope my train isn’t delayed.' } },
    { id: 'npc_4',  name: 'Prakash Shinde',  age: 62, occ: 'Retired Teacher',   trait: 'calm',      spd: 0.88, home: 'apartment', x: 3.5,  y: 0.915, z: 48,  lines: { hi: 'Namaskar! Metro is such a blessing.', bump: 'Steady, beta—no hurry.', stare: 'You remind me of my student.', rain: 'Better wait under the roof.' } },
    { id: 'npc_5',  name: 'Meera Gokhale',   age: 41, occ: 'Boutique Owner',    trait: 'friendly',  spd: 1.15, home: 'grocery',   x: 15.2, y: -13.93, z: 28, lines: { hi: 'Checking Pimpri market prices today!', bump: 'Watch the bags please!', stare: 'Looking for the garment shop?', rain: 'Let me stand under the awning!' } },
    { id: 'npc_6',  name: 'Siddharth More',  age: 27, occ: 'Data Analyst',      trait: 'nervous',   spd: 1.28, home: 'office',    x: 16.0, y: -13.93, z: 16, lines: { hi: 'Hi—sorry, checking my emails!', bump: 'Ah! Sorry, my fault!', stare: 'Uh… is something wrong?', rain: 'My laptop is getting wet!' } },
    { id: 'npc_7',  name: 'Ananya Nair',     age: 26, occ: 'Architect',         trait: 'confident', spd: 1.25, home: 'office',    x: 18.2, y: -13.93, z: 32, lines: { hi: 'Love the vaulted roof geometry here.', bump: 'Please give some space.', stare: 'Yes? Admiring the PCMC station?', rain: 'Let’s shelter by the concourse!' } },
    { id: 'npc_8',  name: 'Vikram Pawar',    age: 37, occ: 'Kirana Owner',      trait: 'friendly',  spd: 1.05, home: 'grocery',   x: 25.0, y: -13.93, z: 38, lines: { hi: 'Fresh stock arrived at Shree Ganesh Kirana!', bump: 'Easy friend, careful!', stare: 'Need milk, bread or snacks?', rain: 'Come inside the shop till it passes!' } },
    { id: 'npc_9',  name: 'Kavita Chavan',   age: 31, occ: 'Cafe Chef',         trait: 'warm',      spd: 1.18, home: 'restaurant',x: 25.0, y: -13.93, z: 12, lines: { hi: 'Hot masala dosa ready at Vaishali!', bump: 'Oh, careful near the cafe!', stare: 'Hungry? Come grab filter coffee!', rain: 'Hot chai & bhaji weather!' } },
    { id: 'npc_10', name: 'Nikhil Bhosale',  age: 22, occ: 'Musician',          trait: 'relaxed',   spd: 1.10, home: 'street',    x: 21.5, y: -13.93, z: -4, lines: { hi: 'Practicing acoustic chords by the fountain.', bump: 'Chill bro, all good.', stare: 'Want to hear a tune?', rain: 'Gotta protect the guitar!' } },
    { id: 'npc_11', name: 'Tanvi Sawant',    age: 28, occ: 'Pharmacist',        trait: 'shy',       spd: 1.12, home: 'street',    x: -19.5,y: -13.93, z: 24, lines: { hi: 'Hello, Apollo store is just ahead.', bump: 'Oh! Sorry.', stare: 'Need medicine or directions?', rain: 'Getting under cover now!' } }
  ];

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
      var mesh = NPC.person(parentGroup, pf.x, pf.y, pf.z, i + 40, D.NPC_TYPES[tk]);
      list.push({
        id: pf.id,
        profile: pf,
        mesh: mesh,
        x: pf.x, y: pf.y, z: pf.z, yaw: i % 2 ? -Math.PI / 2 : Math.PI / 2,
        tx: pf.x, tz: pf.z + (i % 2 ? 4 : -4),
        netX: null, netY: null, netZ: null, netYaw: null,
        state: 'walk',
        mood: 'neutral',
        needs: { energy: 0.85, hunger: 0.35, social: 0.55 },
        memory: { lastGreet: 0, lastBump: 0, stareTime: 0, followTime: 0, trust: 0, events: [] },
        decisionTimer: 0,
        sayCooldown: 0,
        aiAccum: 0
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
    npc.memory.trust = Math.max(-100, Math.min(100, npc.memory.trust + (deltaTrust || 0)));
    npc.memory.events.push({ tag: tag, t: performance.now() / 1000 });
    if (npc.memory.events.length > 8) npc.memory.events.shift();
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
    remember(best, 'greet', 12);
    var line = best.memory.trust < -15
      ? ('Oh, it’s you again… ' + best.profile.lines.bump)
      : (best.profile.name.split(' ')[0] + ': ' + best.profile.lines.hi);
    NPC.npcSay(best.mesh, line, 3.2, camPos);
    best.mood = 'friendly';
    best.yaw = Math.atan2(px - best.x, pz - best.z);
    if (onSendEvent) onSendEvent({ npcId: best.id, event: 'greet', mood: 'friendly' });
    return best;
  }

  function updateWorldNPCs(npcs, dt, simSec, weather, playerPos, playerSpeed, playerYaw, useNet, onSendEvent, camPos) {
    var tNow = performance.now() / 1000;
    var hr = ((simSec / 3600) % 24 + 24) % 24;
    var raining = weather === 'rain';
    var px = playerPos.x, py = playerPos.y, pz = playerPos.z;
    var pfwdX = -Math.sin(playerYaw), pfwdZ = -Math.cos(playerYaw);

    for (var i = 0; i < npcs.length; i++) {
      var n = npcs[i];
      var distP = Math.hypot(n.x - px, n.z - pz);
      var sameFloor = Math.abs(n.y - py) < 2.5;

      // Distance-based AI throttling (Full near player, throttled far away -> high FPS!)
      var interval = (sameFloor && distP < 18) ? 0.05 : (distP < 48 ? 0.25 : 0.75);
      n.aiAccum += dt;
      var runAI = n.aiAccum >= interval;
      var stepDt = runAI ? n.aiAccum : 0;
      if (runAI) n.aiAccum = 0;

      if (useNet && n.netX != null) {
        // Smooth interpolation toward server-authoritative 10 Hz NPC positions!
        var sm = 1 - Math.exp(-8 * dt);
        n.x += (n.netX - n.x) * sm;
        n.y += (n.netY - n.y) * sm;
        n.z += (n.netZ - n.z) * sm;
        var dy = Math.atan2(Math.sin(n.netYaw - n.yaw), Math.cos(n.netYaw - n.yaw));
        n.yaw += dy * sm;
      } else if (runAI) {
        // Autonomous Local Utility AI + Perception + Reactions
        n.needs.hunger = Math.min(1, n.needs.hunger + stepDt * 0.004);
        n.needs.social = Math.max(0, n.needs.social - stepDt * 0.002);
        n.decisionTimer -= stepDt;
        n.sayCooldown = Math.max(0, n.sayCooldown - stepDt);

        if (raining && n.state !== 'shelter') {
          n.state = 'shelter';
          n.tx = n.y > 0 ? 4.2 : 14.8; // under canopy or skywalk awning!
          n.tz = n.y > 0 ? 24 : 32;
          if (sameFloor && distP < 8 && n.sayCooldown <= 0) {
            n.sayCooldown = 14;
            NPC.npcSay(n.mesh, n.profile.lines.rain, 3.0, camPos);
          }
        } else if (sameFloor && distP < 1.05 && n.sayCooldown <= 0) {
          // Player bumped into NPC!
          remember(n, 'bump', -18);
          n.sayCooldown = 6.0;
          n.mood = 'annoyed';
          n.yaw = Math.atan2(px - n.x, pz - n.z);
          NPC.npcSay(n.mesh, n.profile.lines.bump, 2.8, camPos);
          if (onSendEvent) onSendEvent({ npcId: n.id, event: 'bump', mood: 'annoyed' });
        } else if (sameFloor && distP < 4.5 && playerSpeed > 3.2) {
          // Player running toward NPC -> step aside / flee!
          n.state = 'flee';
          var ax = n.x - px, az = n.z - pz, al = Math.hypot(ax, az) || 1;
          n.tx = Math.max(n.y > 0 ? 2.4 : -22, Math.min(n.y > 0 ? 5.6 : 26, n.x + (ax / al) * 3.5));
          n.tz = n.z + (az / al) * 3.5;
        } else if (sameFloor && distP < 5.0 && playerSpeed < 0.2) {
          // Check if player is staring straight at NPC
          var toX = (n.x - px) / (distP || 1), toZ = (n.z - pz) / (distP || 1);
          var dot = toX * pfwdX + toZ * pfwdZ;
          if (dot > 0.88) {
            n.memory.stareTime += stepDt;
            if (n.memory.stareTime > 2.6 && n.sayCooldown <= 0) {
              n.memory.stareTime = 0;
              n.sayCooldown = 10;
              n.yaw = Math.atan2(px - n.x, pz - n.z);
              NPC.npcSay(n.mesh, n.profile.lines.stare, 2.8, camPos);
            }
          } else {
            n.memory.stareTime = Math.max(0, n.memory.stareTime - stepDt);
          }
        } else if (n.decisionTimer <= 0) {
          n.decisionTimer = 5 + Math.random() * 8;
          var sg = scheduleGoal(n.profile, hr);
          if (!raining) {
            n.state = sg.state;
            if (n.y > 0) {
              n.tx = 2.6 + Math.random() * 2.8;
              n.tz = Math.max(4, Math.min(54, sg.tz + (Math.random() - 0.5) * 14));
            } else {
              n.tx = Math.max(-21, Math.min(26, sg.tx + (Math.random() - 0.5) * 6));
              n.tz = Math.max(-20, Math.min(48, sg.tz + (Math.random() - 0.5) * 14));
            }
          }
          // Occasional NPC-to-NPC conversation when two peers stand close
          if (distP < 18 && n.sayCooldown <= 0) {
            for (var j = 0; j < npcs.length; j++) {
              if (j !== i && Math.abs(npcs[j].y - n.y) < 1 && Math.hypot(npcs[j].x - n.x, npcs[j].z - n.z) < 2.6) {
                n.state = 'chat';
                n.sayCooldown = 16 + Math.random() * 8;
                n.yaw = Math.atan2(npcs[j].x - n.x, npcs[j].z - n.z);
                NPC.npcSay(n.mesh, n.profile.lines.hi, 2.6, camPos);
                break;
              }
            }
          }
        }

        // Smooth obstacle-aware sidewalk movement
        var dx = n.tx - n.x, dz = n.tz - n.z;
        var distT = Math.hypot(dx, dz);
        var moving = distT > 0.35 && n.state !== 'chat' && n.state !== 'phone';
        if (moving) {
          var spd = n.state === 'flee' ? n.profile.spd * 1.65 : n.profile.spd;
          var vx = (dx / distT) * spd;
          var vz = (dz / distT) * spd;
          n.x += vx * stepDt;
          n.z += vz * stepDt;
          // Keep elevated platform NPCs strictly off tracks & balustrades
          if (n.y > 0) {
            n.x = Math.max(2.35, Math.min(5.75, n.x));
            n.z = Math.max(2, Math.min(62, n.z));
          }
          var targetYaw = Math.atan2(vx, vz);
          n.yaw += Math.atan2(Math.sin(targetYaw - n.yaw), Math.cos(targetYaw - n.yaw)) * Math.min(1, stepDt * 6);
        }
        n._moving = moving;
      }

      // Apply smooth blended animation pose every visual frame (only full rig when near!)
      n.mesh.position.set(n.x, n.y, n.z);
      n.mesh.rotation.y = n.yaw;
      if (distP < 36) {
        if (n._moving) NPC.walkPose(n.mesh, tNow * (n.profile.spd / 1.15));
        else NPC.pose(n.mesh, false, n.state === 'phone');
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
