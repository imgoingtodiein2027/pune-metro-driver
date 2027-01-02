#!/usr/bin/env node
// Headless Node QA & Logic Verification Suite for Pune Metro Driver
// Strictly read-only against src/*.js — creates no side effects in app code.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'src');

// ---------- Minimal Structured Test Runner ----------
const stats = { passed: 0, failed: 0, skipped: 0, notes: [] };
const failures = [];

function suite(title) {
  console.log(`\n=== ${title} ===`);
}

function test(name, fn) {
  try {
    const res = fn();
    if (res && res.__skip) {
      stats.skipped++;
      console.log(`  [SKIP] ${name} (${res.reason})`);
      return;
    }
    stats.passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    stats.failed++;
    failures.push({ name, err });
    console.log(`  [FAIL] ${name}`);
    console.log(`         ${err && err.message ? err.message : String(err)}`);
  }
}

function skip(reason) {
  return { __skip: true, reason };
}

function auditNote(severity, msg) {
  stats.notes.push({ severity, msg });
  console.log(`  [AUDIT:${severity}] ${msg}`);
}

// ---------- Minimal Browser / Three.js Sandbox Mocks ----------
function makeVec3(x = 0, y = 0, z = 0) {
  return {
    x, y, z,
    set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; },
    clone() { return makeVec3(this.x, this.y, this.z); }
  };
}

function makeEuler(x = 0, y = 0, z = 0) {
  return {
    x, y, z,
    set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
    copy(e) { this.x = e.x; this.y = e.y; this.z = e.z; return this; }
  };
}

function makeObject3D(extra = {}) {
  return {
    name: '',
    visible: true,
    children: [],
    userData: {},
    position: makeVec3(),
    rotation: makeEuler(),
    add(child) {
      if (child && this.children.indexOf(child) === -1) this.children.push(child);
      return this;
    },
    remove(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      return this;
    },
    clone() {
      const c = makeObject3D(extra);
      c.name = this.name;
      c.position.copy(this.position);
      c.rotation.copy(this.rotation);
      return c;
    },
    ...extra
  };
}

function makeThreeMock() {
  class Group {
    constructor() { return makeObject3D(); }
  }
  class Mesh {
    constructor(geometry, material) {
      return makeObject3D({ geometry, material });
    }
  }
  class CylinderGeometry {
    constructor(rt, rb, h, seg) {
      this.params = { rt, rb, h, seg };
    }
    rotateZ() { return this; }
  }
  class BoxGeometry {
    constructor(w, h, d) { this.params = { w, h, d }; }
  }
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { Object.assign(this, makeVec3(x, y, z)); }
  }
  class Matrix4 {
    constructor() { this.elements = new Float32Array(16); }
    identity() { return this; }
    compose() { return this; }
    copy() { return this; }
    multiplyMatrices() { return this; }
    makeTranslation() { return this; }
    makeRotationY() { return this; }
    makeScale() { return this; }
  }
  class Quaternion {
    constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
    setFromEuler() { return this; }
    copy() { return this; }
  }
  class Euler {
    constructor(x = 0, y = 0, z = 0, order = 'XYZ') { this.x = x; this.y = y; this.z = z; this.order = order; }
    set(x, y, z, order) { this.x = x; this.y = y; this.z = z; if (order) this.order = order; return this; }
  }
  class Box3 {
    constructor() { this.min = new Vector3(0, 0, 0); this.max = new Vector3(0, 0, 0); }
    setFromObject() { return this; }
    getSize(t) { t.x = this.max.x - this.min.x; t.y = this.max.y - this.min.y; t.z = this.max.z - this.min.z; return t; }
    getCenter(t) { t.x = (this.max.x + this.min.x) * 0.5; t.y = (this.max.y + this.min.y) * 0.5; t.z = (this.max.z + this.min.z) * 0.5; return t; }
    isEmpty() { return false; }
  }
  return { Group, Mesh, CylinderGeometry, BoxGeometry, Vector3, Matrix4, Quaternion, Euler, Box3 };
}

function createWindowSandbox({ withThree = false, audioCtxFactory = null } = {}) {
  const listeners = [];
  const timers = [];
  let fakePerf = 10000;

  const doc = {
    addEventListener(ev, fn, opts) { listeners.push({ ev, fn, opts }); },
    removeEventListener() {},
    createElement() { return { style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {} }; },
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };

  const win = {
    document: doc,
    console,
    Math,
    Date,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    Error,
    Float32Array,
    Float64Array,
    Int32Array,
    Uint8Array,
    Map,
    Set,
    WeakMap,
    JSON,
    parseInt,
    parseFloat,
    isFinite,
    isNaN,
    performance: { now: () => (fakePerf += 10) },
    setTimeout(fn, ms) {
      const id = timers.length + 1;
      timers.push({ id, fn, ms });
      return id;
    },
    clearTimeout() {},
    atob(s) { return Buffer.from(s, 'base64').toString('binary'); },
    __listeners: listeners
  };

  if (withThree) {
    win.THREE = makeThreeMock();
    win.PM_3D = {
      M(hex, opts) { return { hex, opts: opts || {} }; },
      box(parent, mat, w, h, d, x, y, z) {
        const m = makeObject3D({ mat, size: { w, h, d } });
        m.position.set(x || 0, y || 0, z || 0);
        if (parent && parent.add) parent.add(m);
        return m;
      }
    };
  }

  if (audioCtxFactory) {
    win.AudioContext = audioCtxFactory;
    win.webkitAudioContext = audioCtxFactory;
  }

  win.window = win;
  win.self = win;
  win.globalThis = win;

  const ctx = vm.createContext(win);
  return { win, ctx, listeners, timers };
}

function loadSrc(fileName, ctx) {
  const fullPath = path.join(SRC_DIR, fileName);
  const code = fs.readFileSync(fullPath, 'utf8');
  vm.runInContext(code, ctx, { filename: fullPath });
  return fullPath;
}

// =====================================================================
// 1. Syntax Check (`node --check`) for every `.js` file in src/
// =====================================================================
suite('1. Syntax Check (node --check on src/*.js)');

const jsFiles = fs.readdirSync(SRC_DIR)
  .filter((f) => f.endsWith('.js'))
  .sort();

test(`src/ contains JS files (${jsFiles.length} found)`, () => {
  assert.ok(jsFiles.length > 0, 'Expected at least one .js file in src/');
});

for (const f of jsFiles) {
  test(`node --check src/${f}`, () => {
    const full = path.join(SRC_DIR, f);
    execFileSync(process.execPath, ['--check', full], { encoding: 'utf8', stdio: 'pipe' });
  });
}

// =====================================================================
// 2. data.js Invariants
// =====================================================================
suite('2. data.js Invariants');

const dataEnv = createWindowSandbox();
loadSrc('data.js', dataEnv.ctx);
const D = dataEnv.win.PM_DATA;

test('PM_DATA exposes expected API', () => {
  assert.ok(D && typeof D === 'object', 'window.PM_DATA missing');
  for (const fn of ['getStationList', 'hw', 'lastT', 'times', 'nextAt', 'nextTwo', 'liveTrains', 'dname', 'hourVol', 'dayPart', 'loadLabel', 'typeWeights', 'hashSeed', 'hms', 'mins']) {
    assert.equal(typeof D[fn], 'function', `PM_DATA.${fn} should be a function`);
  }
});

const REQUIRED_LINES = ['purple', 'aqua', 'pink'];

test('All 3 lines (purple, aqua, pink) exist and are complete', () => {
  assert.deepEqual(Object.keys(D.LINES).sort(), [...REQUIRED_LINES].sort());
  for (const k of REQUIRED_LINES) {
    const L = D.LINES[k];
    assert.ok(L.label && typeof L.label === 'string', `${k}.label invalid`);
    for (const col of ['edge', 'band', 'body', 'seat']) {
      assert.match(L[col], /^#[0-9a-fA-F]{6}$/, `${k}.${col} must be 6-digit hex`);
    }
    assert.ok(Number.isFinite(L.v) && L.v > 0, `${k}.v must be > 0`);
    assert.ok(Array.isArray(L.last) && L.last.length === 2, `${k}.last must be [up, down]`);
    for (const h of L.last) {
      assert.ok(Number.isFinite(h) && h > 6 && h <= 24, `${k}.last hour out of range: ${h}`);
    }
    assert.ok(Array.isArray(L.st) && L.st.length >= 2, `${k}.st must have >= 2 stations`);
    assert.ok(Array.isArray(L.w) && L.w.length === L.st.length, `${k}.w length must match st`);
    assert.ok(L.w.every((w) => Number.isFinite(w) && w > 0), `${k}.w must be strictly positive`);
    assert.ok(L.info && typeof L.info === 'string', `${k}.info missing`);

    const names = L.st.map((s) => s.name);
    assert.equal(new Set(names).size, names.length, `${k} has duplicate station names`);
    for (const s of L.st) {
      assert.ok(s.name && typeof s.name === 'string', `${k} station name invalid`);
      assert.ok(Object.prototype.hasOwnProperty.call(D.DEVN, s.name), `Missing Devanagari mapping for '${s.name}' on ${k}`);
      assert.ok(D.dname(s.name).length > 0 && D.dname(s.name) !== s.name, `DEVN['${s.name}'] should be localized`);
    }
  }
});

test('District Court interchange exists on all 3 lines', () => {
  for (const k of REQUIRED_LINES) {
    const names = D.LINES[k].st.map((s) => s.name);
    assert.ok(names.includes('District Court'), `${k} missing District Court interchange`);
  }
});

for (const k of REQUIRED_LINES) {
  test(`${k}: station worldX strictly increasing & bidirectional symmetry`, () => {
    const fwd = D.getStationList(k, 1);
    const rev = D.getStationList(k, -1);
    assert.equal(fwd.length, D.LINES[k].st.length);
    assert.equal(rev.length, fwd.length);

    for (const [label, list] of [['dir=+1', fwd], ['dir=-1', rev]]) {
      assert.equal(list[0].worldX, 0, `${k} ${label}: first worldX must be 0`);
      assert.equal(list[0].gap, 0, `${k} ${label}: first gap must be 0`);
      for (let i = 1; i < list.length; i++) {
        assert.ok(Number.isFinite(list[i].gap) && list[i].gap > 0, `${k} ${label}[${i}] gap must be > 0`);
        assert.ok(list[i].worldX > list[i - 1].worldX, `${k} ${label}: worldX not strictly increasing at ${i}`);
        assert.equal(list[i].worldX, list[i - 1].worldX + list[i].gap, `${k} ${label}: worldX != prev + gap at ${i}`);
      }
    }

    assert.equal(fwd[fwd.length - 1].worldX, rev[rev.length - 1].worldX, `${k}: forward/reverse corridor length mismatch`);
    const fwdNames = fwd.map((s) => s.name);
    const revNames = rev.map((s) => s.name).reverse();
    assert.deepEqual(fwdNames, revNames, `${k}: reversed names do not mirror forward list`);

    if (k === 'purple') {
      const fwdUnder = fwd.filter((s) => s.underground).map((s) => s.name).sort();
      const revUnder = rev.filter((s) => s.underground).map((s) => s.name).sort();
      assert.equal(fwdUnder.length, 5, 'Purple should have 5 underground stations');
      assert.deepEqual(fwdUnder, revUnder, 'Purple underground set must match across directions');
    }
  });

  test(`${k}: headways strictly positive across 24h & evening peak <= off-peak`, () => {
    for (let t = 0; t < 86400; t += 900) {
      const h = D.hw(k, t);
      assert.ok(Number.isFinite(h) && h > 0, `${k} hw(${t}) must be > 0, got ${h}`);
      assert.ok(h >= 60 && h <= 3600, `${k} hw(${t})=${h} outside [60, 3600]s`);
    }
    const peakHw = D.hw(k, 18 * 3600);
    const offPeakHw = D.hw(k, 13 * 3600);
    assert.ok(peakHw < offPeakHw, `${k}: expected evening peak headway (${peakHw}) < off-peak (${offPeakHw})`);
  });

  test(`${k}: schedule arrival/departure ordering & cache parity`, () => {
    const dep = 8 * 3600 + 15 * 60;
    for (const d of [1, -1]) {
      const st = D.getStationList(k, d);
      const cached = D.times(st, D.LINES[k].v, dep, k, d);
      const uncached = D.times(st, D.LINES[k].v, dep);
      assert.deepEqual(cached, uncached, `${k} dir=${d}: cached times() differs from uncached`);
      assert.equal(cached.length, st.length);
      assert.equal(cached[0].a, dep);
      assert.equal(cached[0].d, dep);
      for (let i = 1; i < cached.length; i++) {
        assert.ok(Number.isFinite(cached[i].a) && Number.isFinite(cached[i].d));
        assert.ok(cached[i].a > cached[i - 1].d, `${k} dir=${d}[${i}]: arrival <= prev departure`);
        assert.ok(cached[i].d >= cached[i].a, `${k} dir=${d}[${i}]: departure < arrival`);
        assert.equal(cached[i].d - cached[i].a, 20, `${k} dir=${d}[${i}]: unexpected dwell != 20s`);
      }
    }
  });

  test(`${k}: nextAt / nextTwo ordering & end-of-service handling`, () => {
    const midIdx = Math.floor(D.LINES[k].st.length / 2);
    for (const d of [1, -1]) {
      const now = 9 * 3600 + 123;
      const n1 = D.nextAt(k, d, midIdx, now);
      const n2 = D.nextTwo(k, d, midIdx, now);
      assert.ok(n1 && n1.arr >= now && n1.arr >= n1.dep, `${k} dir=${d}: nextAt invalid`);
      assert.equal(n2.length, 2, `${k} dir=${d}: nextTwo should return 2 departures at 09:02`);
      assert.equal(n2[0].dep, n1.dep);
      assert.equal(n2[0].arr, n1.arr);
      assert.ok(n2[1].dep > n2[0].dep && n2[1].arr > n2[0].arr, `${k} dir=${d}: nextTwo not strictly increasing`);

      const late = D.lastT(k, d) + 3 * 3600;
      assert.equal(D.nextAt(k, d, 0, late), null, `${k} dir=${d}: expected null after service`);
      assert.equal(D.nextTwo(k, d, 0, late).length, 0, `${k} dir=${d}: expected [] after service`);
    }
  });

  test(`${k}: liveTrains valid coordinates & states across operating day`, () => {
    const sampleTimes = [4 * 3600, 6 * 3600, 8.5 * 3600, 13 * 3600, 18.5 * 3600, 22 * 3600, 26 * 3600];
    for (const d of [1, -1]) {
      const st = D.getStationList(k, d);
      const maxX = st[st.length - 1].worldX;
      for (const now of sampleTimes) {
        const trains = D.liveTrains(k, d, now);
        assert.ok(Array.isArray(trains));
        if (now < 6 * 3600 || now > D.lastT(k, d) + 7200) {
          assert.equal(trains.length, 0, `${k} dir=${d} at ${now}: expected no live trains outside service`);
        }
        for (const tr of trains) {
          assert.ok(Number.isFinite(tr.x) && tr.x >= 0 && tr.x <= maxX, `${k} dir=${d} x=${tr.x} out of [0, ${maxX}]`);
          assert.ok(Number.isInteger(tr.i) && tr.i >= 0 && tr.i < st.length, `${k} dir=${d} i=${tr.i} out of range`);
          assert.ok(tr.dep <= now, `${k} dir=${d} live train has dep in future`);
          assert.ok(Number.isFinite(tr.eta), `${k} dir=${d} eta not finite`);
          if (tr.at) {
            assert.equal(tr.x, st[tr.i].worldX, `${k} dir=${d} stopped train x != station worldX`);
          } else {
            assert.ok(tr.i > 0, `${k} dir=${d} moving train cannot target index 0`);
            assert.ok(tr.x >= st[tr.i - 1].worldX && tr.x <= st[tr.i].worldX, `${k} dir=${d} train x outside segment`);
            assert.ok(tr.eta > 0, `${k} dir=${d} approaching train should have positive eta`);
          }
        }
      }
      assert.ok(D.liveTrains(k, d, 9 * 3600).length > 0, `${k} dir=${d}: expected active trains at 09:00`);
    }
  });
}

test('data.js helper utilities (hourVol, loadLabel, dayPart, typeWeights, hashSeed, hms, mins)', () => {
  for (let h = 0; h < 24; h++) {
    const t = h * 3600;
    const hv = D.hourVol(t);
    assert.ok(Number.isFinite(hv) && hv >= 0 && hv <= 1, `hourVol(${t})=${hv} out of [0,1]`);
    const ll = D.loadLabel(t);
    assert.ok(['LOW', 'MODERATE', 'HIGH', 'PACKED'].includes(ll.t));
    assert.match(ll.c, /^#[0-9a-fA-F]{6}$/);
    assert.ok(ll.v >= 0 && ll.v <= 1);
    assert.ok(typeof D.dayPart(h) === 'string' && D.dayPart(h).length > 0);
    const tw = D.typeWeights(h);
    for (const tk of D.TYPE_KEYS) {
      assert.ok(Number.isFinite(tw[tk]) && tw[tk] > 0, `typeWeights(${h}).${tk} invalid`);
    }
  }
  for (let i = -50; i <= 50; i++) {
    const hs = D.hashSeed(i);
    assert.ok(Number.isFinite(hs) && hs >= 0 && hs < 1, `hashSeed(${i})=${hs} out of [0,1)`);
  }
  assert.equal(D.hms(0), '00:00:00');
  assert.equal(D.hms(3661), '01:01:01');
  assert.equal(D.hms(-60), '23:59:00');
  assert.equal(D.hms(86400 + 5), '00:00:05');
  assert.equal(D.mins(10), 'arriving');
  assert.equal(D.mins(61), '2 min');
});

// =====================================================================
// 3. spatial_math.js (skip gracefully if absent)
// =====================================================================
suite('3. spatial_math.js (conditional)');

const spatialPath = path.join(SRC_DIR, 'spatial_math.js');
if (!fs.existsSync(spatialPath)) {
  test('spatial_math.js tests', () => skip('src/spatial_math.js not present yet'));
} else {
  const smEnv = createWindowSandbox({ withThree: true });
  const beforeKeys = new Set(Object.keys(smEnv.win));
  loadSrc('spatial_math.js', smEnv.ctx);
  const addedKeys = Object.keys(smEnv.win).filter((k) => !beforeKeys.has(k));
  const SM = smEnv.win.PM_MATH || smEnv.win.PM_SPATIAL || smEnv.win.SpatialMath || (addedKeys.length === 1 ? smEnv.win[addedKeys[0]] : null);

  test(`spatial_math.js loaded (exports: ${addedKeys.join(', ') || 'none'})`, () => {
    assert.ok(SM && typeof SM === 'object', `Expected exported namespace on window, saw: ${addedKeys.join(', ')}`);
  });

  // 3a. Spring convergence
  test('spring convergence toward target', () => {
    if (!SM) return skip('no namespace exported');
    const stepFn = SM.springStep || SM.dampSpring || SM.stepSpring || SM.criticallyDampedSpring || SM.smoothDamp;
    const SpringCtor = SM.Spring || SM.DampedSpring;

    if (typeof SpringCtor === 'function') {
      const sp = new SpringCtor({ value: 0, stiffness: 120, damping: 20 });
      if (typeof sp.setTarget === 'function') sp.setTarget(10);
      else sp.target = 10;
      const update = sp.step || sp.update;
      for (let i = 0; i < 300; i++) update.call(sp, 1 / 60);
      const val = typeof sp.value === 'number' ? sp.value : sp.x;
      assert.ok(Number.isFinite(val) && Math.abs(val - 10) < 0.05, `Spring did not converge: ${val}`);
      return;
    }

    if (typeof stepFn !== 'function') {
      return skip(`no recognized spring function in [${Object.keys(SM).join(', ')}]`);
    }

    let x = 0;
    const velObj = { v: 0 };
    const target = 10, dt = 1 / 60;
    for (let i = 0; i < 300; i++) {
      x = SM.smoothDamp(x, target, velObj, 0.25, Infinity, dt);
      assert.ok(Number.isFinite(x), `Spring produced non-finite value at step ${i}`);
    }
    assert.ok(Math.abs(x - target) < 0.05, `Spring did not converge: ${x}`);
  });

  // 3b. Angle wrapping
  test('angle wrapping within [-PI, PI] and shortest diff', () => {
    if (!SM) return skip('no namespace exported');
    const wrapFn = SM.wrapAngle || SM.wrapAnglePi || SM.normalizeAngle;
    const diffFn = SM.angleDiff || SM.shortestAngleDiff || SM.deltaAngle;
    if (typeof wrapFn !== 'function' && typeof diffFn !== 'function') {
      return skip(`no recognized angle wrap function in [${Object.keys(SM).join(', ')}]`);
    }
    if (typeof wrapFn === 'function') {
      for (const a of [-10 * Math.PI, -Math.PI * 1.5, -Math.PI - 0.1, 0, Math.PI + 0.25, 7 * Math.PI]) {
        const w = wrapFn(a);
        assert.ok(Number.isFinite(w) && w >= -Math.PI - 1e-9 && w <= Math.PI + 1e-9, `wrapAngle(${a}) = ${w} out of [-PI, PI]`);
      }
      assert.ok(Math.abs(wrapFn(Math.PI * 2 + 0.3) - 0.3) < 1e-6);
      assert.ok(Math.abs(wrapFn(-Math.PI * 2 - 0.3) + 0.3) < 1e-6);
    }
    if (typeof diffFn === 'function') {
      const d = diffFn(Math.PI - 0.1, -Math.PI + 0.1);
      assert.ok(Math.abs(Math.abs(d) - 0.2) < 1e-6, `shortest diff across +-PI expected +-0.2, got ${d}`);
    }
  });

  // 3c. Spatial hash query accuracy
  test('spatial hash query matches brute-force radius query', () => {
    if (!SM) return skip('no namespace exported');
    const Ctor = SM.SpatialHash || SM.SpatialHashGrid || SM.HashGrid;
    const factory = SM.createSpatialHash;
    let grid = null;
    if (typeof Ctor === 'function') grid = new Ctor(25);
    else if (typeof factory === 'function') grid = factory(25);
    else return skip(`no recognized SpatialHash in [${Object.keys(SM).join(', ')}]`);

    const pts = [];
    for (let i = 0; i < 60; i++) {
      const item = { id: i, x: ((i * 37) % 200) - 100, z: ((i * 53) % 200) - 100 };
      pts.push(item);
      if (typeof grid.insert === 'function') grid.insert(item, item.x, item.z);
      else if (typeof grid.add === 'function') grid.add(item, item.x, item.z);
      else return skip('SpatialHash missing insert/add method');
    }

    const qFn = grid.queryRadius || grid.query;
    if (typeof qFn !== 'function') return skip('SpatialHash missing query/queryRadius method');
    const found = qFn.call(grid, 10, -5, 30);
    assert.ok(Array.isArray(found), 'spatial query should return an array');
    const bruteIds = pts.filter((p) => Math.hypot(p.x - 10, p.z + 5) <= 30).map((p) => p.id);
    const foundIds = new Set(found.map((f) => (f && f.id !== undefined ? f.id : f && f.item && f.item.id)));
    for (const bid of bruteIds) {
      assert.ok(foundIds.has(bid), `SpatialHash missed entity id=${bid} within radius 30`);
    }
  });

  // 3d. Slab raycast hit/miss
  test('slab raycast detects hit and miss accurately', () => {
    if (!SM) return skip('no namespace exported');
    if (typeof SM.segmentIntersectsAABB === 'function') {
      const hit = SM.segmentIntersectsAABB(0, 0, 25, 0, 10, 20, -2, 2);
      const miss = SM.segmentIntersectsAABB(0, 0, -20, 0, 10, 20, -2, 2);
      const missSide = SM.segmentIntersectsAABB(0, 10, 25, 10, 10, 20, -2, 2);
      assert.equal(hit, true, 'Expected segmentIntersectsAABB hit');
      assert.equal(miss, false, 'Expected back-facing segment miss');
      assert.equal(missSide, false, 'Expected parallel offset segment miss');
      return;
    }
    const rayFn = SM.raycastAABB || SM.rayAABB || SM.slabRaycast || SM.intersectRayAABB;
    if (typeof rayFn !== 'function') {
      return skip(`no recognized slab raycast function in [${Object.keys(SM).join(', ')}]`);
    }
    const box = { minX: 10, minY: 0, minZ: -2, maxX: 20, maxY: 10, maxZ: 2 };
    const hit = rayFn({ x: 0, y: 5, z: 0 }, { x: 1, y: 0, z: 0 }, box);
    const miss = rayFn({ x: 0, y: 5, z: 0 }, { x: -1, y: 0, z: 0 }, box);
    const missUp = rayFn({ x: 0, y: 20, z: 0 }, { x: 1, y: 0, z: 0 }, box);
    if (hit === undefined) return skip(`slab raycast signature mismatch for ${rayFn.name}`);
    assert.ok(hit && (hit.hit === true || typeof hit === 'number' || typeof hit.t === 'number'), 'Expected ray hit');
    assert.ok(!miss || miss.hit === false || miss === Infinity || miss < 0, 'Expected back-facing ray miss');
    assert.ok(!missUp || missUp.hit === false || missUp === Infinity || missUp < 0, 'Expected parallel ray miss');
  });
}

// =====================================================================
// 4. pune_map_data.js (skip gracefully if absent)
// =====================================================================
suite('4. pune_map_data.js (conditional)');

const mapPath = path.join(SRC_DIR, 'pune_map_data.js');
if (!fs.existsSync(mapPath)) {
  test('pune_map_data.js tests', () => skip('src/pune_map_data.js not present yet'));
} else {
  const mdEnv = createWindowSandbox();
  const beforeKeys = new Set(Object.keys(mdEnv.win));
  loadSrc('pune_map_data.js', mdEnv.ctx);
  const addedKeys = Object.keys(mdEnv.win).filter((k) => !beforeKeys.has(k));
  const MD = mdEnv.win.PM_MAP_DATA || mdEnv.win.PM_MAP || mdEnv.win.PUNE_MAP || (addedKeys.length === 1 ? mdEnv.win[addedKeys[0]] : null);

  test(`pune_map_data.js loaded (exports: ${addedKeys.join(', ') || 'none'})`, () => {
    assert.ok(MD && typeof MD === 'object', `Expected exported namespace on window, saw: ${addedKeys.join(', ')}`);
  });

  test('A* cross-line transfer route via Civil Court / District Court', () => {
    if (!MD) return skip('no namespace exported');
    const routeFn = MD.findTransitRoute || MD.findRoute || MD.astarRoute || MD.planRoute || MD.shortestPath || MD.route;
    if (typeof routeFn !== 'function') {
      return skip(`no recognized A* route function in [${Object.keys(MD).join(', ')}]`);
    }
    const r = routeFn('PCMC', 'Ramwadi') || routeFn('pcmc', 'ramwadi');
    if (!r) return skip(`route function returned null for PCMC -> Ramwadi (${routeFn.name})`);
    const stops = Array.isArray(r) ? r : (r.path || r.stops || r.nodes || r.stations || []);
    assert.ok(Array.isArray(stops) && stops.length >= 3, `Expected multi-stop route, got ${JSON.stringify(r)}`);
    const names = stops.map((s) => (typeof s === 'string' ? s : (s.name || s.id || s.station || '')).toLowerCase());
    const hasInterchange = names.some((n) => n.includes('civil court') || n.includes('district court'));
    assert.ok(hasInterchange, `Cross-line route PCMC -> Ramwadi must transfer via Civil/District Court; got: ${names.join(' -> ')}`);
    if (typeof r.cost === 'number') assert.ok(Number.isFinite(r.cost) && r.cost > 0);
  });
}

// =====================================================================
// 5. physics_vehicles.js Collision & Vehicle Dynamics
// =====================================================================
suite('5. physics_vehicles.js Collision & Vehicle Dynamics');

const physEnv = createWindowSandbox({ withThree: true });
loadSrc('physics_vehicles.js', physEnv.ctx);

const scene = makeObject3D();
const openWorldStub = {
  LANDMARKS: [
    { kind: 'wada', name: 'Shaniwar Wada', x: 200, z: 200 },
    { kind: 'palace', name: 'Aga Khan Palace', x: -200, z: 200 },
    { kind: 'temple', name: 'Dagadusheth', x: 200, z: -200 }
  ]
};
const phys = physEnv.win.PM_PHYS.buildPhysicsAndVehicles(scene, openWorldStub);

test('seeds 8 static PCMC colliders (4 enterable) + 3 landmark colliders', () => {
  assert.equal(phys.colliders.length, 15, `Expected 15 colliders, got ${phys.colliders.length}`);
  const statics = phys.colliders.filter((c) => c.staticCore);
  const enterables = statics.filter((c) => c.enterable);
  assert.equal(statics.length, 8, 'Expected 8 staticCore PCMC buildings');
  assert.equal(enterables.length, 4, 'Expected 4 enterable PCMC buildings');
  assert.equal(
    JSON.stringify(enterables.map((c) => c.label).sort()),
    JSON.stringify(['Sai Residency', 'Shree Ganesh Kirana', 'Tech Hub Office', 'Vaishali Dosa'].sort())
  );
});

test('circle-vs-AABB sliding collision prevents penetration on all 4 faces', () => {
  // Apollo Medical: cx=33, cz=-20, w=12, d=13 => X:[27, 39], Z:[-26.5, -13.5]
  const r = 0.5;

  // Free space outside
  const free = phys.resolveCollision(0, 0, r, false);
  assert.equal(free.hit, false);
  assert.equal(free.x, 0);
  assert.equal(free.z, 0);

  // West face penetration (slide preserves Z)
  const wHit = phys.resolveCollision(27.2, -19.0, r, false);
  assert.equal(wHit.hit, true);
  assert.equal(wHit.x, 27 - r);
  assert.equal(wHit.z, -19.0);

  // East face penetration
  const eHit = phys.resolveCollision(38.8, -18.5, r, false);
  assert.equal(eHit.hit, true);
  assert.equal(eHit.x, 39 + r);
  assert.equal(eHit.z, -18.5);

  // North/minZ face penetration (slide preserves X)
  const nHit = phys.resolveCollision(32.0, -26.2, r, false);
  assert.equal(nHit.hit, true);
  assert.equal(nHit.z, -26.5 - r);
  assert.equal(nHit.x, 32.0);

  // South/maxZ face penetration
  const sHit = phys.resolveCollision(34.0, -13.8, r, false);
  assert.equal(sHit.hit, true);
  assert.equal(sHit.z, -13.5 + r);
  assert.equal(sHit.x, 34.0);

  // Deep center penetration pushes strictly outside AABB
  const deep = phys.resolveCollision(33, -20, r, false);
  assert.equal(deep.hit, true);
  const outside = deep.x + r <= 27 + 1e-9 || deep.x - r >= 39 - 1e-9 || deep.z + r <= -26.5 + 1e-9 || deep.z - r >= -13.5 - 1e-9;
  assert.ok(outside, `Deep penetration not resolved outside AABB: (${deep.x}, ${deep.z})`);

  // Verify default radius fallback works (non-NaN, pushes out from face)
  const defR = phys.resolveCollision(27.1, -20, 0, false);
  assert.equal(defR.hit, true);
  assert.ok(Math.abs(defR.x - (27 - 0.48)) < 1e-9, `Expected default radius 0.48 push-out, got ${defR.x}`);
});

test('enterable interior bypass flag works strictly for enterable buildings only', () => {
  const enterableCenters = [
    [33, 38, 'Shree Ganesh Kirana'],
    [33, 12, 'Vaishali Dosa'],
    [-35, 22, 'Tech Hub Office'],
    [-35, -2, 'Sai Residency']
  ];
  for (const [cx, cz, name] of enterableCenters) {
    const blocked = phys.resolveCollision(cx, cz, 0.5, false);
    assert.equal(blocked.hit, true, `${name} must block when ignoreEnterable=false`);
    const bypassed = phys.resolveCollision(cx, cz, 0.5, true);
    assert.equal(bypassed.hit, false, `${name} must bypass when ignoreEnterable=true`);
    assert.equal(bypassed.x, cx);
    assert.equal(bypassed.z, cz);
  }

  const solidCenters = [
    [33, -20, 'Apollo Medical'],
    [33, -38, 'Pune Bakery'],
    [-35, 46, 'Mobile Repair'],
    [-35, -28, 'Style Garments']
  ];
  for (const [cx, cz, name] of solidCenters) {
    const stillBlocked = phys.resolveCollision(cx, cz, 0.5, true);
    assert.equal(stillBlocked.hit, true, `${name} must STILL block even when ignoreEnterable=true`);
  }
});

test('clearDynamicColliders removes landmarks/dynamic while preserving staticCore', () => {
  phys.addCollider(500, 500, 10, 10, 'Temp Prop');
  assert.equal(phys.colliders.length, 16);
  phys.clearDynamicColliders();
  assert.equal(phys.colliders.length, 8);
  assert.ok(phys.colliders.every((c) => c.staticCore));
  // Re-add nothing — Apollo Medical still blocks
  assert.equal(phys.resolveCollision(33, -20, 0.5, false).hit, true);
});

test('vehicle speed caps respected for car (24), scooter (18), auto (13) and reverse (-7)', () => {
  const caps = { car: 24, scooter: 18, auto: 13 };
  for (const [kind, maxSpd] of Object.entries(caps)) {
    phys.switchVehicleKind(kind);
    assert.equal(phys.veh.kind, kind);
    // Open area away from buildings
    phys.veh.x = 0;
    phys.veh.z = 0;
    phys.veh.yaw = 0;
    phys.veh.speed = 0;

    for (let i = 0; i < 600; i++) {
      phys.stepVehicle(0.05, 1, 0, false);
      assert.ok(phys.veh.speed <= maxSpd + 1e-9, `${kind} exceeded max speed ${maxSpd}: got ${phys.veh.speed}`);
      assert.ok(Math.abs(phys.veh.x) <= 1270 && Math.abs(phys.veh.z) <= 1270, `${kind} escaped world bounds`);
    }
    assert.ok(phys.veh.speed >= maxSpd - 1.0 && phys.veh.speed <= maxSpd + 1e-6, `${kind} should approach cap ${maxSpd}, got ${phys.veh.speed}`);

    // Reverse cap (per-vehicle realistic maxRev: car 7.5, auto 4.5, scooter 3.5)
    const revCaps = { car: 7.5, auto: 4.5, scooter: 3.5 };
    const revCap = revCaps[kind];
    phys.veh.speed = 0;
    for (let i = 0; i < 200; i++) {
      phys.stepVehicle(0.05, -1, 0, false);
      assert.ok(phys.veh.speed >= -revCap - 1e-9, `${kind} exceeded reverse cap -${revCap}: got ${phys.veh.speed}`);
    }
    assert.ok(phys.veh.speed <= -(revCap - 1.2) && phys.veh.speed >= -revCap - 1e-9, `${kind} should approach reverse cap -${revCap}, got ${phys.veh.speed}`);

    // Handbrake deceleration
    phys.veh.speed = maxSpd;
    for (let i = 0; i < 60; i++) phys.stepVehicle(0.05, 1, 0, true);
    assert.ok(Math.abs(phys.veh.speed) < 0.01, `${kind} handbrake did not halt vehicle: ${phys.veh.speed}`);

    // Coast snap to zero
    phys.veh.speed = 0.04;
    phys.stepVehicle(0.05, 0, 0, false);
    assert.equal(phys.veh.speed, 0, `${kind} low coast speed should snap to 0`);
  }

  // Invalid vehicle kind ignored
  phys.switchVehicleKind('hovercraft');
  assert.equal(phys.veh.kind, 'auto', 'Invalid vehicle kind should be ignored');
});

test('driving into solid building prevents penetration and damps speed', () => {
  phys.switchVehicleKind('car');
  phys.veh.x = 22;
  phys.veh.z = -20;
  phys.veh.yaw = Math.PI / 2; // +X toward Apollo Medical (minX=27)
  phys.veh.speed = 20;

  let hitOccurred = false;
  for (let i = 0; i < 40; i++) {
    const prevSpeed = phys.veh.speed;
    phys.stepVehicle(0.05, 1, 0, false);
    assert.ok(phys.veh.x + 1.25 <= 27 + 1e-9, `Car penetrated Apollo Medical: x=${phys.veh.x}`);
    if (phys.veh.speed < prevSpeed) hitOccurred = true;
  }
  assert.ok(hitOccurred, 'Expected collision speed damping when ramming building');
});

test('summonNear respects driving guard & update() hides underground and keeps transit finite', () => {
  phys.veh.driving = true;
  phys.veh.x = 50;
  phys.veh.z = 50;
  phys.summonNear(0, 0, 0);
  assert.equal(phys.veh.x, 50, 'summonNear should be no-op while driving');

  phys.veh.driving = false;
  phys.veh.speed = 12;
  phys.summonNear(10, 20, Math.PI / 2);
  assert.equal(phys.veh.speed, 0);
  assert.ok(Math.abs(phys.veh.x - 13.8) < 1e-6);
  assert.ok(Math.abs(phys.veh.z - 20) < 1e-6);

  phys.update(1.0, true);
  assert.equal(phys.root.visible, false);
  phys.update(1.0, false);
  assert.equal(phys.root.visible, true);
  for (let i = 0; i < 200; i++) phys.update(0.5, false);
  for (const ch of phys.root.children) {
    assert.ok(Number.isFinite(ch.position.x) && Number.isFinite(ch.position.z), 'Transit mesh position became non-finite');
  }
});

// =====================================================================
// 6. Read-Only Audit of src/audio.js
// =====================================================================
suite('6. src/audio.js Read-Only Safety Audit');

const audioSrc = fs.readFileSync(path.join(SRC_DIR, 'audio.js'), 'utf8');

test('audio.js loads cleanly without Web Audio / speechSynthesis & mute guards work', () => {
  const noAudioEnv = createWindowSandbox();
  loadSrc('data.js', noAudioEnv.ctx);
  loadSrc('audio.js', noAudioEnv.ctx);
  const A = noAudioEnv.win.PM_AUDIO;
  assert.ok(A, 'PM_AUDIO missing');

  // Verify safe no-ops when AudioContext is absent
  A.auInit();
  A.auBeeps(2);
  A.auHorn();
  A.auDoors();
  A.auScreech();
  A.auPassby();
  A.auJointClack(true);
  A.paWelcome();

  // Verify runtime mute guards with mocked AudioContext
  const created = { oscs: 0, bufs: 0, resumeCalls: 0, gainNodes: [] };
  class MockAudioContext {
    constructor() {
      this.state = 'suspended';
      this.sampleRate = 48000;
      this.currentTime = 1.0;
      this.destination = { id: 'dest' };
    }
    resume() {
      created.resumeCalls++;
      this.state = 'running';
      return Promise.resolve();
    }
    createDynamicsCompressor() {
      return {
        threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 1 },
        attack: { value: 0 }, release: { value: 0 },
        connect(d) { return d; }
      };
    }
    createGain() {
      const node = {
        gain: {
          value: 1,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
          setTargetAtTime() {}
        },
        connect() {}
      };
      created.gainNodes.push(node);
      return node;
    }
    createBiquadFilter() {
      return { type: '', frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }, Q: { value: 0 }, gain: { value: 0 }, connect() {} };
    }
    createDelay() { return { delayTime: { value: 0 }, connect() {} }; }
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { created.bufs++; return { buffer: null, loop: false, connect() {}, start() {}, stop() {} }; }
    createOscillator() { created.oscs++; return { type: '', frequency: { value: 0, setTargetAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    decodeAudioData(_ab, _ok, errCb) { if (errCb) errCb(); }
  }
  const audEnv = createWindowSandbox({ audioCtxFactory: MockAudioContext });
  loadSrc('data.js', audEnv.ctx);
  loadSrc('audio.js', audEnv.ctx);
  const AM = audEnv.win.PM_AUDIO;
  AM.auInit();
  const baseOscs = created.oscs;
  const baseBufs = created.bufs;

  // Mute SFX and fire all SFX functions -> zero new oscillators/buffers
  assert.equal(AM.toggleSFX(), false);
  AM.auBeeps(3);
  AM.auHorn();
  AM.auDoors();
  AM.auScreech();
  AM.auPassby();
  AM.auJointClack(false);
  assert.equal(created.oscs, baseOscs, 'Muted SFX must not spawn oscillators');
  assert.equal(created.bufs, baseBufs, 'Muted SFX must not spawn buffer sources');

  // Unmute SFX -> creates oscillators
  assert.equal(AM.toggleSFX(), true);
  AM.auHorn();
  assert.equal(created.oscs, baseOscs + 2, 'auHorn should spawn 2 sawtooth oscillators');
});

test('audio.js static audit (resume safety, clipping risk, mute guards)', () => {
  // AudioContext resume promise safety
  const rawResume = /ANN\.ctx\.resume\(\)\s*;/.test(audioSrc);
  if (rawResume) {
    auditNote('WARN', 'ac() line ~19 calls ANN.ctx.resume() without .catch() — rejected autoplay promises become unhandled rejections.');
  }
  if (!/state\s*===\s*'closed'/.test(audioSrc)) {
    auditNote('INFO', 'ac() does not recreate AudioContext if state === "closed".');
  }
  if (!/once\s*:\s*true/.test(audioSrc) && /document\.addEventListener\('pointerdown'/.test(audioSrc)) {
    auditNote('INFO', 'Lines ~95-96 attach pointerdown/keydown listeners at load without typeof document guard or { once: true } (auInit early-returns, but ac() runs on every event).');
  }

  // Gain staging & clipping risk
  const hasLimiter = /createDynamicsCompressor/.test(audioSrc);
  if (!hasLimiter) {
    auditNote('WARN', 'No DynamicsCompressorNode/limiter before destination: master(1) sums paGain(1) + sfxGain(1); paPresence (+3.2 dB ~1.45x @2.2kHz) + paDelayGain(0.16) on decoded PA (0.92) can exceed 1.5x peak and hard-clip with concurrent SFX.');
  }
  if (/Math\.max\(0,\s*v\)/.test(audioSrc) && !/Math\.min\(/.test(audioSrc.match(/function auSet[\s\S]*?\n  \}/)?.[0] || '')) {
    auditNote('INFO', 'auSet() clamps gain lower bound (>= 0) only, with no upper bound clamp (<= 1).');
  }
  if (/function auTone[\s\S]*?dur\s*<=\s*/.test(audioSrc) === false) {
    auditNote('INFO', 'auTone()/auBurst() do not guard dur <= 0.02 or clamp vol, which could invert ramp times if miscalled.');
  }

  // Mute guards & toggles
  if (/function togglePA[\s\S]*?auInit\(\)/.test(audioSrc)) {
    auditNote('INFO', 'togglePA()/toggleSFX() invoke auInit() even when muting, starting 4 looping AudioNodes unnecessarily; they also set gain.value instantly (potential click/pop vs setTargetAtTime).');
  }
  if (/function speakNPC[\s\S]*?!ANN\.on\s*\|\|\s*!ANN\.npcVoice/.test(audioSrc)) {
    auditNote('INFO', 'speakNPC() is gated by !ANN.on, so muting PA announcements also mutes NPC voices even when ANN.npcVoice is true.');
  }
  if (/paWait[\s\S]*?D\.dname\(n\)/.test(audioSrc)) {
    auditNote('WARN', 'paWait() Marathi text uses D.dname(n) (boarding station) instead of D.dname(term) (destination, matching EN & HI strings).');
  }
});

// =====================================================================
// Summary
// =====================================================================
console.log('\n========================================');
console.log(`SUMMARY: ${stats.passed} passed, ${stats.failed} failed, ${stats.skipped} skipped, ${stats.notes.length} audit notes`);
console.log('========================================');

if (failures.length) {
  console.log('\nFailures:');
  for (const f of failures) console.log(`  - ${f.name}: ${f.err.message}`);
  process.exitCode = 1;
}
