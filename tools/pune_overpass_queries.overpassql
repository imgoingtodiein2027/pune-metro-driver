// Overpass Turbo Queries for Real Pune & PCMC City Geometry (© OpenStreetMap contributors, ODbL)
// Usage: Paste into https://overpass-turbo.eu, replace {{bbox}} or focus map on desired Pune/PCMC district, Run -> Export -> raw data (JSON).

// 1. PCMC Core Neighborhood (roads, buildings + heights, shops, amenities, parking, bus stops, parks)
[out:json][timeout:45];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|service)$"](18.618,73.788,18.638,73.812);
  way["building"](18.618,73.788,18.638,73.812);
  node["amenity"~"^(parking|bus_station|fuel|hospital|clinic|pharmacy|school|college|bank|police|restaurant|cafe|fast_food)$"](18.618,73.788,18.638,73.812);
  node["highway"="bus_stop"](18.618,73.788,18.638,73.812);
  node["shop"](18.618,73.788,18.638,73.812);
  way["amenity"="parking"](18.618,73.788,18.638,73.812);
  way["leisure"~"^(park|garden|playground)$"](18.618,73.788,18.638,73.812);
  node["natural"="tree"](18.618,73.788,18.638,73.812);
);
out body;
>;
out skel qt;

// 2. Pune Metro (Purple/Aqua/Pink) & Indian Railways Stations across Pune + PCMC
// (Copy this block separately when extracting rail & metro corridors)
/*
[out:json][timeout:45];
(
  way["railway"~"^(rail|subway|light_rail|monorail)$"](18.45,73.68,18.70,73.98);
  node["railway"~"^(station|halt|subway_entrance)$"](18.45,73.68,18.70,73.98);
  node["station"="subway"](18.45,73.68,18.70,73.98);
);
out body;
>;
out skel qt;
*/

// 3. Old Pune Heritage (Shaniwar Wada, Dagdusheth, Laxmi Rd, Mandai, Swargate)
/*
[out:json][timeout:45];
(
  way["building"](18.505,73.845,18.526,73.866);
  way["highway"](18.505,73.845,18.526,73.866);
  node["tourism"](18.505,73.845,18.526,73.866);
  node["amenity"~"^(place_of_worship|parking|bus_station|restaurant)$"](18.505,73.845,18.526,73.866);
  node["shop"](18.505,73.845,18.526,73.866);
);
out body;
>;
out skel qt;
*/
