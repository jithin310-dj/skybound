import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import crypto from 'crypto';
import {
  ARENA_RADIUS,
  BOOST_ZONE_RADIUS,
  COMBO_WINDOW_MS,
  COUNTDOWN_SECONDS,
  MAGNET_COLLECT_RADIUS,
  MATCH_DURATION_SEC,
  MAX_ALTITUDE,
  MAX_COMBO,
  MAX_PLAYERS_PER_ROOM,
  MIN_ALTITUDE,
  STAR_COLLECT_RADIUS,
  STORM_HIT_RADIUS,
  VALID_MODIFIER_IDS,
  sanitizeKiteCustomization,
  sanitizeKiteStyle,
  sanitizePlayerName,
  sanitizeRoomCode,
  type CollectibleStar,
  type DailyModifierId,
  type KiteCustomization,
  type KiteStyleId,
  type MatchBannerPayload,
  type MatchPhase,
  type PlayerInputUpdate,
  type PlayerState,
  type PublicRoomSummary,
  type RoomSnapshot,
  type ScoreEventPayload,
  type StarKind,
  type StormCloud,
  type WindZone,
} from './src/shared/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Rooftop anchor coordinates for players 1–4 so their strings visibly lead to rooftops
const PLAYER_ANCHORS: Array<{ x: number; z: number }> = [
  { x: -18, z: 20 },
  { x: 18, z: 20 },
  { x: -18, z: -20 },
  { x: 18, z: -20 },
];

interface InternalPlayer extends PlayerState {
  lastUpdateAt: number;
  lastStormHitAt: number;
  lastMagnetAt: number;
  magnetActiveUntil: number;
  lastBoostBonusAt: number;
  comboExpiresAt: number;
}

interface RoomState {
  roomCode: string;
  phase: MatchPhase;
  isSolo: boolean;
  isDailyChallenge: boolean;
  dailyModifier?: DailyModifierId;
  hostId: string;
  players: Map<string, InternalPlayer>;
  stars: Map<string, CollectibleStar>;
  windZones: WindZone[];
  stormClouds: StormCloud[];
  matchStartedAt: number;
  countdownEndsAt: number;
  lastCountdownSent: number;
  starShowerActive: boolean;
  starShowerEndsAt: number;
  triggeredShowers: Set<number>;
  lastGoldenSpawnAt: number;
  finalAlertSent: boolean;
  windAngle: number;
  windStrength: number;
  createdAt: number;
  simTime: number;
}

const rooms = new Map<string, RoomState>();
const socketToRoom = new Map<string, string>();

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[bytes[i] % CODE_CHARS.length];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createStar(kind: StarKind, now: number): CollectibleStar {
  const angle = Math.random() * Math.PI * 2;
  const radius =
    kind === 'shower'
      ? Math.sqrt(Math.random()) * (ARENA_RADIUS * 0.72)
      : Math.sqrt(Math.random()) * (ARENA_RADIUS * 0.82);
  const y =
    kind === 'golden'
      ? randRange(34, 62)
      : kind === 'shower'
        ? randRange(38, 66)
        : randRange(20, 62);
  const points = kind === 'golden' ? 250 : kind === 'shower' ? 80 : 50;
  return {
    id: randomId(kind === 'golden' ? 'gold' : 'star'),
    kind,
    x: Math.cos(angle) * radius,
    y,
    z: Math.sin(angle) * radius,
    points,
    phase: Math.random() * Math.PI * 2,
    expiresAt: kind === 'shower' ? now + 22000 : kind === 'golden' ? now + 28000 : undefined,
  };
}

function createInitialWindZones(extra = false): WindZone[] {
  const count = extra ? 5 : 3;
  return Array.from({ length: count }, (_, idx) => {
    const phase = (idx * Math.PI * 2) / count;
    const orbitRadius = 34 + (idx % 3) * 16;
    const baseY = 28 + (idx % 3) * 11;
    return {
      id: `wind_${idx}`,
      x: Math.cos(phase) * orbitRadius,
      y: baseY,
      z: Math.sin(phase) * orbitRadius,
      dirX: -Math.sin(phase),
      dirY: 0.14,
      dirZ: Math.cos(phase),
      radius: BOOST_ZONE_RADIUS,
      phase,
      orbitRadius,
      orbitSpeed: 0.08 + idx * 0.022,
      baseY,
    };
  });
}

function createInitialStormClouds(extra = false): StormCloud[] {
  const count = extra ? 6 : 4;
  return Array.from({ length: count }, (_, idx) => {
    const phase = (idx * Math.PI * 2) / count + 0.4;
    const orbitRadius = idx % 2 === 0 ? 48 : 74;
    const baseY = 29 + (idx % 3) * 14;
    return {
      id: `storm_${idx}`,
      x: Math.cos(phase) * orbitRadius,
      y: baseY,
      z: Math.sin(phase) * orbitRadius,
      radius: STORM_HIT_RADIUS,
      phase,
      orbitRadius,
      orbitSpeed: (idx % 2 === 0 ? 1 : -1) * (0.095 + idx * 0.015),
      baseY,
    };
  });
}

function seedStars(room: RoomState, now: number) {
  room.stars.clear();
  for (let i = 0; i < 18; i++) {
    const star = createStar('normal', now);
    room.stars.set(star.id, star);
  }
  const goldenCount = room.dailyModifier === 'golden_rush' ? 2 : 1;
  for (let g = 0; g < goldenCount; g++) {
    const golden = createStar('golden', now);
    room.stars.set(golden.id, golden);
  }
}

function createRoom(
  hostSocketId: string,
  hostName: string,
  kiteStyle: KiteStyleId,
  kiteCustom: KiteCustomization,
  isSolo: boolean,
  dailyModifier?: DailyModifierId
): RoomState {
  const roomCode = generateRoomCode();
  const now = Date.now();
  const isDailyChallenge = Boolean(dailyModifier);
  const room: RoomState = {
    roomCode,
    phase: 'lobby',
    isSolo,
    isDailyChallenge,
    dailyModifier,
    hostId: hostSocketId,
    players: new Map(),
    stars: new Map(),
    windZones: createInitialWindZones(dailyModifier === 'wind_master'),
    stormClouds: createInitialStormClouds(dailyModifier === 'storm_dancer'),
    matchStartedAt: 0,
    countdownEndsAt: 0,
    lastCountdownSent: -1,
    starShowerActive: false,
    starShowerEndsAt: 0,
    triggeredShowers: new Set(),
    lastGoldenSpawnAt: now,
    finalAlertSent: false,
    windAngle: 0.45,
    windStrength: dailyModifier === 'high_winds' ? 1.55 : 1.0,
    createdAt: now,
    simTime: 0,
  };
  seedStars(room, now);

  const anchor = PLAYER_ANCHORS[0];
  const player: InternalPlayer = {
    id: hostSocketId,
    name: hostName,
    kiteStyle,
    kiteCustom,
    x: anchor.x * 0.7,
    y: 34,
    z: anchor.z * 0.7,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.12,
    roll: 0,
    boosting: false,
    score: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    starsCollected: 0,
    goldenCollected: 0,
    windBoostsHit: 0,
    stormHits: 0,
    connected: true,
    isHost: true,
    anchorX: anchor.x,
    anchorZ: anchor.z,
    lastUpdateAt: now,
    lastStormHitAt: 0,
    lastMagnetAt: 0,
    magnetActiveUntil: 0,
    lastBoostBonusAt: 0,
    comboExpiresAt: 0,
  };
  room.players.set(hostSocketId, player);
  rooms.set(roomCode, room);
  socketToRoom.set(hostSocketId, roomCode);
  return room;
}

function getNextAvailableAnchorIndex(room: RoomState): number {
  const used = new Set<string>();
  for (const p of room.players.values()) {
    used.add(`${p.anchorX},${p.anchorZ}`);
  }
  for (let i = 0; i < PLAYER_ANCHORS.length; i++) {
    const a = PLAYER_ANCHORS[i];
    if (!used.has(`${a.x},${a.z}`)) return i;
  }
  return room.players.size % PLAYER_ANCHORS.length;
}

function serializeRoom(room: RoomState, now: number): RoomSnapshot {
  let timeRemainingSec = MATCH_DURATION_SEC;
  if (room.phase === 'playing') {
    const elapsed = (now - room.matchStartedAt) / 1000;
    timeRemainingSec = Math.max(0, MATCH_DURATION_SEC - elapsed);
  } else if (room.phase === 'ended') {
    timeRemainingSec = 0;
  }

  let countdownValue = 0;
  if (room.phase === 'countdown') {
    countdownValue = Math.max(0, Math.ceil((room.countdownEndsAt - now) / 1000));
  }

  const players: PlayerState[] = Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    kiteStyle: p.kiteStyle,
    kiteCustom: p.kiteCustom,
    x: p.x,
    y: p.y,
    z: p.z,
    vx: p.vx,
    vy: p.vy,
    vz: p.vz,
    yaw: p.yaw,
    pitch: p.pitch,
    roll: p.roll,
    boosting: p.boosting,
    score: p.score,
    combo: p.combo,
    comboTimer: p.combo > 0 ? Math.max(0, p.comboExpiresAt - now) : 0,
    maxCombo: p.maxCombo,
    starsCollected: p.starsCollected,
    goldenCollected: p.goldenCollected,
    windBoostsHit: p.windBoostsHit,
    stormHits: p.stormHits,
    connected: p.connected,
    isHost: p.id === room.hostId,
    anchorX: p.anchorX,
    anchorZ: p.anchorZ,
  }));

  return {
    roomCode: room.roomCode,
    phase: room.phase,
    isSolo: room.isSolo,
    isDailyChallenge: room.isDailyChallenge,
    dailyModifier: room.dailyModifier,
    timeRemainingSec,
    countdownValue,
    starShowerActive: room.starShowerActive,
    windAngle: room.windAngle,
    windStrength: room.windStrength,
    players,
    stars: Array.from(room.stars.values()),
    windZones: room.windZones,
    stormClouds: room.stormClouds,
    serverTime: now,
  };
}

function resetPlayersForMatch(room: RoomState, now: number) {
  let idx = 0;
  for (const p of room.players.values()) {
    const anchor = PLAYER_ANCHORS[idx % PLAYER_ANCHORS.length];
    p.anchorX = anchor.x;
    p.anchorZ = anchor.z;
    p.x = anchor.x * 1.1;
    p.y = 32 + (idx % 2) * 3;
    p.z = anchor.z * 1.1;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.yaw = Math.atan2(-p.x, -p.z);
    p.pitch = 0.08;
    p.roll = 0;
    p.boosting = false;
    p.score = 0;
    p.combo = 0;
    p.comboTimer = 0;
    p.maxCombo = 0;
    p.starsCollected = 0;
    p.goldenCollected = 0;
    p.windBoostsHit = 0;
    p.stormHits = 0;
    p.lastStormHitAt = 0;
    p.lastMagnetAt = 0;
    p.magnetActiveUntil = 0;
    p.lastBoostBonusAt = 0;
    p.comboExpiresAt = 0;
    p.lastUpdateAt = now;
    idx++;
  }
}

function startCountdown(room: RoomState, now: number) {
  room.phase = 'countdown';
  room.countdownEndsAt = now + COUNTDOWN_SECONDS * 1000;
  room.lastCountdownSent = COUNTDOWN_SECONDS;
  room.starShowerActive = false;
  room.starShowerEndsAt = 0;
  room.triggeredShowers.clear();
  room.lastGoldenSpawnAt = now;
  room.finalAlertSent = false;
  resetPlayersForMatch(room, now);
  seedStars(room, now);
}

function removePlayerFromCurrentRoom(socketId: string, io: SocketIOServer) {
  const roomCode = socketToRoom.get(socketId);
  if (!roomCode) return;
  socketToRoom.delete(socketId);

  const room = rooms.get(roomCode);
  if (!room) return;

  const leaving = room.players.get(socketId);
  room.players.delete(socketId);

  if (room.players.size === 0) {
    rooms.delete(roomCode);
    return;
  }

  if (room.hostId === socketId) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.isHost = true;
    }
  }

  if (leaving) {
    const banner: MatchBannerPayload = {
      kind: 'left',
      message: `${leaving.name} left the sky`,
      ttlMs: 3200,
    };
    io.to(roomCode).emit('match:banner', banner);
  }
  io.to(roomCode).emit('room:state', serializeRoom(room, Date.now()));
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getOpenRoomSummaries(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.isSolo) continue;
    if (room.phase !== 'lobby') continue;
    if (room.players.size >= MAX_PLAYERS_PER_ROOM) continue;
    const host = room.players.get(room.hostId);
    list.push({
      roomCode: room.roomCode,
      playerCount: room.players.size,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      phase: room.phase,
      hostName: host?.name ?? 'Host',
    });
  }
  return list.slice(0, 12);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      rooms: rooms.size,
      players: socketToRoom.size,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getOpenRoomSummaries() });
  });

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: {
      origin: isProduction ? false : true,
      methods: ['GET', 'POST'],
    },
    pingTimeout: 20000,
    pingInterval: 10000,
  });

  io.on('connection', (socket) => {
    socket.on(
      'room:create',
      (
        payload: {
          name?: unknown;
          kiteStyle?: unknown;
          kiteCustom?: unknown;
          solo?: unknown;
          dailyModifier?: unknown;
        },
        ack?: (res: { ok: boolean; room?: RoomSnapshot; error?: string }) => void
      ) => {
        try {
          removePlayerFromCurrentRoom(socket.id, io);
          const name = sanitizePlayerName(payload?.name);
          const kiteCustom = sanitizeKiteCustomization(
            payload?.kiteCustom ?? { styleId: sanitizeKiteStyle(payload?.kiteStyle) }
          );
          const isSolo = Boolean(payload?.solo);
          const dailyModifier =
            typeof payload?.dailyModifier === 'string' && VALID_MODIFIER_IDS.has(payload.dailyModifier)
              ? (payload.dailyModifier as DailyModifierId)
              : undefined;
          const room = createRoom(
            socket.id,
            name,
            kiteCustom.styleId,
            kiteCustom,
            isSolo,
            dailyModifier
          );
          socket.join(room.roomCode);

          const now = Date.now();
          if (isSolo || dailyModifier) {
            startCountdown(room, now);
          }

          const snapshot = serializeRoom(room, now);
          ack?.({ ok: true, room: snapshot });
          io.to(room.roomCode).emit('room:state', snapshot);
        } catch {
          ack?.({ ok: false, error: 'Could not create room.' });
        }
      }
    );

    socket.on(
      'room:join',
      (
        payload: {
          roomCode?: unknown;
          name?: unknown;
          kiteStyle?: unknown;
          kiteCustom?: unknown;
        },
        ack?: (res: { ok: boolean; room?: RoomSnapshot; error?: string }) => void
      ) => {
        try {
          const code = sanitizeRoomCode(payload?.roomCode);
          if (!code || code.length < 4) {
            ack?.({ ok: false, error: 'Enter a valid 6-character room code.' });
            return;
          }
          const room = rooms.get(code);
          if (!room || room.isSolo) {
            ack?.({ ok: false, error: 'Room not found. Check the code and try again.' });
            return;
          }
          if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
            ack?.({ ok: false, error: 'This festival room is full (4/4 players).' });
            return;
          }
          if (room.phase === 'playing' || room.phase === 'countdown') {
            ack?.({ ok: false, error: 'Match already in progress in this room.' });
            return;
          }

          removePlayerFromCurrentRoom(socket.id, io);
          const name = sanitizePlayerName(payload?.name);
          const kiteCustom = sanitizeKiteCustomization(
            payload?.kiteCustom ?? { styleId: sanitizeKiteStyle(payload?.kiteStyle) }
          );
          const anchorIdx = getNextAvailableAnchorIndex(room);
          const anchor = PLAYER_ANCHORS[anchorIdx];
          const now = Date.now();

          const player: InternalPlayer = {
            id: socket.id,
            name,
            kiteStyle: kiteCustom.styleId,
            kiteCustom,
            x: anchor.x * 0.9,
            y: 34,
            z: anchor.z * 0.9,
            vx: 0,
            vy: 0,
            vz: 0,
            yaw: 0,
            pitch: 0.1,
            roll: 0,
            boosting: false,
            score: 0,
            combo: 0,
            comboTimer: 0,
            maxCombo: 0,
            starsCollected: 0,
            goldenCollected: 0,
            windBoostsHit: 0,
            stormHits: 0,
            connected: true,
            isHost: false,
            anchorX: anchor.x,
            anchorZ: anchor.z,
            lastUpdateAt: now,
            lastStormHitAt: 0,
            lastMagnetAt: 0,
            magnetActiveUntil: 0,
            lastBoostBonusAt: 0,
            comboExpiresAt: 0,
          };

          room.players.set(socket.id, player);
          socketToRoom.set(socket.id, code);
          socket.join(code);

          const snapshot = serializeRoom(room, now);
          ack?.({ ok: true, room: snapshot });

          const banner: MatchBannerPayload = {
            kind: 'joined',
            message: `${name} joined the festival`,
            ttlMs: 2800,
          };
          io.to(code).emit('match:banner', banner);
          io.to(code).emit('room:state', snapshot);
        } catch {
          ack?.({ ok: false, error: 'Could not join room.' });
        }
      }
    );

    socket.on('room:style', (payload: { kiteStyle?: unknown }) => {
      const code = socketToRoom.get(socket.id);
      if (!code) return;
      const room = rooms.get(code);
      if (!room) return;
      const player = room.players.get(socket.id);
      if (!player) return;
      const custom = sanitizeKiteCustomization({ styleId: sanitizeKiteStyle(payload?.kiteStyle) });
      player.kiteStyle = custom.styleId;
      player.kiteCustom = custom;
      io.to(code).emit('room:state', serializeRoom(room, Date.now()));
    });

    socket.on('room:custom', (payload: { kiteCustom?: unknown }) => {
      const code = socketToRoom.get(socket.id);
      if (!code) return;
      const room = rooms.get(code);
      if (!room) return;
      const player = room.players.get(socket.id);
      if (!player) return;
      const custom = sanitizeKiteCustomization(payload?.kiteCustom);
      player.kiteStyle = custom.styleId;
      player.kiteCustom = custom;
      io.to(code).emit('room:state', serializeRoom(room, Date.now()));
    });

    socket.on('room:start', () => {
      const code = socketToRoom.get(socket.id);
      if (!code) return;
      const room = rooms.get(code);
      if (!room) return;
      if (room.hostId !== socket.id) return;
      if (room.phase !== 'lobby' && room.phase !== 'ended') return;
      const now = Date.now();
      startCountdown(room, now);
      io.to(code).emit('room:state', serializeRoom(room, now));
    });

    socket.on('room:rematch', () => {
      const code = socketToRoom.get(socket.id);
      if (!code) return;
      const room = rooms.get(code);
      if (!room) return;
      if (room.hostId !== socket.id && !room.isSolo) return;
      const now = Date.now();
      startCountdown(room, now);
      io.to(code).emit('room:state', serializeRoom(room, now));
    });

    socket.on('room:leave', () => {
      const code = socketToRoom.get(socket.id);
      if (code) socket.leave(code);
      removePlayerFromCurrentRoom(socket.id, io);
    });

    socket.on('player:update', (data: Partial<PlayerInputUpdate>) => {
      const code = socketToRoom.get(socket.id);
      if (!code) return;
      const room = rooms.get(code);
      if (!room || room.phase !== 'playing') return;
      const player = room.players.get(socket.id);
      if (!player) return;

      const now = Date.now();
      // Basic packet rate guard (max ~60/s)
      if (now - player.lastUpdateAt < 14) return;
      player.lastUpdateAt = now;

      if (isFiniteNum(data.x) && isFiniteNum(data.y) && isFiniteNum(data.z)) {
        // Clamp to arena cylinder softly so no client can teleport outside the world
        let px = data.x;
        let pz = data.z;
        const r = Math.hypot(px, pz);
        if (r > ARENA_RADIUS) {
          const s = ARENA_RADIUS / r;
          px *= s;
          pz *= s;
        }
        player.x = px;
        player.y = clamp(data.y, MIN_ALTITUDE, MAX_ALTITUDE);
        player.z = pz;
      }
      if (isFiniteNum(data.vx)) player.vx = clamp(data.vx, -90, 90);
      if (isFiniteNum(data.vy)) player.vy = clamp(data.vy, -60, 60);
      if (isFiniteNum(data.vz)) player.vz = clamp(data.vz, -90, 90);
      if (isFiniteNum(data.yaw)) player.yaw = data.yaw;
      if (isFiniteNum(data.pitch)) player.pitch = clamp(data.pitch, -1.2, 1.2);
      if (isFiniteNum(data.roll)) player.roll = clamp(data.roll, -1.4, 1.4);
      player.boosting = Boolean(data.boosting);
    });

    socket.on('player:collectPulse', () => {
      const code = socketToRoom.get(socket.id);
      if (!code) return;
      const room = rooms.get(code);
      if (!room || room.phase !== 'playing') return;
      const player = room.players.get(socket.id);
      if (!player) return;
      const now = Date.now();
      if (now - player.lastMagnetAt < 1400) return;
      player.lastMagnetAt = now;
      player.magnetActiveUntil = now + 650;
      io.to(code).emit('player:pulse', { playerId: socket.id, x: player.x, y: player.y, z: player.z });
    });

    socket.on('disconnect', () => {
      removePlayerFromCurrentRoom(socket.id, io);
    });
  });

  // Authoritative 20 Hz game simulation & state broadcast loop
  const TICK_MS = 50;
  let lastTickAt = Date.now();

  setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.1, (now - lastTickAt) / 1000);
    lastTickAt = now;

    for (const [roomCode, room] of rooms.entries()) {
      // Garbage collect stale empty rooms
      if (room.players.size === 0) {
        rooms.delete(roomCode);
        continue;
      }

      room.simTime += dt;

      // Gently shifting festival wind direction
      room.windAngle = 0.45 + Math.sin(room.simTime * 0.08) * 0.42;
      room.windStrength =
        (room.dailyModifier === 'high_winds' ? 1.5 : 0.92) +
        Math.sin(room.simTime * 0.21) * (room.dailyModifier === 'high_winds' ? 0.32 : 0.22);

      // Update wind boost zones
      for (const wz of room.windZones) {
        const a = wz.phase + room.simTime * wz.orbitSpeed;
        wz.x = Math.cos(a) * wz.orbitRadius;
        wz.z = Math.sin(a) * wz.orbitRadius;
        wz.y = wz.baseY + Math.sin(room.simTime * 0.55 + wz.phase) * 5;
        wz.dirX = -Math.sin(a);
        wz.dirY = 0.12 + Math.cos(room.simTime * 0.4 + wz.phase) * 0.08;
        wz.dirZ = Math.cos(a);
      }

      // Update moving storm clouds
      for (const sc of room.stormClouds) {
        const a = sc.phase + room.simTime * sc.orbitSpeed;
        sc.x = Math.cos(a) * sc.orbitRadius;
        sc.z = Math.sin(a) * sc.orbitRadius;
        sc.y = sc.baseY + Math.sin(room.simTime * 0.4 + sc.phase * 2) * 4.5;
      }

      if (room.phase === 'countdown') {
        const remaining = Math.max(0, Math.ceil((room.countdownEndsAt - now) / 1000));
        if (remaining <= 0) {
          room.phase = 'playing';
          room.matchStartedAt = now;
          room.lastGoldenSpawnAt = now;
          io.to(roomCode).emit('room:state', serializeRoom(room, now));
        } else if (remaining !== room.lastCountdownSent) {
          room.lastCountdownSent = remaining;
          io.to(roomCode).emit('room:state', serializeRoom(room, now));
        }
        continue;
      }

      if (room.phase !== 'playing') {
        continue;
      }

      const elapsedSec = (now - room.matchStartedAt) / 1000;
      const timeRemainingSec = Math.max(0, MATCH_DURATION_SEC - elapsedSec);

      // Final 15s dramatic cue
      if (!room.finalAlertSent && timeRemainingSec <= 15 && timeRemainingSec > 0) {
        room.finalAlertSent = true;
        const banner: MatchBannerPayload = {
          kind: 'final',
          message: 'Final 15 seconds!',
          ttlMs: 3600,
        };
        io.to(roomCode).emit('match:banner', banner);
      }

      // Scheduled bonus star showers (extra frequent during Star Fiesta daily challenge!)
      const showerSchedule =
        room.dailyModifier === 'star_fiesta' ? [22, 60, 100, 138, 160] : [45, 105, 145];
      for (const triggerSec of showerSchedule) {
        if (elapsedSec >= triggerSec && !room.triggeredShowers.has(triggerSec)) {
          room.triggeredShowers.add(triggerSec);
          room.starShowerActive = true;
          room.starShowerEndsAt = now + 18000;
          for (let i = 0; i < (room.dailyModifier === 'star_fiesta' ? 18 : 14); i++) {
            const showerStar = createStar('shower', now);
            room.stars.set(showerStar.id, showerStar);
          }
          const banner: MatchBannerPayload = {
            kind: 'shower',
            message: 'Bonus Star Shower!',
            ttlMs: 4200,
          };
          io.to(roomCode).emit('match:banner', banner);
        }
      }

      if (room.starShowerActive && now >= room.starShowerEndsAt) {
        room.starShowerActive = false;
      }

      // Expire temporary stars & keep healthy star count
      for (const [starId, star] of room.stars.entries()) {
        if (star.expiresAt && now > star.expiresAt) {
          room.stars.delete(starId);
        }
      }

      let normalCount = 0;
      let goldenCount = 0;
      for (const s of room.stars.values()) {
        if (s.kind === 'normal') normalCount++;
        if (s.kind === 'golden') goldenCount++;
      }
      while (normalCount < 18) {
        const star = createStar('normal', now);
        room.stars.set(star.id, star);
        normalCount++;
      }

      // Periodically spawn special golden kite rewards (faster during Golden Rush!)
      const targetGoldens = room.dailyModifier === 'golden_rush' ? 2 : 1;
      const goldenCooldown = room.dailyModifier === 'golden_rush' ? 7000 : 14000;
      if (goldenCount < targetGoldens && now - room.lastGoldenSpawnAt > goldenCooldown) {
        room.lastGoldenSpawnAt = now;
        const gold = createStar('golden', now);
        room.stars.set(gold.id, gold);
        const banner: MatchBannerPayload = {
          kind: 'golden',
          message: 'Golden Kite Reward appeared!',
          ttlMs: 3600,
        };
        io.to(roomCode).emit('match:banner', banner);
      }

      // Check player combos, star collection, wind boosts, and storm cloud hazards
      for (const player of room.players.values()) {
        if (player.combo > 0 && now > player.comboExpiresAt) {
          player.combo = 0;
          player.comboTimer = 0;
        }

        const collectR = now <= player.magnetActiveUntil ? MAGNET_COLLECT_RADIUS : STAR_COLLECT_RADIUS;
        const collectRSq = collectR * collectR;

        for (const [starId, star] of room.stars.entries()) {
          const dx = player.x - star.x;
          const dy = player.y - star.y;
          const dz = player.z - star.z;
          if (dx * dx + dy * dy + dz * dz <= collectRSq) {
            room.stars.delete(starId);

            // Combo progression
            player.combo = now <= player.comboExpiresAt ? Math.min(MAX_COMBO, player.combo + 1) : 1;
            player.comboExpiresAt = now + COMBO_WINDOW_MS;
            player.comboTimer = COMBO_WINDOW_MS;
            if (player.combo > player.maxCombo) player.maxCombo = player.combo;

            const awarded = star.points * player.combo;
            player.score += awarded;
            player.starsCollected += 1;
            if (star.kind === 'golden') player.goldenCollected += 1;

            const evt: ScoreEventPayload = {
              id: randomId('evt'),
              playerId: player.id,
              playerName: player.name,
              kind: star.kind === 'golden' ? 'golden' : star.kind === 'shower' ? 'shower' : 'star',
              points: awarded,
              combo: player.combo,
              x: star.x,
              y: star.y,
              z: star.z,
            };
            io.to(roomCode).emit('score:event', evt);
          }
        }

        // Wind boost zone bonus
        if (now - player.lastBoostBonusAt > 3600) {
          for (const wz of room.windZones) {
            const dx = player.x - wz.x;
            const dy = player.y - wz.y;
            const dz = player.z - wz.z;
            if (dx * dx + dy * dy + dz * dz <= (wz.radius * 0.95) ** 2) {
              player.lastBoostBonusAt = now;
              player.score += 35;
              player.windBoostsHit += 1;
              const evt: ScoreEventPayload = {
                id: randomId('evt'),
                playerId: player.id,
                playerName: player.name,
                kind: 'boost',
                points: 35,
                combo: player.combo,
                x: wz.x,
                y: wz.y,
                z: wz.z,
              };
              io.to(roomCode).emit('score:event', evt);
              break;
            }
          }
        }

        // Storm cloud collision check
        if (now - player.lastStormHitAt > 2600) {
          for (const sc of room.stormClouds) {
            const dx = player.x - sc.x;
            const dy = (player.y - sc.y) * 1.25;
            const dz = player.z - sc.z;
            if (dx * dx + dy * dy + dz * dz <= (sc.radius * 0.88) ** 2) {
              player.lastStormHitAt = now;
              const penalty = Math.min(player.score, 40);
              player.score -= penalty;
              player.stormHits += 1;
              player.combo = 0;
              player.comboTimer = 0;
              player.comboExpiresAt = 0;

              const evt: ScoreEventPayload = {
                id: randomId('evt'),
                playerId: player.id,
                playerName: player.name,
                kind: 'storm',
                points: -penalty,
                combo: 0,
                x: sc.x,
                y: sc.y,
                z: sc.z,
              };
              io.to(roomCode).emit('score:event', evt);
              break;
            }
          }
        }
      }

      // End match cleanly at 0:00
      if (timeRemainingSec <= 0) {
        room.phase = 'ended';
        room.starShowerActive = false;
      }

      io.to(roomCode).emit('room:state', serializeRoom(room, now));
    }
  }, TICK_MS);

  // Mount Vite middleware in dev, or serve static dist/ in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname);
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SKYBOUND server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SKYBOUND server:', err);
  process.exit(1);
});
