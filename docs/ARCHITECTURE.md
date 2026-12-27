# Architecture & Technical Reference

This document details the runtime architecture, real-time multiplayer protocol, 3D rendering pipeline, and optimization strategy behind **SKYBOUND – The Great Kite Festival**.

## 1. High-Level Architecture

SKYBOUND runs as a single full-stack Node.js process serving both the React/Three.js client and the authoritative Socket.IO game server on the same origin and port (`PORT`, default `3000`).

```text
+-------------------------------------------------------------------+
|                     Browser Client (React 19)                     |
|                                                                   |
|  +-----------------------+    +--------------------------------+  |
|  | App.tsx UI Shell      |    | SkyboundEngine (Three.js)      |  |
|  | - Start Menu / Lobby  |    | - GLSL sunset sky dome         |  |
|  | - Kite Studio modal   |    | - Animated havelis & skyline   |  |
|  | - Daily Hub & streaks |    | - Village courtyard & bonfires |  |
|  | - Touch D-Pad/Joystick|    | - Kite physics & billowing     |  |
|  | - HUD & victory view  |    | - Stars, rings, storms, bursts |  |
|  +-----------+-----------+    +---------------+----------------+  |
|              |                                |                   |
|              +---- socket.io-client ----------+                   |
+------------------------------+------------------------------------+
                               |
                      WebSocket / HTTP Polling
                        (same origin, port 3000)
                               |
+------------------------------v------------------------------------+
|              Express + Socket.IO Server (server.ts)               |
|                                                                   |
|  - GET  /api/health        Health probe                           |
|  - GET  /api/rooms         Open public lobby directory            |
|  - 20 Hz Simulation Tick   Collectibles, storm hazards, rings,    |
|                            star showers, golden kite & timer      |
|  - Room & Host Manager     Codes, 2-4 players, solo, migration    |
|  - Input Sanitizer         Clamps coordinates, styles & strings   |
|  - Static Asset Server     Serves Vite production bundle (dist/)  |
+-------------------------------------------------------------------+
```

## 2. Shared Contract (`src/shared/protocol.ts`)

Both `server.ts` and the client import shared types, validation constants, and kite customization definitions from `src/shared/protocol.ts` to prevent protocol drift:

- **Match Phases**: `'lobby' | 'countdown' | 'playing' | 'ended'`
- **Kite Styles**: 6 preset themes (`saffron`, `peacock`, `magenta`, `marigold`, `crimson`, `indigo`)
- **Kite Patterns**: `sunburst`, `bandhani`, `stripes`, `patchwork`, `lotus`, `waves`
- **Kite Emblems**: `none`, `sun`, `peacock`, `lotus`, `star`, `crown`
- **Quality Levels**: `'low' | 'medium' | 'high'`

## 3. REST & Socket.IO Event Contract

### HTTP Endpoints

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Lightweight uptime check |
| `/api/rooms` | `GET` | Returns public joinable rooms (`phase === 'lobby'`, player count, host name) |

### Client -> Server Socket Events

| Event | Payload | Behavior |
| :--- | :--- | :--- |
| `room:create` | `{ name, kiteStyle, kiteCustom, solo, dailyModifier? }` | Creates a room (or instant solo match with optional daily modifier) |
| `room:join` | `{ roomCode, name, kiteStyle, kiteCustom }` | Joins an existing room (up to 4 players) |
| `room:style` | `{ kiteStyle }` | Updates player preset kite style inside lobby |
| `room:custom` | `{ kiteCustom }` | Broadcasts live Kite Studio customization changes |
| `room:start` | — | Host starts the countdown & match |
| `room:rematch` | — | Host (or solo player) resets the room for a new round |
| `room:leave` | — | Leaves the room gracefully and triggers host migration if needed |
| `player:update` | `Partial<PlayerInputUpdate>` | Streams clamped position, attitude, and boost state |
| `player:collectPulse` | — | Triggers the area collect magnet wave around the player's kite |

### Server -> Client Socket Events

| Event | Payload | Behavior |
| :--- | :--- | :--- |
| `room:state` | `RoomSnapshot` | 20 Hz synchronized snapshot of players, timer, collectibles, rings, storms, and shower state |
| `score:event` | `ScoreEventPayload` | Score delta notification (`star`, `shower`, `golden`, `boost`, `storm`), combo, and world position |
| `player:pulse` | `{ playerId, x, y, z }` | Triggers visual magnet pulse wave on all connected clients |
| `match:banner` | `MatchBannerPayload` | Timed HUD announcements (e.g., Star Shower, Golden Kite, Final Seconds) |

## 4. 3D Scene & Procedural Asset Pipeline

To avoid heavy external downloads and ensure fast, reliable loading on any host, every texture and sound is generated procedurally at runtime:

- **`src/game/textures.ts`**: Synthesizes 512x512 Rajasthani haveli facades (cusped arches, painted shutters, dentil brackets, balconies, torans, marigold garlands), patang kite fabric patterns & emblems, Rangoli/Kolam courtyard art, soft glows, flame sprites, and cloud puffs via HTML5 Canvas (`THREE.CanvasTexture`).
- **`src/game/environment.ts`**: Renders the GLSL sunset-to-twilight sky dome, 30 detailed hero havelis with animated dusk window shimmer, billowing awnings, flowing silk banners, spinning brass pinwheels, swinging *jharokha* lanterns, catenary-swaying bunting cords & bulbs, 240 outer skyline blocks, soaring bird flocks (flap burst + glide), multi-frequency gusting flags, and 180 instanced distant kites.
- **`src/game/festivalVillage.ts`**: Builds the Makar Sankranti / Pongal / Bhogi courtyard below the flight arena with Rangoli mandala, Bhogi bonfire, boiling Pongal pots with sweet rice foam & wind-drifting steam, sugarcane bundles, banana plantain trees, decorated Mattu Pongal cows with animated head bobs & tail wags, peacocks, toran arches, and villagers.
- **`src/game/skylineAtmosphere.ts`**: Places 17 animated Lohri/Sankranti rooftop bonfires with wind-leaning flames, batched rising embers, and flickering warm lights, plus collision-checked street market stalls with rippling canopies, swinging lanterns, overhead bazaar fairy lights, and instanced festival crowds.
- **`src/game/kiteMesh.ts`**: Constructs each player's diamond *patang* with bamboo spine (*tadda*) and bow (*kaman*), vertex-billowing silk sail, multi-segment flowing tail/streamers, and catenary *manjha* string tethered to rooftop spools.
- **`src/game/audio.ts`**: Generates speed/altitude-modulated wind ambience, warm distant festival crowd wash, kite flutter, pentatonic star chimes, boost whooshes, storm thunder, and celebration fireworks via the Web Audio API.

## 5. Performance & Mobile Engineering

- **Instanced Geometry**: Outer skyline blocks (240), distant kites (180), bunting flags, birds, embers, and street crowds use `THREE.InstancedMesh` / batched `THREE.Points` to minimize draw calls.
- **Strict Point Light Budget**: Maximum **5 dynamic `PointLight`s** (1 courtyard bonfire + 4 anchor rooftop fires) to preserve smooth FPS on mobile GPUs and software WebGL.
- **Zero Per-Frame Allocations**: Hot animation loops reuse pre-allocated `THREE.Matrix4`, `THREE.Vector3`, `THREE.Quaternion`, `THREE.Euler`, `THREE.Color`, and typed arrays.
- **Responsive Quality Tiers**: Auto-detects mobile hardware and lets players switch between `low`, `medium`, and `high` quality presets in Settings.
- **Touch Controls**: Detects phones and tablets (`(pointer: coarse)`, `ontouchstart`, `maxTouchPoints`, viewport width) and provides:
  - Default **Left / Right / Up / Down** directional arrow pad (`TouchDPad.tsx`) with 8-way slide-to-steer diagonals.
  - Optional **Virtual Joystick** (`VirtualJoystick.tsx`) toggleable in Settings.
  - **Double-tap open sky to boost** (`320ms` window, `72px` radius, `1.15s` burst or hold second tap to sustain).
  - Dedicated radial **Boost** and magnet **Pull** buttons with pointer capture so simultaneous steering + boosting works seamlessly.

## 6. Progression & Persistence

`src/game/progression.ts` persists player profile data cleanly in browser `localStorage` with zero external database setup required:

- Saved flyer name & custom Kite Studio configuration
- Touch steering preference (`dpad` / `joystick`)
- Daily Challenge completion status & rotating sky modifiers
- 7-day consecutive login streak counter & claim history
- 8 festival achievement badges & earned coin balance / flyer rank title
