#!/usr/bin/env node
'use strict';

/**
 * Load Benchmark for Pune Metro Server (real WebSocket clients!)
 * Usage:
 *   node server/bench.js [rooms=20] [playersPerRoom=5] [port=8080] [seconds=4]
 */

const ROOMS = Number(process.argv[2] || 20);
const PER_ROOM = Math.min(5, Number(process.argv[3] || 5));
const PORT = Number(process.argv[4] || 8080);
const SECONDS = Number(process.argv[5] || 4);

async function main() {
  const total = ROOMS * PER_ROOM;
  console.log(`Benchmarking ${ROOMS} rooms x ${PER_ROOM} players = ${total} real WebSocket clients on ws://127.0.0.1:${PORT}...`);
  const sockets = [];
  let msgCount = 0;
  let byteCount = 0;
  let errors = 0;

  const tConn0 = Date.now();
  const batchSize = 25;
  for (let start = 0; start < total; start += batchSize) {
    const end = Math.min(total, start + batchSize);
    await Promise.all(Array.from({ length: end - start }, (_, k) => new Promise(resolve => {
      const idx = start + k;
      const room = `BENCH-${Math.floor(idx / PER_ROOM)}`;
      const ws = new WebSocket(`ws://127.0.0.1:${PORT}/?room=${room}`);
      sockets.push({ ws, room, idx, seq: 0, x: 4.0, z: 24.0 });
      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'join', name: `B${idx}`, room, avatar: idx % 2 ? 'female' : 'male', compact: true }));
        resolve();
      };
      ws.onmessage = ev => {
        msgCount++;
        byteCount += typeof ev.data === 'string' ? ev.data.length : (ev.data.byteLength || 0);
      };
      ws.onerror = () => { errors++; resolve(); };
    })));
  }
  console.log(`Connected ${sockets.length} clients in ${Date.now() - tConn0} ms (errors: ${errors})`);

  // Send realistic 10 Hz movement inputs from every player
  const tRun0 = Date.now();
  const timer = setInterval(() => {
    for (let i = 0; i < sockets.length; i++) {
      const s = sockets[i];
      if (s.ws.readyState !== 1) continue;
      s.seq++;
      s.x = 3.2 + Math.sin(s.seq * 0.1 + i) * 1.1;
      s.z = 22.0 + Math.cos(s.seq * 0.08 + i) * 3.0;
      s.ws.send(JSON.stringify({
        type: 'input', seq: s.seq,
        x: +s.x.toFixed(2), y: 0.915, z: +s.z.toFixed(2),
        yaw: 0.5, zone: 'platform', anim: 'walk', dt: 0.1
      }));
    }
  }, 100);

  await new Promise(r => setTimeout(r, SECONDS * 1000));
  clearInterval(timer);

  const elapsed = (Date.now() - tRun0) / 1000;
  const health = await fetch(`http://127.0.0.1:${PORT}/health`).then(r => r.json()).catch(() => ({}));
  console.log('--- BENCHMARK RESULTS ---');
  console.log(`Messages received: ${msgCount} (${(msgCount / elapsed).toFixed(0)} msg/s)`);
  console.log(`Bandwidth received: ${(byteCount / 1024 / elapsed).toFixed(1)} KB/s total (${(byteCount / total / elapsed).toFixed(0)} B/s/player)`);
  console.log(`Server /health: ${JSON.stringify(health)}`);
  if (health.heapMB && total > 0) {
    console.log(`Estimated RSS/Heap per player: ${(health.heapMB * 1024 / total).toFixed(1)} KB/player`);
  }

  sockets.forEach(s => { try { s.ws.close(); } catch (_) {} });
  setTimeout(() => process.exit(0), 300);
}

main().catch(e => { console.error(e); process.exit(1); });
