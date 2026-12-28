#!/usr/bin/env node
'use strict';

/**
 * Pune Metro 5,000+ Player Cluster Supervisor & Room-Affinity Hash Router
 * - Forks N worker processes across CPU cores (default: min(os.cpus().length, 8))
 * - Deterministically routes HTTP/WebSocket upgrades by ?room=CODE to the exact same worker
 *   holding that room's authoritative truth (zero Redis required, zero split-brain!)
 * - Auto-restarts crashed workers immediately with backoff so the server stays online 24/7
 *
 * Run:
 *   node server/cluster.js
 */

const cluster = require('cluster');
const http = require('http');
const net = require('net');
const os = require('os');

const PUBLIC_PORT = Number(process.env.PORT || 8080);
const WORKER_BASE_PORT = Number(process.env.WORKER_BASE_PORT || 19000);
const NUM_WORKERS = Math.max(1, Number(process.env.WORKERS || Math.min(os.cpus().length || 2, 8)));

if (cluster.isPrimary) {
  const workers = []; // idx -> { proc, port }

  function spawnWorker(idx) {
    const port = WORKER_BASE_PORT + idx;
    const proc = cluster.fork({
      PORT: String(port),
      WORKER_IDX: String(idx),
      QUIET: process.env.QUIET || '1',
      MAX_PER_IP: process.env.MAX_PER_IP || '64'
    });
    workers[idx] = { proc, port, startedAt: Date.now() };
    proc.on('exit', (code, signal) => {
      if (shuttingDown) return;
      console.error(`[CLUSTER] Worker ${idx} (port ${port}) exited (${code}/${signal}), restarting...`);
      const upMs = Date.now() - workers[idx].startedAt;
      setTimeout(() => spawnWorker(idx), upMs < 2000 ? 1500 : 150);
    });
  }

  let shuttingDown = false;
  for (let i = 0; i < NUM_WORKERS; i++) spawnWorker(i);

  function hashRoom(code) {
    const s = String(code || 'PCMC-1').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'PCMC-1';
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h) % NUM_WORKERS;
  }

  function pickWorker(reqUrl) {
    try {
      const u = new URL(reqUrl || '/', 'http://localhost');
      const room = u.searchParams.get('room');
      if (room) return workers[hashRoom(room)];
    } catch (_) {}
    return workers[0];
  }

  // Aggregate /health across all workers
  async function aggregateHealth(res) {
    const parts = await Promise.all(workers.map(w => new Promise(resolve => {
      const req = http.get(`http://127.0.0.1:${w.port}/health`, r => {
        let body = '';
        r.on('data', c => { body += c; });
        r.on('end', () => {
          try { resolve(JSON.parse(body)); } catch (_) { resolve({ ok: false }); }
        });
      });
      req.setTimeout(1500, () => { req.destroy(); resolve({ ok: false }); });
      req.on('error', () => resolve({ ok: false }));
    })));
    const summary = {
      ok: parts.every(p => p.ok),
      mode: 'cluster-room-hash',
      workers: NUM_WORKERS,
      tickRate: 30,
      maxPlayersPerRoom: 5,
      rooms: parts.reduce((a, p) => a + (p.rooms || 0), 0),
      players: parts.reduce((a, p) => a + (p.players || 0), 0),
      bytesPerSec: parts.reduce((a, p) => a + (p.bytesPerSec || 0), 0),
      heapMB: +parts.reduce((a, p) => a + (p.heapMB || 0), 0).toFixed(1),
      maxWorkerTickP95Ms: +Math.max(0, ...parts.map(p => p.tickP95Ms || 0)).toFixed(2)
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(summary));
  }

  const proxy = http.createServer((req, res) => {
    if (req.url && req.url.split('?')[0] === '/health') {
      aggregateHealth(res);
      return;
    }
    const w = pickWorker(req.url);
    const pReq = http.request({
      host: '127.0.0.1',
      port: w.port,
      path: req.url,
      method: req.method,
      headers: req.headers
    }, pRes => {
      res.writeHead(pRes.statusCode || 200, pRes.headers);
      pRes.pipe(res);
    });
    pReq.on('error', () => { res.writeHead(502); res.end('Worker restarting'); });
    req.pipe(pReq);
  });

  // Zero-copy TCP stream pipe for WebSocket upgrades routed deterministically by ?room=
  proxy.on('upgrade', (req, clientSocket, head) => {
    const w = pickWorker(req.url);
    const upstream = net.connect(w.port, '127.0.0.1', () => {
      let rawHeaders = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        rawHeaders += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
      }
      rawHeaders += '\r\n';
      upstream.write(rawHeaders);
      if (head && head.length) upstream.write(head);
      clientSocket.pipe(upstream);
      upstream.pipe(clientSocket);
    });
    upstream.on('error', () => clientSocket.destroy());
    clientSocket.on('error', () => upstream.destroy());
  });

  proxy.listen(PUBLIC_PORT, '0.0.0.0', () => {
    console.log(`Pune Metro Cluster Router listening on http://localhost:${PUBLIC_PORT} -> ${NUM_WORKERS} authoritative workers (capacity target: 5,000+ CCU / 1,000+ rooms x 5)`);
  });

  function shutdown() {
    shuttingDown = true;
    proxy.close(() => process.exit(0));
    workers.forEach(w => { try { w.proc.kill('SIGTERM'); } catch (_) {} });
    setTimeout(() => process.exit(0), 2000).unref();
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} else {
  require('./server.js');
}
