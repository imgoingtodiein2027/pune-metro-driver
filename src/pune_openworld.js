// ---------- Pune + PCMC Complete Open-World Zone Registry, Landmarks, Railway Stations, Roads & Streamed District Builder ----------
(function(G) {
  "use strict";

  var T = G.THREE;
  var E = G.PM_3D;
  var D = G.PM_DATA;

  // Complete Geographic Master Inventory across all 7 Regions (world coords in meters around PCMC at 0,0)
  var ZONES = [
    // F. Pimpri-Chinchwad (Centered near PCMC Metro Station at 0, 26)
    { id: 'pcmc', group: 'Pimpri-Chinchwad', name: 'Pimpri-Chinchwad (PCMC)', x: 0, z: 26, r: 95, style: 'mixed',
      areas: ['Pimpri','Chinchwad','Akurdi','Nigdi','Pradhikaran','Bhosari','Moshi','Chikhali','Talawade','Chakan','Thergaon','Kalewadi','Rahatani','Pimple Gurav','Sangvi','Dapodi','Kasarwadi','Phugewadi','Wakad','Ravet','Kiwale','Punawale','Dehu Road','Mamurdi','Spine Road','Chinchwad MIDC'] },
    { id: 'pimpri_mkt', group: 'Pimpri-Chinchwad', name: 'Pimpri Market & MIDC', x: 185, z: -110, r: 120, style: 'market',
      areas: ['Pimpri Main Market','Chinchwad MIDC','Bhosari MIDC','Spine Road'] },
    { id: 'nigdi_akurdi', group: 'Pimpri-Chinchwad', name: 'Nigdi · Pradhikaran · Akurdi', x: -195, z: -260, r: 125, style: 'residential',
      areas: ['Nigdi','Pradhikaran','Akurdi','Ravet','Kiwale','Mamurdi','Dehu Road'] },
    { id: 'bhosari_moshi', group: 'Pimpri-Chinchwad', name: 'Bhosari · Moshi · Chakan', x: 260, z: -380, r: 130, style: 'industrial',
      areas: ['Bhosari','Moshi','Chikhali','Talawade','Chakan'] },
    { id: 'dapodi_sangvi', group: 'Pimpri-Chinchwad', name: 'Dapodi · Kasarwadi · Sangvi', x: -75, z: 195, r: 115, style: 'mixed',
      areas: ['Dapodi','Kasarwadi','Phugewadi','Pimple Gurav','Sangvi','Kalewadi','Rahatani','Thergaon'] },

    // A. Central Pune
    { id: 'central_pune', group: 'Central Pune', name: 'Shivajinagar · FC & JM Road', x: 35, z: 390, r: 135, style: 'commercial',
      areas: ['Shivajinagar','Deccan Gymkhana','FC Road','JM Road','Fergusson College Road','Sambhaji Park','Model Colony','Ghole Road','Bhandarkar Road','Law College Road','Prabhat Road','Apte Road','Jangli Maharaj Road','Congress Bhavan area','Pune University Road','Ganeshkhind','Senapati Bapat Road','SB Road'] },
    { id: 'camp_kp', group: 'Central Pune', name: 'Koregaon Park · Camp · Kalyani Nagar', x: 330, z: 420, r: 145, style: 'nightlife',
      areas: ['Pune Camp','Pune Station','Bund Garden','Koregaon Park','Boat Club Road','Kalyani Nagar','Yerawada'] },

    // B. Old Pune
    { id: 'old_pune', group: 'Old Pune', name: 'Old Pune Peths · Laxmi Rd', x: 110, z: 615, r: 145, style: 'heritage',
      areas: ['Shaniwar Peth','Sadashiv Peth','Narayan Peth','Rasta Peth','Raviwar Peth','Budhwar Peth','Shukrawar Peth','Kasba Peth','Mangalwar Peth','Ganj Peth','Nana Peth','Somwar Peth','Guruwar Peth','Bhavani Peth','Ganesh Peth','Laxmi Road','Tulshibaug','Mandai','Appa Balwant Chowk','Dagdusheth area','Tulsibaug Ram Mandir area','Swargate','Parvati','Mukund Nagar','Gultekdi'] },

    // C. East Pune
    { id: 'east_it', group: 'East Pune', name: 'Viman Nagar · Kharadi · Magarpatta', x: 640, z: 360, r: 160, style: 'it',
      areas: ['Viman Nagar','Kharadi','Chandan Nagar','Wadgaon Sheri','Mundhwa','Magarpatta City','Hadapsar','Amanora Park Town','Fursungi','Manjari','Wagholi','Lohegaon','Dhanori','Tingre Nagar','Vishrantwadi','Keshav Nagar','Ghorpadi','Fatima Nagar','Wanowrie','NIBM','Undri','Pisoli'] },
    { id: 'hadapsar_nibm', group: 'East Pune', name: 'Hadapsar · Wanowrie · NIBM', x: 660, z: 660, r: 150, style: 'residential',
      areas: ['Hadapsar','Amanora Park Town','Fursungi','Manjari','Fatima Nagar','Wanowrie','NIBM','Undri','Pisoli'] },

    // D. West Pune
    { id: 'west_baner', group: 'West Pune', name: 'Aundh · Baner · Balewadi High St', x: -340, z: 280, r: 150, style: 'nightlife',
      areas: ['Aundh','Baner','Balewadi','Balewadi High Street','Pashan','Sus','Bavdhan','Pimple Nilakh','Pimple Saudagar'] },
    { id: 'west_hinjawadi', group: 'West Pune', name: 'Hinjawadi Ph 1–3 · Wakad', x: -690, z: -20, r: 170, style: 'it',
      areas: ['Wakad','Tathawade','Hinjawadi Phase 1','Hinjawadi Phase 2','Hinjawadi Phase 3','Marunji','Maan','Punawale'] },
    { id: 'west_kothrud', group: 'West Pune', name: 'Kothrud · Karve Nagar · Warje', x: -340, z: 590, r: 145, style: 'residential',
      areas: ['Kothrud','Karve Nagar','Warje','Erandwane','Bhusari Colony','Chandani Chowk'] },

    // E. South Pune
    { id: 'south_pune', group: 'South Pune', name: 'Katraj · Bibwewadi · Sinhagad Rd', x: 95, z: 890, r: 165, style: 'mixed',
      areas: ['Bibwewadi','Dhankawadi','Katraj','Ambegaon','Narhe','Vadgaon Budruk','Sinhagad Road','Anand Nagar','Dattawadi','Sahakarnagar','Padmavati','Kondhwa','Mohammedwadi','NIBM Annexe','Yewalewadi','Lulla Nagar'] },

    // G. Metropolitan Outskirts
    { id: 'outskirts_n', group: 'Outskirts', name: 'Alandi · Dehu · Talegaon', x: 35, z: -680, r: 160, style: 'outskirts',
      areas: ['Talegaon Dabhade','Dehu','Alandi','Charholi'] },
    { id: 'outskirts_e', group: 'Outskirts', name: 'Uruli · Loni · Theur · Jejuri · Saswad', x: 940, z: 480, r: 160, style: 'outskirts',
      areas: ['Uruli Kanchan','Loni Kalbhor','Theur','Jejuri','Saswad','Wagholi outskirts'] },
    { id: 'outskirts_w', group: 'Outskirts', name: 'Pirangut · Bhugaon · Paud · Lavale', x: -840, z: 560, r: 160, style: 'outskirts',
      areas: ['Pirangut','Bhugaon','Paud','Lavale'] }
  ];

  // 28 Major Arterial Roads & Highways
  var MAJOR_ROADS = [
    { name: 'Old Pune–Mumbai Hwy (PCMC)', x1: 0, z1: -720, x2: 0, z2: 460, w: 18 },
    { name: 'Pune–Mumbai Expressway Link', x1: -720, z1: -320, x2: -180, z2: -240, w: 16 },
    { name: 'Spine Road, PCMC', x1: -260, z1: -340, x2: 380, z2: -340, w: 14 },
    { name: 'Pune–Nashik Highway', x1: 260, z1: -720, x2: 180, z2: 120, w: 16 },
    { name: 'Aundh–Ravet BRT Road', x1: -340, z1: -260, x2: -340, z2: 320, w: 14 },
    { name: 'Hinjawadi Main Road', x1: -760, z1: -20, x2: -340, z2: 240, w: 15 },
    { name: 'Baner / Balewadi High St Rd', x1: -560, z1: 260, x2: -80, z2: 340, w: 14 },
    { name: 'University / Ganeshkhind Rd', x1: -240, z1: 310, x2: 140, z2: 390, w: 15 },
    { name: 'FC / JM Road Loop', x1: -40, z1: 390, x2: 130, z2: 520, w: 14 },
    { name: 'Laxmi Road Heritage Corridor', x1: 10, z1: 600, x2: 240, z2: 600, w: 12 },
    { name: 'Karve / Paud Road', x1: -840, z1: 580, x2: 80, z2: 580, w: 15 },
    { name: 'Nagar Road / Airport Road', x1: 220, z1: 380, x2: 960, z2: 260, w: 16 },
    { name: 'Pune–Solapur Highway', x1: 220, z1: 620, x2: 980, z2: 660, w: 16 },
    { name: 'Pune–Satara Road', x1: 100, z1: 600, x2: 100, z2: 1080, w: 16 },
    { name: 'Sinhagad Road', x1: -380, z1: 920, x2: 95, z2: 720, w: 14 },
    { name: 'Katraj–Kondhwa / Magarpatta Bypass', x1: 100, z1: 900, x2: 760, z2: 620, w: 14 },
    { name: 'Kharadi–Mundhwa Bypass', x1: 540, z1: 180, x2: 680, z2: 760, w: 14 },
    { name: 'Wakad–Dange Chowk Rd', x1: -690, z1: -180, x2: -140, z2: 26, w: 14 }
  ];

  // Famous Pune Landmarks & Water Bodies (dedicated procedural 3D models!)
  var LANDMARKS = [
    { id: 'shaniwar_wada',   name: 'Shaniwar Wada',             x: 118,  z: 562, kind: 'wada',     zone: 'Old Pune' },
    { id: 'dagdusheth',      name: 'Dagdusheth Halwai Ganpati', x: 145,  z: 622, kind: 'temple',   zone: 'Old Pune' },
    { id: 'lal_mahal',       name: 'Lal Mahal & Kelkar Museum', x: 78,   z: 602, kind: 'mahal',    zone: 'Old Pune' },
    { id: 'aga_khan',        name: 'Aga Khan Palace',           x: 495,  z: 365, kind: 'palace',   zone: 'East Pune' },
    { id: 'saras_baug',      name: 'Saras Baug & Lake',         x: 48,   z: 705, kind: 'saras',    zone: 'Old Pune' },
    { id: 'parvati_hill',    name: 'Parvati Hill & Temple',     x: -22,  z: 775, kind: 'hill',     zone: 'Old Pune' },
    { id: 'sinhagad_fort',   name: 'Sinhagad Fort',             x: -460, z: 1040,kind: 'fort',     zone: 'South Pune' },
    { id: 'empress_garden',  name: 'Empress Garden',            x: 340,  z: 545, kind: 'garden',   zone: 'Central Pune' },
    { id: 'okayama_garden',  name: 'Okayama Friendship Garden', x: -120, z: 760, kind: 'garden',   zone: 'South Pune' },
    { id: 'vetal_tekdi',     name: 'Vetal Tekdi Hill',          x: -240, z: 425, kind: 'hill',     zone: 'West Pune' },
    { id: 'chaturshringi',   name: 'Chaturshringi Temple',      x: -110, z: 335, kind: 'temple',   zone: 'Central Pune' },
    { id: 'iskcon_nvcc',     name: 'ISKCON NVCC',               x: 325,  z: 920, kind: 'temple',   zone: 'South Pune' },
    { id: 'war_memorial',    name: 'National War Memorial',     x: 360,  z: 495, kind: 'memorial', zone: 'Central Pune' },
    { id: 'blades_of_glory', name: 'Blades of Glory Museum',    x: 45,   z: 830, kind: 'museum',   zone: 'South Pune' },
    { id: 'katraj_lake',     name: 'Katraj Lake',               x: 92,   z: 990, kind: 'lake',     zone: 'South Pune' },
    { id: 'pashan_lake',     name: 'Pashan Lake',               x: -510, z: 380, kind: 'lake',     zone: 'West Pune' },
    { id: 'khadakwasla',     name: 'Khadakwasla Dam',           x: -580, z: 880, kind: 'lake',     zone: 'South Pune' },
    { id: 'mulshi_dam',      name: 'Mulshi Dam',                x: -980, z: 540, kind: 'lake',     zone: 'Outskirts' }
  ];

  // 7 Indian Railways Stations (Broad-Gauge with FOB, Canopy & LHB/ICF Coaches)
  var RAIL_STATIONS = [
    { id: 'rail_pune_jn',     name: 'Pune Junction Railway',    x: 245,  z: 445 },
    { id: 'rail_shivajinagar',name: 'Shivajinagar Railway',     x: 82,   z: 365 },
    { id: 'rail_hadapsar',    name: 'Hadapsar Railway',         x: 720,  z: 590 },
    { id: 'rail_khadki',      name: 'Khadki Railway',           x: 28,   z: 215 },
    { id: 'rail_dapodi',      name: 'Dapodi Railway',           x: -52,  z: 145 },
    { id: 'rail_pimpri',      name: 'Pimpri Railway',           x: 86,   z: -95 },
    { id: 'rail_chinchwad',   name: 'Chinchwad Railway',        x: -102, z: -185 }
  ];

  // Categorized Storefronts & Nightlife Directory
  var SHOP_CATEGORIES = {
    daily:   [['SHREE GANESH KIRANA','GROCERY · DAILY NEEDS','#1e4a2b'],['D-MART SUPERMARKET','HYPERMARKET · RETAIL','#0c4b75'],['CHITALE BANDHU','SWEETS & BAKARWADI','#7c2222'],['PUNE FRESH MART','VEGETABLES & FRUITS','#2d6832'],['KATRAJ DAIRY PARLOUR','MILK · GHEE · LASSI','#1b557c'],['KAYANI BAKERY','SHREWSBURY BISCUITS','#5e3c1b']],
    fashion: [['LAXMI SAREES EMPORIUM','SILK · PAITHANI','#691d48'],['STYLE HUB MENSWEAR','DENIM · FORMAL','#1d2a42'],['TRENDS BOUTIQUE','WOMEN & KIDS FASHION','#7a2658'],['PN GADGIL JEWELLERS','GOLD · DIAMOND','#5e4814'],['BATA FOOTWEAR','SHOES · SPORTS','#6d2121'],['ROYAL TAILORS','CUSTOM SUITS','#2b303c']],
    tech:    [['CROMA ELECTRONICS','TV · APPLIANCES','#163a42'],['METRO MOBILE CARE','PHONES & REPAIR','#1c2542'],['LAPTOP ZONE PUNE','SALES & SERVICE','#243248'],['CCTV & SECURITY HUB','CAMERAS · ACCESS','#2c2238'],['GAMING ARENA SHOP','PC · CONSOLES','#161f36'],['PHOTO & CAMERA PRO','LENSES · PRINTS','#382a20']],
    food:    [['VAISHALI SOUTH INDIAN','DOSA · FILTER COFFEE','#5a221c'],['BEDEKAR MISAL PAV','FAMOUS PUNE MISAL','#7a3512'],['GARDEN VADA PAV','HOT SNACKS · CHAI','#6b4114'],['PK BIRYANI HOUSE','MAHARASHTRIAN · NORTH','#522128'],['WOK & ROLL CHINESE','NOODLES · MOMOS','#631c1c'],['SUJATA MASTANI','JUICE · ICE CREAM','#245c44']],
    service: [['GLOW HAIR & BEAUTY','SALON · SPA','#4e254c'],['GOLD FITNESS GYM','WORKOUT · YOGA','#1e222a'],['XEROX & PRINT ZONE','DOCS · CYBERCAFE','#2a3e54'],['BLUE DART COURIER','PARCELS · EXPRESS','#143c6b'],['DESHMUKH CA & LEGAL','TAX · REAL ESTATE','#2a2f3a'],['DRY CLEAN & LAUNDRY','PRESS · WASH','#1d4d5c']],
    auto:    [['SAHYADRI AUTO SHOWROOM','CARS · BIKES','#1c2c42'],['EXPRESS GARAGE & TYRES','REPAIR · ALIGNMENT','#3a2c22'],['SHINE CAR WASH & DETAIL','CERAMIC · FOAM','#124e5e'],['HPCL PETROL & EV CHARGE','FUEL · FAST CHARGE','#143666'],['AUTO SPARES & BATTERY','GENUINE PARTS','#4a2424'],['PUNE DRIVING SCHOOL','4W · 2W TRAINING','#244c2e']]
  };

  var NIGHTLIFE_NAMES = [
    ['EFFINGUTT BREWERY','CRAFT BEER · LIVE MUSIC','#4b183d','#ff4db8'],
    ['HIGH SPIRITS LOUNGE','ROOFTOP · DJ NIGHTS','#2b1448','#9b59ff'],
    ['L7 CLUB & KITCHEN','DANCE CLUB · COCKTAILS','#3a1428','#ff3b6b'],
    ['GAME ON BOWLING','ARCADE · VR · SNOOKER','#102e4a','#18e0d0'],
    ['PVR MULTIPLEX CINEMA','IMAX · MOVIES · SNACKS','#382012','#ffb830'],
    ['SPORTS BAR & GRILL','SCREENINGS · POOL','#1a3a22','#48ff80']
  ];

  // Building texture generator routed through Dynamic Texture Streaming Pool!
  function genFacadeCanvas(res, baseHex, style, accentHex) {
    var cv = document.createElement('canvas');
    cv.width = res; cv.height = res;
    var g = cv.getContext('2d');
    g.fillStyle = baseHex;
    g.fillRect(0, 0, res, res);

    // Subtle rain weathering streaks & plaster grain
    var step = Math.max(2, Math.floor(res / 32));
    for (var x = 0; x < res; x += step) {
      g.fillStyle = (x % (step * 3) === 0) ? 'rgba(0,0,0,0.055)' : 'rgba(255,255,255,0.02)';
      g.fillRect(x, 0, Math.max(1, step * 0.4), res);
    }

    var cols = style === 'it' ? 8 : (style === 'heritage' ? 4 : 6);
    var rows = style === 'it' ? 10 : (style === 'heritage' ? 3 : 6);
    var cw = res / cols, rh = res / rows;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var px = c * cw + cw * 0.16;
        var py = r * rh + rh * 0.20;
        var pw = cw * 0.68;
        var ph = rh * 0.56;
        if (style === 'it') {
          g.fillStyle = ((r + c) % 3 === 0) ? '#3a6e8c' : '#264c64';
          g.fillRect(px - cw * 0.08, py - rh * 0.1, pw + cw * 0.16, ph + rh * 0.18);
          g.fillStyle = 'rgba(255,255,255,0.12)';
          g.fillRect(px, py, pw * 0.4, ph);
        } else if (style === 'heritage') {
          g.fillStyle = '#4a3022';
          g.fillRect(px, py, pw, ph);
          g.strokeStyle = '#d4b48a';
          g.lineWidth = Math.max(1, res / 128);
          g.strokeRect(px, py, pw, ph);
        } else {
          // Residential / commercial Indian window with subtle grille & reflection
          g.fillStyle = ((r * 7 + c * 3) % 5 === 0) ? '#f0d8a0' : '#2e3e4e';
          g.fillRect(px, py, pw, ph);
          g.strokeStyle = 'rgba(255,255,255,0.28)';
          g.lineWidth = Math.max(1, res / 160);
          g.strokeRect(px, py, pw, ph);
        }
      }
      if (style === 'residential' || style === 'market') {
        g.fillStyle = accentHex || 'rgba(0,0,0,0.12)';
        g.fillRect(0, (r + 1) * rh - Math.max(2, res * 0.025), res, Math.max(2, res * 0.025));
      }
    }
    return cv;
  }

  function makeSignMat(title, sub, bg, accent, nightGlow) {
    var cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    var g = cv.getContext('2d');
    g.fillStyle = bg || '#1b2232';
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = accent || '#ffb020';
    g.fillRect(0, 0, 512, 10);
    g.fillRect(0, 118, 512, 10);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 34px system-ui, sans-serif';
    g.fillText(title, 256, 52, 480);
    g.fillStyle = accent || '#dce4f0';
    g.font = '600 19px system-ui, sans-serif';
    g.fillText(sub, 256, 94, 480);
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    if (G.PM_TEX_STREAM && G.PM_TEX_STREAM.trackDirect) {
      G.PM_TEX_STREAM.trackDirect('sign_' + title.slice(0, 12), tex, 512, 128);
    }
    return new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide });
  }

  function buildOpenWorld(parentScene) {
    var root = new T.Group();
    root.name = 'puneOpenWorld';
    parentScene.add(root);

    var GY = -14.0; // Base Pune terrain level matching world.js

    // Extended Open-World Ground Plane (2600m x 2600m) + distant Sahyadri mountain ridge ring!
    var baseGround = new T.Mesh(new T.PlaneGeometry(2800, 2800), E.M(0x3a542e));
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.set(0, GY - 0.14, 0);
    baseGround.receiveShadow = true;
    root.add(baseGround);

    var ridgeGeo = new T.CylinderGeometry(1260, 1380, 165, 48, 1, true);
    var rp = ridgeGeo.attributes.position;
    for (var ri = 0; ri < rp.count; ri++) {
      if (rp.getY(ri) > 0) {
        var ang = Math.atan2(rp.getZ(ri), rp.getX(ri));
        rp.setY(ri, 45 + Math.sin(ang * 6) * 34 + Math.cos(ang * 13) * 18 + Math.sin(ang * 21) * 9);
      }
    }
    ridgeGeo.computeVertexNormals();
    var ridges = new T.Mesh(ridgeGeo, E.M(0x476256, { side: T.BackSide }));
    ridges.position.set(0, 52, 0);
    root.add(ridges);

    // Streamable Facade Material Palette
    var facadeDefs = [
      { id: 'fac_res_cream',  hex: '#e2d7c2', style: 'residential', acc: 'rgba(120,90,60,0.16)' },
      { id: 'fac_res_peach',  hex: '#d8b498', style: 'residential', acc: 'rgba(90,50,35,0.18)' },
      { id: 'fac_res_mint',   hex: '#c6d2c9', style: 'residential', acc: 'rgba(40,65,55,0.14)' },
      { id: 'fac_res_blue',   hex: '#b9c6d4', style: 'residential', acc: 'rgba(35,55,80,0.15)' },
      { id: 'fac_it_glass',   hex: '#284a62', style: 'it',          acc: '#18b8a8' },
      { id: 'fac_it_steel',   hex: '#3b4a58', style: 'it',          acc: '#68b8ff' },
      { id: 'fac_heritage',   hex: '#9a523c', style: 'heritage',    acc: '#5a3220' },
      { id: 'fac_market',     hex: '#dcd4b8', style: 'market',      acc: 'rgba(140,80,30,0.22)' }
    ];
    var facadeMats = {};
    facadeDefs.forEach(function(fd) {
      var mat = new T.MeshStandardMaterial({
        color: fd.style === 'it' ? 0xffffff : fd.hex,
        roughness: fd.style === 'it' ? 0.22 : 0.78,
        metalness: fd.style === 'it' ? 0.52 : 0.04,
        envMap: fd.style === 'it' ? E.getEnvMap() : null,
        envMapIntensity: fd.style === 'it' ? 1.15 : 0.0
      });
      facadeMats[fd.id] = mat;
      if (G.PM_TEX_STREAM && G.PM_TEX_STREAM.register) {
        G.PM_TEX_STREAM.register(fd.id, {
          baseRes: 512,
          repeatX: 1, repeatY: 1,
          genFn: function(res) { return genFacadeCanvas(res, fd.hex, fd.style, fd.acc); },
          onReady: function(tex) {
            mat.color.setHex(0xffffff);
            mat.map = tex;
            mat.needsUpdate = true;
          }
        });
      }
    });

    var stoneMat = E.M(0x9a8f7e);
    var creamPalaceMat = E.M(0xede1cc);
    var saffronMat = E.M(0xf26c18);
    var goldMat = E.M(0xe6b83a, { pbr: true, metal: 0.78, rough: 0.26, env: 1.2 });
    var waterMat = E.M(0x286e96, { pbr: true, metal: 0.35, rough: 0.12, env: 1.4, opacity: 0.88 });
    var asphaltMat = E.M(0x262a32);
    var footpathMat = E.M(0x8e9088);
    var darkSteel = E.M(0x242830);
    var treeGreen = E.M(0x2d5e24);
    var treeTrunk = E.M(0x5c422c);

    // ---------- 1. Major Arterial Roads & Highways Network ----------
    var roadGroup = new T.Group();
    root.add(roadGroup);
    MAJOR_ROADS.forEach(function(rd) {
      var dx = rd.x2 - rd.x1, dz = rd.z2 - rd.z1;
      var len = Math.hypot(dx, dz);
      var ang = Math.atan2(dx, dz);
      var mx = (rd.x1 + rd.x2) * 0.5, mz = (rd.z1 + rd.z2) * 0.5;
      var mesh = new T.Mesh(E.BG, asphaltMat);
      mesh.scale.set(rd.w, 0.08, len);
      mesh.position.set(mx, GY + 0.02, mz);
      mesh.rotation.y = ang;
      roadGroup.add(mesh);

      // Dashed white median / lane divider line
      var div = new T.Mesh(E.BG, E.M(0xe6e6e2, { basic: true }));
      div.scale.set(0.28, 0.03, len - 4);
      div.position.set(mx, GY + 0.075, mz);
      div.rotation.y = ang;
      roadGroup.add(div);

      // Concrete footpath shoulders
      [-1, 1].forEach(function(side) {
        var fp = new T.Mesh(E.BG, footpathMat);
        fp.scale.set(1.8, 0.16, len);
        fp.position.set(mx + Math.cos(ang) * side * (rd.w * 0.5 + 0.9), GY + 0.05, mz - Math.sin(ang) * side * (rd.w * 0.5 + 0.9));
        fp.rotation.y = ang;
        roadGroup.add(fp);
      });
    });

    // Metro Purple & Aqua elevated corridor guide markers connecting across Pune
    var purpleMat = E.M(0x8a3fae, { basic: true });
    var aquaMat = E.M(0x0097b2, { basic: true });
    var pCorr = new T.Mesh(E.BG, purpleMat);
    pCorr.scale.set(1.2, 0.4, 720);
    pCorr.position.set(0, -1.6, 360);
    root.add(pCorr);
    var aCorr = new T.Mesh(E.BG, aquaMat);
    aCorr.scale.set(780, 0.4, 1.2);
    aCorr.position.set(180, -1.6, 420);
    root.add(aCorr);
    // Planned/future Pink extension guide strip (dashed translucent indicator)
    var pinkPlanned = E.M(0xe6308a, { basic: true, opacity: 0.42 });
    for (var pp = 0; pp < 8; pp++) {
      var seg = new T.Mesh(E.BG, pinkPlanned);
      seg.scale.set(22, 0.35, 1.0);
      seg.position.set(-640 + pp * 82, -1.2, -20 + pp * 52);
      seg.rotation.y = -0.56;
      root.add(seg);
    }

    // ---------- 2. Famous Pune Landmarks (Recognizable Architectural Models!) ----------
    var landmarkGroup = new T.Group();
    root.add(landmarkGroup);
    LANDMARKS.forEach(function(lm) {
      var lg = new T.Group();
      lg.position.set(lm.x, GY, lm.z);
      landmarkGroup.add(lg);

      if (lm.kind === 'wada') {
        // Shaniwar Wada fortification walls, bastion towers, Dilli Darwaza & Nagarkhana pavilion
        E.box(lg, stoneMat, 54, 9.5, 4.2, 0, 4.75, -24);
        E.box(lg, stoneMat, 54, 9.5, 4.2, 0, 4.75, 24);
        E.box(lg, stoneMat, 4.2, 9.5, 48, -25, 4.75, 0);
        E.box(lg, stoneMat, 4.2, 9.5, 48, 25, 4.75, 0);
        [-25, 25].forEach(function(bx) {
          [-24, 24].forEach(function(bz) {
            var bst = new T.Mesh(new T.CylinderGeometry(4.6, 5.2, 11.5, 12), stoneMat);
            bst.position.set(bx, 5.75, bz); lg.add(bst);
          });
        });
        // Nagarkhana gate upper pavilion + brass-studded wooden door
        E.box(lg, E.M(0x4b301c), 7.2, 6.2, 4.6, 0, 3.1, -24.3);
        E.box(lg, E.M(0xdfd6c6), 14, 5.2, 6.5, 0, 12.1, -24);
        E.box(lg, E.M(0x9a3a2c), 16, 1.2, 8.2, 0, 15.1, -24);
        E.box(lg, saffronMat, 1.6, 1.0, 0.08, 0, 17.5, -24);
        E.box(lg, darkSteel, 0.14, 3.2, 0.14, -0.75, 16.6, -24);
        var sign = new T.Mesh(new T.PlaneGeometry(14, 3.2), makeSignMat('SHANIWAR WADA', 'HISTORIC MARATHA FORT · 1732', '#3a2216', '#ffd268'));
        sign.position.set(0, 11.0, -27.5); sign.rotation.y = Math.PI; lg.add(sign);
      } else if (lm.kind === 'palace') {
        // Aga Khan Palace: Italianate cream sandstone colonnade arches + lawns
        E.box(lg, E.M(0x3a6f30), 76, 0.25, 62, 0, 0.12, 0);
        E.box(lg, creamPalaceMat, 48, 12.5, 22, 0, 6.25, 0);
        E.box(lg, E.M(0xc4b094), 52, 1.2, 26, 0, 12.8, 0);
        for (var ai = -18; ai <= 18; ai += 6) {
          E.box(lg, E.M(0x463a30), 3.6, 6.2, 22.4, ai, 3.2, 0);
          E.box(lg, creamPalaceMat, 1.6, 11.5, 24.4, ai - 3, 5.75, 0);
        }
        var psign = new T.Mesh(new T.PlaneGeometry(14, 3.0), makeSignMat('AGA KHAN PALACE', 'HERITAGE MONUMENT · YERAWADA', '#403224', '#ffe29c'));
        psign.position.set(0, 9.8, -14.0); psign.rotation.y = Math.PI; lg.add(psign);
      } else if (lm.kind === 'temple') {
        // Dagdusheth / Chaturshringi / ISKCON tiered golden shikhara temple
        E.box(lg, E.M(0xe6d6b8), 22, 1.2, 26, 0, 0.6, 0);
        E.box(lg, E.M(0xf2e4cc), 18, 7.5, 22, 0, 4.9, 0);
        for (var ti = 0; ti < 4; ti++) {
          var s = 13 - ti * 2.6;
          E.box(lg, goldMat, s, 2.8, s, 0, 9.8 + ti * 2.7, -2);
        }
        var kalash = new T.Mesh(new T.ConeGeometry(2.2, 5.5, 10), goldMat);
        kalash.position.set(0, 22.2, -2); lg.add(kalash);
        E.box(lg, saffronMat, 1.5, 0.9, 0.08, 0.8, 25.4, -2);
        var tsign = new T.Mesh(new T.PlaneGeometry(14, 2.8), makeSignMat(lm.name.toUpperCase(), lm.zone.toUpperCase(), '#5e1f12', '#ffd866'));
        tsign.position.set(0, 8.6, -13.6); tsign.rotation.y = Math.PI; lg.add(tsign);
      } else if (lm.kind === 'mahal') {
        E.box(lg, E.M(0xb8422c), 24, 10, 18, 0, 5, 0);
        E.box(lg, E.M(0x4b2f1c), 26, 1.6, 20, 0, 10.6, 0);
        E.box(lg, E.M(0x6e4326), 24.4, 0.8, 0.6, 0, 5.4, -9.2);
        var msign = new T.Mesh(new T.PlaneGeometry(12, 2.6), makeSignMat(lm.name.toUpperCase(), 'HERITAGE · OLD PUNE', '#521e14', '#ffd078'));
        msign.position.set(0, 8.4, -9.6); msign.rotation.y = Math.PI; lg.add(msign);
      } else if (lm.kind === 'saras') {
        var pond = new T.Mesh(new T.PlaneGeometry(66, 66), waterMat);
        pond.rotation.x = -Math.PI / 2; pond.position.y = 0.25; lg.add(pond);
        E.box(lg, E.M(0x4a6f36), 24, 1.2, 24, 0, 0.6, 0);
        E.box(lg, E.M(0xf2d8c2), 10, 6.2, 10, 0, 4.3, 0);
        var dome = new T.Mesh(new T.SphereGeometry(4.2, 12, 8), E.M(0xf6f2ea));
        dome.position.set(0, 8.4, 0); lg.add(dome);
        E.box(lg, stoneMat, 3.6, 0.5, 22, 0, 0.8, -22);
      } else if (lm.kind === 'hill' || lm.kind === 'fort') {
        var hH = lm.kind === 'fort' ? 68 : 42;
        var hR = lm.kind === 'fort' ? 115 : 85;
        var hill = new T.Mesh(new T.ConeGeometry(hR, hH, 14), E.M(lm.kind === 'fort' ? 0x4b583e : 0x3b6334));
        hill.position.y = hH * 0.45; lg.add(hill);
        if (lm.kind === 'fort') {
          E.box(lg, stoneMat, 48, 8.5, 4.0, 0, hH * 0.84, -18);
          E.box(lg, stoneMat, 4.0, 8.5, 36, -24, hH * 0.84, 0);
          E.box(lg, stoneMat, 4.0, 8.5, 36, 24, hH * 0.84, 0);
        } else {
          E.box(lg, E.M(0xeee2cc), 10, 6.5, 10, 0, hH * 0.88, 0);
          var sp = new T.Mesh(new T.ConeGeometry(3.5, 8.5, 8), goldMat);
          sp.position.set(0, hH * 0.88 + 7.5, 0); lg.add(sp);
        }
      } else if (lm.kind === 'lake') {
        var lake = new T.Mesh(new T.CircleGeometry(64, 24), waterMat);
        lake.rotation.x = -Math.PI / 2; lake.position.y = 0.22; lg.add(lake);
        var lsign = new T.Mesh(new T.PlaneGeometry(16, 3.0), makeSignMat(lm.name.toUpperCase(), lm.zone.toUpperCase(), '#103852', '#8cf0ff'));
        lsign.position.set(0, 4.0, -64); lsign.rotation.y = Math.PI; lg.add(lsign);
      } else {
        // Gardens, War Memorial, Museum
        E.box(lg, E.M(lm.kind === 'garden' ? 0x2d682a : 0xd2cbb8), 46, 0.4, 46, 0, 0.2, 0);
        if (lm.kind === 'memorial') {
          E.box(lg, stoneMat, 2.8, 18, 2.8, 0, 9.2, 0);
        } else if (lm.kind === 'museum') {
          E.box(lg, E.M(0x1f3652), 20, 8.5, 16, 0, 4.5, 0);
        }
        var gsign = new T.Mesh(new T.PlaneGeometry(14, 2.8), makeSignMat(lm.name.toUpperCase(), lm.zone.toUpperCase(), '#1e3c24', '#ffd866'));
        gsign.position.set(0, 5.2, -23); gsign.rotation.y = Math.PI; lg.add(gsign);
      }
    });

    // ---------- 3. Seven Indian Railways Stations (Broad-Gauge Tracks, FOB, Canopy & LHB Coach) ----------
    RAIL_STATIONS.forEach(function(rs) {
      var rg = new T.Group();
      rg.position.set(rs.x, GY, rs.z);
      root.add(rg);
      // Broad-gauge ballast & dual tracks
      E.box(rg, E.M(0x524c44), 10, 0.2, 92, 0, 0.1, 0);
      E.box(rg, E.M(0xb8bec6), 0.16, 0.26, 92, -2.5, 0.2, 0);
      E.box(rg, E.M(0xb8bec6), 0.16, 0.26, 92, 2.5, 0.2, 0);
      // Platform deck & red/steel truss canopy
      E.box(rg, E.M(0xaaa49a), 8.5, 1.15, 76, 8.8, 0.575, 0);
      E.box(rg, E.M(0x8c2a24), 9.4, 0.35, 62, 8.8, 5.8, 0);
      [-20, 0, 20].forEach(function(pz) {
        E.box(rg, darkSteel, 0.3, 5.8, 0.3, 8.8, 2.9, pz);
      });
      // Foot-over-bridge
      E.box(rg, E.M(0x5a626e), 22, 0.5, 3.2, 2, 6.8, -14);
      // Yellow Indian Railways nameboard
      var board = new T.Mesh(new T.PlaneGeometry(8.5, 2.0), makeSignMat(rs.name.toUpperCase(), 'CENTRAL RAILWAY · BROAD GAUGE', '#f2c428', '#14181e'));
      board.position.set(12.2, 3.4, 0); board.rotation.y = Math.PI / 2; rg.add(board);
      // Detailed Indian Railways LHB AC Coach (bogies, offset non-z-fighting livery stripe, tinted windows, doors & AC pods)
      var coach = new T.Group();
      coach.position.set(0, 0.25, -6);
      rg.add(coach);
      E.box(coach, E.M(0x1f2228), 2.8, 0.65, 3.6, 0, 0.35, -7.2); // rear bogie
      E.box(coach, E.M(0x1f2228), 2.8, 0.65, 3.6, 0, 0.35, 7.2);  // front bogie
      E.box(coach, E.M(0xa62424), 3.08, 3.15, 22.0, 0, 2.25, 0);  // crimson carbody
      E.box(coach, E.M(0x4b525c), 3.12, 0.42, 22.2, 0, 3.88, 0);  // roof shell
      E.box(coach, E.M(0xc4cbd4), 2.0, 0.36, 2.8, 0, 4.18, -5.8); // roof AC pod
      E.box(coach, E.M(0xc4cbd4), 2.0, 0.36, 2.8, 0, 4.18, 5.8);
      // Side silver-grey band offset cleanly at +-1.56 (zero z-fighting!)
      [-1, 1].forEach(function(sd) {
        E.box(coach, E.M(0xd6dae0), 0.04, 0.92, 21.8, sd * 1.56, 2.48, 0);
        // Dark tinted passenger windows along coach length
        for (var wz = -7.8; wz <= 7.8; wz += 2.6) {
          E.box(coach, E.M(0x162434, { pbr: true, metal: 0.45, rough: 0.14, env: 1.2 }), 0.05, 0.72, 1.55, sd * 1.585, 2.50, wz);
        }
        // End boarding doors
        [-9.8, 9.8].forEach(function(dz) {
          E.box(coach, E.M(0x6e1818), 0.05, 2.1, 1.1, sd * 1.57, 1.85, dz);
        });
      });
    });

    // ---------- 4. Chunk-Streamed Open-World District Blocks (LOD Active within 380m of player!) ----------
    var zoneChunks = {}; // zone.id -> { group, built }
    function buildZoneChunk(zone) {
      if (zoneChunks[zone.id]) return zoneChunks[zone.id];
      var grp = new T.Group();
      grp.name = 'zone_' + zone.id;
      grp.position.set(zone.x, GY, zone.z);
      root.add(grp);

      var seedBase = Math.abs(zone.x * 0.13 + zone.z * 0.29) + 1.0;
      var catKeys = Object.keys(SHOP_CATEGORIES);
      var tankBlue = [], tankBlack = [], acUnits = [], trees = [], trunks = [], poles = [];
      var bCount = zone.style === 'outskirts' ? 8 : (zone.style === 'it' ? 14 : 16);

      for (var i = 0; i < bCount; i++) {
        var ang = (i / bCount) * Math.PI * 2 + D.hashSeed(seedBase + i) * 0.25;
        var dist = (zone.id === 'pcmc' ? 68 : 34) + D.hashSeed(seedBase + i * 3.1) * (zone.r * 0.66);
        var bx = Math.cos(ang) * dist;
        var bz = Math.sin(ang) * dist;

        // Avoid overlapping core PCMC station/viaduct corridor!
        var wx = zone.x + bx, wz = zone.z + bz;
        if (Math.abs(wx) < 46 && wz > -56 && wz < 72) continue;

        var w = 11 + D.hashSeed(seedBase + i * 5.2) * 14;
        var d = 11 + D.hashSeed(seedBase + i * 7.4) * 14;
        var floors = zone.style === 'it' ? (6 + Math.floor(D.hashSeed(i + seedBase) * 9))
          : zone.style === 'outskirts' ? (1 + Math.floor(D.hashSeed(i + seedBase) * 3))
          : zone.style === 'heritage' ? (2 + Math.floor(D.hashSeed(i + seedBase) * 3))
          : zone.style === 'industrial' ? 2
          : (3 + Math.floor(D.hashSeed(i + seedBase) * 7));
        var h = floors * (zone.style === 'industrial' ? 5.2 : 3.4);

        var fid = zone.style === 'it' ? (i % 2 ? 'fac_it_glass' : 'fac_it_steel')
          : zone.style === 'heritage' ? 'fac_heritage'
          : zone.style === 'market' ? 'fac_market'
          : ['fac_res_cream','fac_res_peach','fac_res_mint','fac_res_blue'][i % 4];

        E.box(grp, facadeMats[fid], w, h, d, bx, h * 0.5, bz);
        // Parapet & rooftop Sintex water tanks / AC outdoor units
        E.box(grp, stoneMat, w + 0.5, 0.7, d + 0.5, bx, h + 0.35, bz);
        tankBlue.push({ w: 1.4, h: 1.5, d: 1.4, x: bx - w * 0.25, y: h + 1.0, z: bz - d * 0.25 });
        tankBlack.push({ w: 1.2, h: 1.3, d: 1.2, x: bx + w * 0.22, y: h + 0.9, z: bz + d * 0.2 });
        if (floors >= 3) acUnits.push({ w: 0.6, h: 0.6, d: 0.9, x: bx + w * 0.5 + 0.3, y: h * 0.55, z: bz });

        // Ground-floor storefronts OR nightlife venue signage on front half of buildings!
        if (i < 6) {
          var sDef;
          if (zone.style === 'nightlife' && i < 4) {
            sDef = NIGHTLIFE_NAMES[(i + Math.floor(seedBase)) % NIGHTLIFE_NAMES.length];
          } else {
            var ck = catKeys[(i + Math.floor(seedBase)) % catKeys.length];
            var arr = SHOP_CATEGORIES[ck];
            sDef = arr[(i * 3 + Math.floor(seedBase)) % arr.length];
          }
          var sSign = new T.Mesh(new T.PlaneGeometry(Math.min(w - 1, 7.6), 1.45), makeSignMat(sDef[0], sDef[1], sDef[2], sDef[3] || '#ffd24d'));
          sSign.position.set(bx, 3.6, bz - d * 0.5 - 0.14);
          sSign.rotation.y = Math.PI;
          grp.add(sSign);
          // Rolling shutter strip & awning
          E.box(grp, E.M(0x464e5a), Math.min(w - 2, 6.8), 2.8, 0.16, bx, 1.4, bz - d * 0.5 - 0.08);
          E.box(grp, E.M(zone.style === 'nightlife' ? 0x6a1c58 : 0x265e78), Math.min(w - 1, 7.8), 0.16, 1.8, bx, 2.95, bz - d * 0.5 - 0.9);
        }

        // Roadside tree + street light pole every other building
        if (i % 2 === 0) {
          var tx = bx + w * 0.5 + 3.2, tz = bz - d * 0.5 - 2.6;
          trunks.push({ w: 0.45, h: 4.2, d: 0.45, x: tx, y: 2.1, z: tz });
          trees.push({ w: 3.8, h: 3.4, d: 3.8, x: tx, y: 5.2, z: tz });
          poles.push({ w: 0.18, h: 7.4, d: 0.18, x: tx - 3.6, y: 3.7, z: tz - 1.4 });
        }
      }

      E.addBatched(grp, tankBlue, E.M(0x1f5ea8));
      E.addBatched(grp, tankBlack, E.M(0x22252c));
      E.addBatched(grp, acUnits, E.M(0xd2d4d8));
      E.addBatched(grp, trunks, treeTrunk);
      E.addBatched(grp, trees, treeGreen);
      E.addBatched(grp, poles, darkSteel);

      var entry = { group: grp, built: true };
      zoneChunks[zone.id] = entry;
      return entry;
    }

    function getNearestZone(px, pz) {
      var best = ZONES[0], bd = 1e9;
      for (var i = 0; i < ZONES.length; i++) {
        var d = Math.hypot(ZONES[i].x - px, ZONES[i].z - pz);
        if (d < bd) { bd = d; best = ZONES[i]; }
      }
      return best;
    }

    var _lastStreamT = -10;
    function update(px, pz, under) {
      root.visible = !under;
      if (under) return ZONES[0];
      var now = performance.now() * 0.001;
      if (now - _lastStreamT < 0.45) return getNearestZone(px, pz);
      _lastStreamT = now;

      var builtOne = false;
      for (var i = 0; i < ZONES.length; i++) {
        var z = ZONES[i];
        var d = Math.hypot(z.x - px, z.z - pz);
        var active = d < 460;
        if (active && !zoneChunks[z.id] && !builtOne) {
          buildZoneChunk(z);
          builtOne = true; // time-slice chunk builds so zero stutter!
        }
        if (zoneChunks[z.id]) {
          zoneChunks[z.id].group.visible = d < 620;
        }
        // Trigger dynamic facade texture streaming based on player proximity!
        if (active && G.PM_TEX_STREAM && G.PM_TEX_STREAM.request) {
          var fList = z.style === 'it' ? ['fac_it_glass','fac_it_steel']
            : z.style === 'heritage' ? ['fac_heritage']
            : z.style === 'market' ? ['fac_market']
            : ['fac_res_cream','fac_res_peach','fac_res_mint','fac_res_blue'];
          for (var f = 0; f < fList.length; f++) {
            G.PM_TEX_STREAM.request(fList[f], d);
          }
        }
      }
      return getNearestZone(px, pz);
    }

    // Build immediate surrounding PCMC/Dapodi chunk so first view is rich immediately
    buildZoneChunk(ZONES[0]);
    if (G.PM_TEX_STREAM) {
      facadeDefs.forEach(function(fd) { G.PM_TEX_STREAM.request(fd.id, 120); });
    }

    return {
      root: root,
      ZONES: ZONES,
      LANDMARKS: LANDMARKS,
      RAIL_STATIONS: RAIL_STATIONS,
      MAJOR_ROADS: MAJOR_ROADS,
      SHOP_CATEGORIES: SHOP_CATEGORIES,
      NIGHTLIFE_NAMES: NIGHTLIFE_NAMES,
      update: update,
      getNearestZone: getNearestZone,
      buildZoneChunk: buildZoneChunk
    };
  }

  G.PM_OPENWORLD = {
    ZONES: ZONES,
    LANDMARKS: LANDMARKS,
    RAIL_STATIONS: RAIL_STATIONS,
    MAJOR_ROADS: MAJOR_ROADS,
    SHOP_CATEGORIES: SHOP_CATEGORIES,
    NIGHTLIFE_NAMES: NIGHTLIFE_NAMES,
    buildOpenWorld: buildOpenWorld
  };
})(window);
