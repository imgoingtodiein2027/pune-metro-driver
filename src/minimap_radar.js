// ---------- Pune Metro Driver: Crisp Glassmorphic Corner Radar Minimap ----------
(function(G) {
  "use strict";

  var ORIGIN_LAT = 18.6280;
  var ORIGIN_LON = 73.8007;
  var M_PER_DEG_LAT = 110574.0;
  var M_PER_DEG_LON = 111320.0 * Math.cos(ORIGIN_LAT * Math.PI / 180);

  var MAP_IMG_SRC = './assets/generated/pune_aerial_map.jpg';
  var WORLD_HALF = 1280; // Maps aerial image UV [0..1] onto world [-1280..+1280]m
  var ZOOM_LEVELS = [150, 450, 1200]; // street | district | metro city radius (meters)
  var DRAW_INTERVAL_MS = 67; // <= 15 FPS throttle for ~0.15-0.25ms avg frame cost
  var STORE_KEY = 'pm_minimap_state_v1';

  var LINE_COLORS = {
    purple: '#a855f7',
    aqua: '#22d3ee',
    pink: '#f472b6'
  };

  var FALLBACK_CORRIDORS = [
    {
      key: 'purple',
      label: 'Purple Line 1',
      color: LINE_COLORS.purple,
      stations: [
        { name: 'PCMC', x: 0, z: 26 },
        { name: 'Sant Tukaram Ngr', x: 16, z: 62 },
        { name: 'Nashik Phata', x: 40, z: 98 },
        { name: 'Kasarwadi', x: -8, z: 128 },
        { name: 'Phugewadi', x: -32, z: 152 },
        { name: 'Dapodi', x: -42, z: 178 },
        { name: 'Bopodi', x: -4, z: 218 },
        { name: 'Khadki', x: 28, z: 250 },
        { name: 'Shivaji Nagar', x: 72, z: 368 },
        { name: 'District Court', x: 108, z: 488, interchange: true, underground: true },
        { name: 'Kasba Peth', x: 128, z: 568, underground: true },
        { name: 'Mandai', x: 122, z: 636, underground: true },
        { name: 'Swargate', x: 108, z: 742, underground: true }
      ]
    },
    {
      key: 'aqua',
      label: 'Aqua Line 2',
      color: LINE_COLORS.aqua,
      stations: [
        { name: 'Vanaz', x: -470, z: 590 },
        { name: 'Anand Nagar', x: -395, z: 586 },
        { name: 'Ideal Colony', x: -325, z: 582 },
        { name: 'Nal Stop', x: -250, z: 574 },
        { name: 'Garware College', x: -172, z: 558 },
        { name: 'Deccan', x: -105, z: 536 },
        { name: 'Sambhaji Udyan', x: -45, z: 514 },
        { name: 'PMC', x: 32, z: 498 },
        { name: 'District Court', x: 108, z: 488, interchange: true },
        { name: 'Mangalwar Peth', x: 176, z: 470 },
        { name: 'Pune Station', x: 245, z: 445 },
        { name: 'Ruby Hall', x: 310, z: 424 },
        { name: 'Bund Garden', x: 368, z: 398 },
        { name: 'Yerawada', x: 435, z: 378 },
        { name: 'Kalyani Nagar', x: 508, z: 354 },
        { name: 'Ramwadi', x: 612, z: 326 }
      ]
    },
    {
      key: 'pink',
      label: 'Pink Line 3',
      color: LINE_COLORS.pink,
      stations: [
        { name: 'Maan', x: -820, z: -68 },
        { name: 'MIDC Ph II', x: -770, z: -48 },
        { name: 'Maan Depot', x: -732, z: -32 },
        { name: 'Hinjawadi II-2', x: -702, z: -16 },
        { name: 'Hinjawadi II-1', x: -676, z: 2 },
        { name: 'Padmabhushan Ck', x: -646, z: 22 },
        { name: 'Shivaji Mh Ck', x: -618, z: 44 },
        { name: 'Hinjawadi Ph I', x: -578, z: 66 },
        { name: 'Wakad Chowk', x: -496, z: 118 },
        { name: 'Balewadi Stdm', x: -438, z: 178 },
        { name: 'MITCON', x: -396, z: 212 },
        { name: 'RK Laxman', x: -362, z: 240 },
        { name: 'Balewadi HS', x: -332, z: 266 },
        { name: 'Balewadi Phata', x: -292, z: 286 },
        { name: 'Aundh', x: -222, z: 306 },
        { name: 'Sakal Nagar', x: -166, z: 322 },
        { name: 'Pune Univ', x: -110, z: 338 },
        { name: 'Agri College', x: -18, z: 405 },
        { name: 'District Court', x: 108, z: 488, interchange: true }
      ]
    }
  ];

  var FALLBACK_RAIL = [
    { name: 'Chinchwad', x: -102, z: -185 },
    { name: 'Pimpri', x: 86, z: -95 },
    { name: 'Dapodi', x: -52, z: 145 },
    { name: 'Khadki', x: 28, z: 215 },
    { name: 'Shivajinagar', x: 82, z: 365 },
    { name: 'Pune Jn', x: 245, z: 445 },
    { name: 'Hadapsar', x: 720, z: 590 }
  ];

  var FALLBACK_ROADS = [
    { name: 'Old Pune–Mumbai Hwy', x1: 0, z1: -720, x2: 0, z2: 460, w: 18 },
    { name: 'Spine Road', x1: -260, z1: -340, x2: 380, z2: -340, w: 14 },
    { name: 'University Rd', x1: -240, z1: 310, x2: 140, z2: 390, w: 15 },
    { name: 'FC / JM Rd', x1: -40, z1: 390, x2: 130, z2: 520, w: 14 },
    { name: 'Laxmi Rd', x1: 10, z1: 600, x2: 240, z2: 600, w: 12 },
    { name: 'Karve Rd', x1: -840, z1: 580, x2: 80, z2: 580, w: 15 },
    { name: 'Nagar Rd', x1: 220, z1: 380, x2: 960, z2: 260, w: 16 },
    { name: 'Solapur Hwy', x1: 220, z1: 620, x2: 980, z2: 660, w: 16 },
    { name: 'Satara Rd', x1: 100, z1: 600, x2: 100, z2: 1080, w: 16 }
  ];

  function projectLatLon(lat, lon) {
    return {
      x: (lon - ORIGIN_LON) * M_PER_DEG_LON,
      z: (ORIGIN_LAT - lat) * M_PER_DEG_LAT
    };
  }

  function normPt(p) {
    if (!p) return null;
    if (typeof p.x === 'number' && typeof p.z === 'number') {
      return {
        x: p.x,
        z: p.z,
        name: p.name || p.label || '',
        underground: !!p.underground,
        interchange: !!(p.interchange || p.hub || p.isHub)
      };
    }
    if (typeof p.lat === 'number' && typeof p.lon === 'number') {
      var pr = projectLatLon(p.lat, p.lon);
      return {
        x: pr.x,
        z: pr.z,
        name: p.name || p.label || '',
        underground: !!p.underground,
        interchange: !!(p.interchange || p.hub || p.isHub)
      };
    }
    if (Array.isArray(p) && p.length >= 2) {
      return { x: Number(p[0]) || 0, z: Number(p[1]) || 0, name: '', underground: false, interchange: false };
    }
    return null;
  }

  function wrapAngleDiff(from, to) {
    var d = (to - from + Math.PI) % (Math.PI * 2);
    if (d < 0) d += Math.PI * 2;
    return d - Math.PI;
  }

  function loadState() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return {
        zoomIdx: typeof raw.zoomIdx === 'number' ? Math.max(0, Math.min(ZOOM_LEVELS.length - 1, raw.zoomIdx)) : 1,
        collapsed: !!raw.collapsed
      };
    } catch (_) {
      return { zoomIdx: 1, collapsed: false };
    }
  }

  function saveState(st) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (_) {}
  }

  function injectStyles() {
    if (document.getElementById('pm-minimap-style')) return;
    var css = [
      '.pm-mm{',
      '  position:fixed;left:14px;top:146px;z-index:6;',
      '  display:flex;flex-direction:column;gap:4px;',
      '  pointer-events:none;user-select:none;-webkit-user-select:none;',
      '  font-family:var(--font-sans,"Inter",system-ui,-apple-system,sans-serif);',
      '  width:142px;',
      '  transition:opacity .2s ease,transform .2s cubic-bezier(.22,1,.36,1);',
      '}',
      '.pm-mm[hidden]{display:none!important;}',
      '.pm-mm.collapsed{width:auto;}',
      '.pm-mm-frame{',
      '  position:relative;width:142px;height:142px;',
      '  border-radius:18px;overflow:hidden;pointer-events:auto;',
      '  cursor:pointer;touch-action:manipulation;',
      '  background:rgba(7,11,20,0.86);',
      '  border:1px solid rgba(148,163,184,0.28);',
      '  box-shadow:0 10px 28px rgba(0,0,0,0.52),0 0 0 1px rgba(15,23,42,0.55),inset 0 1px 0 rgba(255,255,255,0.16),inset 0 -1px 0 rgba(0,0,0,0.45);',
      '  -webkit-backdrop-filter:blur(12px) saturate(140%);',
      '  backdrop-filter:blur(12px) saturate(140%);',
      '  transition:border-color .16s ease,transform .12s ease,box-shadow .16s ease;',
      '}',
      '.pm-mm-frame:hover{',
      '  border-color:rgba(45,212,191,0.55);',
      '  box-shadow:0 12px 32px rgba(0,0,0,0.58),0 0 14px rgba(34,211,238,0.16),inset 0 1px 0 rgba(255,255,255,0.22);',
      '}',
      '.pm-mm-frame:active{transform:scale(0.975);}',
      '.pm-mm-cv{display:block;width:142px;height:142px;}',
      '.pm-mm-toggle{',
      '  position:absolute;top:5px;right:5px;z-index:3;',
      '  width:20px;height:20px;padding:0;border-radius:999px;',
      '  border:1px solid rgba(255,255,255,0.22);',
      '  background:rgba(8,12,22,0.78);color:#e2e8f0;',
      '  font-size:13px;line-height:1;font-weight:700;',
      '  display:flex;align-items:center;justify-content:center;',
      '  cursor:pointer;pointer-events:auto;touch-action:manipulation;',
      '  transition:background .14s ease,border-color .14s ease,color .14s ease;',
      '}',
      '.pm-mm-toggle:hover{background:rgba(30,41,59,0.95);border-color:rgba(45,212,191,0.65);color:#fff;}',
      '.pm-mm-toggle:focus-visible,.pm-mm-pill:focus-visible{outline:2px solid #2dd4bf;outline-offset:2px;}',
      '.pm-mm-zoom{',
      '  position:absolute;right:5px;bottom:5px;z-index:2;',
      '  padding:1.5px 5px;border-radius:6px;',
      '  background:rgba(6,10,18,0.78);',
      '  border:1px solid rgba(148,163,184,0.22);',
      '  color:#cbd5e1;font-size:8.5px;font-weight:700;letter-spacing:.03em;',
      '  font-family:var(--font-mono,ui-monospace,Menlo,Consolas,monospace);',
      '  font-variant-numeric:tabular-nums;pointer-events:none;',
      '}',
      '.pm-mm-mode{',
      '  position:absolute;left:5px;bottom:5px;z-index:2;',
      '  padding:1.5px 4.5px;border-radius:5px;',
      '  background:rgba(6,10,18,0.78);',
      '  border:1px solid rgba(148,163,184,0.18);',
      '  color:#67e8f9;font-size:7.5px;font-weight:800;letter-spacing:.06em;',
      '  text-transform:uppercase;pointer-events:none;',
      '}',
      '.pm-mm-zone{',
      '  display:flex;align-items:center;gap:5px;',
      '  padding:3px 7px;border-radius:9px;',
      '  background:linear-gradient(180deg,rgba(15,20,34,0.82) 0%,rgba(8,11,19,0.88) 100%);',
      '  border:1px solid rgba(148,163,184,0.20);',
      '  box-shadow:0 4px 12px rgba(0,0,0,0.42),inset 0 1px 0 rgba(255,255,255,0.10);',
      '  -webkit-backdrop-filter:blur(10px) saturate(135%);',
      '  backdrop-filter:blur(10px) saturate(135%);',
      '  color:#f1f5f9;font-size:9.5px;font-weight:700;letter-spacing:.01em;',
      '  line-height:1.15;pointer-events:none;',
      '  max-width:142px;overflow:hidden;',
      '}',
      '.pm-mm-dot{',
      '  width:6px;height:6px;border-radius:50%;flex:none;',
      '  background:#22d3ee;box-shadow:0 0 6px currentColor;',
      '}',
      '.pm-mm-ztxt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1;}',
      '.pm-mm-pill{',
      '  display:none;align-items:center;gap:5px;',
      '  padding:5px 9px;border-radius:999px;',
      '  border:1px solid rgba(148,163,184,0.28);',
      '  background:linear-gradient(180deg,rgba(18,24,38,0.86) 0%,rgba(9,12,20,0.92) 100%);',
      '  color:#f1f5f9;font-size:10px;font-weight:700;letter-spacing:.05em;',
      '  font-family:var(--font-mono,ui-monospace,Menlo,Consolas,monospace);',
      '  cursor:pointer;pointer-events:auto;touch-action:manipulation;',
      '  box-shadow:0 6px 18px rgba(0,0,0,0.45),inset 0 1px 0 rgba(255,255,255,0.14);',
      '  -webkit-backdrop-filter:blur(10px) saturate(140%);',
      '  backdrop-filter:blur(10px) saturate(140%);',
      '}',
      '.pm-mm-pill:hover{border-color:rgba(45,212,191,0.62);color:#fff;}',
      '.pm-mm.collapsed .pm-mm-frame,.pm-mm.collapsed .pm-mm-zone{display:none;}',
      '.pm-mm.collapsed .pm-mm-pill{display:inline-flex;}',
      '@media (max-width:640px){',
      '  .pm-mm{left:max(10px,env(safe-area-inset-left,10px));top:max(342px,env(safe-area-inset-top,342px));width:92px;gap:3px;}',
      '  .pm-mm-frame,.pm-mm-cv{width:92px;height:92px;border-radius:14px;}',
      '  .pm-mm-toggle{top:3px;right:3px;width:18px;height:18px;font-size:12px;}',
      '  .pm-mm-zoom{right:3px;bottom:3px;font-size:7.5px;padding:1px 3.5px;border-radius:5px;}',
      '  .pm-mm-mode{display:none;}',
      '  .pm-mm-zone{max-width:92px;padding:2px 5px;font-size:8.5px;border-radius:7px;gap:4px;}',
      '  .pm-mm-dot{width:5px;height:5px;}',
      '  .pm-mm-pill{font-size:9px;padding:4px 8px;}',
      '}',
      '@media (max-height:500px) and (max-width:960px){',
      '  .pm-mm{left:max(10px,env(safe-area-inset-left,10px));top:max(108px,env(safe-area-inset-top,108px));width:92px;gap:3px;}',
      '  .pm-mm-frame,.pm-mm-cv{width:92px;height:92px;border-radius:14px;}',
      '  .pm-mm-toggle{top:3px;right:3px;width:18px;height:18px;font-size:12px;}',
      '  .pm-mm-zoom{right:3px;bottom:3px;font-size:7.5px;padding:1px 3.5px;}',
      '  .pm-mm-mode{display:none;}',
      '  .pm-mm-zone{max-width:92px;padding:2px 5px;font-size:8.5px;border-radius:7px;}',
      '}'
    ].join('\n');
    var st = document.createElement('style');
    st.id = 'pm-minimap-style';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function extractMapData(game) {
    var md = G.PM_MAP_DATA || null;
    var ow = (game && game.openWorld) || G.PM_OPENWORLD || null;

    // 1. Metro corridors (Purple / Aqua / Pink)
    var corridors = [];
    if (md) {
      var rawLines = md.corridors || md.lines || null;
      if (rawLines && typeof rawLines === 'object') {
        var entries = Array.isArray(rawLines)
          ? rawLines
          : Object.keys(rawLines).map(function(k) {
              var v = rawLines[k];
              return v && typeof v === 'object' ? Object.assign({ key: k }, v) : null;
            }).filter(Boolean);

        entries.forEach(function(ln) {
          var key = String(ln.key || ln.id || ln.name || '').toLowerCase();
          var color = ln.color || ln.edge || LINE_COLORS[key] || (key.indexOf('aqua') >= 0 ? LINE_COLORS.aqua : key.indexOf('pink') >= 0 ? LINE_COLORS.pink : LINE_COLORS.purple);
          var ptsRaw = ln.stations || ln.pts || ln.points || ln.path || [];
          var stations = [];
          for (var i = 0; i < ptsRaw.length; i++) {
            var sp = normPt(ptsRaw[i]);
            if (sp) stations.push(sp);
          }
          if (stations.length >= 2) {
            corridors.push({ key: key, label: ln.label || ln.name || key, color: color, stations: stations });
          }
        });
      }
      // If PM_MAP_DATA provides a flat stations array with line tags
      if (!corridors.length && Array.isArray(md.stations) && md.stations.length) {
        var byLine = {};
        md.stations.forEach(function(st) {
          var p = normPt(st);
          if (!p) return;
          var lkey = String(st.line || (Array.isArray(st.lines) && st.lines[0]) || 'purple').toLowerCase();
          if (!byLine[lkey]) byLine[lkey] = [];
          byLine[lkey].push(p);
        });
        Object.keys(byLine).forEach(function(k) {
          if (byLine[k].length >= 2) {
            corridors.push({ key: k, label: k, color: LINE_COLORS[k] || '#a855f7', stations: byLine[k] });
          }
        });
      }
    }
    if (!corridors.length) corridors = FALLBACK_CORRIDORS;

    // 2. Arterial Roads
    var roads = [];
    var rawRoads = (md && Array.isArray(md.roads) && md.roads.length) ? md.roads
      : (ow && Array.isArray(ow.MAJOR_ROADS) && ow.MAJOR_ROADS.length) ? ow.MAJOR_ROADS
      : FALLBACK_ROADS;
    for (var ri = 0; ri < rawRoads.length; ri++) {
      var r = rawRoads[ri];
      if (!r) continue;
      if (typeof r.x1 === 'number' && typeof r.z1 === 'number' && typeof r.x2 === 'number' && typeof r.z2 === 'number') {
        roads.push({ pts: [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }], w: r.w || 14 });
      } else if (Array.isArray(r.pts) && r.pts.length >= 2) {
        var rpts = [];
        for (var k = 0; k < r.pts.length; k++) {
          var rp = normPt(r.pts[k]);
          if (rp) rpts.push(rp);
        }
        if (rpts.length >= 2) roads.push({ pts: rpts, w: r.w || 12 });
      }
    }

    // 3. Landmarks
    var landmarks = [];
    var rawLms = (md && Array.isArray(md.landmarks) && md.landmarks.length) ? md.landmarks
      : (ow && Array.isArray(ow.LANDMARKS) && ow.LANDMARKS.length) ? ow.LANDMARKS
      : [];
    for (var li = 0; li < rawLms.length; li++) {
      var lm = rawLms[li];
      var lp = normPt(lm);
      if (lp) {
        lp.kind = lm.kind || 'poi';
        lp.name = lm.name || lm.id || '';
        landmarks.push(lp);
      }
    }

    // 4. Indian Railways stations / broad-gauge corridor
    var railStations = [];
    var rawRail = (md && Array.isArray(md.railStations) && md.railStations.length) ? md.railStations
      : (ow && Array.isArray(ow.RAIL_STATIONS) && ow.RAIL_STATIONS.length) ? ow.RAIL_STATIONS
      : FALLBACK_RAIL;
    // Order rail corridor north->south->east matching physics_vehicles.js railWaypoints
    var railOrder = ['chinchwad', 'pimpri', 'dapodi', 'khadki', 'shivajinagar', 'pune', 'hadapsar'];
    for (var rsi = 0; rsi < rawRail.length; rsi++) {
      var rs = rawRail[rsi];
      var rsp = normPt(rs);
      if (rsp) {
        rsp.id = String(rs.id || rs.name || '').toLowerCase();
        railStations.push(rsp);
      }
    }
    var railTrack = railStations.slice().sort(function(a, b) {
      function rank(s) {
        var nm = (s.id + ' ' + s.name).toLowerCase();
        for (var q = 0; q < railOrder.length; q++) {
          if (nm.indexOf(railOrder[q]) >= 0) return q;
        }
        return 99;
      }
      return rank(a) - rank(b);
    });

    // 5. Zones
    var zones = (md && Array.isArray(md.zones) && md.zones.length) ? md.zones
      : (ow && Array.isArray(ow.ZONES) && ow.ZONES.length) ? ow.ZONES
      : [];

    // 6. Optional custom bounds from PM_MAP_DATA
    var mapBounds = (md && md.mapBounds) ? md.mapBounds : null;

    return {
      sourceRef: md,
      corridors: corridors,
      roads: roads,
      landmarks: landmarks,
      railStations: railStations,
      railTrack: railTrack,
      zones: zones,
      mapBounds: mapBounds
    };
  }

  function shortLabel(name, maxLen) {
    if (!name) return '';
    var s = String(name)
      .replace(/Railway/i, 'Rly')
      .replace(/Halwai Ganpati/i, '')
      .replace(/Friendship Garden/i, 'Garden')
      .replace(/Cricket Museum/i, 'Museum')
      .replace(/Museum/i, 'Mus.')
      .replace(/Temple/i, '')
      .replace(/& Lake/i, '')
      .trim();
    if (s.length > maxLen) s = s.slice(0, maxLen - 1).trim() + '…';
    return s;
  }

  function sampleCorridor(corridor, frac) {
    var st = corridor && corridor.stations;
    if (!st || !st.length) return null;
    if (st.length === 1) return { x: st[0].x, z: st[0].z, yaw: 0, stName: st[0].name };
    var f = Math.max(0, Math.min(1, frac));
    var segN = st.length - 1;
    var scaled = f * segN;
    var idx = Math.min(segN - 1, Math.floor(scaled));
    var lf = scaled - idx;
    var a = st[idx], b = st[idx + 1];
    var dx = b.x - a.x, dz = b.z - a.z;
    // Match game yaw convention: forward = (-sin(yaw), -cos(yaw))
    var yaw = Math.atan2(-dx, -dz);
    return {
      x: a.x + dx * lf,
      z: a.z + dz * lf,
      yaw: yaw,
      stName: lf < 0.5 ? a.name : b.name
    };
  }

  var _instance = null;

  function initMinimap(game) {
    if (_instance && _instance.el && _instance.el.parentNode) {
      _instance.setGame(game);
      return _instance;
    }

    injectStyles();

    var persisted = loadState();
    var zoomIdx = persisted.zoomIdx;
    var collapsed = persisted.collapsed;
    var reducedMotion = !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches);

    // Build DOM
    var root = document.createElement('div');
    root.id = 'pm-minimap';
    root.className = 'pm-mm' + (collapsed ? ' collapsed' : '');
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Pune Metro Live Radar');
    root.hidden = true;

    var frame = document.createElement('div');
    frame.className = 'pm-mm-frame';
    frame.title = 'Tap/click to zoom (150m / 450m / 1200m)';

    var cv = document.createElement('canvas');
    cv.className = 'pm-mm-cv';
    cv.setAttribute('aria-label', 'Radar minimap canvas');
    frame.appendChild(cv);

    var toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'pm-mm-toggle';
    toggleBtn.setAttribute('aria-label', 'Collapse radar');
    toggleBtn.title = 'Collapse radar';
    toggleBtn.textContent = '\u2212';
    frame.appendChild(toggleBtn);

    var modeBadge = document.createElement('div');
    modeBadge.className = 'pm-mm-mode';
    modeBadge.textContent = 'LIVE';
    frame.appendChild(modeBadge);

    var zoomBadge = document.createElement('div');
    zoomBadge.className = 'pm-mm-zoom';
    zoomBadge.textContent = ZOOM_LEVELS[zoomIdx] + 'm';
    frame.appendChild(zoomBadge);

    var zoneBar = document.createElement('div');
    zoneBar.className = 'pm-mm-zone';
    var zoneDot = document.createElement('span');
    zoneDot.className = 'pm-mm-dot';
    var zoneTxt = document.createElement('span');
    zoneTxt.className = 'pm-mm-ztxt';
    zoneTxt.textContent = 'PCMC';
    zoneBar.appendChild(zoneDot);
    zoneBar.appendChild(zoneTxt);

    var pillBtn = document.createElement('button');
    pillBtn.type = 'button';
    pillBtn.className = 'pm-mm-pill';
    pillBtn.setAttribute('aria-label', 'Expand radar');
    pillBtn.title = 'Expand radar';
    var pillDot = document.createElement('span');
    pillDot.className = 'pm-mm-dot';
    var pillLbl = document.createElement('span');
    pillLbl.textContent = 'RADAR · ' + ZOOM_LEVELS[zoomIdx] + 'm';
    pillBtn.appendChild(pillDot);
    pillBtn.appendChild(pillLbl);

    root.appendChild(frame);
    root.appendChild(zoneBar);
    root.appendChild(pillBtn);
    document.body.appendChild(root);

    var ctx = cv.getContext('2d');
    var cssSize = 0;
    var dpr = 1;

    function syncCanvasSize() {
      var rectW = Math.round(frame.getBoundingClientRect().width) || ((G.innerWidth <= 640 || (G.innerHeight <= 500 && G.innerWidth <= 960)) ? 92 : 142);
      var targetDpr = Math.min(2, G.devicePixelRatio || 1);
      if (rectW !== cssSize || targetDpr !== dpr) {
        cssSize = rectW;
        dpr = targetDpr;
        cv.width = Math.round(cssSize * dpr);
        cv.height = Math.round(cssSize * dpr);
      }
    }

    // Load optional aerial satellite backdrop gracefully
    var mapImg = new Image();
    var mapReady = false;
    var mapFailed = false;
    mapImg.onload = function() { mapReady = mapImg.naturalWidth > 0 && mapImg.naturalHeight > 0; };
    mapImg.onerror = function() { mapFailed = true; mapReady = false; };
    try { mapImg.src = MAP_IMG_SRC; } catch (_) { mapFailed = true; }

    var activeGame = game || null;
    var mapData = extractMapData(activeGame);
    var mapDataRef = mapData.sourceRef;
    var childKindCache = typeof WeakMap === 'function' ? new WeakMap() : null;

    var smoothYaw = 0;
    var yawInited = false;
    var lastDrawMs = 0;
    var zoomPulse = 0;
    var rafId = 0;
    var destroyed = false;
    var lastZoneStr = '';
    var lastDotCol = '';
    var lastModeStr = '';

    function refreshLabels() {
      var zStr = ZOOM_LEVELS[zoomIdx] + 'm';
      zoomBadge.textContent = zStr;
      pillLbl.textContent = 'RADAR · ' + zStr;
    }

    function setZoom(idx) {
      zoomIdx = ((idx % ZOOM_LEVELS.length) + ZOOM_LEVELS.length) % ZOOM_LEVELS.length;
      zoomPulse = 1.0;
      refreshLabels();
      saveState({ zoomIdx: zoomIdx, collapsed: collapsed });
      lastDrawMs = 0;
      draw(performance.now());
    }

    function cycleZoom() {
      setZoom(zoomIdx + 1);
    }

    function setCollapsed(flag) {
      collapsed = !!flag;
      root.classList.toggle('collapsed', collapsed);
      saveState({ zoomIdx: zoomIdx, collapsed: collapsed });
      if (!collapsed) {
        cssSize = 0;
        lastDrawMs = 0;
        draw(performance.now());
      }
    }

    function toggleCollapsed() {
      setCollapsed(!collapsed);
    }

    function stopEvent(e) {
      e.stopPropagation();
    }

    // Prevent clicks/touches on radar from dragging 3D camera
    ['pointerdown', 'mousedown', 'touchstart'].forEach(function(ev) {
      root.addEventListener(ev, stopEvent, { passive: true });
    });

    frame.addEventListener('click', function(e) {
      e.stopPropagation();
      cycleZoom();
    });

    toggleBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      setCollapsed(true);
    });

    pillBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      setCollapsed(false);
    });

    // Optional Shift+M shortcut so plain [M] continues opening the full Pune Atlas cleanly
    function onKeyDown(e) {
      if (!e || e.repeat) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.key === 'M' || e.key === 'm') && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        toggleCollapsed();
      }
    }
    G.addEventListener('keydown', onKeyDown);

    function classifyPhysChild(obj, vehMesh) {
      if (!obj || !obj.position) return 'skip';
      if (obj === vehMesh) return 'veh';
      if (obj.userData && obj.userData.radarKind) return obj.userData.radarKind;
      if (childKindCache && childKindCache.has(obj)) return childKindCache.get(obj);
      var kind = 'bus';
      if (obj.children && obj.children.length === 5) {
        var c0 = obj.children[0];
        if (c0 && c0.position && c0.position.z > 30) kind = 'rail';
      }
      if (childKindCache) childKindCache.set(obj, kind);
      return kind;
    }

    function getLiveEntities(phys) {
      var buses = [];
      var trains = [];
      var parkedVeh = null;
      if (!phys || (phys.root && phys.root.visible === false)) {
        return { buses: buses, trains: trains, parkedVeh: parkedVeh };
      }

      var veh = phys.veh || null;
      var vehMesh = veh ? veh.mesh : null;
      if (veh && !veh.driving && typeof veh.x === 'number' && typeof veh.z === 'number') {
        parkedVeh = { x: veh.x, z: veh.z, yaw: veh.yaw || 0, kind: veh.kind || 'car' };
      }

      // Preferred explicit arrays if exposed by phys
      if (Array.isArray(phys.buses)) {
        for (var i = 0; i < phys.buses.length; i++) {
          var b = phys.buses[i];
          var bp = b.mesh ? b.mesh.position : b;
          if (bp && typeof bp.x === 'number' && typeof bp.z === 'number') {
            var eBus = !!(b.isEBus || (b.rt && b.rt.body === 0x15803d));
            buses.push({
              x: bp.x,
              z: bp.z,
              ang: b.mesh ? b.mesh.rotation.y : (b.yaw || b.ang || 0),
              eBus: eBus
            });
          }
        }
      }

      if (Array.isArray(phys.railTrains)) {
        for (var j = 0; j < phys.railTrains.length; j++) {
          var tr = phys.railTrains[j];
          var tp = tr.mesh ? tr.mesh.position : tr;
          if (tp && typeof tp.x === 'number' && typeof tp.z === 'number') {
            trains.push({
              x: tp.x,
              z: tp.z,
              ang: tr.mesh ? tr.mesh.rotation.y : (tr.yaw || tr.ang || 0)
            });
          }
        }
      }

      // Fallback inspection of live Three.js root.children when arrays aren't directly exported
      if (!buses.length && !trains.length && phys.root && Array.isArray(phys.root.children)) {
        var ch = phys.root.children;
        for (var c = 0; c < ch.length; c++) {
          var obj = ch[c];
          var k = classifyPhysChild(obj, vehMesh);
          if (k === 'rail') {
            trains.push({ x: obj.position.x, z: obj.position.z, ang: (obj.rotation && obj.rotation.y) || 0 });
          } else if (k === 'bus') {
            // Distinguish green E-bus vs blue/orange PMPML bus by first chassis mesh color if available
            var isGreen = false;
            if (obj.children && obj.children[0] && obj.children[0].material && obj.children[0].material.color) {
              var hex = obj.children[0].material.color.getHex ? obj.children[0].material.color.getHex() : 0;
              isGreen = hex === 0x15803d;
            }
            buses.push({ x: obj.position.x, z: obj.position.z, ang: (obj.rotation && obj.rotation.y) || 0, eBus: isGreen });
          }
        }
      }

      return { buses: buses, trains: trains, parkedVeh: parkedVeh };
    }

    function getPlayerPose(S, phys) {
      var px = typeof S.px === 'number' ? S.px : 0;
      var pz = typeof S.pz === 'number' ? S.pz : 26;
      var yaw = typeof S.yaw === 'number' ? S.yaw : 0;
      var driving = !!(phys && phys.veh && phys.veh.driving);
      var modeLabel = driving ? (phys.veh.kind || 'VEH').toUpperCase() : 'LIVE';
      var zoneLabel = S.curZoneName || 'PCMC';
      var dotColor = '#22d3ee';

      // Track live metro train position along its corridor while driving/riding in motion
      var inMetroMotion = !driving
        && (S.camMode === 'cab' || S.camMode === 'outside' || S.zone === 'train' || (S.zone === 'platform' && S.px <= 1.48))
        && (S.phase === 'running' || S.phase === 'dwell' || S.phase === 'finished')
        && (S.x || 0) > 1;

      if (inMetroMotion) {
        var lkey = S.lineKey || 'purple';
        var cor = null;
        for (var i = 0; i < mapData.corridors.length; i++) {
          if (mapData.corridors[i].key === lkey) { cor = mapData.corridors[i]; break; }
        }
        if (!cor) cor = mapData.corridors[0];
        var stList = S.stations || [];
        var maxX = stList.length ? (stList[stList.length - 1].worldX || 1) : 1;
        var frac = Math.max(0, Math.min(1, (S.x || 0) / maxX));
        if ((S.dir || 1) < 0) frac = 1 - frac;
        var sample = sampleCorridor(cor, frac);
        if (sample) {
          px = sample.x;
          pz = sample.z;
          yaw = (S.dir || 1) < 0 ? sample.yaw + Math.PI : sample.yaw;
          zoneLabel = sample.stName || cor.label;
          modeLabel = S.auto ? 'ATO' : 'MTR';
          dotColor = cor.color || LINE_COLORS[lkey] || '#a855f7';
        }
      } else if (driving) {
        dotColor = '#facc15';
      } else if (S.zone && S.zone !== 'street' && S.zone !== 'platform' && S.zone !== 'concourse') {
        modeLabel = S.zone.slice(0, 4).toUpperCase();
        dotColor = '#a855f7';
      } else {
        // Check nearest zone if S.curZoneName is empty
        if (!S.curZoneName && mapData.zones.length) {
          var best = mapData.zones[0], bd = 1e9;
          for (var z = 0; z < mapData.zones.length; z++) {
            var d = Math.hypot(mapData.zones[z].x - px, mapData.zones[z].z - pz);
            if (d < bd) { bd = d; best = mapData.zones[z]; }
          }
          if (best && best.name) zoneLabel = best.name;
        }
      }

      return { px: px, pz: pz, yaw: yaw, driving: driving, inMetro: inMetroMotion, modeLabel: modeLabel, zoneLabel: zoneLabel, dotColor: dotColor };
    }

    function drawRoundedClip(c, sz, r) {
      c.beginPath();
      c.moveTo(r, 0);
      c.lineTo(sz - r, 0);
      c.quadraticCurveTo(sz, 0, sz, r);
      c.lineTo(sz, sz - r);
      c.quadraticCurveTo(sz, sz, sz - r, sz);
      c.lineTo(r, sz);
      c.quadraticCurveTo(0, sz, 0, sz - r);
      c.lineTo(0, r);
      c.quadraticCurveTo(0, 0, r, 0);
      c.closePath();
    }

    function drawSatellite(c, px, pz, rangeM, sz) {
      if (!mapReady || mapFailed) return;
      var iw = mapImg.naturalWidth, ih = mapImg.naturalHeight;
      var b = mapData.mapBounds;
      var minX = b && typeof b.minX === 'number' ? b.minX : -WORLD_HALF;
      var maxX = b && typeof b.maxX === 'number' ? b.maxX : WORLD_HALF;
      var minZ = b && typeof b.minZ === 'number' ? b.minZ : -WORLD_HALF;
      var maxZ = b && typeof b.maxZ === 'number' ? b.maxZ : WORLD_HALF;
      var spanX = Math.max(100, maxX - minX);
      var spanZ = Math.max(100, maxZ - minZ);

      // Desired world box visible in canvas
      var wx0 = px - rangeM, wx1 = px + rangeM;
      var wz0 = pz - rangeM, wz1 = pz + rangeM;

      // Intersection with map image world bounds so edges never clamp-stretch
      var ix0 = Math.max(minX, wx0), ix1 = Math.min(maxX, wx1);
      var iz0 = Math.max(minZ, wz0), iz1 = Math.min(maxZ, wz1);
      if (ix1 <= ix0 || iz1 <= iz0) return;

      var sx = ((ix0 - minX) / spanX) * iw;
      var sy = ((iz0 - minZ) / spanZ) * ih;
      var sw = ((ix1 - ix0) / spanX) * iw;
      var sh = ((iz1 - iz0) / spanZ) * ih;

      var dx = ((ix0 - wx0) / (rangeM * 2)) * sz;
      var dy = ((iz0 - wz0) / (rangeM * 2)) * sz;
      var dw = ((ix1 - ix0) / (rangeM * 2)) * sz;
      var dh = ((iz1 - iz0) / (rangeM * 2)) * sz;

      c.save();
      c.globalAlpha = 0.34;
      c.drawImage(mapImg, sx, sy, sw, sh, dx, dy, dw, dh);
      c.restore();

      // Cool obsidian radar tint to keep bright corridors & markers unmistakable
      c.fillStyle = 'rgba(6, 12, 24, 0.56)';
      c.fillRect(0, 0, sz, sz);
    }

    function draw(now) {
      if (destroyed || !activeGame || !activeGame.S) return;
      var S = activeGame.S;
      var shouldHide = (S.phase === 'intro');
      if (root.hidden !== shouldHide) root.hidden = shouldHide;
      if (shouldHide || collapsed) return;

      if (G.PM_MAP_DATA !== mapDataRef) {
        mapData = extractMapData(activeGame);
        mapDataRef = mapData.sourceRef;
      }

      syncCanvasSize();
      if (cssSize <= 0) return;

      var sz = cssSize;
      var half = sz * 0.5;
      var compact = sz <= 105;
      var rangeM = ZOOM_LEVELS[zoomIdx];
      var scale = half / rangeM; // px per meter

      var phys = activeGame.phys || null;
      var pose = getPlayerPose(S, phys);
      var px = pose.px, pz = pose.pz;

      // Smoothly interpolate heading with shortest angular wrap
      if (!yawInited) {
        smoothYaw = pose.yaw;
        yawInited = true;
      } else {
        smoothYaw += wrapAngleDiff(smoothYaw, pose.yaw) * 0.34;
      }

      // Update slim footer/badges only when changed
      if (pose.zoneLabel !== lastZoneStr) {
        lastZoneStr = pose.zoneLabel;
        zoneTxt.textContent = pose.zoneLabel;
        zoneBar.title = pose.zoneLabel;
      }
      if (pose.dotColor !== lastDotCol) {
        lastDotCol = pose.dotColor;
        zoneDot.style.background = pose.dotColor;
        zoneDot.style.color = pose.dotColor;
        pillDot.style.background = pose.dotColor;
        pillDot.style.color = pose.dotColor;
      }
      if (pose.modeLabel !== lastModeStr) {
        lastModeStr = pose.modeLabel;
        modeBadge.textContent = pose.modeLabel;
      }

      var c = ctx;
      c.save();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, sz, sz);

      // Clip to bezel rounded square
      var radius = compact ? 13 : 17;
      drawRoundedClip(c, sz, radius);
      c.clip();

      // Layer 0: Deep obsidian radar backdrop
      var bgGrad = c.createRadialGradient(half, half, half * 0.08, half, half, half * 1.15);
      bgGrad.addColorStop(0, '#101a2e');
      bgGrad.addColorStop(0.68, '#09101d');
      bgGrad.addColorStop(1, '#04070e');
      c.fillStyle = bgGrad;
      c.fillRect(0, 0, sz, sz);

      // Layer 1: Darkened satellite backdrop (graceful vector fallback)
      drawSatellite(c, px, pz, rangeM, sz);

      // Helper: world -> canvas
      function wx(x) { return half + (x - px) * scale; }
      function wz(z) { return half + (z - pz) * scale; }

      // Layer 2: World-anchored meter grid + radar range rings
      var gridStep = rangeM <= 160 ? 50 : rangeM <= 500 ? 150 : 400;
      c.strokeStyle = mapReady ? 'rgba(148, 163, 184, 0.11)' : 'rgba(56, 189, 248, 0.11)';
      c.lineWidth = 0.75;
      c.beginPath();
      var gxStart = Math.floor((px - rangeM) / gridStep) * gridStep;
      for (var gx = gxStart; gx <= px + rangeM; gx += gridStep) {
        var sx = wx(gx);
        c.moveTo(sx, 0); c.lineTo(sx, sz);
      }
      var gzStart = Math.floor((pz - rangeM) / gridStep) * gridStep;
      for (var gz = gzStart; gz <= pz + rangeM; gz += gridStep) {
        var sy = wz(gz);
        c.moveTo(0, sy); c.lineTo(sz, sy);
      }
      c.stroke();

      // Concentric range rings
      c.save();
      c.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      c.lineWidth = 0.85;
      c.setLineDash([2.5, 3]);
      c.beginPath();
      c.arc(half, half, half * 0.45, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(half, half, half * 0.88, 0, Math.PI * 2);
      c.stroke();
      c.restore();

      // Subtle radar sweep fan (disabled if reduced motion)
      if (!reducedMotion) {
        var sweepAng = ((now * 0.00085) % (Math.PI * 2));
        c.save();
        c.translate(half, half);
        c.rotate(sweepAng);
        var swGrad = c.createLinearGradient(0, 0, half * 0.9, 0);
        swGrad.addColorStop(0, 'rgba(34, 211, 238, 0.0)');
        swGrad.addColorStop(1, 'rgba(34, 211, 238, 0.075)');
        c.fillStyle = swGrad;
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, half * 0.92, -0.45, 0);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(45, 212, 191, 0.16)';
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(half * 0.92, 0);
        c.stroke();
        c.restore();
      }

      // Layer 3: Subtle water features (lakes/saras baug)
      for (var wi = 0; wi < mapData.landmarks.length; wi++) {
        var wl = mapData.landmarks[wi];
        if (wl.kind !== 'lake' && wl.kind !== 'saras') continue;
        var lwx = wx(wl.x), lwz = wz(wl.z);
        if (lwx < -28 || lwx > sz + 28 || lwz < -28 || lwz > sz + 28) continue;
        c.fillStyle = 'rgba(14, 165, 233, 0.24)';
        c.beginPath();
        c.ellipse(lwx, lwz, Math.max(4, 24 * scale), Math.max(3, 16 * scale), 0.2, 0, Math.PI * 2);
        c.fill();
      }

      // Layer 4: Arterial Roads
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (var rIdx = 0; rIdx < mapData.roads.length; rIdx++) {
        var rd = mapData.roads[rIdx];
        var rw = Math.max(1.1, Math.min(compact ? 3.5 : 5.5, (rd.w || 14) * scale * 0.55));
        c.beginPath();
        for (var rp = 0; rp < rd.pts.length; rp++) {
          var rx = wx(rd.pts[rp].x), rz = wz(rd.pts[rp].z);
          if (rp === 0) c.moveTo(rx, rz); else c.lineTo(rx, rz);
        }
        c.strokeStyle = 'rgba(2, 6, 14, 0.55)';
        c.lineWidth = rw + 1.4;
        c.stroke();
        c.strokeStyle = 'rgba(148, 163, 184, 0.38)';
        c.lineWidth = rw;
        c.stroke();
      }

      // Layer 5: Indian Railways broad-gauge corridor
      if (mapData.railTrack.length >= 2) {
        c.save();
        c.beginPath();
        for (var ti = 0; ti < mapData.railTrack.length; ti++) {
          var tx = wx(mapData.railTrack[ti].x), tz = wz(mapData.railTrack[ti].z);
          if (ti === 0) c.moveTo(tx, tz); else c.lineTo(tx, tz);
        }
        c.strokeStyle = 'rgba(220, 38, 38, 0.30)';
        c.lineWidth = compact ? 1.8 : 2.3;
        c.stroke();
        c.setLineDash([2.5, 3]);
        c.strokeStyle = 'rgba(248, 113, 113, 0.65)';
        c.lineWidth = 1.0;
        c.stroke();
        c.restore();

        for (var rsn = 0; rsn < mapData.railStations.length; rsn++) {
          var rs = mapData.railStations[rsn];
          var rsx = wx(rs.x), rsz = wz(rs.z);
          if (rsx < -8 || rsx > sz + 8 || rsz < -8 || rsz > sz + 8) continue;
          c.fillStyle = '#090d16';
          c.strokeStyle = '#f87171';
          c.lineWidth = 1.1;
          c.fillRect(rsx - 2.2, rsz - 2.2, 4.4, 4.4);
          c.strokeRect(rsx - 2.2, rsz - 2.2, 4.4, 4.4);
        }
      }

      // Used to prevent label overlap
      var placedLabels = [];
      function tryLabel(text, lx, ly, col, font) {
        if (compact || !text) return;
        if (lx < 16 || lx > sz - 22 || ly < 20 || ly > sz - 18) return;
        c.font = font || '600 8px Inter, system-ui, sans-serif';
        var tw = c.measureText(text).width;
        var box = { x1: lx - tw * 0.5 - 2, x2: lx + tw * 0.5 + 2, y1: ly - 5.5, y2: ly + 4 };
        if (box.x1 < 4 || box.x2 > sz - 4 || box.y1 < 16 || box.y2 > sz - 16) return;
        // Avoid top-right collapse button and center player chevron
        if (box.x2 > sz - 28 && box.y1 < 28) return;
        if (Math.abs(lx - half) < 18 && Math.abs(ly - half) < 14) return;
        for (var q = 0; q < placedLabels.length; q++) {
          var o = placedLabels[q];
          if (!(box.x2 < o.x1 || box.x1 > o.x2 || box.y2 < o.y1 || box.y1 > o.y2)) return;
        }
        placedLabels.push(box);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineWidth = 2.6;
        c.strokeStyle = 'rgba(5, 8, 16, 0.9)';
        c.strokeText(text, lx, ly);
        c.fillStyle = col;
        c.fillText(text, lx, ly);
      }

      // Layer 6: Pune Metro Purple / Aqua / Pink Corridors & Stations
      var activeLine = S.lineKey || '';
      for (var ci = 0; ci < mapData.corridors.length; ci++) {
        var cor = mapData.corridors[ci];
        var isActive = cor.key === activeLine;
        var sts = cor.stations;
        if (sts.length < 2) continue;

        // Soft outer glow
        c.beginPath();
        for (var si = 0; si < sts.length; si++) {
          var mx = wx(sts[si].x), mz = wz(sts[si].z);
          if (si === 0) c.moveTo(mx, mz); else c.lineTo(mx, mz);
        }
        c.save();
        c.globalAlpha = isActive ? 0.36 : 0.22;
        c.strokeStyle = cor.color;
        c.lineWidth = isActive ? (compact ? 4.4 : 5.4) : (compact ? 3.0 : 3.8);
        c.stroke();
        c.restore();

        // Crisp core corridor segments (underground dashed)
        for (var sj = 0; sj < sts.length - 1; sj++) {
          var a = sts[sj], b = sts[sj + 1];
          c.save();
          c.beginPath();
          c.moveTo(wx(a.x), wz(a.z));
          c.lineTo(wx(b.x), wz(b.z));
          c.strokeStyle = cor.color;
          c.lineWidth = isActive ? (compact ? 1.9 : 2.3) : (compact ? 1.3 : 1.6);
          if (a.underground && b.underground) c.setLineDash([3, 2.5]);
          c.stroke();
          c.restore();
        }

        // Station nodes
        for (var sk = 0; sk < sts.length; sk++) {
          var sn = sts[sk];
          var nx = wx(sn.x), nz = wz(sn.z);
          if (nx < -10 || nx > sz + 10 || nz < -10 || nz > sz + 10) continue;
          var rDot = sn.interchange ? (compact ? 2.8 : 3.6) : (rangeM <= 450 ? (compact ? 1.9 : 2.5) : 1.6);
          c.fillStyle = '#070b14';
          c.strokeStyle = sn.interchange ? '#f8fafc' : cor.color;
          c.lineWidth = sn.interchange ? 1.6 : 1.25;
          c.beginPath();
          c.arc(nx, nz, rDot, 0, Math.PI * 2);
          c.fill();
          c.stroke();

          if (sn.interchange || (rangeM <= 450 && (sk === 0 || sk === sts.length - 1 || isActive))) {
            tryLabel(shortLabel(sn.name, 13), nx, nz - rDot - 6, '#e2e8f0');
          }
        }
      }

      // Layer 7: Landmark pins
      for (var lmIdx = 0; lmIdx < mapData.landmarks.length; lmIdx++) {
        var lm = mapData.landmarks[lmIdx];
        if (lm.kind === 'lake' || lm.kind === 'saras') continue;
        var lx = wx(lm.x), lz = wz(lm.z);
        if (lx < -6 || lx > sz + 6 || lz < -6 || lz > sz + 6) continue;
        var pinCol = lm.kind === 'temple' ? '#fb923c'
          : (lm.kind === 'garden' || lm.kind === 'hill') ? '#4ade80'
          : (lm.kind === 'wada' || lm.kind === 'mahal' || lm.kind === 'fort') ? '#f59e0b'
          : '#fde68a';
        c.fillStyle = pinCol;
        c.beginPath();
        c.arc(lx, lz, compact ? 1.8 : 2.3, 0, Math.PI * 2);
        c.fill();
        if (rangeM <= 450 || lm.kind === 'wada' || lm.kind === 'palace' || lm.kind === 'fort') {
          tryLabel(shortLabel(lm.name, 12), lx, lz + 7.5, '#cbd5e1', '600 7.2px Inter, system-ui, sans-serif');
        }
      }

      // Layer 8: Live moving PMPML buses, Indian Railways trains & parked player vehicle
      var live = getLiveEntities(phys);

      // Parked player vehicle
      if (live.parkedVeh) {
        var vx = wx(live.parkedVeh.x), vz = wz(live.parkedVeh.z);
        if (vx >= -6 && vx <= sz + 6 && vz >= -6 && vz <= sz + 6) {
          c.save();
          c.translate(vx, vz);
          c.rotate(-(live.parkedVeh.yaw + Math.PI));
          c.fillStyle = '#facc15';
          c.strokeStyle = '#090d16';
          c.lineWidth = 0.9;
          c.fillRect(-2.1, -3.1, 4.2, 6.2);
          c.strokeRect(-2.1, -3.1, 4.2, 6.2);
          c.restore();
        }
      }

      // PMPML Buses (blue/orange or green E-bus)
      for (var bi = 0; bi < live.buses.length; bi++) {
        var b = live.buses[bi];
        var bx = wx(b.x), bz = wz(b.z);
        if (bx < -8 || bx > sz + 8 || bz < -8 || bz > sz + 8) continue;
        c.save();
        c.translate(bx, bz);
        c.fillStyle = b.eBus ? '#22c55e' : '#38bdf8';
        c.beginPath();
        c.arc(0, 0, compact ? 2.4 : 3.0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = b.eBus ? '#bbf7d0' : '#f97316';
        c.beginPath();
        c.arc(0, 0, compact ? 1.2 : 1.5, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      // Indian Railways Trains (crimson directional bars)
      for (var ri2 = 0; ri2 < live.trains.length; ri2++) {
        var tr = live.trains[ri2];
        var trx = wx(tr.x), trz = wz(tr.z);
        if (trx < -18 || trx > sz + 18 || trz < -18 || trz > sz + 18) continue;
        var barLen = Math.max(compact ? 8 : 11, Math.min(26, 62 * scale));
        var barW = compact ? 2.6 : 3.2;
        c.save();
        c.translate(trx, trz);
        // Three.js rotation.y: forward is (+sin(ang), +cos(ang)) -> canvas angle = Math.atan2(cos, sin) or simply PI - ang when drawing along +Y
        c.rotate(-tr.ang);
        c.fillStyle = '#ef4444';
        c.strokeStyle = '#0b0e16';
        c.lineWidth = 0.8;
        c.fillRect(-barW * 0.5, -barLen * 0.5, barW, barLen);
        c.strokeRect(-barW * 0.5, -barLen * 0.5, barW, barLen);
        // Loco headlight tip at local +Z (rotated by -tr.ang -> matches (sin(ang), cos(ang)))
        c.fillStyle = '#fef08a';
        c.fillRect(-barW * 0.35, barLen * 0.5 - 2.0, barW * 0.7, 2.0);
        c.restore();
      }

      // Layer 9: Zoom pulse ring feedback
      if (zoomPulse > 0.02) {
        c.save();
        c.strokeStyle = 'rgba(45, 212, 191, ' + (zoomPulse * 0.65).toFixed(3) + ')';
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(half, half, half * (0.25 + (1 - zoomPulse) * 0.72), 0, Math.PI * 2);
        c.stroke();
        c.restore();
        zoomPulse = Math.max(0, zoomPulse - 0.14);
      }

      // Layer 10: Player heading cone & crisp chevron (forward = (-sin(yaw), -cos(yaw)) -> canvas rot = -yaw)
      c.save();
      c.translate(half, half);
      c.rotate(-smoothYaw);

      // FOV / heading cone pointing UP (-Y)
      var coneLen = compact ? 24 : 34;
      var coneHalfAng = 0.48; // ~55 deg total cone
      var coneGrad = c.createRadialGradient(0, 0, 2, 0, 0, coneLen);
      var coneCol = pose.driving ? '250, 204, 21' : pose.inMetro ? '192, 132, 252' : '45, 212, 191';
      coneGrad.addColorStop(0, 'rgba(' + coneCol + ', 0.44)');
      coneGrad.addColorStop(1, 'rgba(' + coneCol + ', 0.0)');
      c.fillStyle = coneGrad;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, coneLen, -Math.PI / 2 - coneHalfAng, -Math.PI / 2 + coneHalfAng);
      c.closePath();
      c.fill();

      // Player directional chevron
      var chSz = compact ? 4.4 : 5.4;
      c.fillStyle = pose.driving ? '#facc15' : '#ffffff';
      c.strokeStyle = '#070b14';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(0, -chSz * 1.25);
      c.lineTo(chSz * 0.92, chSz * 0.85);
      c.lineTo(0, chSz * 0.35);
      c.lineTo(-chSz * 0.92, chSz * 0.85);
      c.closePath();
      c.fill();
      c.stroke();

      // Core accent dot
      c.fillStyle = pose.dotColor;
      c.beginPath();
      c.arc(0, 0, compact ? 1.5 : 1.9, 0, Math.PI * 2);
      c.fill();
      c.restore();

      // Layer 11: Inner glass vignette + Cardinal ticks + Compass N indicator
      var vig = c.createRadialGradient(half, half, half * 0.62, half, half, half * 1.04);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,6,14,0.45)');
      c.fillStyle = vig;
      c.fillRect(0, 0, sz, sz);

      // E / S / W subtle rim ticks
      c.strokeStyle = 'rgba(226, 232, 240, 0.32)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(sz - 5, half); c.lineTo(sz - 1.5, half); // E
      c.moveTo(half, sz - 5); c.lineTo(half, sz - 1.5); // S
      c.moveTo(1.5, half); c.lineTo(5, half); // W
      c.stroke();

      // Crisp Compass N badge centered at top edge
      c.fillStyle = '#f43f5e';
      c.beginPath();
      c.moveTo(half, 1.5);
      c.lineTo(half + 3.2, 5.2);
      c.lineTo(half - 3.2, 5.2);
      c.closePath();
      c.fill();

      c.font = (compact ? '800 7.5px' : '800 9px') + ' Inter, system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.lineWidth = 2.6;
      c.strokeStyle = 'rgba(5, 8, 16, 0.92)';
      c.strokeText('N', half, compact ? 5.2 : 5.6);
      c.fillStyle = '#f8fafc';
      c.fillText('N', half, compact ? 5.2 : 5.6);

      c.restore();
    }

    function tick(now) {
      if (destroyed) return;
      rafId = requestAnimationFrame(tick);
      if (now - lastDrawMs < DRAW_INTERVAL_MS) return;
      lastDrawMs = now;
      draw(now);
    }

    function onResize() {
      cssSize = 0;
      lastDrawMs = 0;
    }
    G.addEventListener('resize', onResize, { passive: true });

    rafId = requestAnimationFrame(tick);

    _instance = {
      el: root,
      canvas: cv,
      setGame: function(g) {
        activeGame = g || activeGame;
        mapData = extractMapData(activeGame);
        mapDataRef = mapData.sourceRef;
        lastDrawMs = 0;
      },
      setZoom: setZoom,
      cycleZoom: cycleZoom,
      setCollapsed: setCollapsed,
      toggleCollapsed: toggleCollapsed,
      redraw: function() { lastDrawMs = 0; draw(performance.now()); },
      destroy: function() {
        destroyed = true;
        if (rafId) cancelAnimationFrame(rafId);
        G.removeEventListener('keydown', onKeyDown);
        G.removeEventListener('resize', onResize);
        if (root.parentNode) root.parentNode.removeChild(root);
        if (_instance && _instance.el === root) _instance = null;
      }
    };

    return _instance;
  }

  G.PM_MINIMAP = {
    initMinimap: initMinimap
  };
})(window);
