#!/usr/bin/env python3
"""Bundle modular Pune Metro Driver v6 sources into standalone self-contained HTML."""
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")

JS_FILES = [
    os.path.join(SRC, "data.js"),
    os.path.join(SRC, "spatial_math.js"),
    os.path.join(ROOT, "paf_data.js"),
    os.path.join(SRC, "audio.js"),
    os.path.join(SRC, "pbr_materials.js"),
    os.path.join(SRC, "engine3d.js"),
    os.path.join(SRC, "npc.js"),
    os.path.join(SRC, "npc_ai.js"),
    os.path.join(SRC, "train.js"),
    os.path.join(SRC, "pcmc_city.js"),
    os.path.join(SRC, "pune_openworld.js"),
    os.path.join(SRC, "pune_full_catalog.js"),
    os.path.join(SRC, "pune_osm_loader.js"),
    os.path.join(ROOT, "vendor", "GLTFLoader.js"),
    os.path.join(SRC, "physics_vehicles.js"),
    os.path.join(SRC, "blender_assets.js"),
    os.path.join(SRC, "world_anim.js"),
    os.path.join(SRC, "world.js"),
    os.path.join(SRC, "pune_map_data.js"),
    os.path.join(SRC, "minimap_radar.js"),
    os.path.join(SRC, "net.js"),
    os.path.join(SRC, "net_colyseus.js"),
    os.path.join(SRC, "webrtc_calls.js"),
    os.path.join(SRC, "puneos.js"),
    os.path.join(SRC, "platform_input.js"),
    os.path.join(SRC, "game.js"),
    os.path.join(SRC, "ui.js"),
]

for jf in JS_FILES:
    res = subprocess.run(["node", "--check", jf], capture_output=True, text=True)
    if res.returncode != 0:
        print(f"SYNTAX ERROR in {jf}:\n{res.stderr}", file=sys.stderr)
        sys.exit(1)

css = (
    open(os.path.join(SRC, "styles.css"), encoding="utf-8").read()
    + "\n\n"
    + open(os.path.join(SRC, "puneos.css"), encoding="utf-8").read()
    + "\n\n"
    + open(os.path.join(SRC, "platform_mobile.css"), encoding="utf-8").read()
)
js_bundle = "\n\n".join(open(jf, encoding="utf-8").read() for jf in JS_FILES)

HTML_TEMPLATE = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Pune Metro Driver · Realistic 3D Simulator</title>
  <meta name="description" content="Realistic 3D Pune Metro Driver & Passenger Simulator across Purple, Aqua, and Pink Lines with ATC signals, live timetable, and trilingual PA.">
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%238a3fae'/%3E%3Cpath d='M16 18h32l4 24H12z' fill='%23f2f1ea'/%3E%3Crect x='20' y='22' width='10' height='10' rx='2' fill='%23182430'/%3E%3Crect x='34' y='22' width='10' height='10' rx='2' fill='%23182430'/%3E%3Crect x='14' y='44' width='36' height='4' rx='2' fill='%23f4249a'/%3E%3C/svg%3E">
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <style>
{css}
  </style>
</head>
<body>
  <div class="app">
    <div class="shell" id="shell">
      <canvas id="c"></canvas>

      <div class="hud">
        <!-- Top HUD Strip -->
        <div class="hud-top">
          <div class="hud-cluster">
            <div class="glass-pill line-badge">
              <span class="line-dot" id="lineDot" style="color:#8a3fae;background:#8a3fae"></span>
              <span id="lineLabel">Purple Line 1</span>
            </div>
            <div class="glass-pill stat-stack">
              <span class="stat-label">Next Stop</span>
              <span class="stat-val" id="nextStop">PCMC</span>
            </div>
            <div class="glass-pill stat-stack">
              <span class="stat-label">Clock</span>
              <span class="stat-val num" id="clockVal">12:00</span>
            </div>
          </div>

          <div class="hud-center-top">
            <div class="sig-pill">
              <span class="sig-lamp" id="sigLamp"></span>
              <span class="num" id="sigText">LIM 80</span>
            </div>
            <div class="pa-pill" id="paPill">PA · PURPLE</div>
            <div class="fps-badge vram-monitor" id="fpsBadge">60 FPS</div>
          </div>

          <div class="hud-cluster">
            <button class="hud-btn" id="btnCam" type="button">CAM: CAB</button>
            <button class="hud-btn active" id="btnPA" type="button">PA: ON</button>
            <button class="hud-btn" id="btnAtlas" type="button">Atlas</button>
            <button class="hud-btn" id="btnPhone" type="button">Phone<span class="hud-badge" id="phoneBadge" hidden>0</span></button>
            <button class="hud-btn" id="btnRespawn" type="button">Respawn</button>
            <button class="hud-btn accent2" id="btnMulti" type="button">Multi</button>
            <button class="hud-btn" id="btnMap" type="button">Map</button>
            <button class="hud-btn" id="btnStats" type="button">Stats</button>
            <button class="hud-btn" id="btnSettings" type="button">Quality</button>
            <button class="hud-btn" id="btnMenu" type="button">Lines</button>
            <span class="hud-btn" id="driverRankBadge" style="pointer-events:none;background:rgba(138,63,174,.28);border-color:rgba(168,85,247,.5);font-size:10.5px">0 XP · Trainee</span>
          </div>
        </div>

        <!-- Middle Toast & Approach Stop Guide -->
        <div class="hud-mid">
          <div class="msg" id="msg"></div>
          <div id="quickStartPill" style="display:none;margin-top:6px;padding:7px 12px;border-radius:999px;background:rgba(12,15,24,.78);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(8px);color:#eef2f7;font-size:11.5px;align-items:center;gap:10px;pointer-events:auto;max-width:92vw">
            <span><b>Quick Start:</b> Drive &amp; stop at next station · Press <b>[E]</b> at Lift for Street · <b>[V]</b> Vehicle · <b>[P]</b> PuneOS</span>
            <button id="quickStartDismiss" type="button" style="background:rgba(255,255,255,.12);border:0;color:#fff;border-radius:999px;padding:2px 8px;cursor:pointer;font-size:11px">Got it</button>
          </div>
          <div class="stop-guide" id="stopGuide" hidden>
            <div class="stop-guide-head">
              <span>PLATFORM STOP TARGET</span>
              <span class="num" id="stopDist">120 m to STOP</span>
            </div>
            <div class="stop-track">
              <div class="stop-zone"></div>
              <div class="stop-perfect"></div>
              <div class="stop-needle" id="stopNeedle" style="left:10%"></div>
            </div>
          </div>
        </div>

        <!-- Bottom HUD Strip -->
        <div class="hud-bottom">
          <div class="hud-bottom-main">
            <div class="telemetry-card">
              <div class="speed-block">
                <span class="speed-num num" id="speedVal">0</span>
                <span class="speed-unit">KM/H</span>
              </div>
              <div class="notch-pill num" id="notchVal">N</div>
              <div class="stat-stack">
                <span class="stat-label">On Board</span>
                <span class="stat-val num" id="loadVal">140/975</span>
              </div>
              <div class="stat-stack" id="scorePill" hidden>
                <span class="stat-label">Score</span>
                <span class="stat-val num" id="scoreVal" style="color:var(--accent-2)">0</span>
              </div>
            </div>

            <div class="ctrl-dock" id="ctrlDock"></div>
          </div>

          <div class="rail-wrap">
            <div class="rail-head">
              <span id="railLabel">Station 1 of 13</span>
              <span id="railMeta">PCMC → Swargate</span>
            </div>
            <div class="rail" id="rail">
              <div class="rail-fill" id="railFill"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Smartphone Timetable Widget (Passenger Mode) -->
      <div class="phone-card" id="phoneCard" hidden>
        <div class="phone-notch"></div>
        <div id="phoneBody"></div>
      </div>

      <!-- Start Overlay -->
      <div class="overlay" id="startOverlay">
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <div class="eyebrow">Maha Metro · Realistic 3D Simulator</div>
              <h2>Pune Metro Driver &amp; Ride</h2>
            </div>
          </div>
          <p class="muted-text">Drive the 3-coach Titagarh train from the cab with ATC limits &amp; station precision scoring, or walk platforms and coaches as a passenger on live timetables.</p>
          <div class="scroll-list" id="startLines" style="gap:8px"></div>
          <div class="setting-row" style="margin:6px 0 10px">
            <span>Choose Character</span>
            <div class="seg-group">
              <button class="seg-btn active" data-avatar="male" type="button">Male</button>
              <button class="seg-btn" data-avatar="female" type="button">Female</button>
            </div>
          </div>
          <div class="btn-row">
            <button class="btn-pill teal" id="btnStartDrive" type="button">Quick Drive (Purple Cab)</button>
            <button class="btn-pill" id="btnStartMap" type="button">Live 3-Line Map</button>
          </div>
        </div>
      </div>

      <!-- Line & Station Selector Modal -->
      <div class="overlay" id="metroOverlay" hidden>
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <div class="eyebrow">Select Line &amp; Station</div>
              <h2>Pune Metro Timetable</h2>
            </div>
            <button class="close-btn" data-close type="button">Close ✕</button>
          </div>
          <div class="btn-row" id="metroTabs"></div>
          <div class="btn-row">
            <button class="btn-pill" id="metroDirBtn" type="button">Direction ⇄</button>
            <button class="btn-pill teal" id="metroDriveBtn" type="button">Drive This Line (Cab)</button>
          </div>
          <div class="scroll-list" id="metroList" style="max-height:48vh"></div>
        </div>
      </div>

      <!-- Live 3-Line Network Map Modal -->
      <div class="overlay" id="mapOverlay" hidden>
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <div class="eyebrow">Live Dispatch</div>
              <h2>All 3 Pune Metro Lines</h2>
            </div>
            <button class="close-btn" data-close type="button">Close ✕</button>
          </div>
          <canvas id="mapCanvas" width="800" height="860" style="width:100%;height:auto;background:#0c0f18;border-radius:12px"></canvas>
          <div class="scroll-list" id="mapSummary" style="gap:6px"></div>
        </div>
      </div>

      <!-- Ridership Stats Modal -->
      <div class="overlay" id="statsOverlay" hidden>
        <div class="panel-card" style="max-width:420px">
          <div class="panel-head">
            <div>
              <div class="eyebrow">Weekday Demand Profile</div>
              <h2>Ridership &amp; Coach Load</h2>
            </div>
            <button class="close-btn" data-close type="button">Close ✕</button>
          </div>
          <div id="statsGrid" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:13px"></div>
          <canvas id="statsCanvas" width="360" height="150" style="width:100%;height:auto;border-radius:10px"></canvas>
        </div>
      </div>

      <!-- Quality, Time & Audio Settings Modal -->
      <div class="overlay" id="settingsOverlay" hidden>
        <div class="panel-card" style="max-width:480px">
          <div class="panel-head">
            <div>
              <div class="eyebrow">Performance, VRAM Scaler &amp; Realism</div>
              <h2>Graphics &amp; Character</h2>
            </div>
            <button class="close-btn" data-close type="button">Close ✕</button>
          </div>
          <div class="setting-row">
            <span>Player Character</span>
            <div class="seg-group">
              <button class="seg-btn active" data-avatar="male" type="button">Male</button>
              <button class="seg-btn" data-avatar="female" type="button">Female</button>
              <button class="seg-btn" id="btnFaceZoom" type="button">Face Close-Up</button>
            </div>
          </div>
          <div class="setting-row" style="flex-wrap:wrap;gap:6px">
            <span>Skin Melanin Tone</span>
            <div class="swatch-row" id="melaninSwatches"></div>
          </div>
          <div class="setting-row" style="flex-wrap:wrap;gap:6px">
            <span>Graphics Quality</span>
            <div class="seg-group" style="flex-wrap:wrap">
              <button class="seg-btn" data-qual="low" type="button">Low</button>
              <button class="seg-btn" data-qual="balanced" type="button">Balanced</button>
              <button class="seg-btn" data-qual="high" type="button">High</button>
              <button class="seg-btn" data-qual="ultra" type="button">Ultra</button>
              <button class="seg-btn" data-qual="cinematic" type="button">Cinematic</button>
            </div>
          </div>
          <div id="qualDetails" class="muted-text" style="font-size:11px;margin:-4px 0 8px;line-height:1.45">Shadow 1024 · GI Bounce · AO · FXAA · Stream Pool 64 MB</div>
          <div class="setting-row" style="flex-wrap:wrap;gap:6px">
            <span>Auto VRAM Budget</span>
            <div class="seg-group" style="flex-wrap:wrap">
              <button class="seg-btn" data-vram="0" type="button">Auto</button>
              <button class="seg-btn" data-vram="128" type="button">128M</button>
              <button class="seg-btn" data-vram="256" type="button">256M</button>
              <button class="seg-btn" data-vram="512" type="button">512M</button>
              <button class="seg-btn" data-vram="1024" type="button">1G</button>
              <button class="seg-btn" data-vram="2048" type="button">2G</button>
            </div>
          </div>
          <div class="setting-row">
            <span>Time of Day</span>
            <div class="seg-group">
              <button class="seg-btn" data-time="live" type="button">Live</button>
              <button class="seg-btn" data-time="dawn" type="button">Dawn</button>
              <button class="seg-btn" data-time="day" type="button">Day</button>
              <button class="seg-btn" data-time="dusk" type="button">Dusk</button>
              <button class="seg-btn" data-time="night" type="button">Night</button>
            </div>
          </div>
          <div class="setting-row">
            <span>Sim Speed</span>
            <div class="seg-group">
              <button class="seg-btn" data-warp="1" type="button">1×</button>
              <button class="seg-btn" data-warp="5" type="button">5×</button>
              <button class="seg-btn" data-warp="20" type="button">20×</button>
            </div>
          </div>
          <div class="setting-row">
            <span>Train &amp; Motor SFX</span>
            <button class="hud-btn" id="setSfxBtn" type="button">ON</button>
          </div>
          <div class="setting-row">
            <span>Commuter Voices (Gendered)</span>
            <button class="hud-btn active" id="setNpcVoiceBtn" type="button">ON</button>
          </div>
          <div class="setting-row" style="border-bottom:none">
            <span>FPS / VRAM Monitor</span>
            <button class="hud-btn active" id="setFpsBtn" type="button">VISIBLE</button>
          </div>
          <div style="border-top:1px solid rgba(255,255,255,.12);margin:8px 0 6px;padding-top:8px">
            <div class="eyebrow" style="margin-bottom:4px">Universal Input · PC / Mobile / Gamepad</div>
            <div class="setting-row" style="flex-wrap:wrap;gap:6px">
              <span>Input Mode</span>
              <div class="seg-group" style="flex-wrap:wrap">
                <button class="seg-btn" data-imode="auto" type="button">Auto</button>
                <button class="seg-btn" data-imode="pc" type="button">PC</button>
                <button class="seg-btn" data-imode="mobile" type="button">Mobile</button>
                <button class="seg-btn" data-imode="gamepad" type="button">Gamepad</button>
              </div>
            </div>
            <div id="inputCapsInfo" class="muted-text" style="font-size:10.5px;margin:-2px 0 6px">Detecting device capabilities…</div>
            <div id="inputToggles" style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px"></div>
            <div id="inputSliders" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:10.5px;margin-bottom:6px"></div>
            <div id="keybindGrid" style="display:flex;flex-wrap:wrap;gap:4px"></div>
          </div>
          <p class="muted-text" style="font-size:11px">Note: WebGL uses FXAA / TAA+RCAS sharpening rather than native GPU DLSS/FSR2 plugins. Mobile HUD supports safe-area insets, Portrait menus &amp; Landscape play.</p>
        </div>
      </div>

      <!-- Open-World Pune + PCMC Atlas & Asset Registry Modal -->
      <div class="overlay" id="atlasOverlay" hidden>
        <div class="panel-card" style="max-width:640px">
          <div class="panel-head">
            <div>
              <div class="eyebrow">Open-World Free Roam · 2560 × 2560 m</div>
              <h2>Pune &amp; PCMC City Atlas</h2>
            </div>
            <button class="close-btn" data-close type="button">Close ✕</button>
          </div>
          <div class="btn-row" id="atlasTabs" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">
            <button class="btn-pill teal" data-atab="zones" type="button">7 Regions</button>
            <button class="btn-pill" data-atab="localities" type="button">149 Localities</button>
            <button class="btn-pill" data-atab="categories" type="button">233 Asset Types</button>
            <button class="btn-pill" data-atab="landmarks" type="button">18 Landmarks</button>
            <button class="btn-pill" data-atab="rail" type="button">7 Railway Stns</button>
            <button class="btn-pill" data-atab="shops" type="button">Shops &amp; Nightlife</button>
            <button class="btn-pill" data-atab="roads" type="button">Major Roads</button>
            <button class="btn-pill" data-atab="sources" type="button">OSM &amp; Sources</button>
          </div>
          <input id="atlasSearchInp" type="text" placeholder="Search any Pune / PCMC locality or business (e.g. Baner, Laxmi Road, Brewery, Hospital)…" style="width:100%;margin-bottom:8px;padding:7px 10px;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.16);font-size:12px" hidden>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
            <label class="hud-btn accent2" style="cursor:pointer">
              Import OSM JSON
              <input id="osmFileInp" type="file" accept=".json,.geojson" hidden>
            </label>
            <span id="osmImportStatus" class="muted-text" style="font-size:11px">Loading real OpenStreetMap chunks (© OpenStreetMap contributors, ODbL 1.0)…</span>
          </div>
          <div class="scroll-list atlas-grid" id="atlasList" style="max-height:46vh"></div>
          <p class="muted-text" style="font-size:11px;margin-top:8px">Combines real OpenStreetMap roads/buildings/bus stops (PCMC, Shivajinagar, Old Pune) with procedural 149-locality Pune+PCMC open-world hubs, 18 landmarks, and 233 building/business classes.</p>
        </div>
      </div>

      <!-- Multiplayer (30 Hz WebSocket, up to 5 players) & PCMC Zone Travel Modal -->
      <div class="overlay" id="multiOverlay" hidden>
        <div class="panel-card" style="max-width:480px">
          <div class="panel-head">
            <div>
              <div class="eyebrow">30 Hz Authoritative WebSocket · Max 100 Players</div>
              <h2>Multiplayer &amp; PCMC World</h2>
            </div>
            <button class="close-btn" data-close type="button">Close ✕</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
            <input id="mpName" class="pos-input" type="text" placeholder="Your name" value="Rider" maxlength="20" style="padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.16)">
            <input id="mpRoom" class="pos-input" type="text" placeholder="Room code" value="PCMC-1" maxlength="16" style="padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.16)">
          </div>
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin-bottom:4px">Party Mode</div>
          <div class="btn-row" id="mpModeBtns" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
            <button class="hud-btn" data-mode="duo" type="button">Duo (2)</button>
            <button class="hud-btn" data-mode="trio" type="button">Trio (3)</button>
            <button class="hud-btn" data-mode="squad4" type="button">Squad (4)</button>
            <button class="hud-btn active" data-mode="squad" type="button">Squad+ (5)</button>
          </div>
          <input id="mpUrl" type="text" placeholder="WS URL (blank = auto ws://localhost:8080)" style="width:100%;margin-bottom:8px;padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.16)">
          <div class="btn-row" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
            <button class="btn-pill teal" id="mpConnectBtn" type="button">Connect Server</button>
            <button class="btn-pill" id="mpColyseusBtn" type="button" style="background:rgba(138,63,174,.35);border-color:#a855f7">Colyseus 0.18</button>
            <button class="btn-pill" id="mpNewRoomBtn" type="button">New Room</button>
            <button class="btn-pill" id="mpCopyLinkBtn" type="button">Copy Invite Link</button>
            <button class="btn-pill" id="mpRespawnBtn" type="button">Respawn</button>
            <button class="btn-pill" id="mpWeatherBtn" type="button">Weather: Clear</button>
            <button class="btn-pill" id="mpMicBtn" type="button" title="Toggle microphone for live voice chat">Mic: Off</button>
            <button class="btn-pill" id="mpSpeakerBtn" type="button" title="Toggle speaker output for live voice chat">Speaker: On</button>
          </div>
          <audio id="mpRemoteAudio" autoplay playsinline style="display:none"></audio>
          <div id="mpStatus" class="muted-text" style="font-size:12px;margin-bottom:8px">Offline single-player mode · Max 100 players/server · Run <code>node server/server.js</code> or Colyseus 0.18 (<code>:2567</code>).</div>
          <div id="mpPlayersHdr" style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin-bottom:4px">Connected Players (Squad+ · max 5)</div>
          <div id="mpPlayers" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;font-size:12px"></div>
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin-bottom:4px">Explore PCMC Neighbourhood &amp; Interiors</div>
          <div class="btn-row" id="mpZones" style="flex-wrap:wrap;gap:6px;margin-bottom:10px">
            <button class="hud-btn" data-zone="platform" type="button">Platform</button>
            <button class="hud-btn" data-zone="concourse" type="button">Concourse</button>
            <button class="hud-btn" data-zone="street" type="button">Street</button>
            <button class="hud-btn" data-zone="restaurant" type="button">Dosa Cafe</button>
            <button class="hud-btn" data-zone="grocery" type="button">Kirana</button>
            <button class="hud-btn" data-zone="office" type="button">Office</button>
            <button class="hud-btn" data-zone="apartment" type="button">Apt 101</button>
          </div>
          <div id="mpChatLog" style="max-height:110px;overflow:auto;background:rgba(0,0,0,.28);border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:8px;font-size:12px;margin-bottom:8px"></div>
          <div style="display:flex;gap:6px">
            <input id="mpChatInp" type="text" placeholder="Chat with nearby players…" maxlength="200" style="flex:1;padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.16)">
            <button class="btn-pill teal" id="mpChatSend" type="button">Send</button>
          </div>
        </div>
      </div>

      <!-- End of Line Motorman Scorecard -->
      <div class="overlay" id="endOverlay" hidden>
        <div class="panel-card" style="text-align:center">
          <div class="eyebrow" id="endTitle">Terminated at Swargate</div>
          <div class="grade" id="gradeVal">S</div>
          <h2 id="gradeTitle" style="margin:0">Master Motorman</h2>
          <p class="muted-text">Total Score <b class="num" id="finalScore">0</b> pts · Run Time <span class="num" id="finalTime">0:00</span></p>
          <div class="results" id="resultsList"></div>
          <div class="btn-row">
            <button class="btn-pill teal" id="btnRestartShift" type="button">Drive Again</button>
            <button class="btn-pill" id="btnEndMenu" type="button">Choose Line</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <script>
{js_bundle}

// Boot application
(function() {{
  var game = window.PM_GAME.initGame();
  window.PM_UI = window.PM_UI_INIT(game);
}})();
  </script>
</body>
</html>
"""

for out_name in ("index.html", "Pune Metro Driver v6.html"):
    out_path = os.path.join(ROOT, out_name)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(HTML_TEMPLATE)
    print(f"Built {out_path} ({len(HTML_TEMPLATE) / 1024:.1f} KB)")
