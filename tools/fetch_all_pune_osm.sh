#!/usr/bin/env bash
# Fetch REAL OpenStreetMap geometry for PCMC, Shivajinagar, and Old Pune via Overpass API.
# Run this on a machine with outbound internet (Overpass is unreachable inside the remote VM sandbox).
# Output datasets carry required attribution: © OpenStreetMap contributors (ODbL 1.0).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p assets/osm

echo "[1/3] Fetching PCMC Metro & Pimpri Market..."
python3 tools/fetch_pune_osm.py --live --bbox 18.620,73.792,18.636,73.810 --output assets/osm/pcmc.json
sleep 2

echo "[2/3] Fetching Shivajinagar · FC Road · JM Road..."
python3 tools/fetch_pune_osm.py --live --bbox 18.516,73.835,18.536,73.858 --output assets/osm/shivajinagar.json
sleep 2

echo "[3/3] Fetching Old Pune (Shaniwar Wada · Dagdusheth · Laxmi Rd)..."
python3 tools/fetch_pune_osm.py --live --bbox 18.506,73.846,18.524,73.865 --output assets/osm/old_pune.json

echo "Done! Commit assets/osm/*.json and reload the game—pune_osm_loader.js auto-loads them."
