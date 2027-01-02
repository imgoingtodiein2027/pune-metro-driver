// ---------- Pune + PCMC GIS Topology, Transit Graph, A* Router & Minimap Data ----------
// Coordinates in world meters matching src/pune_openworld.js (bounds: [-1280..1280], -Z = North, +X = East).
(function(G) {
  "use strict";

  var WORLD_BOUNDS = {
    minX: -1280,
    maxX: 1280,
    minZ: -1280,
    maxZ: 1280,
    sizeM: 2560,
    origin: {
      name: 'PCMC',
      x: 0,
      z: 26,
      lat: 18.6280,
      lon: 73.8007
    }
  };

  var COMPASS_DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  var TRANSFER_WALK_SEC = 180; // 3 min average interchange walk + wait
  var TRANSFER_WALK_M = 120;
  var DWELL_SEC = 20;
  var ACCEL_PAD_SEC = 20;

  // ---------- Metro Line Definitions (aligned with src/data.js) ----------
  var LINES = {
    purple: {
      id: 'purple',
      label: 'Purple Line 1',
      shortLabel: 'Line 1 · Purple',
      color: '#8a3fae',
      edge: '#8a3fae',
      band: '#f4249a',
      body: '#f2f1ea',
      speedMps: 11.5,
      headwayPeakMin: 6,
      headwayOffPeakMin: 10,
      serviceHours: '06:00–23:00',
      terminus: ['pcmc', 'swargate'],
      stationIds: [
        'pcmc', 'sant_tukaram_nagar', 'nashik_phata', 'kasarwadi', 'phugewadi',
        'dapodi', 'bopodi', 'khadki', 'shivajinagar', 'civil_court',
        'kasba_peth', 'mandai', 'swargate'
      ],
      // Authentic corridor inter-station distances (m) from src/data.js
      gapsM: [2000, 1400, 900, 1300, 1400, 1100, 1800, 2400, 1600, 900, 900, 1000]
    },
    aqua: {
      id: 'aqua',
      label: 'Aqua Line 2',
      shortLabel: 'Line 2 · Aqua',
      color: '#0097b2',
      edge: '#0097b2',
      band: '#19c3d6',
      body: '#f2f1ea',
      speedMps: 11.5,
      headwayPeakMin: 6,
      headwayOffPeakMin: 10,
      serviceHours: '06:00–23:00',
      terminus: ['vanaz', 'ramwadi'],
      stationIds: [
        'vanaz', 'anand_nagar', 'ideal_colony', 'nal_stop', 'garware_college',
        'deccan_gymkhana', 'sambhaji_udyan', 'pmc', 'civil_court', 'mangalwar_peth',
        'pune_railway_station', 'ruby_hall_clinic', 'bund_garden', 'yerawada',
        'kalyani_nagar', 'ramwadi'
      ],
      gapsM: [900, 900, 900, 900, 900, 700, 800, 1100, 900, 900, 900, 900, 1200, 1200, 1400]
    },
    pink: {
      id: 'pink',
      label: 'Pink Line 3',
      shortLabel: 'Line 3 · Pink',
      color: '#e6308a',
      edge: '#e6308a',
      band: '#ff5fb0',
      body: '#4a1f78',
      speedMps: 13.0,
      headwayPeakMin: 5,
      headwayOffPeakMin: 8,
      serviceHours: '06:00–23:40',
      terminus: ['maan', 'shivajinagar'],
      stationIds: [
        'maan', 'midc_circle_phase_2', 'maan_bus_depot', 'hinjawadi_ph2_circle_2',
        'hinjawadi_ph2_circle_1', 'padmabhushan_chowk', 'shivaji_maharaj_chowk',
        'hinjawadi_phase_1', 'wakad_chowk', 'balewadi_stadium', 'mitcon_balewadi',
        'rk_laxman_museum', 'balewadi_high_street', 'balewadi_phata', 'aundh',
        'sakal_nagar', 'pune_university', 'agriculture_college', 'shivajinagar'
      ],
      gapsM: [1300, 900, 1200, 1100, 1100, 1200, 1100, 2000, 1200, 900, 900, 900, 1000, 3000, 1100, 1100, 1800, 1500]
    }
  };

  Object.keys(LINES).forEach(function(lineId) {
    var line = LINES[lineId];
    line.totalLengthM = line.gapsM.reduce(function(sum, g) { return sum + g; }, 0);
  });

  // ---------- Unified Pune + PCMC Metro Stations (46 unique physical stations) ----------
  var RAW_STATIONS = [
    // Purple Line 1 (PCMC -> Swargate)
    { id: 'pcmc', name: 'PCMC', nameMr: '\u092a\u0940\u0938\u0940\u090f\u092e\u0938\u0940', x: 0, z: 26, zone: 'Pimpri-Chinchwad', underground: false, aliases: ['pcmc_station', 'pimpri_chinchwad'] },
    { id: 'sant_tukaram_nagar', name: 'Sant Tukaram Nagar', nameMr: '\u0938\u0902\u0924 \u0924\u0941\u0915\u093e\u0930\u093e\u092e \u0928\u0917\u0930', x: 10, z: 56, zone: 'Pimpri-Chinchwad', underground: false },
    { id: 'nashik_phata', name: 'Nashik Phata', nameMr: '\u0928\u093e\u0936\u093f\u0915 \u092b\u093e\u091f\u093e', x: 8, z: 88, zone: 'Pimpri-Chinchwad', underground: false },
    { id: 'kasarwadi', name: 'Kasarwadi', nameMr: '\u0915\u093e\u0938\u093e\u0930\u0935\u093e\u0921\u0940', x: -18, z: 116, zone: 'Pimpri-Chinchwad', underground: false },
    { id: 'phugewadi', name: 'Phugewadi', nameMr: '\u092b\u0941\u0917\u0947\u0935\u093e\u0921\u0940', x: -34, z: 142, zone: 'Pimpri-Chinchwad', underground: false },
    { id: 'dapodi', name: 'Dapodi', nameMr: '\u0926\u093e\u092a\u094b\u0921\u0940', x: -44, z: 170, zone: 'Pimpri-Chinchwad', underground: false, railTransfer: 'rail_dapodi' },
    { id: 'bopodi', name: 'Bopodi', nameMr: '\u092c\u094b\u092a\u094b\u0921\u0940', x: -18, z: 205, zone: 'Central Pune', underground: false },
    { id: 'khadki', name: 'Khadki', nameMr: '\u0916\u0921\u0915\u0940', x: 20, z: 238, zone: 'Central Pune', underground: false, railTransfer: 'rail_khadki' },
    { id: 'shivajinagar', name: 'Shivajinagar', nameMr: '\u0936\u093f\u0935\u093e\u091c\u0940 \u0928\u0917\u0930', x: 35, z: 390, zone: 'Central Pune', underground: true, interchange: true, railTransfer: 'rail_shivajinagar', altNames: ['Shivaji Nagar'], aliases: ['shivaji_nagar', 'shivaji nagar'] },
    { id: 'civil_court', name: 'Civil Court', nameMr: '\u0938\u093f\u0935\u094d\u0939\u093f\u0932 \u0915\u094b\u0930\u094d\u091f / \u091c\u093f\u0932\u094d\u0939\u093e \u0928\u094d\u092f\u093e\u092f\u093e\u0932\u092f', x: 82, z: 445, zone: 'Central Pune', underground: true, interchange: true, altNames: ['District Court', 'Civil Court Interchange'], aliases: ['district_court', 'district court', 'civil court'] },
    { id: 'kasba_peth', name: 'Kasba Peth', nameMr: '\u0915\u0938\u092c\u093e \u092a\u0947\u0920', x: 106, z: 535, zone: 'Old Pune', underground: true },
    { id: 'mandai', name: 'Mandai', nameMr: '\u092e\u0902\u0921\u0908', x: 120, z: 645, zone: 'Old Pune', underground: true },
    { id: 'swargate', name: 'Swargate', nameMr: '\u0938\u094d\u0935\u093e\u0930\u0917\u0947\u091f', x: 100, z: 725, zone: 'Old Pune', underground: true },

    // Aqua Line 2 (Vanaz -> Ramwadi; shares civil_court with Purple Line 1)
    { id: 'vanaz', name: 'Vanaz', nameMr: '\u0935\u0928\u093e\u091d', x: -485, z: 595, zone: 'West Pune', underground: false },
    { id: 'anand_nagar', name: 'Anand Nagar', nameMr: '\u0906\u0928\u0902\u0926 \u0928\u0917\u0930', x: -420, z: 588, zone: 'West Pune', underground: false },
    { id: 'ideal_colony', name: 'Ideal Colony', nameMr: '\u0906\u092f\u0921\u093f\u092f\u0932 \u0915\u0949\u0932\u0928\u0940', x: -355, z: 580, zone: 'West Pune', underground: false },
    { id: 'nal_stop', name: 'Nal Stop', nameMr: '\u0928\u0933 \u0938\u094d\u091f\u0949\u092a', x: -290, z: 566, zone: 'West Pune', underground: false },
    { id: 'garware_college', name: 'Garware College', nameMr: '\u0917\u0930\u0935\u093e\u0930\u0947 \u0915\u0949\u0932\u0947\u091c', x: -222, z: 540, zone: 'Central Pune', underground: false },
    { id: 'deccan_gymkhana', name: 'Deccan Gymkhana', nameMr: '\u0921\u0947\u0915\u094d\u0915\u0928 \u091c\u093f\u092e\u0916\u093e\u0928\u093e', x: -150, z: 512, zone: 'Central Pune', underground: false },
    { id: 'sambhaji_udyan', name: 'Sambhaji Udyan', nameMr: '\u0938\u0902\u092d\u093e\u091c\u0940 \u0909\u0926\u094d\u092f\u093e\u0928', x: -80, z: 486, zone: 'Central Pune', underground: false },
    { id: 'pmc', name: 'PMC', nameMr: '\u092a\u0940\u090f\u092e\u0938\u0940', x: 4, z: 464, zone: 'Central Pune', underground: false },
    { id: 'mangalwar_peth', name: 'Mangalwar Peth', nameMr: '\u092e\u0902\u0917\u0933\u0935\u093e\u0930 \u092a\u0947\u0920', x: 165, z: 445, zone: 'Old Pune', underground: false },
    { id: 'pune_railway_station', name: 'Pune Railway Station', nameMr: '\u092a\u0941\u0923\u0947 \u0930\u0947\u0932\u094d\u0935\u0947 \u0938\u094d\u0925\u093e\u0928\u0915', x: 245, z: 445, zone: 'Central Pune', underground: false, railTransfer: 'rail_pune_jn', aliases: ['pune_station', 'pune_jn', 'pune_junction'] },
    { id: 'ruby_hall_clinic', name: 'Ruby Hall Clinic', nameMr: '\u0930\u0941\u092c\u0940 \u0939\u0949\u0932 \u0915\u094d\u0932\u093f\u0928\u093f\u0915', x: 310, z: 434, zone: 'Central Pune', underground: false },
    { id: 'bund_garden', name: 'Bund Garden', nameMr: '\u092c\u0902\u0921 \u0917\u093e\u0930\u094d\u0921\u0928', x: 375, z: 412, zone: 'Central Pune', underground: false },
    { id: 'yerawada', name: 'Yerawada', nameMr: '\u092f\u0947\u0930\u0935\u0921\u093e', x: 455, z: 386, zone: 'Central Pune', underground: false },
    { id: 'kalyani_nagar', name: 'Kalyani Nagar', nameMr: '\u0915\u0932\u094d\u092f\u093e\u0923\u0940 \u0928\u0917\u0930', x: 542, z: 362, zone: 'Central Pune', underground: false },
    { id: 'ramwadi', name: 'Ramwadi', nameMr: '\u0930\u093e\u092e\u0935\u093e\u0921\u0940', x: 635, z: 338, zone: 'East Pune', underground: false },

    // Pink Line 3 (Maan / Hinjawadi -> Shivajinagar; shares shivajinagar with Purple Line 1)
    { id: 'maan', name: 'Maan', nameMr: '\u092e\u093e\u0923', x: -960, z: -85, zone: 'West Pune', underground: false, altNames: ['Maan / Hinjawadi Ph III'], aliases: ['hinjawadi_phase_3', 'maan_hinjawadi'] },
    { id: 'midc_circle_phase_2', name: 'MIDC Circle Phase II', nameMr: '\u092e\u093f\u0921\u0915 \u0935\u0930\u094d\u0924\u0941\u0933 \u092b\u0947\u091c \u0968', x: -900, z: -68, zone: 'West Pune', underground: false },
    { id: 'maan_bus_depot', name: 'Maan Bus Depot', nameMr: '\u092e\u093e\u0923 \u092c\u0938 \u0921\u093f\u092a\u094b', x: -845, z: -52, zone: 'West Pune', underground: false },
    { id: 'hinjawadi_ph2_circle_2', name: 'Hinjawadi Ph II Circle II', nameMr: '\u0939\u093f\u0902\u091c\u0935\u0921\u0940 \u092b\u0947\u091c \u0968 \u0935\u0930\u094d\u0924\u0941\u0933 \u0968', x: -792, z: -38, zone: 'West Pune', underground: false },
    { id: 'hinjawadi_ph2_circle_1', name: 'Hinjawadi Ph II Circle I', nameMr: '\u0939\u093f\u0902\u091c\u0935\u0921\u0940 \u092b\u0947\u091c \u0968 \u0935\u0930\u094d\u0924\u0941\u0933 \u0967', x: -740, z: -24, zone: 'West Pune', underground: false, aliases: ['hinjawadi_phase_2'] },
    { id: 'padmabhushan_chowk', name: 'Padmabhushan Chowk', nameMr: '\u092a\u0926\u094d\u092e\u092d\u0942\u0937\u0923 \u091a\u094c\u0915', x: -688, z: -10, zone: 'West Pune', underground: false },
    { id: 'shivaji_maharaj_chowk', name: 'Shivaji Maharaj Chowk', nameMr: '\u0936\u093f\u0935\u093e\u091c\u0940 \u092e\u0939\u093e\u0930\u093e\u091c \u091a\u094c\u0915', x: -635, z: 16, zone: 'West Pune', underground: false },
    { id: 'hinjawadi_phase_1', name: 'Hinjawadi Phase I', nameMr: '\u0939\u093f\u0902\u091c\u0935\u0921\u0940 \u092b\u0947\u091c \u0967', x: -580, z: 48, zone: 'West Pune', underground: false, aliases: ['hinjawadi', 'hinjawadi_ph1'] },
    { id: 'wakad_chowk', name: 'Wakad Chowk', nameMr: '\u0935\u093e\u0915\u0921 \u091a\u094c\u0915', x: -512, z: 92, zone: 'West Pune', underground: false },
    { id: 'balewadi_stadium', name: 'Balewadi Stadium', nameMr: '\u092c\u093e\u0933\u0947\u0935\u093e\u0921\u0940 \u0938\u094d\u091f\u0947\u0921\u093f\u092f\u092e', x: -452, z: 138, zone: 'West Pune', underground: false },
    { id: 'mitcon_balewadi', name: 'MITCON Balewadi', nameMr: '\u092e\u093f\u0924\u0915\u0949\u0928 \u092c\u093e\u0933\u0947\u0935\u093e\u0921\u0940', x: -404, z: 178, zone: 'West Pune', underground: false },
    { id: 'rk_laxman_museum', name: 'RK Laxman Museum', nameMr: '\u0906\u0930.\u0915\u0947. \u0932\u0915\u094d\u0937\u094d\u092e\u0923 \u0938\u0902\u0917\u094d\u0930\u0939\u093e\u0932\u092f', x: -364, z: 214, zone: 'West Pune', underground: false },
    { id: 'balewadi_high_street', name: 'Balewadi High Street', nameMr: '\u092c\u093e\u0933\u0947\u0935\u093e\u0921\u0940 \u0939\u093e\u092f \u0938\u094d\u091f\u094d\u0930\u0940\u091f', x: -326, z: 250, zone: 'West Pune', underground: false },
    { id: 'balewadi_phata', name: 'Balewadi Phata', nameMr: '\u092c\u093e\u0933\u0947\u0935\u093e\u0921\u0940 \u092b\u093e\u091f\u093e', x: -278, z: 284, zone: 'West Pune', underground: false },
    { id: 'aundh', name: 'Aundh', nameMr: '\u0914\u0902\u0927', x: -222, z: 308, zone: 'West Pune', underground: false },
    { id: 'sakal_nagar', name: 'Sakal Nagar', nameMr: '\u0938\u0915\u093e\u0933 \u0928\u0917\u0930', x: -162, z: 326, zone: 'Central Pune', underground: false },
    { id: 'pune_university', name: 'Pune University', nameMr: '\u092a\u0941\u0923\u0947 \u0935\u093f\u0926\u094d\u092f\u093e\u092a\u0940\u0920', x: -102, z: 344, zone: 'Central Pune', underground: false },
    { id: 'agriculture_college', name: 'Agriculture College', nameMr: '\u0915\u0943\u0937\u0940 \u092e\u0939\u093e\u0935\u093f\u0926\u094d\u092f\u093e\u0932\u092f', x: -36, z: 366, zone: 'Central Pune', underground: false }
  ];

  // Build station dictionary + attach serving lines & aliases
  var STATIONS = {};
  var STATION_LIST = [];
  var ALIAS_MAP = {};

  function normKey(s) {
    return String(s || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  RAW_STATIONS.forEach(function(raw) {
    var st = {
      id: raw.id,
      name: raw.name,
      nameMr: raw.nameMr,
      altNames: raw.altNames ? raw.altNames.slice() : [],
      x: raw.x,
      z: raw.z,
      zone: raw.zone,
      underground: Boolean(raw.underground),
      interchange: Boolean(raw.interchange),
      railTransfer: raw.railTransfer || null,
      lines: [],
      lineIndices: {}
    };
    STATIONS[st.id] = st;
    STATION_LIST.push(st);
    ALIAS_MAP[normKey(st.id)] = st.id;
    ALIAS_MAP[normKey(st.name)] = st.id;
    (raw.altNames || []).forEach(function(a) { ALIAS_MAP[normKey(a)] = st.id; });
    (raw.aliases || []).forEach(function(a) { ALIAS_MAP[normKey(a)] = st.id; });
  });

  // Build undirected transit graph edges from LINES definitions
  var GRAPH = {};
  STATION_LIST.forEach(function(st) { GRAPH[st.id] = []; });

  var MIN_SCALE_RATIO = Infinity;
  var MAX_SPEED_MPS = 0;

  Object.keys(LINES).forEach(function(lineId) {
    var line = LINES[lineId];
    if (line.speedMps > MAX_SPEED_MPS) MAX_SPEED_MPS = line.speedMps;

    line.stationIds.forEach(function(sid, idx) {
      var st = STATIONS[sid];
      if (!st) return;
      if (st.lines.indexOf(lineId) < 0) st.lines.push(lineId);
      st.lineIndices[lineId] = idx;
      if (st.lines.length > 1) st.interchange = true;

      if (idx > 0) {
        var prevId = line.stationIds[idx - 1];
        var prevSt = STATIONS[prevId];
        var distM = line.gapsM[idx - 1];
        var worldDistM = Math.hypot(st.x - prevSt.x, st.z - prevSt.z);
        var travelSec = Math.round(distM / line.speedMps) + DWELL_SEC + ACCEL_PAD_SEC;
        if (worldDistM > 0) {
          var ratio = distM / worldDistM;
          if (ratio < MIN_SCALE_RATIO) MIN_SCALE_RATIO = ratio;
        }
        GRAPH[prevId].push({ to: sid, line: lineId, distanceM: distM, worldDistM: worldDistM, travelSec: travelSec });
        GRAPH[sid].push({ to: prevId, line: lineId, distanceM: distM, worldDistM: worldDistM, travelSec: travelSec });
      }
    });
  });

  if (!isFinite(MIN_SCALE_RATIO)) MIN_SCALE_RATIO = 1;

  // Interchange Hubs summary
  var INTERCHANGES = STATION_LIST
    .filter(function(st) { return st.lines.length > 1; })
    .map(function(st) {
      return {
        id: st.id,
        name: st.name,
        altNames: st.altNames.slice(),
        x: st.x,
        z: st.z,
        lines: st.lines.slice(),
        transferWalkM: TRANSFER_WALK_M,
        transferMin: Math.round(TRANSFER_WALK_SEC / 60)
      };
    });

  // ---------- 7 Broad-Gauge Indian Railways Stations (exact coords from pune_openworld.js) ----------
  var RAIL_STATIONS = [
    { id: 'rail_pune_jn', name: 'Pune Junction Railway', x: 245, z: 445, gauge: 'broad', nearestMetro: 'pune_railway_station' },
    { id: 'rail_shivajinagar', name: 'Shivajinagar Railway', x: 82, z: 365, gauge: 'broad', nearestMetro: 'shivajinagar' },
    { id: 'rail_hadapsar', name: 'Hadapsar Railway', x: 720, z: 590, gauge: 'broad', nearestMetro: 'ramwadi' },
    { id: 'rail_khadki', name: 'Khadki Railway', x: 28, z: 215, gauge: 'broad', nearestMetro: 'khadki' },
    { id: 'rail_dapodi', name: 'Dapodi Railway', x: -52, z: 145, gauge: 'broad', nearestMetro: 'dapodi' },
    { id: 'rail_pimpri', name: 'Pimpri Railway', x: 86, z: -95, gauge: 'broad', nearestMetro: 'pcmc' },
    { id: 'rail_chinchwad', name: 'Chinchwad Railway', x: -102, z: -185, gauge: 'broad', nearestMetro: 'pcmc' }
  ];

  // ---------- Landmarks & Water Bodies (exact coords from pune_openworld.js) ----------
  var LANDMARKS = [
    { id: 'shaniwar_wada', name: 'Shaniwar Wada', x: 118, z: 562, kind: 'wada', zone: 'Old Pune', featured: true, nearestMetro: 'kasba_peth' },
    { id: 'dagdusheth', name: 'Dagdusheth Halwai Ganpati', shortName: 'Dagdusheth', x: 145, z: 622, kind: 'temple', zone: 'Old Pune', featured: true, nearestMetro: 'mandai' },
    { id: 'aga_khan', name: 'Aga Khan Palace', x: 495, z: 365, kind: 'palace', zone: 'East Pune', featured: true, nearestMetro: 'yerawada' },
    { id: 'parvati_hill', name: 'Parvati Hill & Temple', shortName: 'Parvati Hill', x: -22, z: 775, kind: 'hill', zone: 'Old Pune', featured: true, nearestMetro: 'swargate' },
    { id: 'sinhagad_fort', name: 'Sinhagad Fort', x: -460, z: 1040, kind: 'fort', zone: 'South Pune', featured: true, nearestMetro: 'swargate' },
    { id: 'lal_mahal', name: 'Lal Mahal & Kelkar Museum', x: 78, z: 602, kind: 'mahal', zone: 'Old Pune', featured: false, nearestMetro: 'kasba_peth' },
    { id: 'saras_baug', name: 'Saras Baug & Lake', x: 48, z: 705, kind: 'saras', zone: 'Old Pune', featured: false, nearestMetro: 'swargate' },
    { id: 'empress_garden', name: 'Empress Garden', x: 340, z: 545, kind: 'garden', zone: 'Central Pune', featured: false, nearestMetro: 'pune_railway_station' },
    { id: 'okayama_garden', name: 'Okayama Friendship Garden', x: -120, z: 760, kind: 'garden', zone: 'South Pune', featured: false, nearestMetro: 'swargate' },
    { id: 'vetal_tekdi', name: 'Vetal Tekdi Hill', x: -240, z: 425, kind: 'hill', zone: 'West Pune', featured: false, nearestMetro: 'garware_college' },
    { id: 'chaturshringi', name: 'Chaturshringi Temple', x: -110, z: 335, kind: 'temple', zone: 'Central Pune', featured: false, nearestMetro: 'pune_university' },
    { id: 'iskcon_nvcc', name: 'ISKCON NVCC', x: 325, z: 920, kind: 'temple', zone: 'South Pune', featured: false, nearestMetro: 'swargate' },
    { id: 'war_memorial', name: 'National War Memorial', x: 360, z: 495, kind: 'memorial', zone: 'Central Pune', featured: false, nearestMetro: 'ruby_hall_clinic' },
    { id: 'blades_of_glory', name: 'Blades of Glory Museum', x: 45, z: 830, kind: 'museum', zone: 'South Pune', featured: false, nearestMetro: 'swargate' },
    { id: 'katraj_lake', name: 'Katraj Lake', x: 92, z: 990, kind: 'lake', zone: 'South Pune', featured: false, nearestMetro: 'swargate' },
    { id: 'pashan_lake', name: 'Pashan Lake', x: -510, z: 380, kind: 'lake', zone: 'West Pune', featured: false, nearestMetro: 'balewadi_phata' },
    { id: 'khadakwasla', name: 'Khadakwasla Dam', x: -580, z: 880, kind: 'lake', zone: 'South Pune', featured: false, nearestMetro: 'vanaz' },
    { id: 'mulshi_dam', name: 'Mulshi Dam', x: -980, z: 540, kind: 'lake', zone: 'Outskirts', featured: false, nearestMetro: 'vanaz' }
  ];

  // ---------- District Zone Anchors (matching pune_openworld.js) ----------
  var ZONES = [
    { id: 'pcmc', group: 'Pimpri-Chinchwad', name: 'Pimpri-Chinchwad (PCMC)', x: 0, z: 26, r: 95, style: 'mixed' },
    { id: 'pimpri_mkt', group: 'Pimpri-Chinchwad', name: 'Pimpri Market & MIDC', x: 185, z: -110, r: 120, style: 'market' },
    { id: 'nigdi_akurdi', group: 'Pimpri-Chinchwad', name: 'Nigdi · Pradhikaran · Akurdi', x: -195, z: -260, r: 125, style: 'residential' },
    { id: 'bhosari_moshi', group: 'Pimpri-Chinchwad', name: 'Bhosari · Moshi · Chakan', x: 260, z: -380, r: 130, style: 'industrial' },
    { id: 'dapodi_sangvi', group: 'Pimpri-Chinchwad', name: 'Dapodi · Kasarwadi · Sangvi', x: -75, z: 195, r: 115, style: 'mixed' },
    { id: 'central_pune', group: 'Central Pune', name: 'Shivajinagar · FC & JM Road', x: 35, z: 390, r: 135, style: 'commercial' },
    { id: 'camp_kp', group: 'Central Pune', name: 'Koregaon Park · Camp · Kalyani Nagar', x: 330, z: 420, r: 145, style: 'nightlife' },
    { id: 'old_pune', group: 'Old Pune', name: 'Old Pune Peths · Laxmi Rd', x: 110, z: 615, r: 145, style: 'heritage' },
    { id: 'east_it', group: 'East Pune', name: 'Viman Nagar · Kharadi · Magarpatta', x: 640, z: 360, r: 160, style: 'it' },
    { id: 'hadapsar_nibm', group: 'East Pune', name: 'Hadapsar · Wanowrie · NIBM', x: 660, z: 660, r: 150, style: 'residential' },
    { id: 'west_baner', group: 'West Pune', name: 'Aundh · Baner · Balewadi High St', x: -340, z: 280, r: 150, style: 'nightlife' },
    { id: 'west_hinjawadi', group: 'West Pune', name: 'Hinjawadi Ph 1–3 · Wakad', x: -690, z: -20, r: 170, style: 'it' },
    { id: 'west_kothrud', group: 'West Pune', name: 'Kothrud · Karve Nagar · Warje', x: -340, z: 590, r: 145, style: 'residential' },
    { id: 'south_pune', group: 'South Pune', name: 'Katraj · Bibwewadi · Sinhagad Rd', x: 95, z: 890, r: 165, style: 'mixed' },
    { id: 'outskirts_n', group: 'Outskirts', name: 'Alandi · Dehu · Talegaon', x: 35, z: -680, r: 160, style: 'outskirts' },
    { id: 'outskirts_e', group: 'Outskirts', name: 'Uruli · Loni · Theur · Jejuri · Saswad', x: 940, z: 480, r: 160, style: 'outskirts' },
    { id: 'outskirts_w', group: 'Outskirts', name: 'Pirangut · Bhugaon · Paud · Lavale', x: -840, z: 560, r: 160, style: 'outskirts' }
  ];

  // ---------- Arterial Road Network Polylines (matching pune_openworld.js MAJOR_ROADS) ----------
  var ARTERIAL_ROADS = [
    { id: 'old_mumbai_pune_hwy', name: 'Old Pune–Mumbai Hwy (PCMC)', category: 'highway', width: 18, points: [[0, -720], [0, -240], [0, 26], [-28, 150], [0, 260], [0, 460]] },
    { id: 'mumbai_pune_exp_link', name: 'Pune–Mumbai Expressway Link', category: 'highway', width: 16, points: [[-720, -320], [-450, -280], [-180, -240]] },
    { id: 'spine_road', name: 'Spine Road, PCMC', category: 'arterial', width: 14, points: [[-260, -340], [60, -340], [380, -340]] },
    { id: 'pune_nashik_hwy', name: 'Pune–Nashik Highway', category: 'highway', width: 16, points: [[260, -720], [220, -320], [180, 120]] },
    { id: 'aundh_ravet_brt', name: 'Aundh–Ravet BRT Road', category: 'brt', width: 14, points: [[-340, -260], [-340, 30], [-340, 320]] },
    { id: 'hinjawadi_main_rd', name: 'Hinjawadi Main Road', category: 'arterial', width: 15, points: [[-760, -20], [-560, 100], [-340, 240]] },
    { id: 'baner_balewadi_rd', name: 'Baner / Balewadi High St Rd', category: 'arterial', width: 14, points: [[-560, 260], [-320, 295], [-80, 340]] },
    { id: 'ganeshkhind_rd', name: 'University / Ganeshkhind Rd', category: 'arterial', width: 15, points: [[-240, 310], [-95, 348], [35, 390], [140, 390]] },
    { id: 'fc_jm_loop', name: 'FC / JM Road Loop', category: 'arterial', width: 14, points: [[-40, 390], [-12, 462], [45, 510], [130, 520]] },
    { id: 'laxmi_road', name: 'Laxmi Road Heritage Corridor', category: 'heritage', width: 12, points: [[10, 600], [125, 600], [240, 600]] },
    { id: 'karve_paud_rd', name: 'Karve / Paud Road', category: 'arterial', width: 15, points: [[-840, 580], [-485, 580], [-220, 580], [80, 580]] },
    { id: 'nagar_airport_rd', name: 'Nagar Road / Airport Road', category: 'highway', width: 16, points: [[220, 380], [455, 365], [635, 338], [960, 260]] },
    { id: 'pune_solapur_hwy', name: 'Pune–Solapur Highway', category: 'highway', width: 16, points: [[220, 620], [580, 640], [980, 660]] },
    { id: 'pune_satara_rd', name: 'Pune–Satara Road', category: 'highway', width: 16, points: [[100, 600], [100, 725], [100, 900], [100, 1080]] },
    { id: 'sinhagad_rd', name: 'Sinhagad Road', category: 'arterial', width: 14, points: [[-380, 920], [-160, 820], [95, 720]] },
    { id: 'katraj_magarpatta_bypass', name: 'Katraj–Kondhwa / Magarpatta Bypass', category: 'bypass', width: 14, points: [[100, 900], [430, 760], [760, 620]] },
    { id: 'kharadi_mundhwa_bypass', name: 'Kharadi–Mundhwa Bypass', category: 'bypass', width: 14, points: [[540, 180], [620, 460], [680, 760]] },
    { id: 'wakad_dange_chowk', name: 'Wakad–Dange Chowk Rd', category: 'arterial', width: 14, points: [[-690, -180], [-420, -78], [-140, 26]] }
  ];

  // ---------- Mula–Mutha River Polylines (minimap geography layer) ----------
  var RIVERS = [
    {
      id: 'mula_river',
      name: 'Mula River',
      points: [[-480, 280], [-300, 325], [-160, 365], [-30, 415], [75, 465], [175, 425], [315, 405], [470, 395], [710, 420], [1080, 465]]
    },
    {
      id: 'mutha_river',
      name: 'Mutha River',
      points: [[-580, 880], [-420, 820], [-230, 740], [-75, 650], [20, 560], [100, 495], [175, 425]]
    },
    {
      id: 'pavana_river',
      name: 'Pavana River',
      points: [[-560, -160], [-350, -60], [-145, 70], [-48, 175], [-30, 260], [-30, 415]]
    }
  ];

  // ---------- PMPML Feeder Bus & BRTS Corridors ----------
  var PMPML_ROUTES = [
    {
      id: 'pmpml_brt_115',
      code: '115',
      name: 'PCMC ↔ Shivajinagar ↔ Swargate (BRTS)',
      kind: 'brts',
      color: '#ff9820',
      headwayMin: 8,
      connectsMetro: ['pcmc', 'dapodi', 'khadki', 'shivajinagar', 'civil_court', 'swargate'],
      points: [[0, 26], [8, 88], [-44, 170], [20, 238], [35, 390], [82, 445], [112, 545], [100, 725]]
    },
    {
      id: 'pmpml_brt_304',
      code: '304',
      name: 'Nigdi ↔ PCMC ↔ Bhosari (PCMC BRTS)',
      kind: 'brts',
      color: '#18b8a8',
      headwayMin: 10,
      connectsMetro: ['pcmc'],
      points: [[-195, -260], [-102, -185], [0, 26], [86, -95], [185, -110], [260, -380]]
    },
    {
      id: 'pmpml_feeder_331',
      code: '331',
      name: 'Hinjawadi Ph III ↔ Wakad ↔ Aundh ↔ Shivajinagar',
      kind: 'feeder',
      color: '#f59e0b',
      headwayMin: 12,
      connectsMetro: ['maan', 'hinjawadi_phase_1', 'wakad_chowk', 'aundh', 'pune_university', 'shivajinagar'],
      points: [[-960, -85], [-676, -8], [-580, 48], [-512, 92], [-340, 280], [-222, 308], [-102, 344], [35, 390]]
    },
    {
      id: 'pmpml_feeder_108',
      code: '108',
      name: 'Vanaz ↔ Deccan ↔ Shaniwar Wada ↔ Pune Jn',
      kind: 'feeder',
      color: '#38bdf8',
      headwayMin: 10,
      connectsMetro: ['vanaz', 'deccan_gymkhana', 'kasba_peth', 'pune_railway_station'],
      points: [[-485, 595], [-340, 590], [-150, 512], [112, 545], [258, 432]]
    },
    {
      id: 'pmpml_feeder_158',
      code: '158',
      name: 'Pune Jn ↔ Koregaon Park ↔ Ramwadi ↔ Hadapsar',
      kind: 'feeder',
      color: '#fb7185',
      headwayMin: 12,
      connectsMetro: ['pune_railway_station', 'bund_garden', 'kalyani_nagar', 'ramwadi'],
      points: [[258, 432], [332, 405], [455, 386], [542, 362], [635, 338], [640, 360], [720, 590], [660, 660]]
    },
    {
      id: 'pmpml_feeder_298',
      code: '298',
      name: 'Swargate ↔ Parvati Hill ↔ Katraj ↔ Sinhagad Rd',
      kind: 'feeder',
      color: '#a3e635',
      headwayMin: 15,
      connectsMetro: ['swargate'],
      points: [[100, 725], [48, 705], [-22, 775], [95, 890], [92, 990], [-380, 920]]
    },
    {
      id: 'pmpml_feeder_148',
      code: '148',
      name: 'Chinchwad ↔ Wakad ↔ Balewadi High St ↔ Baner',
      kind: 'feeder',
      color: '#c084fc',
      headwayMin: 14,
      connectsMetro: ['wakad_chowk', 'balewadi_high_street', 'aundh'],
      points: [[-102, -185], [-340, -120], [-512, 92], [-326, 250], [-340, 280], [-222, 308]]
    },
    {
      id: 'pmpml_real_4',
      code: '4',
      name: 'Swargate ⇄ Shivaji Nagar (via Tilak Rd)',
      kind: 'city',
      color: '#2563eb',
      hours: '05:40–22:45',
      headwayMin: 10,
      road: 'Tilak Rd / FC-JM Rd',
      connectsMetro: ['swargate', 'mandai', 'shivajinagar'],
      points: [[108, 735], [112, 545], [40, 390]]
    },
    {
      id: 'pmpml_real_42',
      code: '42',
      name: 'Katraj ⇄ Nigdi (via Old Mumbai-Pune Hwy)',
      kind: 'brt',
      color: '#0284c7',
      hours: '05:05–22:45',
      headwayMin: 12,
      road: 'Satara Rd / Old Mumbai-Pune Hwy',
      connectsMetro: ['swargate', 'shivajinagar', 'pcmc'],
      points: [[92, 990], [108, 735], [40, 390], [0, 26], [-195, -260]]
    },
    {
      id: 'pmpml_real_149',
      code: '149',
      name: 'Hadapsar Gadital ⇄ Bhakti Shakti (Nigdi)',
      kind: 'brt',
      color: '#16a34a',
      hours: '04:30–00:00',
      headwayMin: 12,
      road: 'Solapur Hwy / Old Mumbai-Pune Hwy',
      connectsMetro: ['pune_railway_station', 'pcmc'],
      points: [[720, 590], [258, 432], [0, 26], [-195, -260]]
    },
    {
      id: 'pmpml_real_208',
      code: '208',
      name: 'Hadapsar Gadital ⇄ Hinjawadi Maan Phase 3 (E-Bus)',
      kind: 'ebus',
      color: '#059669',
      hours: '05:45–22:00',
      headwayMin: 18,
      road: 'Magarpatta Rd / Shivajinagar / Baner Rd',
      connectsMetro: ['shivajinagar', 'pune_university', 'wakad_chowk', 'hinjawadi_phase_1'],
      points: [[720, 590], [332, 405], [40, 390], [-102, 344], [-340, 280], [-512, 92], [-676, -8], [-960, -85]]
    }
  ];

  // Key PMPML Bus Stops (aligned with src/pune_osm_loader.js)
  var PMPML_STOPS = [
    { id: 'bus_pcmc_feeder', name: 'PCMC Metro Feeder Stop', x: 20, z: 4, nearestMetro: 'pcmc' },
    { id: 'bus_pimpri_hwy', name: 'Pimpri Highway Stop', x: -24, z: 36, nearestMetro: 'pcmc' },
    { id: 'bus_shivajinagar', name: 'Shivajinagar Bus Stand', x: 40, z: 390, nearestMetro: 'shivajinagar' },
    { id: 'bus_shaniwar_wada', name: 'Shaniwar Wada Stop', x: 112, z: 545, nearestMetro: 'kasba_peth' },
    { id: 'bus_pune_station', name: 'Pune Station Bus Depot', x: 258, z: 432, nearestMetro: 'pune_railway_station' },
    { id: 'bus_koregaon_park', name: 'Koregaon Park Stop', x: 332, z: 405, nearestMetro: 'bund_garden' },
    { id: 'bus_hinjawadi_ph1', name: 'Hinjawadi Ph1 Bus Stop', x: -676, z: -8, nearestMetro: 'padmabhushan_chowk' },
    { id: 'bus_swargate', name: 'Swargate MSRTC & PMPML Hub', x: 108, z: 735, nearestMetro: 'swargate' },
    { id: 'bus_vanaz', name: 'Kothrud / Vanaz Depot', x: -498, z: 598, nearestMetro: 'vanaz' },
    { id: 'bus_ramwadi', name: 'Ramwadi Airport Feeder Bay', x: 642, z: 344, nearestMetro: 'ramwadi' }
  ];

  // ---------- Helpers ----------
  function resolveStationId(idOrName) {
    if (!idOrName) return null;
    if (STATIONS[idOrName]) return idOrName;
    var k = normKey(idOrName);
    return ALIAS_MAP[k] || null;
  }

  function getStation(idOrName) {
    var id = resolveStationId(idOrName);
    return id ? STATIONS[id] : null;
  }

  function getLineStations(lineId, dir) {
    var line = LINES[lineId];
    if (!line) return [];
    var ids = line.stationIds.slice();
    if (dir < 0) ids.reverse();
    return ids.map(function(id) { return STATIONS[id]; });
  }

  // Official Maha Metro Pune distance-based fare slabs (INR)
  function calculateFareInr(distanceM) {
    if (!distanceM || distanceM <= 0) return 0;
    if (distanceM <= 2000) return 10;
    if (distanceM <= 4000) return 15;
    if (distanceM <= 7000) return 20;
    if (distanceM <= 11000) return 25;
    if (distanceM <= 16000) return 30;
    return 35;
  }

  function getCompassBearing(dx, dz) {
    if (dx === 0 && dz === 0) return { deg: 0, cardinal: 'N' };
    // In pune_openworld.js: -Z = North, +Z = South, +X = East, -X = West
    var deg = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
    var idx = Math.round(deg / 45) % 8;
    return {
      deg: Math.round(deg * 10) / 10,
      cardinal: COMPASS_DIRS[idx]
    };
  }

  // ---------- Binary Min-Heap for A* Search ----------
  function MinHeap() {
    this.items = [];
  }
  MinHeap.prototype.push = function(item) {
    var a = this.items;
    a.push(item);
    var i = a.length - 1;
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      var tmp = a[p]; a[p] = a[i]; a[i] = tmp;
      i = p;
    }
  };
  MinHeap.prototype.pop = function() {
    var a = this.items;
    if (!a.length) return null;
    var top = a[0];
    var last = a.pop();
    if (a.length) {
      a[0] = last;
      var i = 0, n = a.length;
      while (true) {
        var l = (i << 1) + 1, r = l + 1, s = i;
        if (l < n && a[l].f < a[s].f) s = l;
        if (r < n && a[r].f < a[s].f) s = r;
        if (s === i) break;
        var tmp = a[i]; a[i] = a[s]; a[s] = tmp;
        i = s;
      }
    }
    return top;
  };
  MinHeap.prototype.size = function() { return this.items.length; };

  // Admissible A* heuristic in seconds using world Euclidean distance scaled by minimum corridor ratio
  function heuristicSec(fromSt, goalSt) {
    var wd = Math.hypot(goalSt.x - fromSt.x, goalSt.z - fromSt.z);
    return (wd * MIN_SCALE_RATIO) / MAX_SPEED_MPS;
  }

  /**
   * Shortest-path state-space A* transit router across Purple, Aqua & Pink lines.
   * State key is stationId + '|' + currentLine so line-transfer penalties are exact.
   *
   * @param {string} fromId - Station ID or display name/alias (e.g. 'pcmc', 'Civil Court', 'district_court')
   * @param {string} toId - Destination station ID or display name/alias
   * @param {Object} [options]
   * @param {number} [options.transferPenaltySec=180] - Transfer walk/wait penalty in seconds
   * @returns {Object} { found, path, stationIds, segments, transfers, transferCount, distanceM, worldDistanceM, etaMin, fareInr, linesUsed }
   */
  function findTransitRoute(fromId, toId, options) {
    var opts = options || {};
    var transferPenaltySec = typeof opts.transferPenaltySec === 'number' && opts.transferPenaltySec >= 0
      ? opts.transferPenaltySec
      : TRANSFER_WALK_SEC;

    var startId = resolveStationId(fromId);
    var goalId = resolveStationId(toId);
    if (!startId || !goalId) {
      return {
        found: false,
        error: !startId ? ('Unknown origin station: ' + fromId) : ('Unknown destination station: ' + toId),
        from: startId,
        to: goalId,
        path: [],
        stationIds: [],
        segments: [],
        transfers: [],
        transferCount: 0,
        distanceM: 0,
        worldDistanceM: 0,
        etaMin: 0,
        fareInr: 0,
        linesUsed: []
      };
    }

    var startSt = STATIONS[startId];
    var goalSt = STATIONS[goalId];

    if (startId === goalId) {
      var singleStep = {
        id: startSt.id,
        name: startSt.name,
        altNames: startSt.altNames.slice(),
        line: startSt.lines[0] || null,
        lines: startSt.lines.slice(),
        x: startSt.x,
        z: startSt.z,
        underground: startSt.underground,
        interchange: startSt.interchange,
        cumulativeDistM: 0,
        cumulativeEtaMin: 0,
        isTransfer: false
      };
      return {
        found: true,
        from: startId,
        to: goalId,
        path: [singleStep],
        stationIds: [startId],
        segments: [],
        transfers: [],
        transferCount: 0,
        distanceM: 0,
        worldDistanceM: 0,
        etaMin: 0,
        fareInr: 0,
        linesUsed: []
      };
    }

    var open = new MinHeap();
    var bestCost = {};
    var cameFrom = {};
    var closed = {};

    startSt.lines.forEach(function(lineId) {
      var key = startId + '|' + lineId;
      var h = heuristicSec(startSt, goalSt);
      bestCost[key] = 0;
      cameFrom[key] = null;
      open.push({
        key: key,
        id: startId,
        line: lineId,
        g: 0,
        f: h,
        distM: 0,
        worldDistM: 0,
        transfers: 0
      });
    });

    var foundState = null;

    while (open.size() > 0) {
      var cur = open.pop();
      if (closed[cur.key]) continue;
      closed[cur.key] = true;

      if (cur.id === goalId) {
        foundState = cur;
        break;
      }

      var curSt = STATIONS[cur.id];
      var edges = GRAPH[cur.id] || [];

      for (var i = 0; i < edges.length; i++) {
        var edge = edges[i];
        var nextLine = edge.line;
        var nextKey = edge.to + '|' + nextLine;
        if (closed[nextKey]) continue;

        var isTransfer = nextLine !== cur.line;
        var stepCost = edge.travelSec + (isTransfer ? transferPenaltySec : 0);
        var nextG = cur.g + stepCost;

        if (bestCost[nextKey] === undefined || nextG < bestCost[nextKey]) {
          bestCost[nextKey] = nextG;
          var nextSt = STATIONS[edge.to];
          cameFrom[nextKey] = {
            prevKey: cur.key,
            prevId: cur.id,
            prevLine: cur.line,
            viaLine: nextLine,
            edgeDistM: edge.distanceM,
            edgeWorldDistM: edge.worldDistM,
            edgeSec: edge.travelSec,
            transferAtId: isTransfer ? cur.id : null,
            transferFromLine: isTransfer ? cur.line : null,
            transferToLine: isTransfer ? nextLine : null,
            transferSec: isTransfer ? transferPenaltySec : 0
          };
          open.push({
            key: nextKey,
            id: edge.to,
            line: nextLine,
            g: nextG,
            f: nextG + heuristicSec(nextSt, goalSt),
            distM: cur.distM + edge.distanceM,
            worldDistM: cur.worldDistM + edge.worldDistM,
            transfers: cur.transfers + (isTransfer ? 1 : 0)
          });
        }
      }
    }

    if (!foundState) {
      return {
        found: false,
        error: 'No transit path found between ' + startId + ' and ' + goalId,
        from: startId,
        to: goalId,
        path: [],
        stationIds: [],
        segments: [],
        transfers: [],
        transferCount: 0,
        distanceM: 0,
        worldDistanceM: 0,
        etaMin: 0,
        fareInr: 0,
        linesUsed: []
      };
    }

    // Reconstruct raw hop chain
    var hops = [];
    var traceKey = foundState.key;
    while (cameFrom[traceKey]) {
      hops.push(cameFrom[traceKey]);
      traceKey = cameFrom[traceKey].prevKey;
    }
    hops.reverse();

    // Build deduplicated physical station path, transfers list & per-line segments
    var path = [];
    var transfers = [];
    var segments = [];
    var linesUsed = [];
    var cumDistM = 0;
    var cumWorldDistM = 0;
    var cumSec = 0;

    var firstLine = hops[0].viaLine;
    linesUsed.push(firstLine);
    path.push({
      id: startSt.id,
      name: startSt.name,
      altNames: startSt.altNames.slice(),
      line: firstLine,
      lines: startSt.lines.slice(),
      x: startSt.x,
      z: startSt.z,
      underground: startSt.underground,
      interchange: startSt.interchange,
      cumulativeDistM: 0,
      cumulativeEtaMin: 0,
      isTransfer: false
    });

    var currentSeg = {
      line: firstLine,
      lineLabel: LINES[firstLine].label,
      color: LINES[firstLine].color,
      from: startSt.id,
      to: startSt.id,
      stationIds: [startSt.id],
      distanceM: 0,
      durationSec: 0,
      etaMin: 0
    };

    for (var hIdx = 0; hIdx < hops.length; hIdx++) {
      var hop = hops[hIdx];
      var destId = (hIdx === hops.length - 1) ? foundState.id : hops[hIdx + 1].prevId;
      var destSt = STATIONS[destId];

      if (hop.transferAtId) {
        var tSt = STATIONS[hop.transferAtId];
        var lastStep = path[path.length - 1];
        lastStep.isTransfer = true;
        lastStep.transferFromLine = hop.transferFromLine;
        lastStep.transferToLine = hop.transferToLine;

        transfers.push({
          stationId: tSt.id,
          stationName: tSt.name,
          fromLine: hop.transferFromLine,
          toLine: hop.transferToLine,
          walkM: TRANSFER_WALK_M,
          walkMin: Math.round((hop.transferSec / 60) * 10) / 10
        });

        currentSeg.etaMin = Math.round((currentSeg.durationSec / 60) * 10) / 10;
        segments.push(currentSeg);

        cumSec += hop.transferSec;
        if (linesUsed.indexOf(hop.viaLine) < 0) linesUsed.push(hop.viaLine);
        currentSeg = {
          line: hop.viaLine,
          lineLabel: LINES[hop.viaLine].label,
          color: LINES[hop.viaLine].color,
          from: tSt.id,
          to: tSt.id,
          stationIds: [tSt.id],
          distanceM: 0,
          durationSec: 0,
          etaMin: 0
        };
      }

      cumDistM += hop.edgeDistM;
      cumWorldDistM += hop.edgeWorldDistM;
      cumSec += hop.edgeSec;

      currentSeg.to = destSt.id;
      currentSeg.stationIds.push(destSt.id);
      currentSeg.distanceM += hop.edgeDistM;
      currentSeg.durationSec += hop.edgeSec;

      path.push({
        id: destSt.id,
        name: destSt.name,
        altNames: destSt.altNames.slice(),
        line: hop.viaLine,
        lines: destSt.lines.slice(),
        x: destSt.x,
        z: destSt.z,
        underground: destSt.underground,
        interchange: destSt.interchange,
        cumulativeDistM: cumDistM,
        cumulativeEtaMin: Math.round((cumSec / 60) * 10) / 10,
        isTransfer: false
      });
    }

    currentSeg.etaMin = Math.round((currentSeg.durationSec / 60) * 10) / 10;
    segments.push(currentSeg);

    var etaMin = Math.max(1, Math.round(cumSec / 60));

    return {
      found: true,
      from: startId,
      to: goalId,
      path: path,
      stationIds: path.map(function(s) { return s.id; }),
      segments: segments,
      transfers: transfers,
      transferCount: transfers.length,
      distanceM: cumDistM,
      worldDistanceM: Math.round(cumWorldDistM * 10) / 10,
      etaMin: etaMin,
      fareInr: calculateFareInr(cumDistM),
      linesUsed: linesUsed
    };
  }

  /**
   * Finds the nearest Metro station to a given world (X, Z) coordinate.
   *
   * @param {number} worldX - World X coordinate in meters
   * @param {number} worldZ - World Z coordinate in meters
   * @param {Object} [options]
   * @param {string} [options.line] - Restrict search to stations on this line ('purple'|'aqua'|'pink')
   * @param {boolean} [options.onlyInterchange] - Restrict search to interchange hubs
   * @returns {Object|null} { station, id, name, lines, x, z, distanceM, bearingDeg, bearing }
   */
  function findNearestStation(worldX, worldZ, options) {
    var x = Number(worldX) || 0;
    var z = Number(worldZ) || 0;
    var opts = options || {};
    var best = null;
    var bestDist = Infinity;

    for (var i = 0; i < STATION_LIST.length; i++) {
      var st = STATION_LIST[i];
      if (opts.line && st.lines.indexOf(opts.line) < 0) continue;
      if (opts.onlyInterchange && !st.interchange) continue;
      var d = Math.hypot(st.x - x, st.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = st;
      }
    }

    if (!best) return null;
    var brg = getCompassBearing(best.x - x, best.z - z);
    return {
      station: best,
      id: best.id,
      name: best.name,
      lines: best.lines.slice(),
      x: best.x,
      z: best.z,
      distanceM: Math.round(bestDist * 10) / 10,
      bearingDeg: brg.deg,
      bearing: brg.cardinal
    };
  }

  // ---------- Minimap Coordinate Projection Helpers ----------
  function worldToMinimap(worldX, worldZ, width, height, padding) {
    var pad = padding || 0;
    var spanX = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
    var spanZ = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
    var usableW = Math.max(1, width - pad * 2);
    var usableH = Math.max(1, height - pad * 2);
    return {
      x: pad + ((worldX - WORLD_BOUNDS.minX) / spanX) * usableW,
      y: pad + ((worldZ - WORLD_BOUNDS.minZ) / spanZ) * usableH
    };
  }

  function minimapToWorld(px, py, width, height, padding) {
    var pad = padding || 0;
    var spanX = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
    var spanZ = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
    var usableW = Math.max(1, width - pad * 2);
    var usableH = Math.max(1, height - pad * 2);
    return {
      x: WORLD_BOUNDS.minX + ((px - pad) / usableW) * spanX,
      z: WORLD_BOUNDS.minZ + ((py - pad) / usableH) * spanZ
    };
  }

  var PM_MAP_DATA = {
    WORLD_BOUNDS: WORLD_BOUNDS,
    LINES: LINES,
    STATIONS: STATIONS,
    STATION_LIST: STATION_LIST,
    INTERCHANGES: INTERCHANGES,
    RAIL_STATIONS: RAIL_STATIONS,
    LANDMARKS: LANDMARKS,
    ZONES: ZONES,
    ARTERIAL_ROADS: ARTERIAL_ROADS,
    RIVERS: RIVERS,
    PMPML_ROUTES: PMPML_ROUTES,
    PMPML_STOPS: PMPML_STOPS,
    GRAPH: GRAPH,
    resolveStationId: resolveStationId,
    getStation: getStation,
    getLineStations: getLineStations,
    calculateFareInr: calculateFareInr,
    getCompassBearing: getCompassBearing,
    findTransitRoute: findTransitRoute,
    findNearestStation: findNearestStation,
    worldToMinimap: worldToMinimap,
    minimapToWorld: minimapToWorld
  };

  if (typeof G !== 'undefined' && G) {
    G.PM_MAP_DATA = PM_MAP_DATA;
  }
  if (typeof window !== 'undefined') {
    window.PM_MAP_DATA = PM_MAP_DATA;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PM_MAP_DATA;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
