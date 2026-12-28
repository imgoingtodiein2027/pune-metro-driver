# Pune Metro Driver & Ride (3D Web Simulator)

A standalone, browser-playable 3D **Pune Metro** Motorman Driver & Passenger Simulator covering **Purple Line 1** (PCMC ↔ Swargate), **Aqua Line 2** (Vanaz ↔ Ramwadi), and **Pink Line 3** (Maan ↔ District Court).

## Features
- **3-Coach Titagarh Train**: Aerodynamic lofted cab nose, colored U-arch, amber LED destination display, sweeping side livery, teardrop headlights, Scharfenberg coupler, terrazzo striped interior floor, cantilevered contoured fiberglass benches with Pune Metro decals, angled overhead route map & branding cove LCDs, curved stainless windscreen rails, center stanchion poles, and triangular hanging straps.
- **Play Both Modes**:
  - **Motorman Driver (`CAM: CAB` / `CAM: OUTSIDE`)**: Manual notches (`-4..+4`), ATC speed limits, platform stopping precision guide & end-of-line scorecard, wipers, horn, and ATO autopilot toggle.
  - **Passenger (`CAM: WALK`)**: Choose a **Male** or **Female** avatar, walk platforms & coaches, board/alight across open doors & underground PSDs, sit on empty benches, check the smartphone timetable widget, and hear nearby commuter voice bubbles.
- **Living Pune Ground World**: Multi-lane arterial road underneath the viaduct with moving auto-rickshaws, cars, PMPML buses, scooters (with glowing headlights/taillights at night), under-viaduct landscaped garden park with ivy-wrapped piers & animated water fountain, timber-glass tech campus, Grand Circus tent & City Zoo landmark, barrel-vault arched steel stations with skywalk stairs, and foaming river/coastal crossing.
- **Trilingual PA & Audio**: Embedded line welcome announcements (`PAF` base64 MP3 clips), VVVF traction hum, rail joint clacks, door beeps/hiss, and gender-matched commuter speech synthesis.
- **Performance Presets**: `Low`, `Balanced` (default), and `High` quality presets with `InstancedMesh` batching and shader precompilation.
- **30 Hz Multiplayer (up to 5 players)**: Pure Node.js RFC-6455 WebSocket server (`server/server.js`, zero npm installs required) with 5 assigned player colors, client-side prediction + reconciliation, smooth 60 FPS remote avatar interpolation, `Respawn`, shared train/weather/NPC state, room chat, InstaLife sync, and WebRTC proximity voice signaling hooks.
- **Explorable PCMC Station Concourse & Neighbourhood**: Ground-level concourse (animated AFC fare gates, TVMs, ticket counter, security scanner, CCTV, glass lift shaft), weathered 3–10 floor Pimpri-Chinchwad buildings with rooftop water tanks/AC units/awnings/shop signs, slow ~5 mph ground traffic, rain FX toggle, and **4 enterable interiors** (`Vaishali Dosa & Cafe`, `Shree Ganesh Kirana`, `PCMC Tech Hub Office`, `Sai Residency Apt 101`).
- **Autonomous NPC AI**: Named commuters and shopkeepers with daily schedules, Utility FSM, perception (sight/hearing), memory/trust, player bump/stare/run/greet (`G`) reactions, NPC-to-NPC chat, rain sheltering, sidewalk clamping, distance-tiered CPU throttling, and smooth blended poses.
- **PuneOS Virtual Smartphone (`P`)**: 19 interactive apps (`TubePlay` local clip preview, `Search`, `Browser`, `GPT Chat`/`Claude AI`/`Gemini AI` offline simulators, `InstaLife`, `SnapPic`, `Puneify` background music synth, `Camera` → `Gallery` live canvas capture, `Messages`, `Phone`, `Maps` zone teleports, `Calendar`, `Notes`, `Calc`, `Settings`, `Pune Store` install/uninstall/storage/permissions).

## Controls
- `W` / `S` or `↑` / `↓`: Power / Brake (Cab/Outside) · Walk Forward / Back (Walk)
- `A` / `D` or `←` / `→`: Walk Strafe
- `Q` / `E`: Step Master Controller Notches (Cab) · Sit / Stand (Walk)
- `Space`: Brake · `C`: Cycle Camera (`CAB` / `OUTSIDE` / `WALK`) · `H`: Horn · `V`: Wipers · `P`: PuneOS Phone · `G`: Greet Nearest NPC · `R`: Depart Early

## Run Multiplayer Server + Client on Your Laptop
Zero external npm dependencies are required (Node.js 18+):
```bash
git clone https://github.com/imgoingtodiein2027/pune-metro-driver.git
cd pune-metro-driver
# Single process (laptop / LAN, quick start):
node server/server.js

# Multi-core cluster (room-affinity hash router, auto-restart workers for 5,000+ CCU):
node server/cluster.js
```
Then open **http://localhost:8080** in your browser. Click **Multi → New Room → Copy Invite Link** to share a `?room=PCMC-XXXX` link (up to **5 players per room**).

### Always-Online 24/7 Production Hosting & Load Benchmark
GitHub Pages hosts only static client HTML/JS. To keep the multiplayer server online 24/7 for players worldwide, deploy `server/` to a persistent Node/Docker host (Cloud Run, Fly.io, Railway, Render, or a VPS behind HTTPS/`wss://`):
- **Docker**: `server/Dockerfile` (`CMD ["node", "server/cluster.js"]`)
- **PM2 (VPS auto-restart)**: `pm2 start server/ecosystem.config.cjs`
- **Load benchmark**: `MAX_PER_IP=2000 QUIET=1 node server/cluster.js` then `node server/bench.js 100 5 8080 3`

### Measured Benchmark (VM, 4 Workers, Compact Tuples)
- **500 real WebSocket clients (100 rooms × 5)** connected in `785 ms` (`0` errors)
- **9,194 msg/s** sustained, `maxWorkerTickP95Ms: 3.46 ms` (out of `33.3 ms` 30 Hz budget)
- **`~100 KB` live RAM delta/player** (`160.8 MB` RSS total across 4 workers vs `111 MB` idle baseline)
- **`~16.9 KB/s/player` egress** when all 500 clients move simultaneously with 10 Hz NPC sync (`~74 MB/s` / `592 Mbps` projected at 5,000 simultaneously active players — plan a `1 Gbps` port for peak load!)

## Note on Static Hosting & Offline Fallbacks
- Playing directly on GitHub Pages runs in offline single-player mode unless connected to a running `server/server.js` / `server/cluster.js` WebSocket URL (`ws://localhost:8080` locally or a hosted `wss://` server).
- `TubePlay` uses a local canvas clip preview, AI chat apps (`GPT Chat`, `Claude AI`, `Gemini AI`) run offline local simulators with no exposed API keys, and `Pune Store` manages built-in PuneOS web apps.

## Build
```bash
python3 build.py
```
Runs `node --check` on every source module in `src/` and bundles the self-contained `index.html` and `Pune Metro Driver v6.html`.
