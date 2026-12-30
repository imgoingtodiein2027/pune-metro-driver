# Real-World Architectural & Rolling-Stock References — Pune Metro

Grounded research collected via `google_search` before modifying or creating 3D assets. Anything not explicitly verified from a cited source is marked **unverified / procedural approximation**.

## 1. PCMC Metro Station (Purple Line Northern Terminus)
- **Location:** Morewadi, Pimpri Colony, Pimpri-Chinchwad, Maharashtra 411018 (`18°37′46″N 73°48′12″E`) — [Wikipedia: PCMC metro station](https://en.wikipedia.org/wiki/PCMC_metro_station)
- **Operator:** Maharashtra Metro Rail Corporation Limited (Maha Metro)
- **Corridor:** Northern terminus of Purple Line (Line 1, PCMC – Swargate, `16.589 km` total operational Phase I; opened 6 March 2022, extended to Swargate 29 September 2024) — [Pune Metro Rail Project](https://www.punemetrorail.org/projectprofile.html)
- **Typical elevated height:** Most Indian elevated metro platforms sit ~12–16 m above road level to clear traffic and utilities (`pune-metro` uses `-14.0 m` ground Y to `0.0 m` viaduct / `0.915 m` platform deck = `14.9 m` clearance).
- **Photo reference:** [File:Facade of PCMC Bhavan metro station.jpg (Wikimedia Commons, CC BY 4.0)](https://commons.wikimedia.org/wiki/File:Facade_of_PCMC_Bhavan_metro_station.jpg) — 4,000 × 3,000 reference photo (`18°37′47.24″N 73°48′11.27″E`).

## 2. Pune Metro Rolling Stock (Purple & Aqua Lines)
- **Manufacturer:** Titagarh Firema (aluminium-body metro cars; 34 × 3-coach trains = 102 cars) — [Titagarh Rail Systems](https://www.titagarh.in/project/pune-metro), [Wikipedia: Pune Metro](https://en.wikipedia.org/wiki/Pune_Metro)
- **Track gauge:** `1,435 mm` standard gauge
- **Electrification:**
  - Purple Line & Aqua Line: `25 kV 50 Hz AC` overhead catenary (`OHE`)
  - Pink Line (Line 3, Hinjawadi – Civil Court, PMRDA): `750 V DC` third rail (Alstom Metropolis family)
- **Official Pune Metro Logo Colours** — [punemetrorail.org/about-logo](https://www.punemetrorail.org/about-logo?lang=mr-IN):
  - **Orange:** culture, warmth, cheerful nature of Pune
  - **Blue:** rivers/water surrounding Pune and simplicity
  - **Green:** greenery and surrounding hills
  - **Purple:** positive outlook toward good work
- **Exact car width/height/length:** *unverified from fetched snippets* (game uses ~`2.9 m` width × `22.6 m` coach body length, 3 coaches = `~71 m` total with gangways and cab noses; verify against Maha Metro Schedule of Dimensions PDF before claiming 1:1 CAD precision).

## 3. Shaniwar Wada (Old Pune Heritage Fort)
- **Built:** 1732 (Peshwa seat until 1818; inner palace gutted by fire in 1828, leaving fortification walls, bastions, gates, and plinth ruins) — [Wikipedia: Shaniwar Wada](https://en.wikipedia.org/wiki/Shaniwar_Wada)
- **Dilli Darwaza (main north gate):** ~20 ft (`~6.1 m`) tall massive teak doors carrying **72 sharp 12-inch steel spikes in a 9 × 8 grid** to prevent war-elephant charges, with upper Nagarkhana pillared hall/balcony — [Documentation on Shaniwar Wada](https://www.scribd.com/document/1037563301/Documentation-on-Shaniwar-Wada)
- **Surveyed map geometry in game:** `assets/osm/old_pune.json` (`122` real roads, `1,125` real buildings, `9` bus stops from Overpass/OSM, `© OpenStreetMap contributors, ODbL 1.0`).

## 4. Pune Urban Vehicles (Dimensions Verified)
- **Bajaj RE E-TEC 9.0 / RE Auto-Rickshaw (Pune black-yellow/green three-wheeler):**
  - Length: `2,635 mm` (`2.635 m`)
  - Width: `1,300 mm` (`1.30 m`)
  - Height: `1,700 mm` (`1.70 m`)
  - Wheelbase: `2,274 mm`, ground clearance: `170 mm`, tyres `120/80R12` — [CarDekho Bajaj RE E-TEC 9.0 Specs](https://trucks.cardekho.com/en/trucks/bajaj/re-e-tec-9-0/specifications)
- **Olectra / PMPML Electric City Buses:**
  - `Olectra iX`: `9 m` city bus (`31 + D` capacity)
  - `Olectra X2`: `12 m` city bus (`35 + D` capacity) — [Olectra official site](https://www.olectra.com/)
  - Ambient speed in simulation calibrated to ~`5 mph` (`2.0–2.5 m/s` on PMPML buses, `1.75–2.85 m/s` on corridor traffic).

## 5. Surveyed OpenStreetMap Coverage & Honest Limits
- **Loaded automatically (`assets/osm/manifest.json`):**
  - `pcmc.json`: `187` real roads, `216` real buildings, `1` parking, `9` POIs
  - `old_pune.json`: `122` real roads, `1,125` real buildings, `9` bus stops, `16` POIs
- **Pending / not yet downloaded:** `shivajinagar.json` timed out (`504`) on public Overpass mirrors (`tools/fetch_all_pune_osm.sh` provided for local laptop fetch).
- **Non-photogrammetry note:** Extruded OSM building rectangles are architectural footprint approximations — not 1:1 textured photogrammetry scans of every building/business in Pune.
