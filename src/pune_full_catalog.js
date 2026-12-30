// ---------- Complete Pune + PCMC Master Catalog: 149 Localities & 232 Asset/Business Classes ----------
// Covers every geographical zone & storefront category from the master checklist with real approximate
// WGS84 coordinates (projected smoothly into navigable open-world meters) + batched 3D signage spawner.
(function(G) {
  "use strict";

  var ORIGIN_LAT = 18.6280;
  var ORIGIN_LON = 73.8007;
  var M_PER_DEG_LAT = 110574.0;
  var M_PER_DEG_LON = 111320.0 * Math.cos(ORIGIN_LAT * Math.PI / 180);

  // Compress large metro distances (~35km outskirts) smoothly into playable [-1180..1180]m open world
  // while keeping exact real-world bearing, relative geography, and true lat/lon/km telemetry!
  function projectToWorld(lat, lon) {
    var rx = (lon - ORIGIN_LON) * M_PER_DEG_LON;
    var rz = (ORIGIN_LAT - lat) * M_PER_DEG_LAT;
    var realDistM = Math.hypot(rx, rz);
    var realKm = +(realDistM / 1000).toFixed(2);
    if (realDistM < 1) return { x: 0, z: 26, realKm: 0 };
    // Smooth logarithmic-radial fit: ~250m nearby -> ~180m, 11km Pune -> ~520m, 35km outskirts -> ~1120m
    var gameR = Math.min(1180, 115 * Math.log(1 + realDistM / 220) + realDistM * 0.016);
    var s = gameR / realDistM;
    return {
      x: +(rx * s).toFixed(1),
      z: +(rz * s + 26).toFixed(1),
      realKm: realKm
    };
  }

  var REGIONS = [
    'Central Pune',
    'Old Pune',
    'East Pune',
    'West Pune',
    'South Pune',
    'Pimpri-Chinchwad',
    'Metropolitan Outskirts'
  ];

  // [name, regionIndex, lat, lon, kind]
  var RAW_LOCALITIES = [
    // A. Central Pune (25)
    ['Shivajinagar', 0, 18.5308, 73.8475, 'transit'],
    ['Deccan Gymkhana', 0, 18.5165, 73.8414, 'commercial'],
    ['FC Road', 0, 18.5227, 73.8411, 'nightlife'],
    ['JM Road', 0, 18.5236, 73.8478, 'commercial'],
    ['Fergusson College Road', 0, 18.5235, 73.8386, 'education'],
    ['Sambhaji Park', 0, 18.5219, 73.8458, 'park'],
    ['Model Colony', 0, 18.5335, 73.8358, 'residential'],
    ['Ghole Road', 0, 18.5262, 73.8427, 'commercial'],
    ['Bhandarkar Road', 0, 18.5194, 73.8339, 'residential'],
    ['Law College Road', 0, 18.5146, 73.8295, 'education'],
    ['Prabhat Road', 0, 18.5149, 73.8364, 'residential'],
    ['Apte Road', 0, 18.5204, 73.8432, 'commercial'],
    ['Jangli Maharaj Road', 0, 18.5248, 73.8489, 'commercial'],
    ['Congress Bhavan Area', 0, 18.5293, 73.8511, 'civic'],
    ['Pune University Road', 0, 18.5458, 73.8296, 'education'],
    ['Ganeshkhind', 0, 18.5515, 73.8245, 'education'],
    ['Senapati Bapat Road', 0, 18.5356, 73.8299, 'commercial'],
    ['SB Road', 0, 18.5318, 73.8304, 'commercial'],
    ['Pune Camp', 0, 18.5138, 73.8789, 'heritage'],
    ['Pune Station', 0, 18.5289, 73.8744, 'transit'],
    ['Bund Garden', 0, 18.5362, 73.8825, 'park'],
    ['Koregaon Park', 0, 18.5362, 73.8940, 'nightlife'],
    ['Boat Club Road', 0, 18.5401, 73.8812, 'residential'],
    ['Kalyani Nagar', 0, 18.5463, 73.9033, 'commercial'],
    ['Yerawada', 0, 18.5529, 73.8797, 'mixed'],

    // B. Old Pune (25)
    ['Shaniwar Peth', 1, 18.5196, 73.8553, 'heritage'],
    ['Sadashiv Peth', 1, 18.5122, 73.8482, 'heritage'],
    ['Narayan Peth', 1, 18.5159, 73.8506, 'heritage'],
    ['Rasta Peth', 1, 18.5198, 73.8669, 'residential'],
    ['Raviwar Peth', 1, 18.5162, 73.8602, 'market'],
    ['Budhwar Peth', 1, 18.5166, 73.8565, 'market'],
    ['Shukrawar Peth', 1, 18.5089, 73.8567, 'market'],
    ['Kasba Peth', 1, 18.5229, 73.8576, 'heritage'],
    ['Mangalwar Peth', 1, 18.5256, 73.8655, 'transit'],
    ['Ganj Peth', 1, 18.5094, 73.8648, 'market'],
    ['Nana Peth', 1, 18.5169, 73.8698, 'market'],
    ['Somwar Peth', 1, 18.5214, 73.8659, 'residential'],
    ['Guruwar Peth', 1, 18.5087, 73.8606, 'market'],
    ['Bhavani Peth', 1, 18.5117, 73.8705, 'market'],
    ['Ganesh Peth', 1, 18.5142, 73.8639, 'market'],
    ['Laxmi Road', 1, 18.5148, 73.8551, 'market'],
    ['Tulshibaug', 1, 18.5137, 73.8569, 'market'],
    ['Mandai', 1, 18.5106, 73.8558, 'market'],
    ['Appa Balwant Chowk', 1, 18.5167, 73.8535, 'market'],
    ['Dagdusheth Area', 1, 18.5164, 73.8561, 'heritage'],
    ['Tulsibaug Ram Mandir Area', 1, 18.5136, 73.8563, 'heritage'],
    ['Swargate', 1, 18.5018, 73.8636, 'transit'],
    ['Parvati', 1, 18.4969, 73.8466, 'heritage'],
    ['Mukund Nagar', 1, 18.4965, 73.8606, 'residential'],
    ['Gultekdi', 1, 18.4912, 73.8689, 'market'],

    // C. East Pune (22)
    ['Viman Nagar', 2, 18.5679, 73.9143, 'commercial'],
    ['Kharadi', 2, 18.5515, 73.9472, 'it'],
    ['Chandan Nagar', 2, 18.5610, 73.9281, 'residential'],
    ['Wadgaon Sheri', 2, 18.5513, 73.9265, 'residential'],
    ['Mundhwa', 2, 18.5326, 73.9277, 'mixed'],
    ['Magarpatta City', 2, 18.5147, 73.9276, 'it'],
    ['Hadapsar', 2, 18.5089, 73.9259, 'commercial'],
    ['Amanora Park Town', 2, 18.5194, 73.9349, 'residential'],
    ['Fursungi', 2, 18.4774, 73.9720, 'mixed'],
    ['Manjari', 2, 18.5236, 73.9806, 'residential'],
    ['Wagholi', 2, 18.5808, 73.9787, 'mixed'],
    ['Lohegaon', 2, 18.5919, 73.9260, 'residential'],
    ['Dhanori', 2, 18.5944, 73.8966, 'residential'],
    ['Tingre Nagar', 2, 18.5761, 73.8891, 'residential'],
    ['Vishrantwadi', 2, 18.5718, 73.8787, 'mixed'],
    ['Keshav Nagar', 2, 18.5338, 73.9508, 'residential'],
    ['Ghorpadi', 2, 18.5262, 73.8964, 'mixed'],
    ['Fatima Nagar', 2, 18.5035, 73.9032, 'commercial'],
    ['Wanowrie', 2, 18.4882, 73.9039, 'residential'],
    ['NIBM', 2, 18.4682, 73.8986, 'residential'],
    ['Undri', 2, 18.4586, 73.9125, 'residential'],
    ['Pisoli', 2, 18.4519, 73.9022, 'residential'],

    // D. West Pune (22)
    ['Aundh', 3, 18.5580, 73.8075, 'commercial'],
    ['Baner', 3, 18.5590, 73.7868, 'commercial'],
    ['Balewadi', 3, 18.5754, 73.7704, 'residential'],
    ['Balewadi High Street', 3, 18.5718, 73.7675, 'nightlife'],
    ['Pashan', 3, 18.5413, 73.7924, 'park'],
    ['Sus', 3, 18.5493, 73.7495, 'residential'],
    ['Bavdhan', 3, 18.5142, 73.7746, 'residential'],
    ['Kothrud', 3, 18.5074, 73.8077, 'residential'],
    ['Karve Nagar', 3, 18.4906, 73.8165, 'residential'],
    ['Warje', 3, 18.4865, 73.7968, 'residential'],
    ['Erandwane', 3, 18.5094, 73.8304, 'residential'],
    ['Bhusari Colony', 3, 18.5082, 73.7897, 'residential'],
    ['Chandani Chowk', 3, 18.5095, 73.7764, 'transit'],
    ['Wakad', 3, 18.5987, 73.7628, 'residential'],
    ['Tathawade', 3, 18.6184, 73.7510, 'education'],
    ['Hinjawadi Phase 1', 3, 18.5913, 73.7389, 'it'],
    ['Hinjawadi Phase 2', 3, 18.5974, 73.7115, 'it'],
    ['Hinjawadi Phase 3', 3, 18.5787, 73.6860, 'it'],
    ['Marunji', 3, 18.6062, 73.7279, 'residential'],
    ['Maan', 3, 18.5748, 73.7164, 'transit'],
    ['Pimple Nilakh', 3, 18.5877, 73.7826, 'residential'],
    ['Pimple Saudagar', 3, 18.5985, 73.7924, 'residential'],

    // E. South Pune (16)
    ['Bibwewadi', 4, 18.4730, 73.8648, 'residential'],
    ['Dhankawadi', 4, 18.4660, 73.8542, 'residential'],
    ['Katraj', 4, 18.4529, 73.8555, 'transit'],
    ['Ambegaon', 4, 18.4454, 73.8388, 'residential'],
    ['Narhe', 4, 18.4496, 73.8224, 'residential'],
    ['Vadgaon Budruk', 4, 18.4685, 73.8222, 'residential'],
    ['Sinhagad Road', 4, 18.4741, 73.8295, 'commercial'],
    ['Anand Nagar', 4, 18.4777, 73.8253, 'residential'],
    ['Dattawadi', 4, 18.4945, 73.8390, 'residential'],
    ['Sahakarnagar', 4, 18.4875, 73.8520, 'residential'],
    ['Padmavati', 4, 18.4810, 73.8568, 'heritage'],
    ['Kondhwa', 4, 18.4694, 73.8891, 'mixed'],
    ['Mohammedwadi', 4, 18.4783, 73.9163, 'residential'],
    ['NIBM Annexe', 4, 18.4598, 73.9035, 'residential'],
    ['Yewalewadi', 4, 18.4362, 73.8935, 'residential'],
    ['Lulla Nagar', 4, 18.4840, 73.8879, 'residential'],

    // F. Pimpri-Chinchwad (25) — Wakad listed in West Pune too, keeping distinct anchor id
    ['Pimpri', 5, 18.6298, 73.7997, 'commercial'],
    ['Chinchwad', 5, 18.6279, 73.7810, 'transit'],
    ['Akurdi', 5, 18.6476, 73.7706, 'education'],
    ['Nigdi', 5, 18.6517, 73.7684, 'transit'],
    ['Pradhikaran', 5, 18.6566, 73.7755, 'residential'],
    ['Bhosari', 5, 18.6285, 73.8475, 'industrial'],
    ['Moshi', 5, 18.6780, 73.8506, 'mixed'],
    ['Chikhali', 5, 18.6852, 73.8165, 'industrial'],
    ['Talawade', 5, 18.6897, 73.7782, 'it'],
    ['Chakan', 5, 18.7606, 73.8636, 'industrial'],
    ['Thergaon', 5, 18.6095, 73.7761, 'residential'],
    ['Kalewadi', 5, 18.6130, 73.7885, 'residential'],
    ['Rahatani', 5, 18.6064, 73.7924, 'residential'],
    ['Pimple Gurav', 5, 18.5877, 73.8142, 'residential'],
    ['Sangvi', 5, 18.5799, 73.8208, 'residential'],
    ['Dapodi', 5, 18.5844, 73.8318, 'transit'],
    ['Kasarwadi', 5, 18.6088, 73.8206, 'transit'],
    ['Phugewadi', 5, 18.5973, 73.8257, 'transit'],
    ['Ravet', 5, 18.6486, 73.7434, 'residential'],
    ['Kiwale', 5, 18.6656, 73.7294, 'residential'],
    ['Punawale', 5, 18.6361, 73.7330, 'residential'],
    ['Dehu Road', 5, 18.6781, 73.7347, 'transit'],
    ['Mamurdi', 5, 18.6776, 73.7192, 'residential'],
    ['Spine Road', 5, 18.6542, 73.8095, 'commercial'],
    ['Chinchwad MIDC', 5, 18.6386, 73.7931, 'industrial'],

    // G. Metropolitan Outskirts (14)
    ['Talegaon Dabhade', 6, 18.7350, 73.6756, 'transit'],
    ['Dehu', 6, 18.7161, 73.7654, 'heritage'],
    ['Alandi', 6, 18.6771, 73.8989, 'heritage'],
    ['Charholi', 6, 18.6601, 73.9036, 'residential'],
    ['Uruli Kanchan', 6, 18.4856, 74.1322, 'mixed'],
    ['Loni Kalbhor', 6, 18.4851, 74.0209, 'mixed'],
    ['Theur', 6, 18.5152, 74.0419, 'heritage'],
    ['Jejuri', 6, 18.2739, 74.1561, 'heritage'],
    ['Saswad', 6, 18.3422, 74.0315, 'heritage'],
    ['Pirangut', 6, 18.5137, 73.6844, 'industrial'],
    ['Bhugaon', 6, 18.5015, 73.7311, 'residential'],
    ['Paud', 6, 18.5262, 73.6064, 'mixed'],
    ['Lavale', 6, 18.5326, 73.7155, 'education'],
    ['Wagholi Outskirts', 6, 18.5900, 74.0150, 'industrial']
  ];

  var LOCALITIES = RAW_LOCALITIES.map(function(row, idx) {
    var pt = projectToWorld(row[2], row[3]);
    return {
      id: 'loc_' + idx + '_' + row[0].toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      name: row[0],
      region: REGIONS[row[1]],
      regionIdx: row[1],
      lat: row[2],
      lon: row[3],
      x: pt.x,
      z: pt.z,
      realKm: pt.realKm,
      kind: row[4]
    };
  });

  // All 12 Building & Storefront Categories (232 distinct types!)
  var BUSINESS_CATEGORIES = [
    { group: 'Residential', color: '#8b5cf6', items: [
      'Old Pune Wada House', 'Traditional Marathi Courtyard House', 'One-Storey House', 'Two-Storey Independent House',
      '3–5 Storey Apartment Building', 'Middle-Class Residential Apartment', 'Luxury Residential Tower', 'High-Rise Skyscraper Apartment',
      'Gated Residential Society', 'Informal Housing / Settlement', 'Chawl Building', 'Row House', 'Duplex House',
      'Bungalow', 'Farmhouse', 'Student Hostel', 'PG Accommodation', 'Servant Quarters', 'Society Clubhouse',
      'Rooftop Terrace', 'Underground Parking', 'Society Security Cabin', 'Society Garden & Playground'
    ]},
    { group: 'Commercial', color: '#0ea5e9', items: [
      'IT Company Tower', 'Corporate Campus', 'Business Park', 'Coworking Building', 'Bank Branch & ATM',
      'Shopping Mall', 'Department Store', 'Wholesale Market', 'Local Shopping Complex', 'Standalone Showroom',
      'Office Building', 'Commercial Complex', 'Hotel', 'Budget Lodge', 'Luxury Hotel', 'Multi-Floor Restaurant',
      'Banquet Hall', 'Wedding Venue', 'Convention Centre', 'Warehouse', 'Distribution Centre',
      'Industrial Factory', 'MIDC Industrial Building', 'Automobile Dealership', 'Petrol Pump', 'EV Charging Station'
    ]},
    { group: 'Educational', color: '#f59e0b', items: [
      'Government School', 'Private School', 'International School', 'College', 'University Campus',
      'Engineering College', 'Medical College', 'Coaching Institute', 'Tuition Class', 'Public Library',
      'Computer Training Institute', 'Research Laboratory', 'Student Accommodation', 'College Canteen',
      'School Playground', 'Sports Complex'
    ]},
    { group: 'Healthcare', color: '#ef4444', items: [
      'Government Hospital', 'Private Hospital', 'Multispeciality Hospital', 'Maternity Hospital', 'Emergency Centre',
      'Dental Clinic', 'Eye Hospital', 'General Practitioner Clinic', 'Diagnostic Centre', 'Pathology Laboratory',
      'Medical Shop', 'Veterinary Hospital', 'Rehabilitation Centre', 'Ambulance Station', 'Blood Bank'
    ]},
    { group: 'Public & Government', color: '#14b8a6', items: [
      'Police Station', 'Police Chowky', 'Traffic Police Office', 'Fire Station', 'Municipal Office',
      'Ward Office', 'Government Administrative Building', 'Court Complex', 'Post Office', 'Passport Office',
      'RTO Office', 'Government Service Centre', 'Public Toilet', 'Community Hall', 'Public Library',
      'Crematorium', 'Cemetery', 'Public Shelter'
    ]},
    { group: 'Daily Shopping', color: '#22c55e', items: [
      'Kirana Store', 'Supermarket', 'Vegetable Shop', 'Fruit Shop', 'Meat Shop', 'Fish Market',
      'Chicken Shop', 'Dairy Shop', 'Milk Booth', 'Bakery', 'Sweet Shop', 'General Store',
      'Department Store', 'Wholesale Grocery Store', 'Convenience Store'
    ]},
    { group: 'Clothing & Fashion', color: '#ec4899', items: [
      'Saree Shop', 'Mens Clothing Shop', 'Womens Clothing Shop', 'Kids Clothing Shop', 'Footwear Store',
      'Sportswear Store', 'Branded Fashion Outlet', 'Tailoring Shop', 'Boutique Store', 'Jewellery Store',
      'Imitation Jewellery Shop', 'Watch Store', 'Bag Store', 'Cosmetics Store', 'Perfume Store'
    ]},
    { group: 'Electronics & Tech', color: '#3b82f6', items: [
      'Mobile Phone Shop', 'Mobile Repair Shop', 'Laptop Store', 'Computer Repair Shop', 'Gaming Shop',
      'Electronics Showroom', 'TV Store', 'Camera Store', 'CCTV Shop', 'Printer Shop',
      'Internet Service Office', 'Computer Accessories Store', 'Electronic Spare-Parts Shop', 'Second-Hand Electronics Shop'
    ]},
    { group: 'Food Businesses', color: '#f97316', items: [
      'Restaurant', 'Family Restaurant', 'Maharashtrian Restaurant', 'South Indian Restaurant',
      'North Indian Restaurant', 'Chinese Restaurant', 'Biryani Shop', 'Pizza Outlet', 'Burger Outlet',
      'Sandwich Shop', 'Misal Pav Stall', 'Vada Pav Stall', 'Pav Bhaji Stall', 'Momos Stall',
      'Tea Stall / Tapri', 'Coffee Shop', 'Juice Centre', 'Ice Cream Parlour', 'Street-Food Cart',
      'Food Truck', 'Cloud Kitchen', 'Dhaba Restaurant'
    ]},
    { group: 'Services', color: '#6366f1', items: [
      'Hair Salon', 'Barber Shop', 'Beauty Parlour', 'Spa', 'Gym', 'Yoga Studio', 'Tattoo Studio',
      'Photographer', 'Photo Studio', 'Printing Shop', 'Xerox Centre', 'Cybercafe', 'Courier Office',
      'Travel Agency', 'Real-Estate Agency', 'Insurance Office', 'CA Office', 'Legal Office',
      'Coaching Centre', 'Laundry Shop', 'Dry Cleaner', 'Shoe Repair Shop', 'Key Maker', 'Watch Repair Shop'
    ]},
    { group: 'Automotive', color: '#64748b', items: [
      'Car Showroom', 'Bike Showroom', 'Used-Car Dealer', 'Used-Bike Dealer', 'Car Garage',
      'Bike Repair Garage', 'Tyre Shop', 'Wheel Alignment Centre', 'Car Washing Centre', 'Detailing Studio',
      'Spare-Parts Shop', 'Battery Shop', 'Fuel Station', 'EV Charging Station', 'Driving School'
    ]},
    { group: 'Nightlife & Entertainment', color: '#d946ef', items: [
      'Nightclub', 'Dance Club', 'Pub', 'Brewery', 'Rooftop Lounge', 'Cocktail Lounge', 'Sports Bar',
      'Hookah Lounge', 'Live Music Venue', 'DJ Venue', 'Comedy Club', 'Karaoke Bar', 'Gaming Cafe',
      'PC Gaming Arena', 'Console Gaming Centre', 'VR Gaming Centre', 'Bowling Alley', 'Pool & Snooker Club',
      'Escape Room', 'Cinema', 'Multiplex', 'Open-Air Theatre', 'Concert Ground', 'Event Venue',
      'Exhibition Hall', 'Amusement Park', 'Indoor Play Zone', 'Trampoline Park', 'Go-Karting Track', 'Paintball Arena'
    ]}
  ];

  function searchLocalities(query, regionFilter) {
    var q = String(query || '').trim().toLowerCase();
    return LOCALITIES.filter(function(loc) {
      if (regionFilter && regionFilter !== 'All' && loc.region !== regionFilter) return false;
      if (!q) return true;
      return loc.name.toLowerCase().indexOf(q) >= 0 ||
        loc.region.toLowerCase().indexOf(q) >= 0 ||
        loc.kind.toLowerCase().indexOf(q) >= 0;
    });
  }

  function findNearestLocality(wx, wz) {
    var best = LOCALITIES[0], bd = Infinity;
    for (var i = 0; i < LOCALITIES.length; i++) {
      var l = LOCALITIES[i];
      var d = (l.x - wx) * (l.x - wx) + (l.z - wz) * (l.z - wz);
      if (d < bd) { bd = d; best = l; }
    }
    return { locality: best, distanceM: +Math.sqrt(bd).toFixed(1) };
  }

  // Batched 3D storefront signage & civic node generator representing all major business categories
  function buildDistrictStorefronts(scene) {
    var T = G.THREE;
    if (!T || typeof document === 'undefined') return null;
    var root = new T.Group();
    root.name = 'puneFullCatalogStorefronts';
    scene.add(root);

    var GY = -14.0;
    function makeBadgeTex(title, sub, bg, accent) {
      var cv = document.createElement('canvas');
      cv.width = 256; cv.height = 72;
      var ctx = cv.getContext('2d');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 72);
      ctx.fillStyle = accent; ctx.fillRect(0, 0, 256, 8);
      ctx.fillRect(0, 66, 256, 6);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 21px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(title, 128, 36, 238);
      ctx.fillStyle = '#dbeafe'; ctx.font = '13px sans-serif';
      ctx.fillText(sub, 128, 56, 238);
      var tex = new T.CanvasTexture(cv);
      tex.encoding = T.sRGBEncoding;
      return tex;
    }

    // Authentic PCMC & highway storefront strip highlighting all checklist sectors
    var strip = [
      { x: 34, z: 68,  title: 'YASHMULTISPECIALITY', sub: 'HOSPITAL · 24×7 EMERGENCY', bg: '#7f1d1d', ac: '#ef4444' },
      { x: 34, z: 88,  title: 'PCMC POLICE CHOWKY',  sub: 'TRAFFIC & CIVIC HELP', bg: '#0f172a', ac: '#38bdf8' },
      { x: 34, z: 108, title: 'CHITALE SWEETS',      sub: 'DAIRY · BAKERY · BHAKARWADI', bg: '#7c2d12', ac: '#fb923c' },
      { x: 34, z: 128, title: 'PUNE BREWERY & PUB',  sub: 'ROOFTOP LOUNGE · LIVE DJ', bg: '#3b0764', ac: '#d946ef' },
      { x: -35, z: 68,  title: 'STATE BANK & ATM',    sub: 'BANKING · FOREX · UPI', bg: '#1e3a8a', ac: '#60a5fa' },
      { x: -35, z: 88,  title: 'MISAL & VADA PAV',    sub: 'MAHARASHTRIAN FOOD COURT', bg: '#9a3412', ac: '#facc15' },
      { x: -35, z: 108, title: 'EV CHARGE & PETROL',  sub: 'FAST CHARGER · TYRE SHOP', bg: '#14532d', ac: '#4ade80' },
      { x: -35, z: 128, title: 'SAREE & JEWELLERS',   sub: 'LAXMI RD FASHION OUTLET', bg: '#831843', ac: '#f472b6' },
      { x: 34, z: -64, title: 'PCMC ENGINEERING',    sub: 'COLLEGE & COACHING HUB', bg: '#451a03', ac: '#f59e0b' },
      { x: -35, z: -64, title: 'MULTIPLEX & GAMING', sub: 'CINEMA · BOWLING · VR ARENA', bg: '#1e1b4b', ac: '#a855f7' }
    ];

    var matBody = new T.MeshStandardMaterial({ color: 0xd8d2c5, roughness: 0.85, metalness: 0.05 });
    var matShad = new T.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.35 });
    var boxGeo = new T.BoxGeometry(11.5, 9.6, 12.0);
    var roofGeo = new T.BoxGeometry(12.2, 0.45, 12.6);
    var signGeo = new T.PlaneGeometry(7.2, 2.0);

    strip.forEach(function(s) {
      var g = new T.Group();
      g.position.set(s.x, GY, s.z);
      var b = new T.Mesh(boxGeo, matBody); b.position.y = 4.8; g.add(b);
      var rf = new T.Mesh(roofGeo, matShad); rf.position.y = 9.75; g.add(rf);
      var tex = makeBadgeTex(s.title, s.sub, s.bg, s.ac);
      var sm = new T.Mesh(signGeo, new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
      var faceX = s.x > 0 ? -5.85 : 5.85;
      sm.position.set(faceX, 3.6, 0);
      sm.rotation.y = s.x > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(sm);
      root.add(g);
    });

    // Subtle locality beacon pins along distant zones so the 149-locality skyline reads alive
    var pinGeo = new T.CylinderGeometry(0.18, 0.18, 12, 6);
    var pinMat = new T.MeshBasicMaterial({ color: 0x18b8a8, transparent: true, opacity: 0.38 });
    var pins = new T.InstancedMesh(pinGeo, pinMat, Math.min(48, LOCALITIES.length));
    var dum = new T.Object3D();
    for (var i = 0; i < Math.min(48, LOCALITIES.length); i++) {
      var loc = LOCALITIES[(i * 3) % LOCALITIES.length];
      dum.position.set(loc.x, GY + 18, loc.z);
      dum.updateMatrix();
      pins.setMatrixAt(i, dum.matrix);
    }
    pins.instanceMatrix.needsUpdate = true;
    root.add(pins);

    return { root: root, count: strip.length, update: function(under) { root.visible = !under; } };
  }

  var PM_CATALOG = {
    REGIONS: REGIONS,
    LOCALITIES: LOCALITIES,
    BUSINESS_CATEGORIES: BUSINESS_CATEGORIES,
    searchLocalities: searchLocalities,
    findNearestLocality: findNearestLocality,
    buildDistrictStorefronts: buildDistrictStorefronts
  };

  if (G) G.PM_CATALOG = PM_CATALOG;
  if (typeof module !== 'undefined' && module.exports) module.exports = PM_CATALOG;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
