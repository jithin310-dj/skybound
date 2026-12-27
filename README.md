# SKYBOUND – The Great Kite Festival

A real-time 3D multiplayer game celebrating India's harvest and kite festivals — **Makar Sankranti**, **Pongal**, **Bhogi**, and **Lohri** — built with **Three.js**, **React**, **TypeScript**, **Node.js / Express**, and **Socket.IO**.

Soar across sunlit animated Indian rooftops, ride thermal wind boost rings, dodge thunderclouds, collect glowing festival stars and rare golden kites, customize your *patang*, and compete with 2–4 players in a dramatic 3-minute sunset match culminating in live fireworks.

> **Round 2 Submission – Festival-Based Game Development Challenge** (Individual / Solo Entry)
> - **Live Game:** *(Publish via your deployment platform and paste your final public URL here before submitting)*
> - **Architecture & Protocol Docs:** [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
> - **License:** [MIT](./LICENSE)

---

## 1. Project Overview & Objectives

**SKYBOUND** transforms the beloved rooftop tradition of flying *patang* kites during India's winter harvest into an accessible, fast-paced, competitive 3D multiplayer experience playable directly in desktop, mobile, and tablet browsers — with zero downloads or installs required.

### Core Objectives
- **Authentic Cultural Atmosphere:** Capture the warmth, colors, sounds, and community energy of Makar Sankranti, Pongal, Bhogi, and Lohri in a living, animated 3D skyline and street courtyard.
- **Responsive Kite-Flight Feel:** Deliver smooth, aerodynamic kite handling with wind drift, billowing silk sails, flowing tails, and tethered *manjha* strings instead of flat linear movement.
- **Seamless Real-Time Multiplayer:** Allow 2–4 players to create or join rooms effortlessly via short codes or jump immediately into Solo / Daily Challenge mode.
- **True Cross-Device Accessibility:** Work smoothly across desktop keyboards, Android/iOS phones, and tablets with dedicated touch arrow controls, double-tap boost, and adaptive graphics presets.

---

## 2. Festival Theme, Concept & Originality

Every January, communities across India celebrate the sun's northward journey (*Uttarayan*) with skies filled with thousands of vibrant kites, glowing bonfires, overflowing pots of sweet Pongal, decorated cattle, Rangoli/Kolam courtyard art, and bustling street bazaars.

### What Makes SKYBOUND Original
- **Multi-Regional Harvest World:** Rather than a generic skybox, the arena unites rooftop *Uttarayan* kite-flying (Gujarat/Rajasthan havelis & *jharokhas*), South Indian *Pongal* & *Mattu Pongal* courtyard traditions (boiling Pongal pots with overflowing sweet rice foam & steam, Rangoli/Kolam mandala, decorated cows, banana trees, sugarcane bundles), and North Indian *Lohri / Bhogi* winter bonfires (17 animated rooftop fire pits plus the courtyard bonfire with flickering lights and rising embers).
- **Living Wind-Reactive Architecture:** Every hero haveli reacts dynamically to wind gusts and sunset progression — dusk window illumination shimmer, billowing awnings, flowing silk parapet banners, spinning brass rooftop pinwheels, swinging *jharokha* lanterns, catenary-swaying bunting garlands, rippling market stall canopies, and swaying foliage.
- **Tactical Sky Mechanics:** Combines classic kite flying with an **area magnet Pull pulse**, **thermal Wind Boost rings**, **moving Storm Cloud hazards**, **Star Shower events**, rare **Golden Kite chases**, **combo multipliers up to 5x**, and **rotating Daily Challenge sky modifiers**.
- **Zero-Asset Procedural Pipeline:** Every texture (haveli arches, patang silk patterns, emblems, Rangoli, flames, clouds) and sound effect (wind, crowd wash, Raag-inspired pentatonic chimes, thunder, fireworks) is synthesized procedurally in code for instant loading and cohesive art direction.

---

## 3. Game Features & Gameplay Mechanics

### Key Features
- **Authoritative 2–4 Player Multiplayer:** Room creation, shareable room codes, public open-room browser, live lobby sync, 20 Hz simulation tick, smooth remote interpolation, floating player nameplates, live rankings, and graceful disconnection/host migration.
- **Solo Practice & Daily Challenge Modes:** Fly instantly alone in a full 3-minute sunset run, or tackle rotating daily sky modifiers.
- **Kite Studio Customizer:** Design your kite before joining or right inside a lobby with 6 fabric patterns (`sunburst`, `bandhani`, `stripes`, `patchwork`, `lotus`, `waves`), 6 festival emblems (`none`, `sun`, `peacock`, `lotus`, `star`, `crown`), custom primary/secondary sail colors, and matching tail/streamer ribbons synced live to every player.
- **Progression, Streaks & Achievements:** 7-day consecutive login bonus calendar, 8 claimable festival achievement badges, coin rewards, and flyer rank titles stored locally in `localStorage`.
- **Dramatic 3-Minute Sunset Match:** Sky transitions smoothly from sunlit blue-gold to rich twilight, escalating through Star Showers and ending with a winner celebration over live 3D fireworks.
- **Mobile & Tablet-First Controls:** Default **Left / Right / Up / Down** directional arrow pad with 8-way slide-to-steer diagonals, **double-tap anywhere on the sky** to trigger a wind boost burst (hold the second tap to sustain), optional **Virtual Joystick** toggle in Settings, radial energy Boost button, magnet Pull pulse button, and touch-drag camera orbit.
- **Procedural Web Audio Engine:** Speed- and altitude-modulated wind ambience, warm distant festival crowd wash, kite flutter, pentatonic star chimes, boost whooshes, storm thunder, and firework pops with independent Mute, Ambience, and SFX sliders.
- **Adaptive Performance:** Low / Medium / High quality presets, instanced rendering, capped dynamic point-light budget (5 total), and zero per-frame object allocations in animation loops.

### Scoring Guide

| Object / Event | Points | Effect |
| :--- | :---: | :--- |
| Festival Star | `+50` | Scales with active combo multiplier (up to `5x`) |
| Shower Star | `+80` | High-value stars spawned during Star Shower events |
| Golden Kite | `+250` | Rare bonus target with celebratory burst wave |
| Wind Boost Ring | `+35` | Grants speed surge & restores boost energy |
| Storm Cloud | `-40` | Resets combo & shakes camera on collision |

### Controls

| Action | Desktop | Mobile / Tablet |
| :--- | :--- | :--- |
| Fly Kite | `WASD` or Arrow keys | Bottom-left **Left / Right / Up / Down** arrow pad (slide for diagonals) or optional **Joystick** in Settings |
| Wind Boost | Hold `Space` (or `Shift`) | **Double-tap open sky** (hold second tap to sustain) or hold **Boost** button (bottom-right) |
| Collect / Pull Pulse | Press `E` | Tap **Pull** button (bottom-right) |
| Orbit Camera | Click & drag open sky | Drag open sky |
| Pause & Settings | `P` or `Esc` | Pause button (top-right) |
| Mute / Unmute | `M` | Sound button (top-right) |

---

## 4. Technology Stack & Tools

| Layer | Technology | Version |
| :--- | :--- | :--- |
| 3D Graphics & Shaders | Three.js | `^0.188.0` |
| UI Framework | React / React DOM | `^19.0.1` |
| Language | TypeScript | `^7.0.2` |
| Build Tool & Bundler | Vite + esbuild | `^8.3.0` / `^0.25.0` |
| Styling | Tailwind CSS | `^4.3.3` |
| Icons | Lucide React | `^0.546.0` |
| Backend Server | Node.js + Express | `^4.21.2` |
| Real-Time Multiplayer | Socket.IO / Socket.IO Client | `^4.8.4` |
| Audio | Native Web Audio API | Browser built-in |
| Persistence | LocalStorage API | Browser built-in |

---

## 5. System Architecture & Project Structure

SKYBOUND runs as a single full-stack Node.js service serving both the compiled React + Three.js client and the authoritative Socket.IO server over the same port (`PORT`, default `3000`).

```text
Browser Client (React 19 + Three.js + Web Audio)
  |  (Socket.IO WebSocket / polling @ same origin)
Express + Socket.IO Server (server.ts)
  |-- GET /api/health    Health check endpoint
  |-- GET /api/rooms     Public joinable rooms directory
  |-- 20 Hz Tick Loop    Collectibles, wind rings, storms, showers & timer
  |-- Input Validation   Clamps coordinates, customization & room codes
  '-- Static Hosting     Serves Vite production bundle from dist/
```

For full Socket.IO event contracts, procedural texture details, physics parameters, and WebGL optimization notes, see **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)**.

### Project Structure

```text
LICENSE                                 # MIT License
README.md                               # Project documentation & Round 2 submission guide
docs/
  ARCHITECTURE.md                       # System architecture, protocol & optimization details
index.html                              # Entry HTML, meta tags & Google Fonts links
metadata.json                           # App metadata
package.json                            # Scripts, dependencies & project metadata
server.ts                               # Express + Socket.IO authoritative game server
vite.config.ts                          # Vite configuration
tsconfig.json                           # TypeScript configuration
src/
  main.tsx                              # React entry point
  index.css                             # Tailwind CSS import & festival UI styles
  App.tsx                               # UI shell, lobbies, HUD, points guide, touch/double-tap handlers & victory screen
  shared/
    protocol.ts                         # Shared types, constants, kite styles & validation
  game/
    engine.ts                           # Three.js renderer, kite physics, entities, camera & fireworks
    environment.ts                      # Sunset sky shader, 30 animated havelis, banners, pinwheels, lanterns, bunting, clouds, birds & distant kites
    festivalVillage.ts                  # Courtyard Rangoli, Bhogi bonfire, Pongal pots & steam, Mattu Pongal cows, banana trees, sugarcane & villagers
    skylineAtmosphere.ts                # 17 rooftop Lohri/Sankranti bonfires, embers, street market stalls, hanging lanterns & crowds
    kiteMesh.ts                         # Composite 3D Indian diamond kite, billowing sail, tail & string
    textures.ts                         # Procedural CanvasTexture generators (kites, facades, Rangoli, flame, glows)
    progression.ts                      # Daily challenge modifiers, 7-day login streak, achievements & localStorage persistence
    audio.ts                            # Procedural Web Audio ambience & SFX engine
  components/
    TouchDPad.tsx                       # Mobile/tablet Left/Right/Up/Down arrow pad with diagonal slide support
    VirtualJoystick.tsx                 # Optional mobile/tablet analog joystick
    KiteCustomizerModal.tsx             # Kite Studio pattern, emblem, color & ribbon customizer
    DailyRewardsModal.tsx               # Daily challenge, login streak & achievements hub
    SettingsModal.tsx                   # Audio, graphics quality, touch visibility & steering style settings
```

---

## 6. Installation, Setup & Deployment

### Prerequisites
- **Node.js** 20+ (tested on Node 22)
- **npm**

### Local Development
```bash
git clone <your-public-github-repo-url>
cd skybound-kite-festival
npm install
npm run dev
```
Open `http://localhost:3000` in two browser tabs (or on a phone/tablet on the same Wi-Fi network) to test multiplayer room creation and joining.

### Type Checking & Production Build
```bash
npm run lint     # Runs TypeScript type-check (tsc --noEmit)
npm run build    # Builds Vite client + bundles Express server to dist/server.mjs
npm start        # Starts the production HTTP + WebSocket server on PORT (default 3000)
```

### Environment Variables
See `.env.example` for optional configuration variables:
- `PORT` — Server port (defaults to `3000`, automatically injected on most cloud hosts).
- `NODE_ENV` — Set to `production` when running `npm start`.
- `APP_URL` — Public URL of the deployed instance (optional).

### Public Deployment (Cloud Run / Render / Railway / Fly.io)
SKYBOUND serves both HTTP and WebSockets from a single Node.js process:
1. **Build Command:** `npm install && npm run build`
2. **Start Command:** `npm start`
3. **Environment Variable:** `NODE_ENV=production`
4. Verify `/api/health` returns HTTP `200` and confirm WebSocket connections succeed on your public URL.

---

## 7. Screenshots & Demo Media

Before the final submission deadline, capture screenshots or a short GIF from your running game and place them in `docs/screenshots/`:

| View | Suggested File | What to Show |
| :--- | :--- | :--- |
| Start Screen & Skyline | `docs/screenshots/start-screen.png` | Title overlay over sunlit animated havelis & courtyard |
| Kite Studio Customizer | `docs/screenshots/kite-studio.png` | Live 3D preview with custom patterns, emblems & ribbons |
| Active Gameplay (Desktop) | `docs/screenshots/gameplay-desktop.png` | Kite flight, festival stars, wind rings, bonfires & points guide |
| Mobile / Tablet Controls | `docs/screenshots/gameplay-mobile.png` | Left/Right/Up/Down arrow pad, Pull & Boost buttons |
| Victory Fireworks | `docs/screenshots/victory.png` | Match results podium over live 3D fireworks |

---

## 8. Credits & References

- **3D Engine:** [Three.js](https://threejs.org/) (MIT License)
- **UI & Tooling:** [React](https://react.dev/), [Vite](https://vitejs.dev/), [Tailwind CSS](https://tailwindcss.com/), [TypeScript](https://www.typescriptlang.org/), [esbuild](https://esbuild.github.io/)
- **Icons:** [Lucide React](https://lucide.dev/) (ISC License)
- **Networking:** [Express](https://expressjs.com/) & [Socket.IO](https://socket.io/) (MIT License)
- **Typography:** [Fraunces](https://fonts.google.com/specimen/Fraunces), [Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans), and [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) via Google Fonts
- **3D Textures, Models & Audio:** All building facades, kite fabric patterns, Rangoli/Kolam mandala, flame sprites, cloud textures, low-poly geometry, and Web Audio soundscapes are **100% procedurally generated** within this repository (no third-party copyrighted models, images, or audio files).
- **Cultural Inspiration:** Traditional celebrations of **Makar Sankranti / Uttarayan** (kite flying), **Pongal / Bhogi / Mattu Pongal** (harvest courtyard traditions), and **Lohri** (winter bonfires).

---

## 9. License

This project is released under the **MIT License** — see the [LICENSE](./LICENSE) file for full details.

---

## 10. Round 2 Pre-Submission Checklist

- [x] Complete, playable 3D festival game (not a concept or incomplete prototype)
- [x] Clean TypeScript codebase with organized modular folder structure
- [x] Comprehensive `README.md` + `docs/ARCHITECTURE.md`
- [x] `LICENSE` file (MIT) included at repository root
- [ ] Push repository to a **public GitHub repository** and confirm accessibility in an incognito window
- [ ] Publish the app to a **public deployed game URL** and verify multiplayer & mobile controls work
- [ ] Paste the live deployed URL into the header of this `README.md` and submit both links before the deadline
- [ ] *(Recommended)* Add 3–5 real gameplay screenshots to `docs/screenshots/` and embed them in Section 7
