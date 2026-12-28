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

## Controls
- `W` / `S` or `↑` / `↓`: Power / Brake (Cab/Outside) · Walk Forward / Back (Walk)
- `A` / `D` or `←` / `→`: Walk Strafe
- `Q` / `E`: Step Master Controller Notches (Cab) · Sit / Stand (Walk)
- `Space`: Brake · `C`: Cycle Camera (`CAB` / `OUTSIDE` / `WALK`) · `H`: Horn · `V`: Wipers · `P`: Phone · `R`: Depart Early

## Build
```bash
python3 build.py
```
Runs `node --check` on every source module in `src/` and bundles the self-contained `index.html` and `Pune Metro Driver v6.html`.
