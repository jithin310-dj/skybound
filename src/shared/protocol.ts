export type MatchPhase = 'lobby' | 'countdown' | 'playing' | 'ended';

export type QualityLevel = 'low' | 'medium' | 'high';

export type KiteStyleId =
  | 'saffron'
  | 'peacock'
  | 'magenta'
  | 'marigold'
  | 'crimson'
  | 'indigo';

export type KitePatternId =
  | 'sunburst'
  | 'bandhani'
  | 'stripes'
  | 'patchwork'
  | 'lotus'
  | 'waves';

export type KiteEmblemId =
  | 'none'
  | 'sun'
  | 'peacock'
  | 'lotus'
  | 'star'
  | 'crown';

export interface KiteCustomization {
  styleId: KiteStyleId;
  pattern: KitePatternId;
  emblem: KiteEmblemId;
  primaryColor: string;
  secondaryColor: string;
  streamerColor: string;
}

export interface KiteStyleMeta {
  id: KiteStyleId;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  tail: string;
  pattern: KitePatternId;
  emblem: KiteEmblemId;
}

export const KITE_STYLES: KiteStyleMeta[] = [
  {
    id: 'saffron',
    name: 'Saffron Flame',
    primary: '#f97316',
    secondary: '#fde047',
    accent: '#9a3412',
    tail: '#fbbf24',
    pattern: 'sunburst',
    emblem: 'sun',
  },
  {
    id: 'peacock',
    name: 'Peacock Teal',
    primary: '#0d9488',
    secondary: '#38bdf8',
    accent: '#facc15',
    tail: '#2dd4bf',
    pattern: 'bandhani',
    emblem: 'peacock',
  },
  {
    id: 'magenta',
    name: 'Royal Magenta',
    primary: '#db2777',
    secondary: '#fb923c',
    accent: '#fef08a',
    tail: '#f472b6',
    pattern: 'lotus',
    emblem: 'lotus',
  },
  {
    id: 'marigold',
    name: 'Marigold Gold',
    primary: '#eab308',
    secondary: '#ea580c',
    accent: '#7c2d12',
    tail: '#fde047',
    pattern: 'patchwork',
    emblem: 'crown',
  },
  {
    id: 'crimson',
    name: 'Crimson Lotus',
    primary: '#dc2626',
    secondary: '#fda4af',
    accent: '#fbbf24',
    tail: '#fb7185',
    pattern: 'stripes',
    emblem: 'star',
  },
  {
    id: 'indigo',
    name: 'Twilight Indigo',
    primary: '#4338ca',
    secondary: '#38bdf8',
    accent: '#f59e0b',
    tail: '#818cf8',
    pattern: 'waves',
    emblem: 'star',
  },
];

export const KITE_PATTERNS: Array<{ id: KitePatternId; name: string }> = [
  { id: 'sunburst', name: 'Sunburst' },
  { id: 'bandhani', name: 'Bandhani' },
  { id: 'patchwork', name: 'Patchwork' },
  { id: 'stripes', name: 'Stripes' },
  { id: 'lotus', name: 'Lotus Bloom' },
  { id: 'waves', name: 'Sky Waves' },
];

export const KITE_EMBLEMS: Array<{ id: KiteEmblemId; name: string }> = [
  { id: 'sun', name: 'Sun' },
  { id: 'peacock', name: 'Peacock' },
  { id: 'lotus', name: 'Lotus' },
  { id: 'star', name: 'Star' },
  { id: 'crown', name: 'Crown' },
  { id: 'none', name: 'Minimal' },
];

export const CUSTOM_COLOR_SWATCHES = [
  '#f97316',
  '#eab308',
  '#fde047',
  '#dc2626',
  '#db2777',
  '#9333ea',
  '#4338ca',
  '#0284c7',
  '#0d9488',
  '#16a34a',
  '#f8fafc',
  '#fb7185',
];

export const STREAMER_COLOR_SWATCHES = [
  '#fbbf24',
  '#fb923c',
  '#f472b6',
  '#38bdf8',
  '#2dd4bf',
  '#a78bfa',
  '#4ade80',
  '#fb7185',
  '#fef08a',
  '#ffffff',
];

export function defaultCustomizationForStyle(styleId: KiteStyleId): KiteCustomization {
  const s = KITE_STYLES.find((k) => k.id === styleId) ?? KITE_STYLES[0];
  return {
    styleId: s.id,
    pattern: s.pattern,
    emblem: s.emblem,
    primaryColor: s.primary,
    secondaryColor: s.secondary,
    streamerColor: s.tail,
  };
}

export const VALID_KITE_STYLE_IDS = new Set<string>(KITE_STYLES.map((s) => s.id));
export const VALID_PATTERN_IDS = new Set<string>(KITE_PATTERNS.map((p) => p.id));
export const VALID_EMBLEM_IDS = new Set<string>(KITE_EMBLEMS.map((e) => e.id));
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())) {
    return raw.trim().toLowerCase();
  }
  return fallback;
}

export function sanitizeKiteCustomization(raw: unknown): KiteCustomization {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const styleId = sanitizeKiteStyle(obj.styleId);
  const base = defaultCustomizationForStyle(styleId);
  return {
    styleId,
    pattern:
      typeof obj.pattern === 'string' && VALID_PATTERN_IDS.has(obj.pattern)
        ? (obj.pattern as KitePatternId)
        : base.pattern,
    emblem:
      typeof obj.emblem === 'string' && VALID_EMBLEM_IDS.has(obj.emblem)
        ? (obj.emblem as KiteEmblemId)
        : base.emblem,
    primaryColor: sanitizeHexColor(obj.primaryColor, base.primaryColor),
    secondaryColor: sanitizeHexColor(obj.secondaryColor, base.secondaryColor),
    streamerColor: sanitizeHexColor(obj.streamerColor, base.streamerColor),
  };
}

// Daily Challenge Modifier Types
export type DailyModifierId =
  | 'high_winds'
  | 'golden_rush'
  | 'storm_dancer'
  | 'star_fiesta'
  | 'wind_master';

export type DailyGoalType = 'score' | 'stars' | 'golden' | 'combo' | 'boosts';

export interface DailyChallengeSpec {
  dateKey: string;
  id: string;
  title: string;
  description: string;
  modifier: DailyModifierId;
  modifierLabel: string;
  goalType: DailyGoalType;
  goalTarget: number;
  rewardCoins: number;
}

export const VALID_MODIFIER_IDS = new Set<string>([
  'high_winds',
  'golden_rush',
  'storm_dancer',
  'star_fiesta',
  'wind_master',
]);

// World & gameplay constants (shared between server and client)
export const ARENA_RADIUS = 105;
export const MIN_ALTITUDE = 15;
export const MAX_ALTITUDE = 78;
export const MATCH_DURATION_SEC = 180; // 3-minute festival match
export const COUNTDOWN_SECONDS = 3;
export const MAX_PLAYERS_PER_ROOM = 4;
export const COMBO_WINDOW_MS = 5500;
export const MAX_COMBO = 5;
export const STAR_COLLECT_RADIUS = 6.2;
export const MAGNET_COLLECT_RADIUS = 17.5;
export const STORM_HIT_RADIUS = 11.2;
export const BOOST_ZONE_RADIUS = 10.5;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerState {
  id: string;
  name: string;
  kiteStyle: KiteStyleId;
  kiteCustom: KiteCustomization;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  boosting: boolean;
  score: number;
  combo: number;
  comboTimer: number; // ms remaining
  maxCombo: number;
  starsCollected: number;
  goldenCollected: number;
  windBoostsHit: number;
  stormHits: number;
  connected: boolean;
  isHost: boolean;
  anchorX: number;
  anchorZ: number;
}

export type StarKind = 'normal' | 'golden' | 'shower';

export interface CollectibleStar {
  id: string;
  kind: StarKind;
  x: number;
  y: number;
  z: number;
  points: number;
  phase: number;
  expiresAt?: number;
}

export interface WindZone {
  id: string;
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  radius: number;
  phase: number;
  orbitRadius: number;
  orbitSpeed: number;
  baseY: number;
}

export interface StormCloud {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  phase: number;
  orbitRadius: number;
  orbitSpeed: number;
  baseY: number;
}

export interface ScoreEventPayload {
  id: string;
  playerId: string;
  playerName: string;
  kind: 'star' | 'golden' | 'shower' | 'boost' | 'storm';
  points: number;
  combo: number;
  x: number;
  y: number;
  z: number;
}

export interface MatchBannerPayload {
  kind: 'shower' | 'golden' | 'final' | 'joined' | 'left';
  message: string;
  ttlMs: number;
}

export interface RoomSnapshot {
  roomCode: string;
  phase: MatchPhase;
  isSolo: boolean;
  isDailyChallenge: boolean;
  dailyModifier?: DailyModifierId;
  timeRemainingSec: number;
  countdownValue: number;
  starShowerActive: boolean;
  windAngle: number;
  windStrength: number;
  players: PlayerState[];
  stars: CollectibleStar[];
  windZones: WindZone[];
  stormClouds: StormCloud[];
  serverTime: number;
}

export interface PlayerInputUpdate {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  boosting: boolean;
}

export interface PublicRoomSummary {
  roomCode: string;
  playerCount: number;
  maxPlayers: number;
  phase: MatchPhase;
  hostName: string;
}

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Kite Flyer';
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Kite Flyer';
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function sanitizeKiteStyle(raw: unknown): KiteStyleId {
  if (typeof raw === 'string' && VALID_KITE_STYLE_IDS.has(raw)) {
    return raw as KiteStyleId;
  }
  return 'saffron';
}
