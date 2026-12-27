# SKYBOUND – The Great Kite Festival

A real-time 3D multiplayer Indian Makar Sankranti kite festival game built with **Three.js**, **React**, **Node.js / Express**, and **Socket.IO**. Soar across sunlit Indian rooftops, ride thermal wind boost rings, dodge thunderclouds, collect glowing festival stars and golden kite rewards, and compete with up to 4 players in a dramatic 3-minute sunset match ending in live fireworks.

## Highlights

- **Makar Sankranti 3D World**: Blue-to-golden GLSL sunset sky dome that gradually transitions toward twilight, sunlit volumetric clouds, detailed Indian havelis/rooftops with arched jharokha facades, parapet terraces, water tanks, chhatri domes, bunting garlands, warm string lights, soaring bird flocks, 180 instanced distant kites, and wind particles.
- **Composite 3D Diamond Kites & Physics**: Six vibrant procedural patang silk fabric textures with bamboo spine (*tadda*) and bow (*kaman*), vertex-animated wind billowing, flowing multi-segment tail ribbons, catenary *manjha* strings tethered to rooftop spools, and smooth aerodynamic banking/climbing/wind drift.
- **Authoritative 2–4 Player Multiplayer**: Express + Socket.IO server managing room creation/joining, open room discovery, 20 Hz synchronized simulation, smooth remote interpolation, floating nameplates, combo multipliers (up to 5x), wind boost rings, moving storm clouds, bonus star showers, golden kite rewards, and graceful disconnection/host migration.
- **Kite Studio Customizer**: Personalize your kite before joining or inside a multiplayer lobby with 6 fabric patterns, 6 festival emblems, custom primary/secondary sail colors, and matching flowing tail & side streamer ribbons synced live to all players.
- **Daily Challenge, Streak Bonuses & Achievements**: Rotating daily sky modifiers (High Winds, Golden Rush, Star Fiesta, Storm Surge, Extra Thermals), a 7-day consecutive login bonus calendar, and 8 claimable festival achievement badges with coin rewards and flyer rank titles.
- **Solo Practice Mode**: Jump straight into a full 3-minute sunset run even when flying alone.
- **Mobile-First Controls**: Ergonomic virtual joystick, radial energy Boost button, Collect magnet pulse button, touch-drag camera orbit, portrait/landscape responsiveness, and scroll/zoom locking.
- **Procedural Audio Engine**: Web Audio API wind ambience modulated by speed and altitude, warm distant festival crowd wash, kite flutter, Raag-inspired pentatonic star chimes, boost whooshes, storm thunder, and celebration fireworks — with independent Mute, Ambience, and SFX sliders.
- **Performance Optimization**: Instanced rendering for distant kites, outer skyline blocks, birds, domes, bunting, and flags; smart DPR caps; Low / Medium / High quality presets; zero per-frame object allocations in hot loops; and full software-WebGL pacing safety.

## Controls

| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| Fly Kite | `WASD` or Arrow keys | Bottom-left Virtual Joystick |
| Wind Boost | Hold `Space` (or `Shift`) | Hold `Boost` button (bottom-right) |
| Collect / Interact | Press `E` | Tap `Pull` button (bottom-right) |
| Orbit Camera | Click & drag open sky | Drag open sky |
| Pause & Settings | `P` or `Esc` | Pause button (top-right) |
| Mute / Unmute | `M` | Sound button (top-right) |

## Run Locally

### Prerequisites
- Node.js 20+ (tested on Node 22)
- npm

### Setup & Development
```bash
npm install
npm run dev
```
Open `http://localhost:3000` in two browser tabs (or on a phone on the same Wi-Fi network) to create and join a multiplayer room.

### Production Build
```bash
npm run build
npm start
```
The Express + Socket.IO server automatically serves the compiled client bundle from `dist/` and accepts WebSocket connections on the same port (`PORT`, defaulting to `3000`).

## Deploy Publicly

SKYBOUND runs as a single Node.js service (HTTP + WebSocket on the same port), making deployment simple on platforms that support persistent WebSockets:

1. **Cloud Run / Docker**: Build with `npm run build` and run `npm start`. Ensure `PORT=3000` (or platform-injected `PORT`) and `NODE_ENV=production`.
2. **Render / Railway / Fly.io**:
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Environment variable: `NODE_ENV=production`
   - WebSockets work automatically on the same origin as the web app.

## Project Structure

```
server.ts                     # Express + Socket.IO authoritative game server
src/shared/protocol.ts        # Shared types, constants, kite styles & validation
src/game/textures.ts          # Procedural CanvasTexture generators (kites, facades, glows)
src/game/environment.ts       # Sunset sky shader, rooftops, bunting, clouds, birds, instanced kites
src/game/kiteMesh.ts          # Composite 3D Indian diamond kite, billowing sail, tail & string
src/game/audio.ts             # Procedural Web Audio ambience & SFX engine
src/game/engine.ts            # Three.js renderer, physics, entities, camera & fireworks
src/components/VirtualJoystick.tsx
src/components/SettingsModal.tsx
src/App.tsx                   # React UI shell, lobbies, HUD, touch controls & victory screen
```
