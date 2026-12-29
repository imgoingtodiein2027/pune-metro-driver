# Pune & PCMC Real-World City Data Sources & Licensing Guide

> **Honesty & Accuracy Note:** The built-in 3D open world (`src/pune_openworld.js`) currently uses a **procedural, zone-scaled representation** anchored around PCMC Metro Station so the game loads immediately offline in a single HTML bundle. It does **not** yet ship pre-baked photogrammetry or every individual real-world street address. To replace procedural layouts with authentic real-world geometry, use the **OpenStreetMap / Overpass Turbo importer** in `tools/fetch_pune_osm.py` (or drop any Overpass JSON file straight into the in-game **Atlas → Import OSM JSON** button).

## Authoritative Reference Sources

| Source | Official Role & Features | URL | License / Terms |
| --- | --- | --- | --- |
| **OpenStreetMap (OSM)** | Road centerlines & lane counts, building footprints & `building:levels`, shops/amenities/POIs, parks, lakes, parking lots, bus stops, rail tracks, metro corridors | https://www.openstreetmap.org | **ODbL 1.0** — requires attribution `© OpenStreetMap contributors` |
| **Overpass Turbo** | Interactive query runner to extract specific Pune / PCMC bounding boxes (JSON / GeoJSON) directly from OSM | https://overpass-turbo.eu | Uses OSM ODbL data; respect public API rate limits |
| **PMRDA** | Pune Metropolitan Region Development Authority — metropolitan planning boundaries, Ring Road, Hinjawadi–Shivajinagar Metro Line 3 (Pink) planning docs | https://www.pmrda.gov.in | Verify reuse terms before bundling official maps/PDFs |
| **PMC (Pune Municipal Corp.)** | Civic ward boundaries, road widths, heritage lists, DP maps, PMPML civic corridors, public parks & gardens | https://www.pmc.gov.in | Public civic portal; verify reuse terms per dataset |
| **PCMC (Pimpri-Chinchwad)** | Pimpri-Chinchwad civic GIS, Spine Road/BRT alignments, PCMC ward infrastructure, Nigdi–Pimpri–Dapodi urban planning | https://www.pcmcindia.gov.in | Public civic portal; verify reuse terms per dataset |
| **Mapillary** | Street-level imagery for visual reference (shopfronts, signage placement, road markings, intersection layouts, bus shelters) | https://www.mapillary.com | **CC BY-SA 4.0** — verify per-image attribution before copying imagery; never bundle raw photos without attribution |

## Local 3D Coordinate Origin (WGS84 → Game Meters)

All OSM imports project WGS84 `(lat, lon)` into local right-handed meter coordinates `(x, z)` centered at **PCMC Metro Station**:

- Origin latitude: `18.6280° N`
- Origin longitude: `73.8007° E`
- Projection (equirectangular local tangent plane, accurate to `<0.2%` across Pune/PCMC):
  - `x = (lon - 73.8007) * 111320 * cos(radians(18.6280))` (East = `+X`, West = `-X`)
  - `z = (18.6280 - lat) * 110574` (South = `+Z`, North = `-Z`)
- Ground elevation baseline in game world: `y = -14.0` (elevated metro rail head at `y = 0.0`).

## Converting Real Overpass Turbo Data into the Game

### Option A — Overpass Turbo Browser Export (No Setup)
1. Open https://overpass-turbo.eu and zoom over your target Pune/PCMC district (e.g., PCMC, Shivajinagar, Shaniwar Wada, FC Road, Koregaon Park, or Hinjawadi).
2. Paste one of the queries from [`tools/pune_overpass_queries.overpassql`](../tools/pune_overpass_queries.overpassql).
3. Click **Run**, then **Export → raw OSM data (JSON)**.
4. Either load that `.json` file directly in the game (`Atlas → Import OSM JSON`) or optimize it first with Option B.

### Option B — Python CLI Converter
```bash
# Convert a downloaded Overpass JSON file into compact game geometry JSON:
python3 tools/fetch_pune_osm.py --input raw_pcmc.json --output assets/osm_pcmc.json

# Or query Overpass API live for a small neighborhood bbox (respect rate limits):
python3 tools/fetch_pune_osm.py --live --bbox 18.620,73.792,18.636,73.810 --output assets/osm_pcmc.json
```

## Coverage Matrix: Real-World Pillars

- **Mobility**: Purple & Aqua Metro corridors (`src/data.js`, `src/world.js`), 7 Central Railway stations, slow ~5 mph cars/autos/bikes/PMPML buses, and OSM-driven bus stops (`highway=bus_stop`) & parking bays (`amenity=parking`).
- **Human Simulation**: 12 autonomous virtual human NPCs (`src/npc_ai.js`) with Utility/FSM daily routines + 36 animated coach riders + boarding/alighting platform crowds + gendered voice audio (`src/audio.js`).
- **Photorealism**: PBR metals/glass/skin (`PMREM` env map), 5 quality tiers up to `Cinematic` (`4096` shadows, multi-bounce GI rig, SSAO, Bloom, FXAA/TAA+RCAS), dynamic texture streaming pool, auto VRAM budget scaler, Pune monsoon rain FX, and multi-species urban trees/parks.
- **Required Attribution in App**: Always display `© OpenStreetMap contributors (ODbL)` whenever imported OSM geometry is rendered.
