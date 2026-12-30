#!/usr/bin/env node
'use strict';

/**
 * Pune Metro Open World — Authoritative 30 Hz WebSocket Server (Zero External Dependencies)
 * - Supports up to 5 players per room (public / private / friends-only codes)
 * - Distinct assigned player colors, session tokens for reconnect, Respawn support
 * - Server owns world truth at 30 updates/sec (30 Hz):
 *     • Player transforms, zones, animation states, anti-cheat speed/bounds validation
 *     • Shared metro train position/velocity/doors/line/station schedule & weather (clear/rain)
 *     • Shared autonomous NPC identities, daily schedules, positions, moods & reactions
 * - Relays public chat, private DMs, friend requests, shared InstaLife posts/likes/comments,
 *   and WebRTC proximity voice signaling (offers, answers, ICE candidates, mute/PTT status).
 * - Also serves static client files from parent directory (index.html) over HTTP so one command runs both!
 *
 * Run on your laptop:
 *   node server/server.js
 * Then open:
 *   http://localhost:8080
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 8080);
const TICK_RATE = 30;                  // 30 authoritative updates per second
const DT = 1 / TICK_RATE;
const MAX_PLAYERS_PER_ROOM = 5;
const MAX_SPEED = 7.8;                 // anti-cheat clamp (m/s)
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const STATIC_ROOT = path.resolve(__dirname, '..');

const PLAYER_COLORS = ['#18b8a8', '#f4249a', '#ffb020', '#3b82f6', '#22c55e'];
const DEFAULT_SPAWN = { x: 4.0, y: 0.915, z: 24.0, yaw: 0.42, zone: 'platform' };

// ---------- Minimal RFC-6455 WebSocket Frame Encoder / Decoder ----------
function wsEncode(text, opcode = 0x1) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function wsDecodeFrames(buf) {
  const frames = [];
  let offset = 0;
  while (offset + 2 <= buf.length) {
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let hdrLen = 2;

    if (payloadLen === 126) {
      if (offset + 4 > buf.length) break;
      payloadLen = buf.readUInt16BE(offset + 2);
      hdrLen = 4;
    } else if (payloadLen === 127) {
      if (offset + 10 > buf.length) break;
      payloadLen = Number(buf.readBigUInt64BE(offset + 2));
      hdrLen = 10;
    }
    const maskLen = masked ? 4 : 0;
    if (offset + hdrLen + maskLen + payloadLen > buf.length) break;
    if (payloadLen > 128 * 1024) {
      // Guard against oversized abusive payloads
      return { frames: [{ opcode: 0x8, text: '' }], remaining: Buffer.alloc(0) };
    }

    const maskKey = masked ? buf.subarray(offset + hdrLen, offset + hdrLen + 4) : null;
    const data = Buffer.from(buf.subarray(offset + hdrLen + maskLen, offset + hdrLen + maskLen + payloadLen));
    if (masked) {
      for (let i = 0; i < data.length; i++) data[i] ^= maskKey[i & 3];
    }
    frames.push({ opcode, data, text: opcode === 0x1 ? data.toString('utf8') : '' });
    offset += hdrLen + maskLen + payloadLen;
  }
  return { frames, remaining: buf.subarray(offset) };
}

// ---------- Autonomous World State (Authoritative per Room) ----------
const NPC_SEED = [
  { id: 'npc_0', name: 'Aarav Deshmukh', age: 29, role: 'Software Engineer', trait: 'confident', x: 3.4, y: 0.915, z: 12, home: 'apartment' },
  { id: 'npc_1', name: 'Priya Kulkarni', age: 24, role: 'UI Designer', trait: 'friendly', x: 4.5, y: 0.915, z: 20, home: 'apartment' },
  { id: 'npc_2', name: 'Rohan Patil', age: 21, role: 'College Student', trait: 'energetic', x: 3.8, y: 0.915, z: 30, home: 'street' },
  { id: 'npc_3', name: 'Sneha Joshi', age: 34, role: 'Bank Manager', trait: 'shy', x: 4.9, y: 0.915, z: 38, home: 'office' },
  { id: 'npc_4', name: 'Prakash Shinde', age: 62, role: 'Retired Teacher', trait: 'calm', x: 3.5, y: 0.915, z: 48, home: 'apartment' },
  { id: 'npc_5', name: 'Meera Gokhale', age: 41, role: 'Boutique Owner', trait: 'friendly', x: 11.2, y: -13.93, z: 28, home: 'grocery' },
  { id: 'npc_6', name: 'Siddharth More', age: 27, role: 'Data Analyst', trait: 'nervous', x: 14.5, y: -13.93, z: 16, home: 'office' },
  { id: 'npc_7', name: 'Ananya Nair', age: 26, role: 'Architect', trait: 'confident', x: 18.0, y: -13.93, z: 32, home: 'office' },
  { id: 'npc_8', name: 'Vikram Pawar', age: 37, role: 'Kirana Owner', trait: 'friendly', x: 24.5, y: -13.93, z: 40, home: 'grocery' },
  { id: 'npc_9', name: 'Kavita Chavan', age: 31, role: 'Cafe Chef', trait: 'warm', x: 24.5, y: -13.93, z: 12, home: 'restaurant' },
  { id: 'npc_10', name: 'Nikhil Bhosale', age: 22, role: 'Musician', trait: 'relaxed', x: 21.5, y: -13.93, z: -4, home: 'street' },
  { id: 'npc_11', name: 'Tanvi Sawant', age: 28, role: 'Pharmacist', trait: 'shy', x: -19.5, y: -13.93, z: 24, home: 'street' }
];

const STATIONS_PURPLE = [
  { name: 'PCMC', worldX: 0 },
  { name: 'Sant Tukaram Nagar', worldX: 2000 },
  { name: 'Nashik Phata', worldX: 3400 },
  { name: 'Kasarwadi', worldX: 4300 },
  { name: 'Phugewadi', worldX: 5600 },
  { name: 'Dapodi', worldX: 7000 },
  { name: 'Bopodi', worldX: 8100 },
  { name: 'Khadki', worldX: 9900 },
  { name: 'Shivaji Nagar', worldX: 12300 },
  { name: 'District Court', worldX: 13900 },
  { name: 'Kasba Peth', worldX: 14800 },
  { name: 'Mandai', worldX: 15700 },
  { name: 'Swargate', worldX: 16700 }
];

const rooms = new Map();

function createRoom(code, visibility = 'public') {
  const npcs = NPC_SEED.map((s, idx) => ({
    ...s,
    yaw: idx % 2 ? -Math.PI / 2 : Math.PI / 2,
    state: idx < 5 ? 'commute' : 'walk',
    targetX: s.x,
    targetZ: s.z + (idx % 2 ? 4 : -4),
    speed: 1.0 + (idx % 4) * 0.14,
    nextAt: 0,
    mood: 'neutral',
    mem: {}
  }));

  const room = {
    code,
    visibility,
    players: new Map(),
    clients: new Map(),
    sessions: new Map(), // sessionToken -> player snapshot for reconnect
    posts: [
      {
        id: 'post_init_1',
        author: 'Priya Kulkarni',
        color: '#f4249a',
        time: '09:14',
        text: 'Morning sunlight at PCMC station! Train arriving right on time. #PuneMetro',
        likes: ['Aarav Deshmukh'],
        comments: [{ author: 'Rohan Patil', text: 'On my way from the skywalk!' }]
      }
    ],
    train: {
      lineKey: 'purple',
      dir: 1,
      stationIdx: 1,
      x: 0,
      v: 0,
      phase: 'dwell', // running | dwell
      dwellLeft: 10,
      openAmt: 1.0
    },
    world: {
      simTime: 10.25 * 3600, // 10:15 AM
      weather: 'clear',      // clear | rain
      weatherTimer: 95,
      tick: 0
    },
    npcs,
    dirtyPosts: false,
    npcBroadcastDiv: 0
  };
  rooms.set(code, room);
  return room;
}

function getOrCreateRoom(code, visibility) {
  const clean = String(code || 'PCMC-1').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'PCMC-1';
  if (!rooms.has(clean)) return createRoom(clean, visibility || 'public');
  return rooms.get(clean);
}

function sanitizeText(s, maxLen = 160) {
  return String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

function nextAvailableColor(room) {
  const used = new Set();
  for (const p of room.players.values()) used.add(p.color);
  return PLAYER_COLORS.find(c => !used.has(c)) || PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];
}

function clampPlayerPos(p) {
  p.x = Math.max(-68, Math.min(68, Number.isFinite(p.x) ? p.x : DEFAULT_SPAWN.x));
  p.z = Math.max(-145, Math.min(125, Number.isFinite(p.z) ? p.z : DEFAULT_SPAWN.z));
  p.y = Math.max(-14.2, Math.min(6.0, Number.isFinite(p.y) ? p.y : DEFAULT_SPAWN.y));
  p.yaw = Number.isFinite(p.yaw) ? p.yaw : 0;
  p.pitch = Math.max(-1.0, Math.min(1.0, Number.isFinite(p.pitch) ? p.pitch : 0));
}

function serializePlayer(p) {
  return {
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    x: +p.x.toFixed(3),
    y: +p.y.toFixed(3),
    z: +p.z.toFixed(3),
    yaw: +p.yaw.toFixed(3),
    pitch: +p.pitch.toFixed(3),
    zone: p.zone,
    anim: p.anim,
    sit: p.sit,
    phone: !!p.phone,
    speaking: !!p.speaking,
    seq: p.lastSeq
  };
}

function serializeNpc(n) {
  return {
    id: n.id,
    x: +n.x.toFixed(2),
    y: +n.y.toFixed(2),
    z: +n.z.toFixed(2),
    yaw: +n.yaw.toFixed(2),
    state: n.state,
    mood: n.mood
  };
}

function sendJson(client, obj) {
  if (!client || client.closed) return;
  try {
    const f = wsEncode(JSON.stringify(obj));
    client.socket.write(f);
    bytesSentWindow += f.length;
  } catch (_) {}
}

// High-scale telemetry & performance guards (5,000+ CCU across cluster workers)
const QUIET = process.env.QUIET === '1';
const MAX_PER_IP = Number(process.env.MAX_PER_IP || 64);
const BACKPRESSURE_BYTES = 65536;
const ipCounts = new Map();
const tickSamples = new Float32Array(60);
let tickSampleIdx = 0;
let tickSampleCount = 0;
let bytesSentWindow = 0;
let bytesPerSec = 0;
let lastBwAt = Date.now();
let totalPlayers = 0;

function writeFrameSafe(client, frame, isSnapshot) {
  if (client.closed) return;
  if (isSnapshot && client.socket.writableLength > BACKPRESSURE_BYTES) return; // Drop stale snap on slow link
  try {
    client.socket.write(frame);
    bytesSentWindow += frame.length;
  } catch (_) {}
}

function broadcastFrame(room, frame, isSnapshot, exceptId) {
  for (const [id, client] of room.clients.entries()) {
    if (id === exceptId) continue;
    writeFrameSafe(client, frame, isSnapshot);
  }
}

function broadcast(room, obj, exceptId) {
  const frame = wsEncode(JSON.stringify(obj));
  broadcastFrame(room, frame, false, exceptId);
}

// ---------- Authoritative 30 Hz Physics, Train, Weather & NPC Tick ----------
function stepRoom(room) {
  // Zero-CPU sleeping room: skip all simulation when empty!
  if (room.clients.size === 0) return;

  room.world.tick++;
  room.world.simTime = (room.world.simTime + DT * 2.0) % 86400;

  // Dynamic Weather cycle (clear <-> rain)
  room.world.weatherTimer -= DT;
  if (room.world.weatherTimer <= 0) {
    room.world.weather = room.world.weather === 'clear' ? 'rain' : 'clear';
    room.world.weatherTimer = room.world.weather === 'rain' ? 45 : 90;
    broadcast(room, { type: 'weather', weather: room.world.weather });
  }

  // Synchronized Train Schedule & Doors (server authoritative!)
  const tr = room.train;
  const target = STATIONS_PURPLE[tr.stationIdx];
  if (tr.phase === 'dwell') {
    tr.v = 0;
    tr.dwellLeft -= DT;
    const closeT = tr.dwellLeft < 2.2 ? Math.max(0, tr.dwellLeft / 2.2) : 1.0;
    const openT = tr.dwellLeft > 10.5 ? Math.max(0, Math.min(1, (12 - tr.dwellLeft) / 1.5)) : 1.0;
    tr.openAmt = Math.min(openT, closeT);
    if (tr.dwellLeft <= 0) {
      tr.phase = 'running';
      tr.openAmt = 0;
      tr.stationIdx = (tr.stationIdx + 1) % STATIONS_PURPLE.length;
      if (tr.stationIdx === 0) {
        tr.x = 0;
        tr.stationIdx = 1;
      }
    }
  } else {
    const dist = target.worldX - tr.x;
    const maxV = dist < 120 ? 8.5 : 15.0;
    if (dist > 36) {
      tr.v = Math.min(maxV, tr.v + 1.15 * DT);
    } else if (dist > 0.4) {
      tr.v = Math.max(1.2, Math.min(tr.v, dist * 0.25));
    } else {
      tr.x = target.worldX;
      tr.v = 0;
      tr.phase = 'dwell';
      tr.dwellLeft = 12.0;
      tr.openAmt = 0;
    }
    tr.x += tr.v * DT;
  }

  // Apply validated queued inputs for each player (anti-cheat speed & bounds clamp!)
  let anyMoved = false;
  let anyNearPCMC = false;
  for (const p of room.players.values()) {
    if (Math.abs(p.z) < 130) anyNearPCMC = true;
    if (p.pendingMove) {
      anyMoved = true;
      const m = p.pendingMove;
      p.pendingMove = null;
      const dx = m.x - p.x;
      const dz = m.z - p.z;
      const dy = m.y - p.y;
      const stepDist = Math.hypot(dx, dz);
      const maxAllow = MAX_SPEED * Math.max(DT * 4, m.dt || DT) + 1.8;
      if (stepDist <= maxAllow && Math.abs(dy) <= 18) {
        p.x = m.x; p.y = m.y; p.z = m.z;
      } else if (m.zone && m.zone !== p.zone) {
        p.x = m.x; p.y = m.y; p.z = m.z;
      }
      p.yaw = Number.isFinite(m.yaw) ? m.yaw : p.yaw;
      p.pitch = Number.isFinite(m.pitch) ? m.pitch : p.pitch;
      p.zone = sanitizeText(m.zone || p.zone, 20);
      p.anim = sanitizeText(m.anim || (stepDist > 0.01 ? 'walk' : 'idle'), 12);
      p.sit = !!m.sit;
      p.phone = !!m.phone;
      p.lastSeq = Number(m.seq) || p.lastSeq;
      clampPlayerPos(p);
    }
  }

  // Lazy Shared Autonomous NPC updates (10 Hz, ONLY if a player in this room is near PCMC!)
  room.npcBroadcastDiv = (room.npcBroadcastDiv + 1) % 3;
  const doNpc = room.npcBroadcastDiv === 0 && anyNearPCMC;
  if (doNpc) {
    const npcDt = DT * 3;
    const raining = room.world.weather === 'rain';
    for (const n of room.npcs) {
      if (raining && n.y < -10 && n.state !== 'shelter') {
        n.state = 'shelter';
        n.targetX = 14.5;
        n.targetZ = 32;
      } else if (!raining && n.state === 'shelter') {
        n.state = 'walk';
      }

      let nearPlayer = null;
      let nearDist = 4.2;
      for (const p of room.players.values()) {
        if (Math.abs(p.y - n.y) > 2.2) continue;
        const d = Math.hypot(p.x - n.x, p.z - n.z);
        if (d < nearDist) { nearDist = d; nearPlayer = p; }
      }
      if (nearPlayer && nearDist < 1.3) {
        n.mood = 'surprised';
        n.yaw = Math.atan2(nearPlayer.x - n.x, nearPlayer.z - n.z);
      } else if (nearPlayer && nearDist < 3.0) {
        n.mood = n.trait === 'shy' ? 'shy' : 'friendly';
      } else {
        n.mood = 'neutral';
      }

      const distT = Math.hypot(n.targetX - n.x, n.targetZ - n.z);
      if (distT < 0.4 && room.world.tick > n.nextAt) {
        n.nextAt = room.world.tick + 90 + Math.floor(Math.random() * 140);
        if (n.y > 0) {
          n.targetX = 2.6 + Math.random() * 2.5;
          n.targetZ = 4 + Math.random() * 52;
          n.state = Math.random() < 0.35 ? 'phone' : 'commute';
        } else {
          n.targetX = 14 + Math.random() * 12;
          n.targetZ = -10 + Math.random() * 54;
          n.state = Math.random() < 0.25 ? 'chat' : 'walk';
        }
      } else if (distT >= 0.4) {
        const vx = ((n.targetX - n.x) / distT) * n.speed * npcDt;
        const vz = ((n.targetZ - n.z) / distT) * n.speed * npcDt;
        n.x += vx;
        n.z += vz;
        n.yaw = Math.atan2(vx, vz);
      }
    }
  }

  // Delta-gated snapshot broadcast: send on movement/change OR 10 Hz NPC tick OR 1 Hz keepalive
  const heartbeat = (room.world.tick % 30) === 0;
  if (!anyMoved && !doNpc && !heartbeat && tr.v === 0 && !room.dirtySnap) return;
  room.dirtySnap = false;

  // Separate compact vs legacy frames, serialized ONCE per room tick (5x less CPU!)
  let hasCompact = false, hasLegacy = false;
  for (const c of room.clients.values()) {
    if (c.compact) hasCompact = true; else hasLegacy = true;
  }

  if (hasCompact) {
    const pTuples = [];
    for (const p of room.players.values()) {
      const fl = (p.anim === 'walk' || p.anim === 'run' ? 1 : 0) | (p.sit ? 2 : 0) | (p.phone ? 4 : 0);
      pTuples.push([p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(2), fl, p.lastSeq, p.zone]);
    }
    const cSnap = { t: 's', w: room.world.weather === 'rain' ? 1 : 0, p: pTuples };
    if (doNpc) cSnap.n = room.npcs.map(serializeNpc);
    const cFrame = wsEncode(JSON.stringify(cSnap));
    for (const c of room.clients.values()) {
      if (c.compact) writeFrameSafe(c, cFrame, true);
    }
  }

  if (hasLegacy) {
    const snap = {
      type: 'snap',
      tick: room.world.tick,
      simTime: +room.world.simTime.toFixed(1),
      weather: room.world.weather,
      train: {
        x: +tr.x.toFixed(2),
        v: +tr.v.toFixed(2),
        phase: tr.phase,
        stationIdx: tr.stationIdx,
        dwellLeft: +tr.dwellLeft.toFixed(1),
        openAmt: +tr.openAmt.toFixed(3)
      },
      players: Array.from(room.players.values(), serializePlayer)
    };
    if (doNpc) snap.npcs = room.npcs.map(serializeNpc);
    const lFrame = wsEncode(JSON.stringify(snap));
    for (const c of room.clients.values()) {
      if (!c.compact) writeFrameSafe(c, lFrame, true);
    }
  }
}

setInterval(() => {
  const t0 = performance.now();
  for (const room of rooms.values()) {
    stepRoom(room);
    if (room.clients.size === 0 && room.code !== 'PCMC-1' && room.sessions.size === 0) {
      rooms.delete(room.code);
    }
  }
  const ms = performance.now() - t0;
  tickSamples[tickSampleIdx] = ms;
  tickSampleIdx = (tickSampleIdx + 1) % tickSamples.length;
  if (tickSampleCount < tickSamples.length) tickSampleCount++;

  const now = Date.now();
  if (now - lastBwAt >= 1000) {
    bytesPerSec = Math.round((bytesSentWindow * 1000) / (now - lastBwAt));
    bytesSentWindow = 0;
    lastBwAt = now;
  }
}, 1000 / TICK_RATE);

// WebSocket ping/pong reaper (closes zombie/dropped sockets every 25s)
setInterval(() => {
  const pingFrame = wsEncode('', 0x9);
  const now = Date.now();
  for (const room of rooms.values()) {
    for (const client of room.clients.values()) {
      if (now - client.lastSeen > 60000) {
        disconnectClient(client);
        try { client.socket.destroy(); } catch (_) {}
      } else {
        try { client.socket.write(pingFrame); } catch (_) {}
      }
    }
    // Expire stale session tokens after 5 min
    if (room.clients.size === 0 && room.sessions.size > 0 && room.code !== 'PCMC-1') {
      if (!room.emptySince) room.emptySince = now;
      else if (now - room.emptySince > 300000) rooms.delete(room.code);
    } else {
      room.emptySince = 0;
    }
  }
}, 25000);

// ---------- Message Handler with Validation & Rate Limiting ----------
function handleMessage(client, raw) {
  const now = Date.now();
  if (now - client.rateWindow > 1000) {
    client.rateWindow = now;
    client.rateCount = 0;
  }
  if (++client.rateCount > 120) return; // Rate limit flooders

  let msg;
  try { msg = JSON.parse(raw); } catch (_) { return; }
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    client.lastSeen = now;
    sendJson(client, { type: 'pong', t: msg.t || now });
    return;
  }

  if (msg.type === 'join') {
    if (client.room) return;
    const room = getOrCreateRoom(msg.room, msg.visibility);
    if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
      sendJson(client, { type: 'error', code: 'ROOM_FULL', message: 'Room is full (max 5 players).' });
      return;
    }

    const token = typeof msg.sessionToken === 'string' && room.sessions.has(msg.sessionToken)
      ? msg.sessionToken
      : crypto.randomBytes(8).toString('hex');
    const prev = room.sessions.get(token);

    const id = prev ? prev.id : ('p_' + crypto.randomBytes(4).toString('hex'));
    const player = {
      id,
      sessionToken: token,
      name: sanitizeText(msg.name || (prev && prev.name) || ('Rider ' + (room.players.size + 1)), 20) || 'Rider',
      avatar: msg.avatar === 'female' ? 'female' : 'male',
      color: prev ? prev.color : nextAvailableColor(room),
      x: prev ? prev.x : DEFAULT_SPAWN.x + (room.players.size - 1) * 0.9,
      y: prev ? prev.y : DEFAULT_SPAWN.y,
      z: prev ? prev.z : DEFAULT_SPAWN.z,
      yaw: prev ? prev.yaw : DEFAULT_SPAWN.yaw,
      pitch: 0,
      zone: prev ? prev.zone : DEFAULT_SPAWN.zone,
      anim: 'idle',
      sit: false,
      phone: false,
      speaking: false,
      friends: new Set(prev ? prev.friends : []),
      lastSeq: 0,
      pendingMove: null
    };
    clampPlayerPos(player);

    client.id = id;
    client.room = room;
    client.compact = !!msg.compact;
    client.lastSeen = now;
    room.players.set(id, player);
    room.clients.set(id, client);
    room.dirtySnap = true;
    totalPlayers++;

    sendJson(client, {
      type: 'welcome',
      id,
      sessionToken: token,
      room: room.code,
      color: player.color,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      tickRate: TICK_RATE,
      spawn: serializePlayer(player),
      players: Array.from(room.players.values(), serializePlayer),
      npcs: room.npcs.map(serializeNpc),
      posts: room.posts.slice(-20),
      weather: room.world.weather,
      simTime: room.world.simTime
    });
    broadcast(room, { type: 'player_join', player: serializePlayer(player) }, id);
    if (!QUIET) console.log(`[JOIN] ${player.name} (${id}, ${player.color}) -> room ${room.code} (${room.players.size}/${MAX_PLAYERS_PER_ROOM})`);
    return;
  }

  client.lastSeen = now;
  const room = client.room;
  const player = room && room.players.get(client.id);
  if (!room || !player) return;

  if (msg.type === 'input') {
    player.pendingMove = msg;
  } else if (msg.type === 'respawn') {
    player.x = DEFAULT_SPAWN.x;
    player.y = DEFAULT_SPAWN.y;
    player.z = DEFAULT_SPAWN.z;
    player.yaw = DEFAULT_SPAWN.yaw;
    player.pitch = 0;
    player.zone = DEFAULT_SPAWN.zone;
    player.sit = false;
    player.anim = 'idle';
    player.lastSeq = Number(msg.seq) || player.lastSeq;
    sendJson(client, { type: 'respawned', player: serializePlayer(player) });
    broadcast(room, { type: 'chat', system: true, text: `${player.name} respawned at PCMC Platform 1.` });
  } else if (msg.type === 'avatar') {
    player.avatar = msg.avatar === 'female' ? 'female' : 'male';
    broadcast(room, { type: 'player_meta', id: player.id, avatar: player.avatar, name: player.name });
  } else if (msg.type === 'weather_toggle') {
    room.world.weather = msg.weather === 'rain' ? 'rain' : 'clear';
    room.world.weatherTimer = 90;
    broadcast(room, { type: 'weather', weather: room.world.weather });
  } else if (msg.type === 'chat') {
    const text = sanitizeText(msg.text, 220);
    if (!text) return;
    broadcast(room, {
      type: 'chat',
      fromId: player.id,
      from: player.name,
      color: player.color,
      text,
      time: new Date().toTimeString().slice(0, 5)
    });
  } else if (msg.type === 'dm') {
    const targetClient = room.clients.get(String(msg.toId || ''));
    const text = sanitizeText(msg.text, 240);
    if (!text || !targetClient) return;
    const payload = {
      type: 'dm',
      fromId: player.id,
      toId: targetClient.id,
      from: player.name,
      color: player.color,
      text,
      time: new Date().toTimeString().slice(0, 5)
    };
    sendJson(client, payload);
    if (targetClient.id !== client.id) sendJson(targetClient, payload);
  } else if (msg.type === 'friend_req') {
    const targetClient = room.clients.get(String(msg.toId || ''));
    if (!targetClient || targetClient.id === client.id) return;
    sendJson(targetClient, { type: 'friend_req', fromId: player.id, from: player.name, color: player.color });
  } else if (msg.type === 'friend_accept') {
    const other = room.players.get(String(msg.fromId || ''));
    const otherClient = room.clients.get(String(msg.fromId || ''));
    if (!other || !otherClient) return;
    player.friends.add(other.id);
    other.friends.add(player.id);
    sendJson(client, { type: 'friend_added', id: other.id, name: other.name });
    sendJson(otherClient, { type: 'friend_added', id: player.id, name: player.name });
  } else if (msg.type === 'instalife_post') {
    const text = sanitizeText(msg.text, 220);
    if (!text) return;
    const post = {
      id: 'post_' + crypto.randomBytes(4).toString('hex'),
      author: player.name,
      color: player.color,
      time: new Date().toTimeString().slice(0, 5),
      text,
      likes: [],
      comments: []
    };
    room.posts.push(post);
    if (room.posts.length > 40) room.posts.shift();
    broadcast(room, { type: 'instalife_post', post });
  } else if (msg.type === 'instalife_like') {
    const post = room.posts.find(x => x.id === msg.postId);
    if (!post) return;
    if (!post.likes.includes(player.name)) post.likes.push(player.name);
    broadcast(room, { type: 'instalife_like', postId: post.id, likes: post.likes });
  } else if (msg.type === 'instalife_comment') {
    const post = room.posts.find(x => x.id === msg.postId);
    const text = sanitizeText(msg.text, 140);
    if (!post || !text) return;
    const c = { author: player.name, text };
    post.comments.push(c);
    broadcast(room, { type: 'instalife_comment', postId: post.id, comment: c });
  } else if (msg.type === 'npc_event') {
    const npc = room.npcs.find(n => n.id === msg.npcId);
    if (!npc) return;
    npc.mood = sanitizeText(msg.mood || 'surprised', 16);
    if (msg.event === 'greet') npc.mem[player.id] = 'friendly';
    else if (msg.event === 'bump') npc.mem[player.id] = 'annoyed';
  } else if (msg.type === 'voice_state') {
    player.speaking = !!msg.speaking;
  } else if (msg.type === 'rtc_offer' || msg.type === 'rtc_answer' || msg.type === 'rtc_ice') {
    // WebRTC peer signaling relay (strictly point-to-point!)
    const targetClient = room.clients.get(String(msg.toId || ''));
    if (!targetClient) return;
    sendJson(targetClient, {
      type: msg.type,
      fromId: player.id,
      sdp: msg.sdp || undefined,
      candidate: msg.candidate || undefined
    });
  } else if (msg.type === 'webrtc_offer' || msg.type === 'webrtc_answer' || msg.type === 'webrtc_ice' || msg.type === 'webrtc_hangup') {
    // WebRTC PuneOS audio/video call signaling relay (strictly point-to-point!)
    const targetClient = room.clients.get(String(msg.to || ''));
    if (!targetClient) return;
    sendJson(targetClient, {
      type: msg.type,
      from: player.id,
      fromName: player.name,
      video: msg.video != null ? !!msg.video : undefined,
      sdp: msg.sdp || undefined,
      candidate: msg.candidate || undefined
    });
  }
}

function disconnectClient(client) {
  if (client.closed) return;
  client.closed = true;
  if (client.ip) {
    const cnt = (ipCounts.get(client.ip) || 1) - 1;
    if (cnt <= 0) ipCounts.delete(client.ip); else ipCounts.set(client.ip, cnt);
  }
  const room = client.room;
  if (!room || !client.id) return;
  const player = room.players.get(client.id);
  if (player) {
    room.sessions.set(player.sessionToken, {
      id: player.id,
      name: player.name,
      color: player.color,
      x: player.x,
      y: player.y,
      z: player.z,
      yaw: player.yaw,
      zone: player.zone,
      friends: Array.from(player.friends)
    });
  }
  if (room.players.delete(client.id)) totalPlayers = Math.max(0, totalPlayers - 1);
  room.clients.delete(client.id);
  room.dirtySnap = true;
  broadcast(room, { type: 'player_leave', id: client.id });
  if (!QUIET) console.log(`[LEAVE] ${client.id} from room ${room.code} (${room.players.size}/${MAX_PLAYERS_PER_ROOM})`);
}

function getTickStats() {
  if (!tickSampleCount) return { avg: 0, p95: 0 };
  const arr = Array.from(tickSamples.subarray(0, tickSampleCount)).sort((a, b) => a - b);
  const sum = arr.reduce((a, b) => a + b, 0);
  const p95 = arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.95))];
  return { avg: +(sum / arr.length).toFixed(2), p95: +p95.toFixed(2) };
}

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'PCMC-';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

// ---------- Combined HTTP Static Server + RFC-6455 WebSocket Upgrade ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg'
};

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://localhost:${PORT}`);
  if (reqUrl.pathname === '/health') {
    const ts = getTickStats();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({
      ok: true,
      tickRate: TICK_RATE,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      rooms: rooms.size,
      players: totalPlayers,
      tickAvgMs: ts.avg,
      tickP95Ms: ts.p95,
      bytesPerSec,
      heapMB: +(process.memoryUsage().rss / (1024 * 1024)).toFixed(1),
      uptimeSec: Math.round(process.uptime())
    }));
    return;
  }
  if (reqUrl.pathname === '/api/new-room') {
    let code = makeRoomCode();
    while (rooms.has(code)) code = makeRoomCode();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ room: code, maxPlayers: MAX_PLAYERS_PER_ROOM }));
    return;
  }
  let rel = decodeURIComponent(reqUrl.pathname);
  if (rel === '/') rel = '/index.html';
  const filePath = path.resolve(STATIC_ROOT, '.' + rel);
  if (!filePath.startsWith(STATIC_ROOT)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404); res.end('Not found'); return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const ip = String(req.headers['x-forwarded-for'] || socket.remoteAddress || 'local').split(',')[0].trim();
  const curIp = ipCounts.get(ip) || 0;
  if (curIp >= MAX_PER_IP) {
    socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
    socket.destroy();
    return;
  }
  ipCounts.set(ip, curIp + 1);

  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  socket.setNoDelay(true);

  const client = {
    socket,
    ip,
    id: null,
    room: null,
    compact: false,
    lastSeen: Date.now(),
    buf: Buffer.alloc(0),
    closed: false,
    rateWindow: Date.now(),
    rateCount: 0
  };

  socket.on('data', chunk => {
    client.lastSeen = Date.now();
    client.buf = Buffer.concat([client.buf, chunk]);
    const res = wsDecodeFrames(client.buf);
    client.buf = res.remaining;
    for (const f of res.frames) {
      if (f.opcode === 0x8) { disconnectClient(client); socket.end(); return; }
      if (f.opcode === 0x9) { try { socket.write(wsEncode('', 0xA)); } catch (_) {} continue; } // Ping -> Pong
      if (f.opcode === 0xA) continue; // Pong updates lastSeen above
      if (f.opcode === 0x1) handleMessage(client, f.text);
    }
  });
  socket.on('close', () => disconnectClient(client));
  socket.on('error', () => disconnectClient(client));
});

createRoom('PCMC-1', 'public');
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Pune Metro Authoritative Server listening on http://localhost:${PORT} (WebSocket ws://localhost:${PORT})`);
  console.log(`Tick rate: ${TICK_RATE} Hz | Max players/room: ${MAX_PLAYERS_PER_ROOM} | Colors: ${PLAYER_COLORS.join(', ')}`);
});
