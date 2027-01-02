#!/usr/bin/env python3
"""Convert OpenStreetMap / Overpass Turbo JSON exports into compact Pune Metro 3D city chunks.

Zero external pip dependencies (Python 3 stdlib only).
Origin: PCMC Metro Station (18.6280 N, 73.8007 E).
Attribution required for output datasets: © OpenStreetMap contributors (ODbL 1.0).
"""
import argparse
import json
import math
import sys
import urllib.parse
import urllib.request

ORIGIN_LAT = 18.6280
ORIGIN_LON = 73.8007
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(ORIGIN_LAT))

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
OVERPASS_URL = OVERPASS_URLS[0]


def project(lat, lon):
    x = round((lon - ORIGIN_LON) * M_PER_DEG_LON, 2)
    z = round((ORIGIN_LAT - lat) * M_PER_DEG_LAT, 2)
    return x, z


def fetch_live_overpass(bbox_str):
    s, w, n, e = [float(v.strip()) for v in bbox_str.split(",")]
    if (n - s) > 0.06 or (e - w) > 0.06:
        raise ValueError("Keep live bbox <= 0.06 deg (~6km) to respect public Overpass API rate limits.")
    query = f"""
[out:json][timeout:45];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|service)$"]({s},{w},{n},{e});
  way["building"]({s},{w},{n},{e});
  way["amenity"="parking"]({s},{w},{n},{e});
  way["leisure"~"^(park|garden|playground)$"]({s},{w},{n},{e});
  node["highway"="bus_stop"]({s},{w},{n},{e});
  node["amenity"~"^(parking|bus_station|fuel|hospital|clinic|pharmacy|school|college|bank|police|restaurant|cafe|fast_food)$"]({s},{w},{n},{e});
  node["shop"]({s},{w},{n},{e});
  node["railway"~"^(station|halt|subway_entrance)$"]({s},{w},{n},{e});
  node["natural"="tree"]({s},{w},{n},{e});
);
out body;
>;
out skel qt;
"""
    data = urllib.parse.urlencode({"data": query}).encode("utf-8")
    req = urllib.request.Request(
        OVERPASS_URL,
        data=data,
        headers={"User-Agent": "PuneMetro3D-OSMImporter/1.0 (+https://www.openstreetmap.org/copyright)"},
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def parse_height(tags):
    if "height" in tags:
        raw = str(tags["height"]).lower().replace("m", "").strip()
        try:
            return max(3.2, min(140.0, float(raw)))
        except ValueError:
            pass
    if "building:levels" in tags:
        try:
            return max(3.2, min(140.0, float(tags["building:levels"]) * 3.3))
        except ValueError:
            pass
    btype = tags.get("building", "yes")
    if btype in ("commercial", "office", "retail"):
        return 14.0
    if btype in ("apartments",):
        return 16.5
    if btype in ("industrial", "warehouse"):
        return 9.0
    if btype in ("house", "hut", "shed", "kiosk"):
        return 4.5
    return 10.2


def convert_overpass(osm):
    nodes = {}
    for el in osm.get("elements", []):
        if el.get("type") == "node" and "lat" in el and "lon" in el:
            nodes[el["id"]] = (el["lat"], el["lon"])

    roads, buildings, pois, bus_stops, parkings, parks, trees = [], [], [], [], [], [], []

    for el in osm.get("elements", []):
        etype = el.get("type")
        tags = el.get("tags") or {}

        if etype == "node" and "lat" in el and "lon" in el:
            x, z = project(el["lat"], el["lon"])
            if tags.get("highway") == "bus_stop" or tags.get("amenity") == "bus_station":
                bus_stops.append({"x": x, "z": z, "name": tags.get("name", "PMPML Bus Stop")})
            elif tags.get("amenity") == "parking":
                parkings.append({"x": x, "z": z, "w": 16, "d": 12, "name": tags.get("name", "Parking")})
            elif tags.get("natural") == "tree":
                trees.append([x, z])
            elif "shop" in tags or "amenity" in tags or "railway" in tags:
                pois.append({
                    "x": x,
                    "z": z,
                    "name": tags.get("name") or tags.get("shop") or tags.get("amenity") or tags.get("railway"),
                    "kind": tags.get("shop") or tags.get("amenity") or tags.get("railway")
                })

        elif etype == "way":
            pts = [project(*nodes[nid]) for nid in el.get("nodes", []) if nid in nodes]
            if len(pts) < 2:
                continue
            if "highway" in tags and tags["highway"] not in ("footway", "path", "steps"):
                hw = tags["highway"]
                width = 16 if hw in ("motorway", "trunk", "primary") else 12 if hw == "secondary" else 9 if hw == "tertiary" else 6.5
                roads.append({"pts": pts, "w": width, "cls": hw, "name": tags.get("name", "")})
            elif "building" in tags and len(pts) >= 3:
                xs = [p[0] for p in pts]
                zs = [p[1] for p in pts]
                cx = round((min(xs) + max(xs)) * 0.5, 2)
                cz = round((min(zs) + max(zs)) * 0.5, 2)
                w = round(max(3.5, min(90.0, max(xs) - min(xs))), 2)
                d = round(max(3.5, min(90.0, max(zs) - min(zs))), 2)
                buildings.append({
                    "x": cx, "z": cz, "w": w, "d": d,
                    "h": round(parse_height(tags), 2),
                    "type": tags.get("building", "yes"),
                    "name": tags.get("name", "")
                })
            elif tags.get("amenity") == "parking" and len(pts) >= 3:
                xs = [p[0] for p in pts]
                zs = [p[1] for p in pts]
                parkings.append({
                    "x": round((min(xs) + max(xs)) * 0.5, 2),
                    "z": round((min(zs) + max(zs)) * 0.5, 2),
                    "w": round(max(8.0, min(80.0, max(xs) - min(xs))), 2),
                    "d": round(max(8.0, min(80.0, max(zs) - min(zs))), 2),
                    "name": tags.get("name", "Public Parking")
                })
            elif tags.get("leisure") in ("park", "garden", "playground") and len(pts) >= 3:
                xs = [p[0] for p in pts]
                zs = [p[1] for p in pts]
                parks.append({
                    "x": round((min(xs) + max(xs)) * 0.5, 2),
                    "z": round((min(zs) + max(zs)) * 0.5, 2),
                    "w": round(max(10.0, min(180.0, max(xs) - min(xs))), 2),
                    "d": round(max(10.0, min(180.0, max(zs) - min(zs))), 2),
                    "name": tags.get("name", "Pune Park")
                })

    return {
        "attribution": "© OpenStreetMap contributors (ODbL 1.0)",
        "origin": {"name": "PCMC Metro Station", "lat": ORIGIN_LAT, "lon": ORIGIN_LON},
        "counts": {
            "roads": len(roads),
            "buildings": len(buildings),
            "pois": len(pois),
            "busStops": len(bus_stops),
            "parkings": len(parkings),
            "parks": len(parks),
            "trees": len(trees),
        },
        "roads": roads[:2000],
        "buildings": buildings[:8000],
        "pois": pois[:1000],
        "busStops": bus_stops[:300],
        "parkings": parkings[:200],
        "parks": parks[:150],
        "trees": trees[:1200],
    }


def main():
    ap = argparse.ArgumentParser(description="Convert OSM Overpass JSON to Pune Metro 3D chunk JSON.")
    ap.add_argument("--input", help="Path to raw Overpass Turbo JSON file")
    ap.add_argument("--live", action="store_true", help="Fetch live from Overpass API")
    ap.add_argument("--bbox", help="south,west,north,east (required with --live)")
    ap.add_argument("--output", required=True, help="Output game-ready JSON path")
    args = ap.parse_args()

    if args.live:
        if not args.bbox:
            print("ERROR: --bbox south,west,north,east is required with --live", file=sys.stderr)
            sys.exit(2)
        osm = fetch_live_overpass(args.bbox)
    elif args.input:
        with open(args.input, encoding="utf-8") as f:
            osm = json.load(f)
    else:
        print("ERROR: specify either --input <file.json> or --live --bbox s,w,n,e", file=sys.stderr)
        sys.exit(2)

    out = convert_overpass(osm)
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"Exported {args.output}: {out['counts']}")


if __name__ == "__main__":
    main()
