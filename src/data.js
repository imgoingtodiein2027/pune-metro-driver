// ---------- Pune Metro Network, Timetable & Ridership Data ----------
(function(G) {
  "use strict";

  function mk(names, gaps) {
    return names.split(',').map(function(x, i) {
      return { name: x, gap: i ? gaps[i - 1] : 0 };
    });
  }

  var LINES = {
    purple: {
      label: 'Purple Line 1',
      edge: '#8a3fae',
      band: '#f4249a',
      body: '#f2f1ea',
      seat: '#6b4fa8',
      v: 11.5,
      last: [23, 23],
      info: 'PCMC ↔ Swargate · 6 AM–11 PM · 6 min peak / 10 min off-peak',
      st: mk(
        'PCMC,Sant Tukaram Nagar,Nashik Phata,Kasarwadi,Phugewadi,Dapodi,Bopodi,Khadki,Shivaji Nagar,District Court,Kasba Peth,Mandai,Swargate',
        [2000, 1400, 900, 1300, 1400, 1100, 1800, 2400, 1600, 900, 900, 1000]
      ),
      w: [10, 4, 3, 2, 1.5, 2, 1.5, 1.5, 6, 14, 3, 10, 8]
    },
    aqua: {
      label: 'Aqua Line 2',
      edge: '#0097b2',
      band: '#19c3d6',
      body: '#f2f1ea',
      seat: '#0f7e94',
      v: 11.5,
      last: [23, 23],
      info: 'Vanaz ↔ Ramwadi · 6 AM–11 PM · 6 min peak / 10 min off-peak',
      st: mk(
        'Vanaz,Anand Nagar,Ideal Colony,Nal Stop,Garware College,Deccan Gymkhana,Sambhaji Udyan,PMC,District Court,Mangalwar Peth,Pune Railway Station,Ruby Hall Clinic,Bund Garden,Yerawada,Kalyani Nagar,Ramwadi',
        [900, 900, 900, 900, 900, 700, 800, 1100, 900, 900, 900, 900, 1200, 1200, 1400]
      ),
      w: [7, 3, 3, 3, 4, 5, 3, 6, 14, 2, 9, 4, 3, 3, 4, 9]
    },
    pink: {
      label: 'Pink Line 3',
      edge: '#e6308a',
      band: '#ff5fb0',
      body: '#4a1f78',
      seat: '#b82570',
      v: 13,
      last: [22.5, 23 + 2 / 3],
      info: 'Maan ↔ District Court · 6 AM start · 5 min peak / 8 min off-peak',
      st: mk(
        'Maan,MIDC Circle Phase II,Maan Bus Depot,Hinjawadi Ph II Circle II,Hinjawadi Ph II Circle I,Padmabhushan Chowk,Shivaji Maharaj Chowk,Hinjawadi Phase I,Wakad Chowk,Balewadi Stadium,MITCON Balewadi,RK Laxman Museum,Balewadi High Street,Balewadi Phata,Aundh,Sakal Nagar,Pune University,Agriculture College,District Court',
        [1300, 900, 1200, 1100, 1100, 1200, 1100, 2000, 1200, 900, 900, 900, 1000, 3000, 1100, 1100, 1800, 1500]
      ),
      w: [5, 3, 2, 3, 4, 3, 6, 7, 9, 3, 2, 3, 4, 4, 4, 2, 4, 2, 10]
    }
  };

  var DEVN = {
    'PCMC':'\u092a\u0940\u0938\u0940\u090f\u092e\u0938\u0940',
    'Sant Tukaram Nagar':'\u0938\u0902\u0924 \u0924\u0941\u0915\u093e\u0930\u093e\u092e \u0928\u0917\u0930',
    'Nashik Phata':'\u0928\u093e\u0936\u093f\u0915 \u092b\u093e\u091f\u093e',
    'Kasarwadi':'\u0915\u093e\u0938\u093e\u0930\u0935\u093e\u0921\u0940',
    'Phugewadi':'\u092b\u0941\u0917\u0947\u0935\u093e\u0921\u0940',
    'Dapodi':'\u0926\u093e\u092a\u094b\u0921\u0940',
    'Bopodi':'\u092c\u094b\u092a\u094b\u0921\u0940',
    'Khadki':'\u0916\u0921\u0915\u0940',
    'Shivaji Nagar':'\u0936\u093f\u0935\u093e\u091c\u0940 \u0928\u0917\u0930',
    'District Court':'\u091c\u093f\u0932\u094d\u0939\u093e \u0928\u094d\u092f\u093e\u092f\u093e\u0932\u092f',
    'Kasba Peth':'\u0915\u0938\u092c\u093e \u092a\u0947\u0920',
    'Mandai':'\u092e\u0902\u0921\u0908',
    'Swargate':'\u0938\u094d\u0935\u093e\u0930\u0917\u0947\u091f',
    'Vanaz':'\u0935\u093e\u0928\u0935\u091c',
    'Anand Nagar':'\u0906\u0928\u0902\u0926 \u0928\u0917\u0930',
    'Ideal Colony':'\u0906\u092f\u0921\u093f\u092f\u0932 \u0915\u0949\u0932\u0928\u0940',
    'Nal Stop':'\u0928\u0933 \u0938\u094d\u091f\u0949\u092a',
    'Garware College':'\u0917\u0930\u0935\u093e\u0930\u0947 \u0915\u0949\u0932\u0947\u091c',
    'Deccan Gymkhana':'\u0921\u0947\u0915\u094d\u0915\u0928 \u091c\u093f\u092e\u0916\u093e\u0928\u093e',
    'Sambhaji Udyan':'\u0938\u0902\u092d\u093e\u091c\u0940 \u0909\u0926\u094d\u092f\u093e\u0928',
    'PMC':'\u092a\u0940\u090f\u092e\u0938\u0940',
    'Mangalwar Peth':'\u092e\u0902\u0917\u0933\u0935\u093e\u0930 \u092a\u0947\u0920',
    'Pune Railway Station':'\u092a\u0941\u0923\u0947 \u0930\u0947\u0932\u094d\u0935\u0947 \u0938\u094d\u0925\u093e\u0928\u0915',
    'Ruby Hall Clinic':'\u0930\u0941\u092c\u0940 \u0939\u0949\u0932 \u0915\u094d\u0932\u093f\u0928\u093f\u0915',
    'Bund Garden':'\u092c\u0902\u0921 \u0917\u093e\u0930\u094d\u0921\u0928',
    'Yerawada':'\u092f\u0947\u0930\u0935\u0921\u093e',
    'Kalyani Nagar':'\u0915\u0932\u094d\u092f\u093e\u0923\u0940 \u0928\u0917\u0930',
    'Ramwadi':'\u0930\u093e\u092e\u0935\u093e\u0921\u0940',
    'Maan':'\u092e\u093e\u0923',
    'MIDC Circle Phase II':'\u092e\u093f\u0921\u0915 \u0935\u0930\u094d\u0924\u0941\u0933 \u092b\u0947\u091c \u0968',
    'Maan Bus Depot':'\u092e\u093e\u0923 \u092c\u0938 \u0921\u093f\u092a\u094b',
    'Hinjawadi Ph II Circle II':'\u0939\u093f\u0902\u091c\u0935\u0921\u0940 \u092b\u0947\u091c \u0968 \u0935\u0930\u094d\u0924\u0941\u0933 \u0968',
    'Hinjawadi Ph II Circle I':'\u0939\u093f\u0902\u091c\u0935\u0921\u0940 \u092b\u0947\u091c \u0968 \u0935\u0930\u094d\u0924\u0941\u0933 \u0967',
    'Padmabhushan Chowk':'\u092a\u0926\u094d\u092e\u092d\u0942\u0937\u0923 \u091a\u094c\u0915',
    'Shivaji Maharaj Chowk':'\u0936\u093f\u0935\u093e\u091c\u0940 \u092e\u0939\u093e\u0930\u093e\u091c \u091a\u094c\u0915',
    'Hinjawadi Phase I':'\u0939\u093f\u0902\u091c\u0935\u0921\u0940 \u092b\u0947\u091c \u0967',
    'Wakad Chowk':'\u0935\u093e\u0915\u0921 \u091a\u094c\u0915',
    'Balewadi Stadium':'\u092c\u093e\u0933\u0947\u0935\u093e\u0921\u0940 \u0938\u094d\u091f\u0947\u0921\u093f\u092f\u092e',
    'MITCON Balewadi':'\u092e\u093f\u0924\u0915\u0949\u0928 \u092c\u093e\u0933\u0947\u0935\u093e\u0921\u0940',
    'RK Laxman Museum':'\u0906\u0930.\u0915\u0947. \u0932\u0915\u094d\u0937\u094d\u092e\u0923 \u0938\u0902\u0917\u094d\u0930\u0939\u093e\u0932\u092f',
    'Balewadi High Street':'\u092c\u093e\u0933\u0947\u0935\u093e\u0921\u0940 \u0939\u093e\u092f \u0938\u094d\u091f\u094d\u0930\u0940\u091f',
    'Balewadi Phata':'\u092c\u093e\u0933\u0947\u0935\u093e\u0921\u0940 \u092b\u093e\u091f\u093e',
    'Aundh':'\u0906\u0909\u0902\u0927',
    'Sakal Nagar':'\u0938\u0915\u093e\u0933 \u0928\u0917\u0930',
    'Pune University':'\u092a\u0941\u0923\u0947 \u0935\u093f\u0926\u094d\u092f\u092a\u0940\u0920',
    'Agriculture College':'\u0915\u0943\u0937\u0940 \u092e\u0939\u093e\u0935\u093f\u0926\u094d\u092f\u093e\u0932\u092f'
  };

  function dname(n) { return DEVN[n] || n; }

  // Cached station lists per (line, dir) so we don't allocate arrays every second
  var _listCache = {};
  function getStationList(k, d) {
    var key = k + '|' + d;
    if (_listCache[key]) return _listCache[key];
    var a = LINES[k].st.slice();
    var g = a.map(function(x) { return x.gap; });
    if (d < 0) {
      a.reverse();
      g = g.slice(1).reverse();
      g.unshift(0);
    } else {
      g = g.slice();
    }
    var c = 0;
    var out = a.map(function(x, i) {
      c += g[i];
      return {
        name: x.name,
        gap: g[i],
        worldX: c,
        underground: k === 'purple' && (d > 0 ? i > 7 : i < 5)
      };
    });
    _listCache[key] = out;
    return out;
  }

  function hw(k, t) {
    var h = (t / 3600) % 24;
    if (k === 'pink') {
      return ((new Date().getDay() && h >= 7.5 && h < 10.5) || (h >= 17 && h < 20)) ? 300 : 480;
    }
    return (h >= 8 && h < 11) || (h >= 17 && h < 20) ? 360 : 600;
  }

  function lastT(k, d) { return LINES[k].last[d > 0 ? 0 : 1] * 3600; }

  var _baseTimeCache = {};
  function baseTimes(k, d) {
    var key = k + '|' + d;
    if (_baseTimeCache[key]) return _baseTimeCache[key];
    var st = getStationList(k, d), v = LINES[k].v, t = 0;
    var arr = st.map(function(x, i) {
      var a = i ? t + Math.round(x.gap / v) + 20 : 0;
      t = i ? a + 20 : 0;
      return { a: a, d: t };
    });
    _baseTimeCache[key] = arr;
    return arr;
  }

  function times(st, v, dep, k, d) {
    if (k && d) {
      var bt = baseTimes(k, d);
      return bt.map(function(x) { return { a: dep + x.a, d: dep + x.d }; });
    }
    var t = dep;
    return st.map(function(x, i) {
      var a = i ? t + Math.round(x.gap / v) + 20 : dep;
      t = i ? a + 20 : dep;
      return { a: a, d: t };
    });
  }

  function nextAt(k, d, i, now) {
    var st = getStationList(k, d);
    var bt = baseTimes(k, d);
    var off = bt[Math.max(0, Math.min(st.length - 1, i || 0))].a;
    var end = lastT(k, d);
    for (var p = 6 * 3600; p <= end; p += hw(k, p)) {
      if (p + off >= now) return { dep: p, arr: p + off, st: st };
    }
    return null;
  }

  function nextTwo(k, d, i, now) {
    var st = getStationList(k, d);
    var bt = baseTimes(k, d);
    var idx = Math.max(0, Math.min(st.length - 1, i || 0));
    var off = bt[idx].a;
    var end = lastT(k, d);
    var out = [];
    for (var p = 6 * 3600; p <= end; p += hw(k, p)) {
      var a = p + off;
      if (a >= now) {
        out.push({ dep: p, arr: a });
        if (out.length >= 2) break;
      }
    }
    return out;
  }

  function liveTrains(k, d, now) {
    var st = getStationList(k, d);
    var bt = baseTimes(k, d);
    var runDur = bt[bt.length - 1].a;
    var end = lastT(k, d);
    var out = [];
    for (var p = 6 * 3600; p <= end; p += hw(k, p)) {
      if (p > now || p + runDur < now) continue;
      var i = 0;
      while (i < st.length && p + bt[i].d < now) i++;
      if (i >= st.length) i = st.length - 1;
      var arr = p + bt[i].a;
      var at = now >= arr || !i;
      var prevD = i ? p + bt[i - 1].d : p;
      var f = at ? 1 : (now - prevD) / Math.max(1, arr - prevD);
      out.push({
        dep: p, i: i, at: at, eta: arr - now,
        x: at ? st[i].worldX : st[i - 1].worldX + (st[i].worldX - st[i - 1].worldX) * f,
        st: st
      });
    }
    return out;
  }

  // Hourly ridership & NPC types
  var HOURS_VOL = [.2, .15, .15, .15, .5, .5, 3, 7, 11, 10, 7, 5, 5, 4.5, 4.5, 5, 7, 11, 12, 8, 5, 3, 1.5, .6];
  var VOL_MAX = 12;
  function hourVol(t) { var h = Math.floor((((t % 86400) + 86400) % 86400) / 3600) % 24; return HOURS_VOL[h] / VOL_MAX; }
  function dayPart(h) {
    return h < 5 ? 'Late night' : h < 7 ? 'Early morning' : h < 11 ? 'Morning rush' : h < 16 ? 'Afternoon' : h < 20 ? 'Evening rush' : h < 23 ? 'Late evening' : 'Night';
  }
  function loadLabel(arr) {
    var lv = Math.min(1, hourVol(arr));
    return {
      t: lv < .25 ? 'LOW' : lv < .55 ? 'MODERATE' : lv < .8 ? 'HIGH' : 'PACKED',
      c: lv < .25 ? '#3ddc84' : lv < .55 ? '#ffb020' : lv < .8 ? '#ff7a30' : '#ff4444',
      v: lv
    };
  }

  var PASSENGER_STYLES = [
    { skin: '#caa07a', top: '#1e2c44', bottom: '#27446a', shoe: '#f2f3f5' },
    { skin: '#8a5a3c', top: '#2b313a', bottom: '#223b5c', shoe: '#f0f0f2' },
    { skin: '#e8c39e', top: '#1f2b40', bottom: '#2b4a70', shoe: '#f4f4f6', w: 1 },
    { skin: '#6b4a33', top: '#4f5a44', bottom: '#1f242c', shoe: '#3b2e26' },
    { skin: '#d8ab84', top: '#7a4b9e', bottom: '#263f62', shoe: '#eceef2', w: 1 },
    { skin: '#9c6b47', top: '#8e949c', bottom: '#9b8667', shoe: '#5e432c' },
    { skin: '#b9825c', top: '#2f5d8a', bottom: '#23364e', shoe: '#f0f1f4' },
    { skin: '#e2b48d', top: '#b83c6b', bottom: '#242936', shoe: '#f2f2f5', w: 1 },
    { skin: '#7a4f31', top: '#e6e4de', bottom: '#283e5c', shoe: '#f2f3f5' },
    { skin: '#caa07a', top: '#7c3438', bottom: '#2a303c', shoe: '#1b1d22' },
    { skin: '#8f5a3a', top: '#d2c2ae', bottom: '#2a4668', shoe: '#eceef0', w: 1 },
    { skin: '#d9ab84', top: '#47553e', bottom: '#1d2128', shoe: '#473629' }
  ];

  var NPC_TYPES = {
    office: {
      label: 'Office commuter', acc: 'briefcase',
      pal: [['#24324a','#1e2636'],['#355c88','#293e56'],['#dfe3ea','#3a3e46'],['#2b303a','#222832'],['#495b73','#8c7b65']],
      say: ['Late again… boss will kill me.', 'Metro beats Pune traffic every day.', 'Did you punch in yet?', 'Meeting at 10 — don\'t be late.', 'Saved cab fare again today!']
    },
    student: {
      label: 'College student', acc: 'backpack',
      pal: [['#1e2c44','#28476e'],['#e4e6ea','#1e222a'],['#4f5d46','#8b7960'],['#7c353a','#274468'],['#3e7a6d','#243548']],
      say: ['Bro, did you finish the assignment?', 'Canteen samosa after class?', 'Slept at 2 am only, yaar.', 'Today\'s lecture is going to be long.']
    },
    tourist: {
      label: 'City visitor', acc: 'camera',
      pal: [['#c9b698','#294568'],['#54664b','#99866b'],['#2f5b88','#253447'],['#d8d4cb','#363b45'],['#4b6b56','#282d35']],
      say: ['Is this the stop for Shaniwar Wada?', 'This metro is so clean and fast!', 'Agla station kya hai?', 'So this is the famous {LINE}.']
    },
    elderly: {
      label: 'Senior citizen', acc: 'cane',
      pal: [['#d8d2c5','#7d6c57'],['#e2ded4','#4e5662'],['#b9aa90','#42382f'],['#8d949e','#2c3440'],['#dad1be','#524538']],
      say: ['In my day we waited half an hour for a bus.', 'Beta, blessings — got a seat!', 'Does this pass work on {OTHER} too?', 'Slowly, slowly — no hurry.']
    },
    shopper: {
      label: 'Market shopper', acc: 'bags',
      pal: [['#b83a68','#253f62'],['#c88b55','#283e5e'],['#3a6e5c','#212730'],['#6b3f7e','#2b4363'],['#8e4042','#232934']],
      say: ['The Laxmi Road sale ends today!', 'Heavy bags today — one more stop!', 'Should I get one more kurta?']
    },
    night: {
      label: 'Night-shift rider', acc: 'phones',
      pal: [['#1d222c','#253b58'],['#282c36','#1c2028'],['#353942','#181b22'],['#232b38','#2e333e'],['#3f4a3c','#1d2128']],
      say: ['Third shift again…', 'Last train — perfect timing.', 'Volume up, world off.', 'Autos charge double at night. Metro forever.']
    }
  };
  var TYPE_KEYS = ['office', 'student', 'tourist', 'elderly', 'shopper', 'night'];

  function typeWeights(h) {
    var morning = h >= 7 && h < 11, evening = h >= 17 && h < 20, midday = h >= 11 && h < 17, night = h >= 20 || h < 6, school = h >= 14 && h < 17;
    return {
      office: morning ? 10 : evening ? 9 : midday ? 3 : night ? 1.5 : 2,
      student: (h >= 7 && h < 9) ? 7 : school ? 7 : midday ? 2.5 : night ? .5 : 1,
      tourist: midday ? 4 : (h >= 9 && h < 11) ? 2 : evening ? 1.5 : .6,
      elderly: (h >= 9 && h < 12) ? 3.5 : midday ? 2 : night ? .2 : .8,
      shopper: (h >= 11 && h < 14) ? 3.5 : evening ? 2.5 : midday ? 2 : night ? .4 : .6,
      night: night ? 5 : h >= 21 ? 3 : .5
    };
  }

  function hashSeed(n) {
    var x = Math.sin(n * 17.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hms(t) {
    t = Math.floor(((t % 86400) + 86400) % 86400);
    return [t / 3600, (t / 60) % 60, t % 60].map(function(n) { return pad(Math.floor(n)); }).join(':');
  }
  function mins(sec) { return sec < 45 ? 'arriving' : Math.ceil(sec / 60) + ' min'; }

  G.PM_DATA = {
    LINES: LINES,
    DEVN: DEVN,
    dname: dname,
    getStationList: getStationList,
    hw: hw,
    lastT: lastT,
    times: times,
    nextAt: nextAt,
    nextTwo: nextTwo,
    liveTrains: liveTrains,
    HOURS_VOL: HOURS_VOL,
    hourVol: hourVol,
    dayPart: dayPart,
    loadLabel: loadLabel,
    PASSENGER_STYLES: PASSENGER_STYLES,
    NPC_TYPES: NPC_TYPES,
    TYPE_KEYS: TYPE_KEYS,
    typeWeights: typeWeights,
    hashSeed: hashSeed,
    pad: pad,
    hms: hms,
    mins: mins
  };
})(window);
